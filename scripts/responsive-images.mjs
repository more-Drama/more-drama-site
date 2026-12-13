import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';
import sharp from 'sharp';

// Resize only images referenced by the final pages. Leave public/, the original
// src, dimensions, crop and CSS untouched. Never enlarge a small source file.
async function imageSet(root, src) {
  const file = join(root, src);
  const { width, format } = await sharp(file).metadata();
  const candidates = [];
  for (const size of [480, 800, 1200]) {
    if (size >= width) continue;
    const variant = `/media/sizes/${parse(src).name}-${size}.webp`;
    await sharp(file).resize({ width: size, withoutEnlargement: true })
      .webp({ quality: 87 }).toFile(join(root, variant));
    candidates.push(`${variant} ${size}w`);
  }
  if (format === 'png') {
    const variant = `/media/sizes/${parse(src).name}-${width}.webp`;
    await sharp(file).webp({ quality: 90 }).toFile(join(root, variant));
    candidates.push(`${variant} ${width}w`);
  } else {
    candidates.push(`${src} ${width}w`);
  }
  return candidates.length > 1 ? candidates.join(', ') : '';
}

export async function responsiveImages({ dir }) {
  const root = fileURLToPath(dir);
  const sets = new Map();
  await mkdir(join(root, 'media/sizes'), { recursive: true });
  const files = await readdir(root, { recursive: true });
  for (const name of files.filter(file => file.endsWith('.html'))) {
    const file = join(root, name);
    let html = await readFile(file, 'utf8');
    const $ = load(html, { sourceCodeLocationInfo: true });
    // Work backwards to keep source offsets valid and avoid reserializing
    // scripts, forms, inline styles or any other part of the document.
    for (const element of $('img[src^="/media/"]:not([srcset])').get().reverse()) {
      const img = $(element);
      const src = img.attr('src');
      if (!/^\/media\/[a-zA-Z0-9._-]+\.(webp|png)$/.test(src) || src.includes('more-drama-logo')) continue;
      if (!sets.has(src)) sets.set(src, await imageSet(root, src));
      const srcset = sets.get(src);
      if (!srcset) continue;
      // An automatic intrinsic placeholder changes the height of Polaroid frames.
      const sizes = img.attr('loading') === 'lazy' ? '(max-width: 700px) 100vw, 840px'
        : img.closest('.hero,.heroAgenda,.coverJ,.phero').length ? '100vw'
        : `(max-width: 700px) 100vw, ${img.attr('width')}px`;
      const index = element.sourceCodeLocation.startTag.startOffset + '<img'.length;
      html = html.slice(0, index) + ` srcset="${srcset}" sizes="${sizes}"` + html.slice(index);
    }
    await writeFile(file, html);
  }
}
