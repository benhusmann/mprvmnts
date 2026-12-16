# mprvmnts

The static version of mprvmnts.com. Every post is a Markdown file in `src/content/posts/`, every image is under `public/media/`, and [Astro](https://astro.build) turns them into plain HTML.

## Writing a post

```sh
npm run new "Rebuilding the Taxi backbox" pinball
```

That creates `src/content/posts/rebuilding-the-taxi-backbox.md` and a `public/media/YYYY/MM/` folder for this month. Then:

1. Drop your photos into that folder. Full-size phone photos are fine, but resizing to about 2000px first keeps the repo small.
2. Write the post. Images go in like this: `![the new backbox glass](/media/2026/12/IMG_1234.jpg)`
3. Remove `draft: true` when it's ready.
4. Commit and push. The site rebuilds on its own.

To see it before publishing, run `npm run dev` and open http://localhost:4321. Drafts appear there but never on the live site.

### The header block (frontmatter)

```yaml
---
title: "Rebuilding the Taxi backbox"
date: 2026-12-20T14:00:00
categories: ["pinball"]        # art, landscape, the-grocer, obverstraction, poetry, music, pinball, cooking
tags: ["taxi", "backbox"]
cover: /media/2026/12/IMG_1234.jpg   # optional
description: "Optional one-line summary for the home page and link previews."
draft: true
---
```

The `cover` image is the thumbnail on the home page and category grids. Leave it out and the post's first image is used.

### Things you can paste into a post

Markdown covers most of it. These are the extras the old posts use.

A grid of photos (`--cols` sets the number of columns):

```html
<div class="gallery" style="--cols:3">
  <a href="/media/2026/12/a.jpg"><img src="/media/2026/12/a.jpg" alt=""></a>
  <a href="/media/2026/12/b.jpg"><img src="/media/2026/12/b.jpg" alt=""></a>
  <a href="/media/2026/12/c.jpg"><img src="/media/2026/12/c.jpg" alt=""></a>
</div>
```

A YouTube video (replace VIDEO_ID):

```html
<div class="embed embed-video"><iframe src="https://www.youtube-nocookie.com/embed/VIDEO_ID" title="YouTube video" allowfullscreen></iframe></div>
```

A Bandcamp player: copy the embed code from Bandcamp's Share/Embed menu and wrap it in `<div class="embed embed-audio">…</div>`.

A caption: put a line in *italics* right under an image.

## First-time setup

You need Node.js 20 or newer.

```sh
npm install
npm run import-media -- /path/to/your/wp-content/uploads   # only if public/media is empty
npm run dev
```

`import-media` copies just the files the posts use, shrinks anything over 2000px, and turns photo-sized PNGs into JPEGs (and updates the posts to match). Run with no folder, it only makes any missing thumbnails in `public/thumbs/`, and it does that on its own before every build.

## Hosting (Cloudflare Pages)

1. Push this folder to a GitHub repo.
2. In Cloudflare: Workers & Pages → Create → Pages → connect the repo.
3. Build command `npm run build`, output directory `dist`.
4. Once the `*.pages.dev` address looks right, add `mprvmnts.com` under Custom domains, then cancel the WordPress hosting.

Netlify works the same way. `public/_redirects` keeps the old `/feed/` and `/wp-content/uploads/...` links working on either host.

## What's where

| Path | What it is |
| --- | --- |
| `src/content/posts/` | All posts, one Markdown file each |
| `public/media/` | Images, video and audio, in WordPress's year/month folders |
| `public/thumbs/` | Generated thumbnails (don't edit) |
| `src/lib/site.ts` | Site name, footer links, top menu |
| `src/styles/global.css` | All the styling; colors and fonts are at the top |
| `src/data/category-paths.json` | Category tree (which categories sit under art) |
| `scripts/wxr-to-markdown.py` | The WordPress converter, kept for importing other old blogs |

URLs match the old site: posts at `/slug/`, categories at `/category/art/landscape/`, tags at `/tag/gouache/`, older pages at `/page/2/`. The 18 approved comments from WordPress are kept and shown at the bottom of their posts. New posts have no comments.

## Bringing in another old WordPress blog

```sh
pip install lxml markdownify
python3 scripts/wxr-to-markdown.py old-blog.xml --source oldblog
npm run import-media -- /path/to/old-blog/wp-content/uploads
```

`--source` tags those posts so they can be told apart later. Check for slug clashes with existing posts before committing.
