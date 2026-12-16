// Reworks each post's HTML at build time (see astro.config.mjs):
// - every /media image gets width/height, a WebP srcset and lazy loading
//   (the first one in a post loads right away)
// - groups of images become a `pair` (2) or a swipeable `strip` (3+);
//   image-led posts (template "image") have their images taken out of the
//   text, because the page draws them as a gallery
// - YouTube, Spotify and Bandcamp players become click-to-load facades, and
//   local videos get a poster and don't preload
import fs from 'node:fs';

const media = JSON.parse(fs.readFileSync(new URL('../data/media.json', import.meta.url), 'utf8'));

const el = (tagName, properties = {}, children = []) => ({ type: 'element', tagName, properties, children });
const text = (value) => ({ type: 'text', value });
const isEl = (n, tag) => n?.type === 'element' && (!tag || n.tagName === tag);
const blank = (n) => n.type === 'text' && !n.value.trim();
const cls = (n) => [].concat(n.properties?.className ?? []);

function srcset(src) {
  const v = media[src]?.v;
  if (!v) return undefined;
  const seen = new Set();
  return Object.entries(v)
    .filter(([, w]) => !seen.has(w) && seen.add(w))
    .map(([size, w]) => `/img${src.slice(6)}-${size}.webp ${w}w`)
    .join(', ');
}

/** The <img> inside a node that is only an image or a link around one. */
function soleImg(n) {
  if (isEl(n, 'img')) return n;
  if (isEl(n, 'a')) {
    const kids = n.children.filter((c) => !blank(c));
    if (kids.length === 1 && isEl(kids[0], 'img')) return kids[0];
  }
  return null;
}
/** The images of a block made only of images (a paragraph or a gallery). */
function imageBlock(n) {
  if (!isEl(n, 'p') && !(isEl(n, 'div') && cls(n).includes('gallery'))) return null;
  const items = n.children.filter((c) => !blank(c) && !isEl(c, 'br'));
  if (!items.length) return null;
  const imgs = items.map(soleImg);
  return imgs.every(Boolean) ? items : null;
}

const play = () => el('span', { className: ['play'], ariaHidden: 'true' });

function facade(iframe) {
  const src = String(iframe.properties.src ?? '');
  let m;
  if ((m = src.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/))) {
    return el('a', { className: ['facade', 'facade-yt'], href: `https://www.youtube.com/watch?v=${m[1]}`, dataYt: m[1], ariaLabel: 'Play video (loads YouTube)' }, [
      el('img', { src: `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg`, alt: '', loading: 'lazy', width: 480, height: 360 }),
      play(),
    ]);
  }
  if ((m = src.match(/open\.spotify\.com\/embed\/(\w+)\/(\w+)/))) {
    return el('a', { className: ['facade', 'facade-audio'], href: `https://open.spotify.com/${m[1]}/${m[2]}`, dataEmbed: src, dataH: 352 }, [
      play(), el('span', { className: ['facade-label'] }, [text('Play on Spotify')]), el('span', { className: ['meta'] }, [text('loads on tap')]),
    ]);
  }
  if ((m = src.match(/bandcamp\.com\/EmbeddedPlayer\/.*?((?:album|track)=\d+)/))) {
    // Compact player (small art, one row of controls). Colors are added on tap to match light/dark mode.
    const link = iframe.children?.find((c) => c.tagName === 'a')?.properties?.href ?? src;
    const embed = `https://bandcamp.com/EmbeddedPlayer/${m[1]}/size=large/artwork=small/tracklist=false/transparent=true/`;
    return el('a', { className: ['facade', 'facade-audio'], href: String(link), dataEmbed: embed, dataBc: '', dataH: 120 }, [
      play(), el('span', { className: ['facade-label'] }, [text('Play on Bandcamp')]), el('span', { className: ['meta'] }, [text('loads on tap')]),
    ]);
  }
  return null;
}

export default function rehypeMedia({ defaults = {} } = {}) {
  return (tree, file) => {
    const fm = file.data?.astro?.frontmatter ?? {};
    const template = fm.template ?? defaults[fm.category] ?? 'long';
    const imageLed = template === 'image';
    let first = true;

    const fixImg = (img, sizes) => {
      const src = img.properties.src;
      const info = media[src];
      if (!info) return;
      img.properties.width = info.w;
      img.properties.height = info.h;
      const set = srcset(src);
      if (set) { img.properties.srcSet = set; img.properties.sizes = sizes; }
      img.properties.decoding = 'async';
      if (first) { img.properties.loading = 'eager'; img.properties.fetchPriority = 'high'; first = false; }
      else img.properties.loading = 'lazy';
    };

    const walk = (parent) => {
      for (let i = 0; i < parent.children.length; i++) {
        const n = parent.children[i];
        if (n.type !== 'element') continue;

        const block = imageBlock(n);
        if (block) {
          if (imageLed) { parent.children.splice(i--, 1); continue; }
          const imgs = block.map(soleImg);
          const kind = imgs.length === 1 ? 'fig' : imgs.length === 2 ? 'pair' : 'strip';
          const sizes = kind === 'fig' ? '(min-width: 1024px) 75vw, 100vw' : kind === 'pair' ? '(min-width: 1024px) 37vw, 50vw' : '(min-width: 1024px) 25vw, 280px';
          imgs.forEach((img) => fixImg(img, sizes));
          const kids = block.map((item) => el('figure', {}, [item]));
          const wrap = el('div', { className: ['media', kind] }, kids);
          parent.children[i] = kind === 'strip'
            ? el('div', { className: ['strip-wrap'] }, [el('p', { className: ['meta', 'strip-label'] }, [text(`${imgs.length} photos · swipe →`)]), wrap])
            : wrap;
          continue;
        }
        if (isEl(n, 'img') && String(n.properties.src).startsWith('/media/')) {
          if (imageLed) { parent.children.splice(i--, 1); continue; }
          fixImg(n, '(min-width: 1024px) 50vw, 100vw');
          continue;
        }
        if (isEl(n, 'iframe')) {
          const f = facade(n);
          if (f) { parent.children[i] = f; continue; }
        }
        if (isEl(n, 'video')) {
          if (imageLed) { parent.children.splice(i--, 1); continue; } // the gallery shows it after the photos
          const info = media[n.properties.src];
          n.properties.preload = 'none';
          n.properties.playsInline = true;
          if (info) { n.properties.poster = info.poster; n.properties.width = info.w; n.properties.height = info.h; }
          continue;
        }
        walk(n);
        // a link or paragraph left empty after removing its images
        if (imageLed && (isEl(n, 'a') || isEl(n, 'p')) && n.children.every(blank)) parent.children.splice(i--, 1);
      }
    };
    walk(tree);

    // Poems often open with their title in bold; the page already shows it.
    if (template === 'short' && fm.title) {
      const norm = (t) => t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
      const firstP = tree.children.find((n) => isEl(n));
      const kids = firstP?.children?.filter((c) => !blank(c)) ?? [];
      if (isEl(firstP, 'p') && kids.length === 1 && isEl(kids[0], 'strong')
        && norm(kids[0].children.map((c) => c.value ?? '').join('')) === norm(fm.title)) {
        tree.children.splice(tree.children.indexOf(firstP), 1);
      }
    }
  };
}
