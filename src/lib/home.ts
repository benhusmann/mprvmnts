import { imagesOf, coverOf, templateOf, videosOf, youtubeOf, poemOf, type Post } from './site';

/** How a post shows up as a card in the phone feed. */
export type CardKind = 'full' | 'video' | 'pair' | 'wide' | 'list' | 'music' | 'poem' | 'type';

export function cardKind(p: Post): CardKind {
  const t = templateOf(p);
  const imgs = imagesOf(p);
  if (t === 'list') return 'list';
  if (t === 'short' && poemOf(p)) return 'poem';
  if (!coverOf(p)) return 'type';
  switch (p.data.category) {
    case 'music': return 'music';
    case 'pinball': return videosOf(p).length || youtubeOf(p).length ? 'video' : 'full';
    case 'projects': return imgs.length >= 2 ? 'pair' : 'full';
    case 'the-grocer': return 'wide';
    case 'writing': return 'type';
    default: return 'full';
  }
}

/** Cards dominated by a big image; never two of these in a row. */
export const isBig = (k: CardKind) => k === 'full' || k === 'video' || k === 'pair' || k === 'wide';

/**
 * The phone feed: newest first, but never two posts from the same category
 * back to back, and never two big image cards in a row. Greedy: when the
 * next post breaks a rule, take the nearest later one that doesn't; when
 * nothing fits, fall back to date order.
 */
export function orderFeed(posts: Post[], count = 8): Post[] {
  const pool = [...posts];
  const out: Post[] = [];
  while (out.length < count && pool.length) {
    const prev = out[out.length - 1];
    const ok = (p: Post) => !prev || (p.data.category !== prev.data.category && !(isBig(cardKind(p)) && isBig(cardKind(prev))));
    const i = Math.max(0, pool.findIndex(ok));
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}
