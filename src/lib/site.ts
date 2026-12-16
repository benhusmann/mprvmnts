import { getCollection, type CollectionEntry } from 'astro:content';
import { CATEGORIES, type Category, type Template } from '../data/categories';
import media from '../data/media.json';

export type Post = CollectionEntry<'posts'>;

export const SITE = {
  title: 'mprvmnts',
  description: 'thinking and making stuff',
  author: 'Ben Husmann',
  elsewhere: [
    { label: 'Bandcamp', href: 'https://brndsil.bandcamp.com' },
  ],
};

export async function getPosts() {
  // Drafts show up in `npm run dev` but never in the built site.
  const all = await getCollection('posts', ({ data }) => import.meta.env.DEV || !data.draft);
  return all.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

// ---------- categories ----------

export const catOf = (p: Post): Category => CATEGORIES.find((c) => c.slug === p.data.category)!;
export const catNum = (c: Category) => String(CATEGORIES.indexOf(c) + 1).padStart(2, '0');
export const catUrl = (c: Category) => c.href ?? `/${c.slug}/`;
export const templateOf = (p: Post): Template => p.data.template ?? catOf(p).template;

// ---------- media ----------

export interface MediaInfo { w: number; h: number; v?: Record<string, number>; poster?: string; duration?: number }
const MEDIA = media as Record<string, MediaInfo>;
export const mediaInfo = (src: string): MediaInfo | undefined => MEDIA[src];

export interface Img { src: string; alt: string; w: number; h: number }

const IMG_RE = /!\[([^\]]*)\]\((\/media\/[^)\s]+\.(?:jpe?g|png|gif|webp))\)|<img\b[^>]*?src="(\/media\/[^"]+\.(?:jpe?g|png|gif|webp))"[^>]*>/gi;

/** Every image in a post's body, in order, with its pixel size. */
export function imagesOf(p: Post): Img[] {
  const out: Img[] = [];
  for (const m of (p.body ?? '').matchAll(IMG_RE)) {
    const src = m[2] ?? m[3];
    const alt = m[1] ?? m[0].match(/alt="([^"]*)"/)?.[1] ?? '';
    const info = MEDIA[src];
    if (info && !out.some((i) => i.src === src)) out.push({ src, alt, w: info.w, h: info.h });
  }
  return out;
}

export function coverOf(p: Post): Img | undefined {
  const c = p.data.cover;
  if (c && MEDIA[c]) return { src: c, alt: '', w: MEDIA[c].w, h: MEDIA[c].h };
  return imagesOf(p)[0];
}

/** WebP srcset for an image in /media ("" for GIFs, which have no sizes). */
export function srcset(src: string) {
  const v = MEDIA[src]?.v;
  if (!v) return '';
  const seen = new Set<number>();
  return Object.entries(v)
    .filter(([, w]) => !seen.has(w) && seen.add(w))
    .map(([size, w]) => `/img${src.slice(6)}-${size}.webp ${w}w`)
    .join(', ');
}
/** One fixed size (400/800/1600) of an image, as WebP. */
export const sized = (src: string, size: 400 | 800 | 1600) =>
  MEDIA[src]?.v ? `/img${src.slice(6)}-${size}.webp` : src;

export const videosOf = (p: Post) => [...(p.body ?? '').matchAll(/<video\b[^>]*src="(\/media\/[^"]+)"/g)].map((m) => m[1]);
export const youtubeOf = (p: Post) => [...(p.body ?? '').matchAll(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/g)].map((m) => m[1]);
export const hasPlayer = (p: Post) => /open\.spotify\.com\/embed|bandcamp\.com\/EmbeddedPlayer|<audio/.test(p.body ?? '');

// ---------- text ----------

const plain = (md: string) =>
  md
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#*_>`|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const wordCount = (p: Post) => plain(p.body ?? '').split(' ').filter(Boolean).length;
export const readTime = (p: Post) => Math.max(1, Math.round(wordCount(p) / 230));

export function excerpt(p: Post, len = 180) {
  const e = p.data.excerpt;
  if (e) return e.length > len ? e.slice(0, len).replace(/\s\S*$/, '') + '…' : e;
  const text = plain(p.body ?? '');
  return text.length > len ? text.slice(0, len).replace(/\s\S*$/, '') + '…' : text;
}

/** The poem itself, for a short post shown in full on home (null if too long). */
export function poemOf(p: Post, maxLines = 8): string | null {
  const body = (p.body ?? '').replace(/^\*\*[^*]+\*\*\s*$/m, '').trim(); // drop a bold title line
  if (/!\[|<(img|iframe|video|div)/.test(body)) return null;
  const lines = body.split('\n').filter((l) => l.trim());
  if (lines.length > maxLines || body.length > 420) return null;
  return body.replace(/[*_]/g, '').replace(/\n{3,}/g, '\n\n');
}

// ---------- dates ----------

const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
export const fmtDate = (d: Date) => fmt(d, { day: 'numeric', month: 'short', year: 'numeric' }); // 20 Jul 2026
export const fmtLong = (d: Date) => fmt(d, { day: 'numeric', month: 'long', year: 'numeric' }); // 20 July 2026
export const fmtMonth = (d: Date) => fmt(d, { month: 'short', year: 'numeric' }); // Jul 2026
export const fmtMon = (d: Date) => fmt(d, { month: 'short' }); // Jul
export const year = (d: Date) => d.getUTCFullYear();
