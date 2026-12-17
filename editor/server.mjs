#!/usr/bin/env node
/**
 * The post editor: a small app for writing, editing, hiding and deleting posts.
 *
 *   npm run editor
 *
 * Opens http://localhost:4322 and starts the site preview (astro dev on 4321)
 * if it isn't running already. Everything stays on this computer: the server
 * only listens on localhost, and nothing goes online until you press Publish,
 * which commits the post and media changes and pushes them to GitHub.
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import sharp from 'sharp';
import YAML from 'yaml';

const exec = promisify(execFile);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const POSTS = path.join(ROOT, 'src/content/posts');
const MEDIA = path.join(ROOT, 'public/media');
const TRASH = path.join(ROOT, '.trash');
const PORT = Number(process.env.EDITOR_PORT || 4322);
const PREVIEW_PORT = 4321;
const PREVIEW = `http://localhost:${PREVIEW_PORT}`;

// Read the categories and templates straight from the site's own list, so
// the editor never falls out of step with it.
const catSrc = await fs.readFile(path.join(ROOT, 'src/data/categories.ts'), 'utf8');
const CATEGORIES = [...catSrc.matchAll(/\{\s*slug: '([^']+)', name: '([^']+)'(?:, short: '[^']*')?, template: '([^']+)'/g)]
  .map(([, slug, name, template]) => ({ slug, name, template }));
const TEMPLATES = JSON.parse(catSrc.match(/TEMPLATES = (\[[^\]]*\])/)[1].replace(/'/g, '"'));

// Header fields the form edits, in the order they're written. Everything
// else in the header (lists, mixes, old comments) is shown as raw YAML.
const FORM = ['title', 'date', 'category', 'template', 'tags', 'cover', 'excerpt', 'bandcamp', 'draft'];
const QUOTED = new Set(['title', 'category', 'template', 'cover', 'excerpt', 'bandcamp']);
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const PUBLISH_PATHS = ['src/content/posts', 'public/media', 'public/img', 'src/data/media.json'];

const exists = (p) => fs.access(p).then(() => true, () => false);
const pad = (n) => String(n).padStart(2, '0');
const localStamp = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
const slugify = (s) =>
  s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\s-]/g, '').trim()
    .replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'untitled';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// ---------- reading and writing post files ----------

function split(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!m) return { fm: '', body: text };
  return { fm: m[1] + '\n', body: text.slice(m[0].length) };
}

const parseDoc = (fm) => YAML.parseDocument(fm, { schema: 'core', keepSourceTokens: false });
const docString = (doc) => (doc.contents?.items?.length ? doc.toString({ lineWidth: 0, flowCollectionPadding: false, doubleQuotedMinMultiLineLength: Infinity }) : '');

async function readPost(slug) {
  if (!SLUG.test(slug)) throw new HttpError(400, 'Bad post address.');
  const file = path.join(POSTS, `${slug}.md`);
  const text = await fs.readFile(file, 'utf8').catch(() => { throw new HttpError(404, 'No such post.'); });
  const { fm, body } = split(text);
  const doc = parseDoc(fm);
  if (doc.errors.length) throw new HttpError(500, `The header of ${slug}.md has a mistake: ${doc.errors[0].message}`);
  return { file, doc, body };
}

function otherYaml(doc) {
  const other = new YAML.Document({}, { schema: 'core' });
  other.contents.items = (doc.contents?.items ?? []).filter((p) => !FORM.includes(String(p.key)));
  return docString(other);
}

function summary(slug, data) {
  return {
    slug,
    title: String(data.title ?? slug),
    date: String(data.date ?? ''),
    category: String(data.category ?? ''),
    draft: data.draft === true,
    cover: data.cover ? String(data.cover) : '',
    template: data.template ? String(data.template) : '',
  };
}

function setField(doc, key, value) {
  const empty = value === undefined || value === null || value === '' || value === false;
  if (empty || (key === 'tags' && !value.length)) { doc.delete(key); return; }
  let node;
  if (key === 'tags') {
    node = doc.createNode((value || []).map(String));
    node.flow = true;
    for (const it of node.items) it.type = 'QUOTE_DOUBLE';
  } else {
    node = doc.createNode(value);
    if (QUOTED.has(key)) node.type = 'QUOTE_DOUBLE';
  }
  if (doc.has(key)) { doc.set(key, node); return; }
  // New key: put it where it belongs among the form fields, not at the end.
  const items = doc.contents.items;
  const pair = doc.createPair(key, node);
  const later = FORM.slice(FORM.indexOf(key) + 1);
  const at = items.findIndex((p) => later.includes(String(p.key)));
  if (at === -1) {
    // Before the first non-form key, so `draft` etc. stay near the top.
    const firstOther = items.findIndex((p) => !FORM.includes(String(p.key)));
    items.splice(firstOther === -1 ? items.length : firstOther, 0, pair);
  } else items.splice(at, 0, pair);
}

function cleanFields(f) {
  const title = String(f.title ?? '').trim();
  if (!title) throw new HttpError(400, 'The post needs a title.');
  if (!CATEGORIES.some((c) => c.slug === f.category)) throw new HttpError(400, 'Pick a category.');
  if (f.template && !TEMPLATES.includes(f.template)) throw new HttpError(400, 'Unknown template.');
  const date = String(f.date ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/.test(date)) throw new HttpError(400, 'The date should look like 2026-12-20T14:00.');
  const bandcamp = String(f.bandcamp ?? '').trim();
  if (bandcamp && !/^https?:\/\/\S+$/.test(bandcamp)) throw new HttpError(400, 'The Bandcamp link should start with https://');
  return {
    title,
    date: date.length === 16 ? date + ':00' : date,
    category: f.category,
    template: f.template || '',
    tags: [...new Set((f.tags || []).map((t) => String(t).trim()).filter(Boolean))],
    cover: String(f.cover ?? '').trim(),
    excerpt: String(f.excerpt ?? '').trim().replace(/\s+/g, ' '),
    bandcamp,
    draft: f.draft === true,
  };
}

async function writeFile(file, doc, body) {
  const fm = docString(doc);
  const out = `---\n${fm}---\n${body.startsWith('\n') ? body : '\n' + body}`;
  const tmp = file + '.tmp';
  await fs.writeFile(tmp, out.endsWith('\n') ? out : out + '\n');
  await fs.rename(tmp, file);
}

async function listPosts() {
  const files = (await fs.readdir(POSTS)).filter((f) => f.endsWith('.md'));
  const out = [];
  await Promise.all(files.map(async (f) => {
    const { fm } = split(await fs.readFile(path.join(POSTS, f), 'utf8'));
    let data = {};
    try { data = YAML.parse(fm, { schema: 'core' }) || {}; } catch { data = { title: f + ' (header has a mistake)' }; }
    out.push(summary(f.slice(0, -3), data));
  }));
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

async function freeSlug(base) {
  let slug = base, n = 2;
  while (await exists(path.join(POSTS, `${slug}.md`))) slug = `${base}-${n++}`;
  return slug;
}

// ---------- media ----------

const IMAGE = /\.(jpe?g|png|webp|heic|heif|tiff?|avif)$/i;
const VIDEO = /\.(mp4|mov|m4v)$/i;
const MAX_VIDEO = 25 * 1024 * 1024; // Cloudflare's per-file limit

async function hasFfmpeg() {
  return exec('ffmpeg', ['-version']).then(() => true, () => false);
}

async function freeName(dir, name) {
  const ext = path.extname(name), stem = path.basename(name, ext);
  let out = name, n = 1;
  while (await exists(path.join(dir, out))) out = `${stem}-${n++}${ext}`;
  return out;
}

/**
 * Saves an upload into this month's media folder. Photos are turned upright,
 * shrunk to 2000px and saved without their hidden details (GPS location,
 * camera, dates). Videos lose those details too, via ffmpeg.
 */
async function saveUpload(name, buf) {
  const now = new Date();
  const rel = `${now.getFullYear()}/${pad(now.getMonth() + 1)}`;
  const dir = path.join(MEDIA, rel);
  await fs.mkdir(dir, { recursive: true });
  const base = path.basename(name).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w.-]+/g, '-').replace(/^[-.]+/, '') || 'file';
  const ext = path.extname(base).toLowerCase();
  const stem = path.basename(base, path.extname(base));
  let note = '';

  if (IMAGE.test(base)) {
    let img;
    try {
      img = sharp(buf, { failOn: 'none' }).rotate().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true });
      var meta = await sharp(buf, { failOn: 'none' }).metadata();
    } catch {
      throw new HttpError(400, `${name} isn't an image this app can read. Export it as a JPEG and try again.`);
    }
    let out, outExt;
    if (meta.hasAlpha && /\.(png|webp)$/.test(ext)) {
      out = await img.png({ compressionLevel: 9 }).toBuffer(); outExt = '.png';
    } else if (ext === '.png') {
      const png = await img.clone().png({ compressionLevel: 9 }).toBuffer();
      if (png.length > 600_000) { out = await img.jpeg({ quality: 82, mozjpeg: true }).toBuffer(); outExt = '.jpg'; }
      else { out = png; outExt = '.png'; }
    } else {
      out = await img.jpeg({ quality: 82, mozjpeg: true }).toBuffer().catch(() => {
        throw new HttpError(400, `${name} couldn't be converted. Export it as a JPEG and try again.`);
      });
      outExt = '.jpg';
    }
    const file = await freeName(dir, stem + outExt);
    await fs.writeFile(path.join(dir, file), out);
    return { url: `/media/${rel}/${file}`, kind: 'image', note };
  }

  if (VIDEO.test(base)) {
    if (!(await hasFfmpeg())) {
      if (ext !== '.mp4') throw new HttpError(400, 'Convert this video to MP4 first (see the README), or install ffmpeg.');
      if (buf.length > MAX_VIDEO) throw new HttpError(400, 'This video is over 25 MB, which is too big for the site.');
      const file = await freeName(dir, stem + '.mp4');
      await fs.writeFile(path.join(dir, file), buf);
      return { url: `/media/${rel}/${file}`, kind: 'video', note: 'Saved as is. Install ffmpeg to strip location data from videos.' };
    }
    const tmpIn = path.join(os.tmpdir(), `mprv-${Date.now()}${ext}`);
    const file = await freeName(dir, stem + '.mp4');
    const target = path.join(dir, file);
    await fs.writeFile(tmpIn, buf);
    try {
      const copyOnly = ext === '.mp4' && buf.length <= MAX_VIDEO;
      const codec = copyOnly
        ? ['-c', 'copy']
        : ['-c:v', 'libx264', '-crf', '24', '-maxrate', '1.6M', '-bufsize', '3.2M', '-r', '30', '-c:a', 'aac', '-b:a', '128k'];
      await exec('ffmpeg', ['-v', 'error', '-y', '-i', tmpIn, ...codec, '-map_metadata', '-1', '-movflags', '+faststart', target],
        { maxBuffer: 16 << 20 });
      if (!copyOnly) note = 'Converted to MP4.';
    } catch (e) {
      await fs.rm(target, { force: true });
      throw new HttpError(400, `ffmpeg couldn't convert ${name}: ${String(e.stderr || e.message).trim().slice(0, 300)}`);
    } finally {
      await fs.rm(tmpIn, { force: true });
    }
    const size = (await fs.stat(target)).size;
    if (size > MAX_VIDEO) {
      await fs.rm(target, { force: true });
      throw new HttpError(400, `Even converted, this video is ${(size / 1048576).toFixed(0)} MB. The site's limit is 25 MB: trim it shorter.`);
    }
    return { url: `/media/${rel}/${file}`, kind: 'video', note };
  }

  if (/\.(gif|mp3|m4a|wav|pdf)$/i.test(base)) {
    const file = await freeName(dir, base);
    await fs.writeFile(path.join(dir, file), buf);
    return { url: `/media/${rel}/${file}`, kind: ext === '.gif' ? 'image' : 'file', note };
  }
  throw new HttpError(400, `${name}: this kind of file can't go in a post.`);
}

// ---------- git ----------

const git = (...args) => exec('git', args, { cwd: ROOT, maxBuffer: 32 << 20 });

async function gitStatus() {
  const { stdout: branch } = await git('rev-parse', '--abbrev-ref', 'HEAD');
  const { stdout } = await git('status', '--porcelain', '-uall', '--', ...PUBLISH_PATHS);
  const changes = stdout.split('\n').filter(Boolean).map((l) => {
    const code = l.slice(0, 2).trim();
    const file = l.slice(3).replace(/^"|"$/g, '');
    return { code: code === '??' ? 'A' : code[0], file };
  });
  const posts = changes.filter((c) => c.file.startsWith('src/content/posts/')).map((c) => ({
    slug: path.basename(c.file.split(' -> ').pop(), '.md'),
    change: c.code === 'A' ? 'new' : c.code === 'D' ? 'deleted' : 'edited',
  }));
  const media = changes.filter((c) => c.file.startsWith('public/media/')).length;
  return { branch: branch.trim(), posts, media, total: changes.length };
}

let publishing = false;
let sizing = Promise.resolve();
async function publish(message) {
  if (publishing) throw new HttpError(409, 'Already publishing.');
  publishing = true;
  const log = [];
  try {
    const before = await gitStatus();
    if (!before.total) throw new HttpError(400, 'Nothing has changed since the last publish.');
    // Make image sizes and video posters now: Cloudflare can't make posters.
    const im = await exec(process.execPath, ['scripts/import-media.mjs'], { cwd: ROOT, maxBuffer: 32 << 20 });
    log.push(im.stdout.trim());
    await git('add', '-A', '--', ...PUBLISH_PATHS);
    const msg = String(message || '').trim() || defaultMessage(before);
    await git('commit', '-m', msg, '--', ...PUBLISH_PATHS);
    log.push(`Committed: ${msg}`);
    const { branch } = before;
    const push = await git('push', 'origin', 'HEAD').catch((e) => { throw new HttpError(500, `Saved, but pushing to GitHub failed:\n${e.stderr || e.message}`); });
    log.push((push.stderr || push.stdout).trim());
    if (branch !== 'main') {
      const p2 = await git('push', 'origin', 'HEAD:main').catch((e) => {
        throw new HttpError(500, `Pushed to ${branch}, but main has changes this branch doesn't. Nothing went live.\n${e.stderr || e.message}`);
      });
      log.push((p2.stderr || p2.stdout).trim());
    }
    return { ok: true, log: log.filter(Boolean).join('\n') };
  } finally {
    publishing = false;
  }
}

function defaultMessage(s) {
  const parts = [];
  const by = (k) => s.posts.filter((p) => p.change === k).map((p) => p.slug);
  if (by('new').length) parts.push(`New: ${by('new').join(', ')}`);
  if (by('edited').length) parts.push(`Edited: ${by('edited').join(', ')}`);
  if (by('deleted').length) parts.push(`Deleted: ${by('deleted').join(', ')}`);
  if (!parts.length) parts.push(`Media updates (${s.media} files)`);
  return parts.join('. ');
}

// ---------- routes ----------

async function body(req, limit = 1 << 20) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, 'That file is too big (the limit is 500 MB).');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
const json = async (req) => JSON.parse((await body(req)).toString('utf8') || '{}');

const routes = [
  ['GET', /^\/api\/config$/, async () => ({ categories: CATEGORIES, templates: TEMPLATES, preview: PREVIEW })],
  ['GET', /^\/api\/posts$/, () => listPosts()],

  ['POST', /^\/api\/posts$/, async (req) => {
    const { title, category } = await json(req);
    const f = cleanFields({ title, category, date: localStamp(), draft: true, tags: [] });
    const slug = await freeSlug(slugify(f.title));
    const doc = parseDoc('{}\n');
    doc.contents = doc.createNode({});
    for (const k of FORM) setField(doc, k, f[k]);
    await writeFile(path.join(POSTS, `${slug}.md`), doc, '\n');
    return { slug };
  }],

  ['GET', /^\/api\/posts\/([^/]+)$/, async (req, [slug]) => {
    const { doc, body: text } = await readPost(slug);
    const data = doc.toJS() || {};
    return {
      slug,
      fields: {
        title: data.title ?? '', date: String(data.date ?? ''), category: data.category ?? '',
        template: data.template ?? '', tags: data.tags ?? [], cover: data.cover ?? '', excerpt: data.excerpt ?? '',
        bandcamp: data.bandcamp ?? '', draft: data.draft === true,
      },
      other: otherYaml(doc),
      body: text.replace(/^\n/, ''),
    };
  }],

  ['PUT', /^\/api\/posts\/([^/]+)$/, async (req, [slug]) => {
    const input = await json(req);
    const { file, doc } = await readPost(slug);
    const f = cleanFields(input.fields || {});
    if (typeof input.other === 'string' && input.other !== otherYaml(doc)) {
      const other = parseDoc(input.other || '{}');
      if (other.errors.length) throw new HttpError(400, `"Other header fields" has a mistake: ${other.errors[0].message}`);
      if (other.contents && !YAML.isMap(other.contents)) throw new HttpError(400, '"Other header fields" must be a list of name: value lines.');
      const extra = (other.contents?.items ?? []).filter((p) => !FORM.includes(String(p.key)));
      doc.contents.items = doc.contents.items.filter((p) => FORM.includes(String(p.key))).concat(extra);
    }
    for (const k of FORM) setField(doc, k, f[k]);
    let target = file, newSlug = slug;
    const wanted = input.slug && input.slug !== slug ? slugify(String(input.slug)) : null;
    if (wanted && wanted !== slug) {
      if (!f.draft) throw new HttpError(400, "A published post's address can't change (old links would break). Hide it first.");
      if (await exists(path.join(POSTS, `${wanted}.md`))) throw new HttpError(400, `There's already a post at /${wanted}/.`);
      newSlug = wanted; target = path.join(POSTS, `${wanted}.md`);
    }
    await writeFile(target, doc, String(input.body ?? ''));
    if (target !== file) await fs.rm(file);
    return { slug: newSlug };
  }],

  ['POST', /^\/api\/posts\/([^/]+)\/trash$/, async (req, [slug]) => {
    const { file, doc } = await readPost(slug);
    await fs.mkdir(TRASH, { recursive: true });
    const name = `${slug}__${Date.now()}.md`;
    await fs.rename(file, path.join(TRASH, name));
    return { trashed: name, title: String(doc.get('title') ?? slug) };
  }],

  ['GET', /^\/api\/trash$/, async () => {
    const files = (await fs.readdir(TRASH).catch(() => [])).filter((f) => /__\d+\.md$/.test(f));
    const out = [];
    for (const f of files) {
      const { fm } = split(await fs.readFile(path.join(TRASH, f), 'utf8'));
      let data = {};
      try { data = YAML.parse(fm, { schema: 'core' }) || {}; } catch {}
      const [, slug, ts] = f.match(/^(.*)__(\d+)\.md$/);
      out.push({ name: f, slug, title: String(data.title ?? slug), deleted: Number(ts) });
    }
    return out.sort((a, b) => b.deleted - a.deleted);
  }],

  ['POST', /^\/api\/trash\/([^/]+)\/restore$/, async (req, [name]) => {
    const m = name.match(/^([a-z0-9][a-z0-9-]*)__\d+\.md$/);
    if (!m) throw new HttpError(400, 'Bad name.');
    const slug = await freeSlug(m[1]);
    await fs.rename(path.join(TRASH, name), path.join(POSTS, `${slug}.md`));
    return { slug };
  }],

  ['POST', /^\/api\/upload$/, async (req) => {
    const name = decodeURIComponent(String(req.headers['x-filename'] || 'file'));
    const result = await saveUpload(name, await body(req, 500 << 20));
    // The site only shows images it has measured (src/data/media.json), so
    // measure the new file now, so it appears in the preview straight away.
    sizing = sizing.then(() => exec(process.execPath, ['scripts/import-media.mjs'], { cwd: ROOT, maxBuffer: 32 << 20 }))
      .catch((e) => console.error('Image sizes failed:', e.stderr || e.message));
    await sizing;
    return result;
  }],

  ['GET', /^\/api\/status$/, () => gitStatus()],
  ['POST', /^\/api\/publish$/, async (req) => publish((await json(req)).message)],
];

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp',
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.pdf': 'application/pdf',
};

async function serveFile(res, file) {
  const st = await fs.stat(file).catch(() => null);
  if (!st?.isFile()) { res.writeHead(404).end('Not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': st.size });
  createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  // Only answer this computer's own browser: no other website can reach in.
  const host = String(req.headers.host || '');
  if (host !== `localhost:${PORT}` && host !== `127.0.0.1:${PORT}`) { res.writeHead(403).end(); return; }
  const url = new URL(req.url, `http://${host}`);
  const p = decodeURIComponent(url.pathname);

  if (p.startsWith('/api/')) {
    if (req.method !== 'GET' && req.headers['x-editor'] !== '1') { res.writeHead(403).end(); return; }
    const route = routes.find(([m, re]) => m === req.method && re.test(p));
    try {
      if (!route) throw new HttpError(404, 'Not found');
      const result = await route[2](req, p.match(route[1]).slice(1));
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(result));
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: e.message }));
    }
    return;
  }
  if (p.startsWith('/media/')) {
    const file = path.join(MEDIA, p.slice('/media/'.length));
    if (!file.startsWith(MEDIA + path.sep)) { res.writeHead(403).end(); return; }
    return serveFile(res, file);
  }
  if (p === '/' || p === '/index.html') return serveFile(res, path.join(ROOT, 'editor/index.html'));
  if (p === '/favicon.svg') return serveFile(res, path.join(ROOT, 'public/favicon.svg'));
  const font = p.match(/^\/fonts\/(inter-tight-latin-\d00-normal\.woff2)$/);
  if (font) return serveFile(res, path.join(ROOT, 'node_modules/@fontsource/inter-tight/files', font[1]));
  res.writeHead(404).end('Not found');
});

// ---------- start ----------

async function previewRunning() {
  try { await fetch(PREVIEW, { signal: AbortSignal.timeout(1500) }); return true; } catch { return false; }
}

let astro;
if (!(await previewRunning())) {
  astro = spawn(path.join(ROOT, 'node_modules/.bin/astro'), ['dev', '--port', String(PREVIEW_PORT)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  astro.stderr.on('data', (d) => process.stderr.write(`[preview] ${d}`));
  astro.on('exit', (code) => { if (code) console.error(`[preview] stopped (code ${code}). Posts can still be edited.`); });
}
const stop = () => { astro?.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}`;
  console.log(`Post editor: ${url}\nSite preview: ${PREVIEW}${astro ? ' (starting…)' : ''}\nPress Ctrl+C to stop.`);
  if (process.platform === 'darwin' && !process.argv.includes('--no-open')) spawn('open', [url], { stdio: 'ignore' });
});
