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
 * 2) Image sizes (runs automatically before every build):
 *      npm run import-media
 *    Makes 400/800/1600w .webp copies in public/img/ for any image in
 *    public/media/ that doesn't have them yet, and lists every file's size in
 *    src/data/media.json. See makeSizes() below.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MEDIA = path.join(ROOT, 'public/media');
const IMGDIR = path.join(ROOT, 'public/img');
const SIZES = [400, 800, 1600];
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

const exec = promisify(execFile);
const hasFfmpeg = await exec('ffmpeg', ['-version']).then(() => true, () => false);

/**
 * For every image in public/media: 400/800/1600w WebP copies in public/img/
 * (x.jpg -> img/x.jpg-800.webp), only making ones that are missing. Writes
 * src/data/media.json with each file's size, which the pages use for width,
 * height and srcset. Videos get a poster frame and their duration when
 * ffmpeg is installed (Cloudflare's build machine doesn't have it, so commit
 * the posters).
 */
async function makeSizes() {
  const files = (await walk(MEDIA)).filter((f) => !path.basename(f).startsWith('.'));
  const data = {};
  let made = 0;
  await pool(files, 6, async (f) => {
    const rel = path.relative(MEDIA, f);
    const key = '/media/' + rel;
    if (IMG.test(f)) {
      const meta = await sharp(f, { failOn: 'none' }).metadata();
      const w = meta.width, h = meta.pageHeight ?? meta.height;
      const entry = { w, h };
      if (!/\.gif$/i.test(f)) {
        entry.v = {};
        for (const size of SIZES) {
          const out = path.join(IMGDIR, `${rel}-${size}.webp`);
          entry.v[size] = Math.min(size, w);
          if (await exists(out)) continue;
          await fs.mkdir(path.dirname(out), { recursive: true });
          await sharp(f, { failOn: 'none' }).resize(size, null, { withoutEnlargement: true }).webp({ quality: 74 }).toFile(out);
          made++;
        }
      }
      data[key] = entry;
    } else if (/\.(mp4|mov|m4v)$/i.test(f)) {
      const poster = path.join(IMGDIR, `${rel}-poster.webp`);
      const info = path.join(IMGDIR, `${rel}.json`);
      if (hasFfmpeg && !(await exists(info))) {
        const { stdout } = await exec('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
          'stream=width,height:format=duration', '-of', 'json', f]);
        const j = JSON.parse(stdout);
        await fs.mkdir(path.dirname(poster), { recursive: true });
        const { stdout: frame } = await exec('ffmpeg', ['-v', 'error', '-ss', '1', '-i', f, '-frames:v', '1', '-vf', 'scale=800:-2',
          '-f', 'image2pipe', '-c:v', 'png', '-'], { encoding: 'buffer', maxBuffer: 64 << 20 });
        await sharp(frame).webp({ quality: 74 }).toFile(poster);
        await fs.writeFile(info, JSON.stringify({ w: j.streams[0].width, h: j.streams[0].height, duration: Math.round(Number(j.format.duration)) }));
        made++;
      }
      if (await exists(info)) data[key] = { ...JSON.parse(await fs.readFile(info, 'utf8')), poster: '/img/' + rel + '-poster.webp' };
    }
  });
  const sorted = Object.fromEntries(Object.entries(data).sort(([a], [b]) => a.localeCompare(b)));
  await fs.writeFile(path.join(ROOT, 'src/data/media.json'), JSON.stringify(sorted, null, 0).replace(/},"/g, '},\n"') + '\n');
  console.log(`Image sizes: ${made} new files, ${Object.keys(data).length} media files listed.`);
}

const src = process.argv[2];
if (src) await importUploads(path.resolve(src));
await makeSizes();
