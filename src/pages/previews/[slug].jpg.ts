import { getCollection } from 'astro:content';
import { renderPreview } from '../../lib/preview';

// The picture a link preview shows for each post that names an `image`
export async function getStaticPaths() {
  const posts = await getCollection('posts');
  return posts
    .filter((entry) => entry.data.image)
    .map((entry) => ({ params: { slug: entry.id }, props: { image: entry.data.image! } }));
}

export async function GET({ props }: { props: { image: string } }) {
  const { data } = await renderPreview(props.image);
  return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'image/jpeg' } });
}
