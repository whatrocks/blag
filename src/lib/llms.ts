import { getCollection, type CollectionEntry } from 'astro:content';
import { isPost, sortNewestFirst } from './posts';

// Builds the plain-text guides for language models (https://llmstxt.org):
// /llms.txt (the index), /llms-recent.txt, /llms-full.txt and a raw /<slug>.md
// for every post. All of it is generated from the posts collection at build
// time, so each deploy brings it up to date; nothing here is edited by hand
// except the category headings below.

export const SITE = 'https://www.charlieharrington.com';
const RECENT_COUNT = 10;

// Category headings, in the order they appear; a category not listed here
// still gets a section, after these.
const CATEGORY_TITLES: Record<string, string> = {
  computers: 'Computers',
  music: 'Music',
  learning: 'Learning',
  writing: 'Writing',
  design: 'Design',
  talks: 'Talks',
  film: 'Film',
  outdoors: 'Outdoors',
  life: 'Life',
};

type Entry = CollectionEntry<'posts'>;

const htmlUrl = (slug: string) => `${SITE}/${slug}`;
const mdUrl = (slug: string) => `${SITE}/${slug}.md`;

// Site-relative links and images are made absolute: the text is read with no
// page to resolve them against.
function absolutize(markdown: string) {
  return markdown
    .replace(/\]\(\//g, `](${SITE}/`)
    .replace(/(src|href)="\/([^"]*)"/g, `$1="${SITE}/$2"`);
}

// A rough token count (about four characters a token), rounded for display.
function tokens(text: string) {
  const n = text.length / 4;
  return n < 1000 ? `~${Math.round(n)} tokens` : `~${Math.round(n / 1000)}k tokens`;
}

async function load() {
  const all = await getCollection('posts');
  const posts = sortNewestFirst(all.filter(isPost));
  const about = all.find((p) => p.id === 'about');
  return { all, posts, about };
}

// The About page is the source for the bio, projects and profiles, so editing
// about.md updates them here too.
function aboutParts(about: Entry | undefined) {
  const body = about?.body ?? '';
  const intro = body.trim().split(/\n\s*\n/)[0]?.trim() ?? '';
  const projects = (body.match(/## Projects\s*\n([\s\S]*?)(?=\n#{1,3} )/)?.[1] ?? '')
    .split('\n')
    .filter((line) => /^\s*[*-] /.test(line))
    .map((line) => line.replace(/^\s*\* /, '- '));
  const profiles = [...body.matchAll(/<a[^>]*href="(https?:[^"]+)"[^>]*>[\s\S]*?folder-icon-label">([^<]+)</g)]
    .map(([, href, label]) => `- [${label}](${href})`);
  return { intro: absolutize(intro), projects, profiles };
}

function entry(post: Entry) {
  const desc = post.data.description ? `: ${post.data.description}` : '';
  return `- [${post.data.title}](${mdUrl(post.id)}) ([HTML](${htmlUrl(post.id)}), ${post.data.date})${desc}`;
}

// One document as Markdown, with its details on top. Used for the raw .md
// pages and inside the bundles.
export function postMarkdown(post: Entry) {
  const isPage = post.data.date.startsWith('2000-');
  const meta = [
    `URL: ${htmlUrl(post.id)}`,
    isPage ? '' : `Date: ${post.data.date}`,
    post.data.category ? `Category: ${post.data.category}` : '',
    post.data.description ? `Description: ${post.data.description}` : '',
  ].filter(Boolean);
  return `# ${post.data.title}\n\n${meta.join('\n')}\n\n${absolutize((post.body ?? '').trim())}\n`;
}

function header(intro: string) {
  const built = new Date().toISOString().slice(0, 10);
  return [
    '# Charlie Harrington',
    '',
    `> ${intro.replace(/\n/g, ' ')}`,
    '',
    'This is the personal website and blog of Charlie Harrington, a computer programmer and writer. ' +
      'He writes about computers, music, learning, writing, design and the outdoors.',
    `Last built: ${built}.`,
    '',
  ].join('\n');
}

export async function buildLlmsRecentTxt() {
  const { posts, about } = await load();
  const { intro, projects, profiles } = aboutParts(about);
  return [
    header(intro),
    '## Projects\n\n' + projects.join('\n') + '\n',
    '## Profiles\n\n' + profiles.join('\n') + '\n',
    `## The ${RECENT_COUNT} most recent posts\n`,
    ...posts.slice(0, RECENT_COUNT).map(postMarkdown),
  ].join('\n---\n\n');
}

export async function buildLlmsFullTxt() {
  const { posts, about } = await load();
  const { intro } = aboutParts(about);
  return [header(intro), ...(about ? [postMarkdown(about)] : []), ...posts.map(postMarkdown)].join('\n---\n\n');
}

export async function buildLlmsTxt() {
  const { posts, about } = await load();
  const { intro, projects, profiles } = aboutParts(about);
  const [recent, full] = await Promise.all([buildLlmsRecentTxt(), buildLlmsFullTxt()]);

  const byCategory = new Map<string, Entry[]>();
  for (const post of posts) {
    const key = post.data.category || 'other';
    if (!byCategory.has(key)) byCategory.set(key, []);
    byCategory.get(key)!.push(post);
  }
  const order = [
    ...Object.keys(CATEGORY_TITLES).filter((c) => byCategory.has(c)),
    ...[...byCategory.keys()].filter((c) => !(c in CATEGORY_TITLES)).sort(),
  ];
  const sections = order.map((cat) => {
    const heading = CATEGORY_TITLES[cat] ?? cat.charAt(0).toUpperCase() + cat.slice(1);
    return `## Writing: ${heading}\n\n${byCategory.get(cat)!.map(entry).join('\n')}\n`;
  });

  const body = [
    '## Key Pages\n',
    [
      `- [About](${mdUrl('about')}) ([HTML](${htmlUrl('about')})): Background, projects and profiles`,
      `- [Library](${htmlUrl('library')}): Charlie's bookshelf, searchable with SQL in the browser (DuckDB-WASM)`,
      `- [Extras](${htmlUrl('extras')}): Odds and ends, including Wake-Up Call, a playable clay version of his band Money Back Guarantee*`,
      `- [RSS feed](${SITE}/rss.xml): All ${posts.length} posts, newest first`,
    ].join('\n') + '\n',
    '## Projects\n\n' + projects.join('\n') + '\n',
    ...sections,
    '## Profiles\n\n' + profiles.join('\n') + '\n',
  ].join('\n');

  const bundles = [
    '## Context Bundles (pick by token budget)\n',
    [
      `- [Directory (llms.txt)](${SITE}/llms.txt) (${tokens(body)}): This index`,
      `- [Recent context (llms-recent.txt)](${SITE}/llms-recent.txt) (${tokens(recent)}): Bio, projects, profiles and the ${RECENT_COUNT} most recent posts in full`,
      `- [Full site archive (llms-full.txt)](${SITE}/llms-full.txt) (${tokens(full)}): The About page and all ${posts.length} posts in full`,
      `- Any post as raw Markdown: add .md to its URL, e.g. ${mdUrl(posts[0].id)}`,
    ].join('\n') + '\n',
  ].join('\n');

  return [header(intro), bundles, body].join('\n');
}
