# Handoff: mprvmnts.com, WordPress → static Astro site

Notes for picking this project up in Claude Code. Written 2026-12-15.

## Goal

Replace Ben's WordPress site (mprvmnts.com) with a static site he can update a few times a year by writing Markdown and pushing to git. **No CMS**: Ben chose plain Markdown. Design is a placeholder: **Ben plans a full redesign later, so don't polish the current look.** Older blog archives from the same server are to be merged in later.

## Current state: done and tested

- **Astro 7 project** (this folder). Run `npm install`, then `npm run dev` / `npm run build`. It built cleanly with all images: 932 pages in about 5 seconds.
- **All content converted**: 424 posts in `src/content/posts/*.md`, made by `scripts/wxr-to-markdown.py` from the WordPress export (WXR) `mprvmnts.WordPress.2026-12-16.xml`. Ben has that file; it is **not** in the repo.
  - 413 published posts. The 10 private posts and drafts have `draft: true`: they show in `npm run dev` but are never built.
  - Posts date from 1995 to 2026. The older ones (pre-2015) came over from Tumblr earlier and are real.
  - Categories: pinball 249, art 129 (subcategories landscape 61, the-grocer 46, obverstraction 2), music 19, poetry 10, cooking 3. 496 tags.
  - The 18 approved comments are kept in frontmatter and shown under their posts as "Comments from the old site".
  - The Privacy Policy page and the WordPress theme, menu and CSS items were deliberately dropped.
- **Conversion details** (all handled by the script):
  - Block-editor images use the full-size original, not WordPress's `-1024x768` resizes; Jetpack `i0.wp.com` CDN URLs are unwrapped.
  - Galleries and Jetpack tiled galleries become `<div class="gallery" style="--cols:N">`.
  - YouTube embeds become youtube-nocookie iframes, and the 6 Spotify embeds become Spotify iframes. The 2 Bandcamp players are kept as raw HTML.
  - Two posts use `<video>` tags. The 125 MB `2025/04/IMG_9308.mov` was converted to a 19 MB H.264 `IMG_9308.mp4` (GitHub refuses files over 100 MB, and Cloudflare Pages over 25 MB). The MP4 is in the manifest and in `uploads/`; any new video over 25 MB needs the same treatment. One post has a table, converted to a Markdown table.
  - The export contained 2 stray control characters (in a post's "do do do" quote) that break XML parsing. The script strips them.
  - Upload URLs become `/media/YYYY/MM/file`. Links to mprvmnts.com become relative links.
  - `media-manifest.json` lists the 1,126 upload files the posts reference.
- **URLs match the old site**: `/slug/`, `/category/art/landscape/`, `/tag/x/`, `/page/N/`, `/rss.xml`, plus a sitemap. `public/_redirects` sends `/feed/` → `/rss.xml` and `/wp-content/uploads/*` → `/media/*`. Old `/?p=123` links are **not** redirected (query-string URLs; low priority).

## Next steps, in order

1. **Images.** Ben is downloading `wp-content/uploads` from the server. Run:
   `npm run import-media -- /path/to/wp-content/uploads`
   - This copies only the files in the manifest into `public/media/`, resizes images to 2000px on the long edge (JPEG quality 82, mozjpeg), and makes 480px WebP thumbnails in `public/thumbs/`.
   - PNGs over 600 KB with no transparency become `.jpg`, and the posts are rewritten to match. In a test run with files pulled from the live site, that was 196 files, the total went from 1.7 GB to about 460 MB of media plus 33 MB of thumbnails, and it took about 3 minutes.
   - The script prints any manifest files it couldn't find. When tested, all 1,126 existed.
   - Thumbnails also regenerate on their own: `prebuild` runs `import-media` with no folder argument, which only makes missing ones.
2. **Check that every image resolves**:
   `grep -ohE '/media/[^)" ]+' src/content/posts/*.md | sort -u | while read p; do [ -f "public$p" ] || echo MISSING $p; done`
3. **Look at it** with `npm run dev`, then commit and push. The repo will be about 500 MB, mostly images. That's fine for GitHub without LFS, but it's worth mentioning to Ben.
4. **Deploy on Cloudflare Pages**: build command `npm run build`, output folder `dist`. Check the `*.pages.dev` address, then move the mprvmnts.com DNS and cancel WordPress hosting. Ben makes the DNS and hosting changes.
5. **Old blog archives** (Ben found these on the server; format unknown).
   - If they're WordPress exports: run `python3 scripts/wxr-to-markdown.py old.xml --source <name>`, then `import-media` with that blog's uploads folder. Watch for slug clashes, because the script appends the post id only on a clash *within one export*. Also: the manifest is merged, not replaced, and `src/data/category-paths.json` is merged too.
   - If they're raw HTML, Tumblr or something else: write a new converter that outputs the same frontmatter format. Ask Ben whether they get their own category or a `source` label shown on the posts.
6. **Redesign**: later, led by Ben. All the styling is in `src/styles/global.css`.

## Map of the code

- `src/content.config.ts`: the post schema (title, date, categories, tags, cover, description, draft, source, comments).
- `src/lib/site.ts`: site settings, the `NAV` menu (art, tiny landscapes, the grocer, poetry, music, pinball, plus archive), and helpers.
  - `getPosts()` filters out drafts in production builds.
  - `inCategory()` includes subcategories.
  - `coverOf()` returns the `cover` field, or else the post's first `/media/` image.
  - `thumb()` maps `/media/x.jpg` to `/thumbs/x.jpg.webp` (the extension stays, because some posts have `x.jpg` and `x.jpeg` side by side).
- `src/pages/`: `index` (20 posts per page), `page/[page]`, `[slug]`, `category/[...path]`, `tag/[tag]`, `archive`, `rss.xml.ts`, `404`.
- `scripts/new-post.mjs`: `npm run new "Title" category` makes a draft post and this month's media folder.
- `README.md`: Ben's own guide to writing posts. Keep it up to date if the workflow changes.

## Ben's preferences

- Markdown and CSV over Word and Excel files.
- Plain Markdown, no CMS.
- Don't spend time on design now.
