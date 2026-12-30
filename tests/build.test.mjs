// Checks on the built site in build/: every post got a page, internal links
// resolve, and the feed and llms.txt files say what subscribers and crawlers
// expect. Run `npm run build` first.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { before, describe, test } from 'node:test';
import { BUILD, assertBuilt, htmlFiles, libraryBooks, loadPosts, loadRedirects, pageSlugs, resolveAsset } from './helpers/site.mjs';

const SITE_HOSTS = ['www.charlieharrington.com', 'charlieharrington.com'];

const posts = loadPosts();
const PAGES = pageSlugs();
const read = (rel) => fs.readFileSync(path.join(BUILD, rel), 'utf8');

// Pages that are built from src/pages/ rather than the posts collection.
const STANDALONE = [
  '/',
  '/library/years',
  '/extras',
  '/wake-up-call',
  '/podcasts',
  '/podcasts/fahrenheit-52',
  '/podcasts/cs-primer-show',
  '/podcasts/escaping-web',
  '/music',
  '/music/money-back-guarantee',
  '/rss.xml',
  '/sitemap.xml',
  '/llms.txt',
  '/llms-recent.txt',
  '/llms-full.txt',
];

before(assertBuilt);

describe('content', () => {
  test('there are posts', () => {
    assert.ok(posts.length > 0);
  });

  for (const post of posts) {
    test(`${post.file} has valid frontmatter and a URL-safe slug`, () => {
      assert.ok(post.hasFrontmatter, 'missing --- frontmatter block');
      assert.ok(post.data.title, 'missing title');
      assert.match(post.data.date ?? '', /^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');
      const d = new Date(`${post.data.date}T00:00:00Z`);
      assert.equal(d.toISOString().slice(0, 10), post.data.date, 'date is not a real calendar date');
      // Lowercase words joined by hyphens: no apostrophes, spaces or capitals
      // that turn into escaped or case-sensitive URLs.
      assert.match(post.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, 'file name must be lowercase-hyphenated');
    });
  }

  test('PAGE_SLUGS names posts that exist', () => {
    const slugs = new Set(posts.map((p) => p.slug));
    for (const slug of PAGES) assert.ok(slugs.has(slug), `PAGE_SLUGS has "${slug}" but there is no ${slug}.md`);
  });
});

describe('built pages', () => {
  for (const post of posts) {
    test(`/${post.slug} is built as HTML and raw Markdown`, () => {
      const html = resolveAsset(`/${post.slug}`);
      assert.ok(html?.endsWith('index.html'), `no build/${post.slug}/index.html`);
      assert.ok(fs.existsSync(path.join(BUILD, `${post.slug}.md`)), `no build/${post.slug}.md`);
    });
  }

  for (const url of STANDALONE) {
    test(`${url} is built`, () => {
      assert.ok(resolveAsset(url), `nothing serves ${url}`);
    });
  }

  test('every book in library.csv has a page, with a review only where there is one', () => {
    const books = libraryBooks();
    assert.ok(books.length > 300, `only ${books.length} books read from library.csv`);
    for (const { slug, review } of books) {
      const file = resolveAsset(`/library/${slug}`);
      assert.ok(file, `no page for ${slug}`);
      assert.equal(fs.readFileSync(file, 'utf8').includes('class="book-review"'), review, `${slug}: review`);
    }
  });

  test('Year in books shows every book once', () => {
    const html = fs.readFileSync(resolveAsset('/library/years'), 'utf8');
    const linked = [...html.matchAll(/<a href="\/library\/([\w-]+)" title=/g)].map((m) => m[1]);
    assert.deepEqual(linked.sort(), libraryBooks().map((b) => b.slug).sort());
  });

  test('404.html exists for the Worker to serve', () => {
    assert.ok(fs.existsSync(path.join(BUILD, '404.html')));
  });

  test('the homepage lists every post, newest first, and no pages', () => {
    const home = read('index.html').split('class="window-contents')[1];
    const listed = [...home.matchAll(/<li><a href="\/([^"]+)">/g)].map((m) => m[1]);
    const expected = posts
      .filter((p) => !PAGES.has(p.slug))
      .sort((a, b) => b.data.date.localeCompare(a.data.date))
      .map((p) => p.slug);
    assert.deepEqual([...listed].sort(), [...expected].sort());
    const dates = listed.map((slug) => posts.find((p) => p.slug === slug).data.date);
    assert.deepEqual(dates, [...dates].sort().reverse(), 'homepage is not newest first');
  });

  test('every page has a language, a title and one main window', () => {
    for (const file of htmlFiles()) {
      const html = fs.readFileSync(file, 'utf8');
      const rel = path.relative(BUILD, file);
      assert.match(html, /<html lang="[^"]+"/, `${rel}: no <html lang>`);
      assert.match(html, /<title>[^<]+<\/title>/, `${rel}: empty <title>`);
      assert.equal(html.match(/class="window main-window/g)?.length, 1, `${rel}: expected one .main-window`);
    }
  });
});

describe('newsletter signup', () => {
  test('is on the About page only, and no page loads anything from Substack', () => {
    for (const file of htmlFiles()) {
      const html = fs.readFileSync(file, 'utf8');
      const rel = path.relative(BUILD, file);
      assert.equal(html.includes('class="newsletter"'), rel === path.join('about', 'index.html'), rel);
      assert.doesNotMatch(html, /\ssrc="[^"]*substack\.com/, rel);
    }
  });
});

describe('links', () => {
  // Site-relative (/x) and absolute links to the site itself (in posts that
  // link with the full domain) must point at something that is built.
  function internalTarget(raw) {
    const href = raw.replace(/&amp;/g, '&');
    if (href.startsWith('/') && !href.startsWith('//')) return href;
    try {
      const u = new URL(href);
      if ((u.protocol === 'https:' || u.protocol === 'http:') && SITE_HOSTS.includes(u.hostname)) return u.pathname;
    } catch {}
    return null;
  }

  const redirectSources = new Set(loadRedirects().map((r) => r.from));
  const resolves = (p) => resolveAsset(p) !== null || redirectSources.has(decodeURIComponent(p.split(/[?#]/)[0]));

  test('internal links and assets in HTML resolve', () => {
    const broken = [];
    for (const file of htmlFiles()) {
      const html = fs.readFileSync(file, 'utf8');
      for (const m of html.matchAll(/\s(?:href|src|data-url)="([^"]*)"/g)) {
        const target = internalTarget(m[1]);
        if (target && !resolves(target)) broken.push(`${path.relative(BUILD, file)} -> ${m[1]}`);
      }
      for (const m of html.matchAll(/\ssrcset="([^"]*)"/g)) {
        for (const candidate of m[1].split(',')) {
          const target = internalTarget(candidate.trim().split(/\s+/)[0]);
          if (target && !resolves(target)) broken.push(`${path.relative(BUILD, file)} -> ${candidate.trim()}`);
        }
      }
    }
    assert.deepEqual(broken, [], `broken internal links:\n  ${broken.join('\n  ')}`);
  });

  test('stylesheets reference assets that exist', () => {
    const broken = [];
    const cssFiles = ['app.css', ...fs.readdirSync(path.join(BUILD, '_astro')).filter((f) => f.endsWith('.css')).map((f) => `_astro/${f}`)];
    for (const rel of cssFiles) {
      const css = read(rel);
      for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
        const u = m[1];
        if (/^(data:|https?:|#|%23)/.test(u)) continue;
        const target = u.startsWith('/') ? u : '/' + path.posix.join(path.posix.dirname(rel), u);
        if (!resolveAsset(target)) broken.push(`${rel} -> ${u}`);
      }
    }
    assert.deepEqual(broken, [], `broken CSS urls:\n  ${broken.join('\n  ')}`);
  });

  test('_redirects targets exist', () => {
    for (const { from, to } of loadRedirects()) {
      assert.ok(resolveAsset(to), `${from} redirects to ${to}, which is not built`);
    }
  });
});

describe('link previews', () => {
  const meta = (html, name) =>
    html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1];

  test('every page has a title, a summary and a picture that is served', () => {
    for (const file of htmlFiles()) {
      const html = fs.readFileSync(file, 'utf8');
      const rel = path.relative(BUILD, file);
      for (const name of ['og:title', 'og:description', 'og:url', 'twitter:card']) {
        assert.ok(meta(html, name), `${rel}: no ${name}`);
      }
      const image = new URL(meta(html, 'og:image'));
      assert.equal(image.origin, 'https://www.charlieharrington.com', `${rel}: og:image`);
      assert.match(image.pathname, /\.(jpe?g|png)$/i, `${rel}: previews need a JPEG or PNG`);
      assert.ok(resolveAsset(image.pathname), `${rel}: nothing serves ${image.pathname}`);
    }
  });

  test('a post that names an image previews with it, at a size sites accept', () => {
    for (const post of posts.filter((p) => p.data.image)) {
      const html = fs.readFileSync(resolveAsset(`/${post.slug}`), 'utf8');
      const src = `/previews/${post.slug}.jpg`;
      assert.equal(meta(html, 'og:image'), `https://www.charlieharrington.com${src}`);
      const kb = fs.statSync(resolveAsset(src)).size / 1024;
      assert.ok(kb < 600, `${src} is ${Math.round(kb)} KB`);
    }
  });
});

describe('RSS feed', () => {
  const xml = read('rss.xml');
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const tag = (name) => m[1].match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1];
    return { link: tag('link'), guid: tag('guid'), pubDate: tag('pubDate'), description: tag('description') ?? '' };
  });
  const feedPosts = posts.filter((p) => !PAGES.has(p.slug));

  test('has one item per post and none for pages', () => {
    assert.equal(items.length, feedPosts.length);
    const links = new Set(items.map((i) => i.link));
    for (const p of feedPosts) assert.ok(links.has(`https://www.charlieharrington.com/${p.slug}`), `${p.slug} missing from feed`);
    for (const slug of PAGES) assert.ok(!links.has(`https://www.charlieharrington.com/${slug}`), `page ${slug} is in the feed`);
  });

  // Subscribers already hold these guids: a changed spelling resurfaces
  // every post as new.
  test('links and guids are canonical and identical, with no trailing slash', () => {
    for (const { link, guid } of items) {
      assert.match(link, /^https:\/\/www\.charlieharrington\.com\/[a-z0-9-]+$/);
      assert.equal(guid, link);
    }
  });

  test('items are newest first', () => {
    const times = items.map((i) => Date.parse(i.pubDate));
    assert.ok(times.every((t) => !Number.isNaN(t)), 'unparseable pubDate');
    assert.deepEqual(times, [...times].sort((a, b) => b - a));
  });

  test('descriptions have no site-relative links or images', () => {
    for (const { link, description } of items) {
      assert.doesNotMatch(description, /(src|href)=&quot;\/(?!\/)/, `${link} has a relative URL in its description`);
    }
  });
});

describe('sitemap', () => {
  // UNFINISHED in src/pages/sitemap.xml.ts, plus the not-found page
  const unlisted = ['404.html', 'books', 'walkingman'];

  test('lists every finished page once, and nothing that is not built', () => {
    const listed = [...read('sitemap.xml').matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
    const built = htmlFiles()
      .map((file) => path.relative(BUILD, file).replace(/(^|\/)index\.html$/, ''))
      .filter((page) => !unlisted.includes(page))
      .map((page) => `/${page}`);
    assert.deepEqual(listed.sort(), built.sort());
  });

  test('robots.txt points to it', () => {
    assert.match(read('robots.txt'), /^Sitemap: https:\/\/www\.charlieharrington\.com\/sitemap\.xml$/m);
  });
});

test('every page tells feed readers where the feed is', () => {
  for (const file of htmlFiles()) {
    assert.match(fs.readFileSync(file, 'utf8'), /<link rel="alternate" type="application\/rss\+xml"[^>]* href="\/rss\.xml"/, path.relative(BUILD, file));
  }
});

describe('llms.txt', () => {
  test('llms.txt links every post as Markdown', () => {
    const txt = read('llms.txt');
    for (const p of posts.filter((p) => !PAGES.has(p.slug))) {
      assert.ok(txt.includes(`https://www.charlieharrington.com/${p.slug}.md)`), `${p.slug} missing from llms.txt`);
    }
  });

  test('llms-full.txt includes the About page and every post', () => {
    const txt = read('llms-full.txt');
    for (const p of [...posts.filter((p) => !PAGES.has(p.slug)), posts.find((p) => p.slug === 'about')]) {
      assert.ok(txt.includes(`URL: https://www.charlieharrington.com/${p.slug}\n`), `${p.slug} missing from llms-full.txt`);
    }
  });

  test('the bio, projects and profiles were found in about.md', () => {
    const txt = read('llms-recent.txt');
    assert.match(txt, /^> \S/m, 'empty bio');
    assert.match(txt, /## Projects\n\n- /, 'no projects');
    assert.match(txt, /## Profiles\n\n- \[/, 'no profiles');
  });

  test('Markdown links to the site resolve', () => {
    const broken = [];
    for (const rel of ['llms.txt', 'llms-recent.txt', 'llms-full.txt']) {
      for (const m of read(rel).matchAll(/\]\((https:\/\/www\.charlieharrington\.com(\/[^)\s]*))\)/g)) {
        if (!resolveAsset(m[2])) broken.push(`${rel} -> ${m[1]}`);
      }
    }
    assert.deepEqual(broken, [], `broken links:\n  ${broken.join('\n  ')}`);
  });
});
