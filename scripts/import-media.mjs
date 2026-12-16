#!/usr/bin/env node
/**
 * Two jobs:
 *
 * 1) One-time import from a WordPress uploads folder:
 *      npm run import-media -- /path/to/wp-content/uploads
 *    Copies every file listed in media-manifest.json into public/media/,
 *    resizing big images to 2000px on the long edge. Large photo PNGs (phone
 *    photos saved as PNG) become JPEGs, and posts are updated to match.
 *
 * 2) Thumbnails (runs automatically before every build):
 *      npm run import-media
 *    Makes a small .webp in public/thumbs/ for any image in public/media/
 *    that doesn't have one yet. Used by the home page and category grids.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MEDIA = path.join(ROOT, 'public/media');
const THUMBS = path.join(ROOT, 'public/thumbs');
const POSTS = path.join(ROOT, 'src/content/posts');
const MAX = 2000;
const IMG = /\.(jpe?g|png|webp|gif)$/i;

const exists = (p) => fs.access(p).then(() => true, () => false);

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]); }));
}

async function importUploads(src) {
  const manifest = JSON.parse(await fs.readFile(path.join(ROOT, 'media-manifest.json'), 'utf8'));
  const renames = {};
  let done = 0, missing = [];
  await pool(manifest, 4, async (rel) => {
    const from = path.join(src, rel);
    if (!(await exists(from))) { missing.push(rel); return; }
    let to = path.join(MEDIA, rel);
    await fs.mkdir(path.dirname(to), { recursive: true });
    if (!IMG.test(rel) || /\.gif$/i.test(rel)) {
      await fs.copyFile(from, to);
    } else {
      const img = sharp(from, { failOn: 'none' }).rotate().resize(MAX, MAX, { fit: 'inside', withoutEnlargement: true });
      if (/\.png$/i.test(rel)) {
        const meta = await sharp(from).metadata();
        const buf = await img.clone().png({ compressionLevel: 9, palette: false }).toBuffer();
        if (buf.length > 600_000 && !meta.hasAlpha) {
          const jpgRel = rel.replace(/\.png$/i, '.jpg');
          to = path.join(MEDIA, jpgRel);
          await img.jpeg({ quality: 82, mozjpeg: true }).toFile(to);
          renames['/media/' + rel] = '/media/' + jpgRel;
        } else {
          await fs.writeFile(to, buf);
        }
      } else {
        await img.jpeg({ quality: 82, mozjpeg: true }).toFile(to);
      }
    }
    if (++done % 100 === 0) console.log(`  ${done}/${manifest.length}`);
  });

  if (Object.keys(renames).length) {
    for (const f of await fs.readdir(POSTS)) {
      if (!f.endsWith('.md')) continue;
      const p = path.join(POSTS, f);
      let text = await fs.readFile(p, 'utf8');
      const before = text;
      for (const [a, b] of Object.entries(renames)) text = text.split(a).join(b);
      if (text !== before) await fs.writeFile(p, text);
    }
  }
  console.log(`Imported ${done} files, ${Object.keys(renames).length} PNG photos converted to JPEG.`);
  if (missing.length) console.log(`Not found in ${src} (${missing.length}):\n  ` + missing.join('\n  '));
}

async function walk(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

async function makeThumbs() {
  const files = (await walk(MEDIA)).filter((f) => IMG.test(f));
  let made = 0;
  await pool(files, 4, async (f) => {
    const t = path.join(THUMBS, path.relative(MEDIA, f)) + '.webp';
    if (await exists(t)) return;
    await fs.mkdir(path.dirname(t), { recursive: true });
    await sharp(f, { failOn: 'none', animated: false }).rotate()
      .resize(480, 480, { fit: 'cover', position: 'attention' }).webp({ quality: 72 }).toFile(t);
    made++;
  });
  console.log(`Thumbnails: ${made} new, ${files.length} images total.`);
}

const src = process.argv[2];
if (src) await importUploads(path.resolve(src));
await makeThumbs();
