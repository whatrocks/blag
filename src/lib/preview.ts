import type { CollectionEntry } from 'astro:content';
import sharp from 'sharp';

// The pictures link previews show (og:image). A post's own `image` is often a
// phone photo of several megabytes, a GIF or a transparent PNG, which chat apps
// and social sites skip or crop badly, so each gets a JPEG made for the job at
// /previews/<slug>.jpg. Nothing is written into static/; it all happens in the
// build.

export interface Preview {
  src: string;
  width: number;
  height: number;
}

// The fallback, for the homepage, folders and posts with no `image`.
export const SITE_PREVIEW: Preview = { src: '/img/link-preview.png', width: 1200, height: 630 };

// The size preview cards are drawn at.
const CARD = { width: 1200, height: 630 };
// Facebook and others ignore pictures smaller than this on either side.
const SMALLEST = 200;

const rendered = new Map<string, ReturnType<typeof render>>();

// `image` in a post's frontmatter is a path inside static/img/.
export function renderPreview(image: string) {
  if (!rendered.has(image)) rendered.set(image, render(`static/img/${image}`));
  return rendered.get(image)!;
}

async function render(file: string) {
  // Only a GIF's first frame is read; autoOrient turns phone photos upright.
  const picture = sharp(file).autoOrient().flatten({ background: '#fff' });
  const { autoOrient } = await sharp(file).metadata();
  const thin = Math.min(autoOrient.width, autoOrient.height) < SMALLEST;
  return picture
    .resize(thin
      // A logo or banner too thin to qualify sits in the middle of a white card
      ? { ...CARD, fit: 'contain', background: '#fff' }
      : { width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
}

export async function postPreview(entry: CollectionEntry<'posts'>): Promise<Preview> {
  if (!entry.data.image) return SITE_PREVIEW;
  const { info } = await renderPreview(entry.data.image);
  return { src: `/previews/${entry.id}.jpg`, width: info.width, height: info.height };
}
