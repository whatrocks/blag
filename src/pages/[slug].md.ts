import { getCollection, type CollectionEntry } from 'astro:content';
import { postMarkdown } from '../lib/llms';

// Every post and page as raw Markdown at /<slug>.md, for language models and
// anyone else who wants the source; linked from /llms.txt.
export async function getStaticPaths() {
  const posts = await getCollection('posts');
  return posts.map((entry) => ({ params: { slug: entry.id }, props: { entry } }));
}

export function GET({ props }: { props: { entry: CollectionEntry<'posts'> } }) {
  return new Response(postMarkdown(props.entry), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}
