import { getCollection, type CollectionEntry } from 'astro:content';
import categoryPaths from '../data/category-paths.json';

export type Post = CollectionEntry<'posts'>;

export const SITE = {
  title: 'mprvmnts',
  description: 'thinking and making stuff',
  author: 'Ben Husmann',
  links: [
    { label: 'Bandcamp', href: 'https://brndsil.bandcamp.com' },
  ],
};

// Top menu, in order. Add or remove categories here.
export const NAV = [
  { label: 'art', cat: 'art' },
  { label: 'tiny landscapes', cat: 'landscape' },
  { label: 'the grocer', cat: 'the-grocer' },
  { label: 'poetry', cat: 'poetry' },
  { label: 'music', cat: 'music' },
  { label: 'pinball', cat: 'pinball' },
];

const CAT_PATHS = categoryPaths as Record<string, string>;
const CAT_NAMES: Record<string, string> = { landscape: 'tiny landscapes', 'the-grocer': 'the grocer' };

export const catPath = (c: string) => CAT_PATHS[c] ?? c;
export const catUrl = (c: string) => `/category/${catPath(c)}/`;
export const catName = (c: string) => CAT_NAMES[c] ?? c.replace(/-/g, ' ');
/** The top-level category decides a post's accent color. */
export const catRoot = (c: string) => catPath(c).split('/')[0];

export async function getPosts() {
  // Drafts show up in `npm run dev` but never in the built site.
  const all = await getCollection('posts', ({ data }) => import.meta.env.DEV || !data.draft);
  return all.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** Posts in a category, including its subcategories (like WordPress). */
export const inCategory = (p: Post, cat: string) =>
  p.data.categories.some((c) => c === cat || catPath(c).startsWith(catPath(cat) + '/'));

export const thumb = (src?: string) =>
  src && src.startsWith('/media/') ? src.replace('/media/', '/thumbs/') + '.webp' : src;

export const fmtDate = (d: Date) =>
  d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

export function excerpt(p: Post, len = 180) {
  if (p.data.description) return /[.!?…"')]$/.test(p.data.description) ? p.data.description : p.data.description.replace(/\s\S*$/, '') + '…';
  const text = (p.body ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#*_>`|-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > len ? text.slice(0, len).replace(/\s\S*$/, '') + '…' : text;
}

/** The cover image: `cover` from the header block, or else the first image in the post. */
export const coverOf = (p: Post) =>
  p.data.cover ?? (p.body ?? '').match(/(?:!\[[^\]]*\]\(|<img [^>]*src=")(\/media\/[^)"\s]+)/)?.[1];
