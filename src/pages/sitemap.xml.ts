import { getCollection } from 'astro:content';
import { books } from '../lib/library';
import { SITE } from '../lib/llms';
import { isPost, sortNewestFirst } from '../lib/posts';

// Every page search engines should know about; /robots.txt points here. The
// standalone pages are read from this folder, so a new one is listed by itself.

// Placeholders until there is something on them: remove a slug to list it
const UNFINISHED = ['books', 'walkingman'];

export async function GET() {
  const standalone = Object.keys(import.meta.glob('./**/*.astro'))
    .filter((file) => !file.includes('[') && file !== './404.astro')
    .map((file) => file.replace(/^\./, '').replace(/\.astro$/, '').replace(/\/index$/, '/'));

  const entries = (await getCollection('posts')).filter((entry) => !UNFINISHED.includes(entry.id));
  const urls = [
    ...standalone.map((path) => ({ path })),
    // Pages in the collection carry a placeholder date, so they get none here
    ...entries.filter((entry) => !isPost(entry)).map((entry) => ({ path: `/${entry.id}` })),
    ...sortNewestFirst(entries.filter(isPost)).map((entry) => ({ path: `/${entry.id}`, lastmod: entry.data.date })),
    ...books.filter((book) => book.slug).map((book) => ({ path: `/library/${book.slug}` })),
  ] as { path: string; lastmod?: string }[];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(({ path, lastmod }) => `<url><loc>${SITE}${path}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
