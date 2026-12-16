# Handoff: mprvmnts.com, WordPress → static Astro site

Notes for picking this project up in Claude Code. Last updated 2026-12-16.

## Goal

Replace Ben's WordPress site (mprvmnts.com) with a static site he can update a few times a year by writing Markdown and pushing to git. **No CMS**: Ben chose plain Markdown. Older blog archives from the same server are to be merged in later.

## Where it stands

- **Phase 1, the migration: done and live.** It is on `main` at https://github.com/benhusmann/mprvmnts and deployed on Cloudflare Workers at the workers.dev address. Ben said to hold off on moving the mprvmnts.com domain and DNS.
  - 424 posts in `src/content/posts/*.md`, converted by `scripts/wxr-to-markdown.py` from the WordPress export. Ben has that export; it is not in the repo. 10 private posts and drafts have `draft: true`.
  - 1,126 media files in `public/media/`. The full original uploads are backed up by Ben; `uploads-audit/uploads-audit.csv` (gitignored) lists every original file.
  - The 125 MB `2025/04/IMG_9308.mov` became a 19 MB MP4. Cloudflare's limit is 25 MB per file and GitHub's is 100 MB.
- **Phase 2, the redesign: built, on branch `redesign`, not committed yet.** It follows `docs/design/mprvmnts-design-handoff.md` and the wireframes zip next to it. That zip's `Post-image-viewer.html` is empty, so the viewer follows the handoff text. Pushing `main` deploys, so merge only when Ben says.

## Decisions Ben made for the redesign

- **Seven categories, one per post** (`category:`), in this order: 01 Art · 02 Pinball · 03 Music · 04 Projects · 05 Photography · 06 Writing · 07 The Grocer. The phone nav is two rows of four squares; the eighth is Archive. Defined in `src/data/categories.ts`.
  - "Land" in the design handoff was renamed **Projects**.
  - **Photography** was added. To keep eight tiles, Lists became part of Music (`category: music`, `template: list`).
  - Old categories are gone: landscape and obverstraction went to Art, poetry and cooking to Writing.
- **Which post goes where:** `docs/post-categories.csv`. Claude suggested, Ben approves; rows with `review=yes` still need his look. After editing the CSV, run `python3 -I scripts/apply-categories.py`. It can be run again any time.
- **URLs:** categories at `/art/` etc., redirects from old `/category/...` and `/page/N/` addresses in `public/_redirects`. Posts kept their `/slug/` addresses.
- **Images:** WebP at 400/800/1600px in `public/img/`, made on the Mac by `scripts/import-media.mjs` and committed. That script also makes video posters (needs ffmpeg) and `src/data/media.json` (every file's size, used for width/height and srcset).

## How the redesign works

- **Templates** (`template:` in front matter, or the category default): image, image-text, video, short, long, media, list. `src/components/PostPage.astro` picks the layout. README.md has the table.
- **`src/lib/rehype-media.mjs`** reworks post HTML at build time:
  - Images get sizes and srcset.
  - Image runs become figures, pairs or swipe strips.
  - The image template pulls photos out of the text into its gallery.
  - YouTube, Spotify and Bandcamp iframes become click-to-load posters.
  - Poems drop a bold title line that repeats the page title.
  - Astro 7's default Markdown engine doesn't take rehype plugins, so `astro.config.mjs` uses `unified()` from `@astrojs/markdown-remark`, plus `rehype-raw` for the raw HTML in old posts.
- **Year-end lists** keep their songs in front matter (`year`, `mix`, `entries`); `src/components/ListBody.astro` renders them. `scripts/convert-lists.py` did that conversion once and should not be run again.
- **Home page:** Latest is the newest post. Below it, the phone feed mixes categories (`src/lib/home.ts`), and the desktop shows one band per category (`src/components/Section.astro`).
- **Styling:** `src/styles/global.css`. The type is Inter Tight, self-hosted. Accent `#D81E05`, or `#FF5A3D` in dark mode. Dark mode follows the system setting. Grid: 12 columns from 1024px.

## Next steps

1. **Ben reviews** the redesign locally (`npm run dev`) and the `review=yes` rows in `docs/post-categories.csv`. Then commit on `redesign`, push, and merge to `main` to deploy.
2. **Domain:** when Ben is ready, add mprvmnts.com to the Worker in Cloudflare, move DNS, cancel WordPress hosting. Ben does the DNS and hosting changes.
3. **Old blog archives.** `scripts/wxr-to-markdown.py` still writes the old `categories: [...]` list and `description:`, and still merges `src/data/category-paths.json`, which no longer exists. Update it to write `category:` and `excerpt:` before importing another blog, or add the new posts to the CSV and run `apply-categories.py` afterwards. Watch for slug clashes.
4. **The Grocer** may later link to its own site: set `href` on it in `src/data/categories.ts`.
5. Old `/?p=123` links are not redirected (query-string URLs; low priority).

## Ben's preferences

- Markdown and CSV over Word and Excel files.
- Plain Markdown, no CMS.
- Commit and push only when he asks. He makes DNS and hosting changes himself.
