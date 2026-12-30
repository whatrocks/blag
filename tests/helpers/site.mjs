// Shared helpers for the tests: where things are, how the deployed Worker
// resolves a path to a built file, and a small static server that follows
// the same rules (see wrangler.jsonc), so the browser tests see the site the
// way visitors do.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const BUILD = path.join(ROOT, 'build');
export const POSTS_DIR = path.join(ROOT, 'src/content/posts');

export function assertBuilt() {
  if (!fs.existsSync(path.join(BUILD, 'index.html'))) {
    throw new Error('build/ is missing: run `npm run build` (or `make build`) before the tests');
  }
}

// Every post and page in the collection, with the frontmatter fields the
// tests need. The frontmatter is flat `key: "value"` lines, so no YAML parser.
export function loadPosts() {
  return fs
    .readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith('.md'))
    .map((file) => {
      const text = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
      const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? null;
      const data = {};
      for (const line of (fm ?? '').split(/\r?\n/)) {
        const m = line.match(/^(\w+):\s*(.*)$/);
        if (m) data[m[1]] = m[2].trim().replace(/^(["'])(.*)\1$/, '$2');
      }
      return { file, slug: file.replace(/\.md$/, ''), hasFrontmatter: fm !== null, data };
    });
}

// Each book in static/library.csv as { cover, slug, date, review }. A row starts
// with its ISBN and cover, then title and author, which may be quoted, then the
// date, the year published and the review. review says whether there is one.
export function libraryBooks() {
  const csv = fs.readFileSync(path.join(ROOT, 'static/library.csv'), 'utf8');
  const field = '(?:"(?:[^"]|"")*"|[^",\\n]*)';
  const row = new RegExp(`^[^,\\n]*,(/img/covers/[^,\\n]+),${field},${field},(\\d{4}-\\d{2}-\\d{2}),[^,]*,(${field}),`, 'gm');
  return [...csv.matchAll(row)].map(([, cover, date, review]) => ({
    cover, date, slug: path.basename(cover, path.extname(cover)), review: review !== '',
  }));
}

// PAGE_SLUGS, read from src/lib/posts.ts so the tests follow it.
export function pageSlugs() {
  const src = fs.readFileSync(path.join(ROOT, 'src/lib/posts.ts'), 'utf8');
  const list = src.match(/PAGE_SLUGS\s*=\s*new Set\(\[([^\]]*)\]/)?.[1];
  if (!list) throw new Error('Could not find PAGE_SLUGS in src/lib/posts.ts');
  return new Set([...list.matchAll(/'([^']+)'/g)].map((m) => m[1]));
}

// Rules from static/_redirects: [{ from, to, status }]
export function loadRedirects() {
  const file = path.join(BUILD, '_redirects');
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [from, to, status = '302'] = l.split(/\s+/);
      return { from, to, status: Number(status) };
    });
}

// The built file a site path is served from, or null. Mirrors Workers static
// assets with html_handling "drop-trailing-slash": /x serves x/index.html,
// x.html or the file x itself.
export function resolveAsset(urlPath) {
  let p;
  try {
    p = decodeURIComponent(urlPath.split(/[?#]/)[0]);
  } catch {
    return null;
  }
  const rel = p.replace(/^\/+/, '').replace(/\/+$/, '');
  const base = path.join(BUILD, rel);
  if (!base.startsWith(BUILD)) return null;
  const candidates = rel === '' ? [path.join(BUILD, 'index.html')] : [base, path.join(base, 'index.html'), `${base}.html`];
  return candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile()) ?? null;
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

// Serves build/ on a free local port. Resolves to { url, close }.
export function serveBuild() {
  const redirects = loadRedirects();
  const server = http.createServer((req, res) => {
    const { pathname, search } = new URL(req.url, 'http://localhost');
    const rule = redirects.find((r) => r.from === pathname || r.from === decodeURIComponent(pathname));
    if (rule) {
      res.writeHead(rule.status, { Location: rule.to });
      return res.end();
    }
    if (pathname.length > 1 && pathname.endsWith('/')) {
      res.writeHead(307, { Location: pathname.replace(/\/+$/, '') + search });
      return res.end();
    }
    const file = resolveAsset(pathname);
    const status = file ? 200 : 404;
    const body = file ?? path.join(BUILD, '404.html');
    res.writeHead(status, { 'Content-Type': TYPES[path.extname(body)] ?? 'application/octet-stream' });
    fs.createReadStream(body).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

// All built .html files, relative to build/
export function htmlFiles(dir = BUILD) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...htmlFiles(p));
    else if (ent.name.endsWith('.html')) out.push(p);
  }
  return out;
}
