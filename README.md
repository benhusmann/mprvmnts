# mprvmnts

The static version of mprvmnts.com. Every post is a Markdown file in `src/content/posts/`, every image is under `public/media/`, and [Astro](https://astro.build) turns them into plain HTML.

## The editor

```sh
npm run editor
```

Opens the post editor at http://localhost:4322, with the site preview running beside it on 4321. Stop it with Ctrl+C. From there you can:

- **Write a new post.** + New post asks for a title and category. New posts start hidden.
- **Edit any post.** Title, category, layout, date, tags, summary and the text. Save with ⌘S. Year-end list songs and old comments are under *Other header fields*.
- **Add photos and videos.** Drag them into the text, paste them, or use Photo / video. Photos are turned upright, resized to 2000px and stripped of hidden details like GPS location. Videos are converted to MP4 and stripped the same way (that needs ffmpeg). Files go in this month's `public/media/YYYY/MM/`. Choose *Make cover* on a photo to use it as the post's picture.
- **Hide or show a post.** *Hide from site* sets `draft: true`. A hidden post's address can still be changed. Once a post is shown, its address is locked so links keep working.
- **Delete a post.** It goes to `.trash/` (on this computer only, not in git), and the Trash button brings it back.
- **Preview.** Shows the post as the site will, hidden posts included.
- **Publish.** Lists what changed, then commits the posts and media and pushes them to `main`. Cloudflare rebuilds on its own. Nothing leaves your computer until you press Publish. If you're on a branch other than `main`, it pushes that branch too.

The editor only answers this computer's browser, so other websites can't reach it.

## Writing a post by hand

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
category: "pinball"      # art, pinball, music, the-grocer, photography, writing, projects
template: "image-text"   # optional, see below
tags: ["taxi", "backbox"]
cover: /media/2026/12/IMG_1234.jpg   # optional
excerpt: "Optional one-line summary for the home page and link previews."
draft: true
---
```

`cover` is the post's picture on the home page. Leave it out and the first image is used. A post with no images still gets a proper card: its title set large, plus the first few lines.

**Templates** set how a post page is laid out. Each category has a default, so add `template:` only to change it:

| Template | Use it for | Default for |
| --- | --- | --- |
| `image` | Mostly photos, a few lines of text: a gallery with a full-screen viewer | Art, Pinball, Photography |
| `image-text` | Photos and writing mixed together | Projects, The Grocer |
| `long` | Essays; `##` headings become a contents list on desktop | Writing |
| `short` | Poems: line breaks are kept exactly as written | |
| `media` | Songs and music shares; add `bandcamp: https://…` for a Listen link | Music |
| `video` | A post built around one YouTube video | |
| `list` | Year-end music lists (see below) | |

In image-text and long posts, two images in a row become a pair, and three or more become a strip you swipe on a phone.

### Year-end lists

A list keeps its songs in the header block, and the page builds the big numbers, the jump list and the players from them. Copy `src/content/posts/19-from-2025.md` and edit:

```yaml
category: "music"
template: "list"
year: 2026
cover: "/media/2027/01/cover.jpg"   # square
mix:
  url: "https://open.spotify.com/playlist/…"
  minutes: 110
  genres: "folk, jazz"              # shown on the home page
entries:
  - num: "1"
    title: "Song title"
    artist: "Artist"
    lyric: "Optional favorite line"
    video: "https://www.youtube.com/watch?v=…"   # optional
    note: |
      What you think about it. Markdown links and *italics* work.
```

The intro goes in the body, under the header block.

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

A YouTube video (replace VIDEO_ID). It shows as a poster with a play button; the player loads only when tapped:

```html
<div class="embed embed-video"><iframe src="https://www.youtube-nocookie.com/embed/VIDEO_ID" title="YouTube video" allowfullscreen></iframe></div>
```

A Bandcamp player: copy the embed code from Bandcamp's Share/Embed menu and wrap it in `<div class="embed embed-audio">…</div>`.

A caption: put a line in *italics* right under an image.

## First-time setup

You need Node.js 22.23 or newer.

```sh
npm install
npm run import-media -- /path/to/your/wp-content/uploads   # only if public/media is empty
npm run dev
```

`import-media` copies just the files the posts use, shrinks anything over 2000px, and turns photo-sized PNGs into JPEGs (and updates the posts to match). Run with no folder, it makes any missing 400/800/1600px WebP copies in `public/img/` plus a poster frame for each video, and it does that on its own before every build. Commit what it makes: Cloudflare's build machine has no ffmpeg, so it can't make the video posters.

Videos must stay under 25 MB, Cloudflare's limit per file. Convert phone videos to MP4 first:

```sh
ffmpeg -i IMG_1234.mov -c:v libx264 -crf 24 -maxrate 1.6M -bufsize 3.2M -r 30 -c:a aac -b:a 128k -movflags +faststart IMG_1234.mp4
```

## Hosting (Cloudflare)

The site runs on Cloudflare Workers, connected to the GitHub repo. Every push to `main` builds (`npm run build`) and deploys (`npx wrangler deploy`, set up by `wrangler.jsonc`) on its own. The build needs the `NODE_VERSION` variable set to 24. `public/_redirects` keeps old WordPress links working: `/feed/`, `/wp-content/uploads/...`, the old `/category/...` pages and `/page/N/`.

## What's where

| Path | What it is |
| --- | --- |
| `src/content/posts/` | All posts, one Markdown file each |
| `public/media/` | Images, video and audio, in WordPress's year/month folders |
| `public/img/` | Generated image sizes and video posters (don't edit) |
| `src/data/categories.ts` | The seven categories: order, names, default templates |
| `src/data/media.json` | Generated size of every media file (don't edit) |
| `src/lib/site.ts` | Site name, footer links, shared helpers |
| `src/lib/rehype-media.mjs` | Turns images, galleries and players in posts into the new layouts |
| `src/styles/global.css` | All the styling; colors, type and grid are at the top |
| `docs/design/` | The design handoff and wireframes |
| `docs/post-categories.csv` | Category and template for every post; re-apply with `python3 scripts/apply-categories.py` |
| `editor/` | The post editor (`npm run editor`): a small local server and one page |
| `scripts/wxr-to-markdown.py` | The WordPress converter, kept for importing other old blogs |

Posts keep their old addresses (`/slug/`). Categories are at `/art/`, `/pinball/` and so on, tags at `/tag/gouache/`, and every post is listed by year at `/archive/`. The 18 approved comments from WordPress are kept and shown at the bottom of their posts. New posts have no comments.

## Bringing in another old WordPress blog

```sh
pip install lxml markdownify
python3 scripts/wxr-to-markdown.py old-blog.xml --source oldblog
npm run import-media -- /path/to/old-blog/wp-content/uploads
```

`--source` tags those posts so they can be told apart later. Check for slug clashes with existing posts before committing. The converter still writes the old `categories: [...]` list: add the new posts to `docs/post-categories.csv` and run `python3 scripts/apply-categories.py`.
