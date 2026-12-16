# mprvmnts.com — design handoff

Design handoff for the static rebuild of mprvmnts.com. It records every decision from the design session (December 2026) so it can be built without re-deriving anything.

- **Design canvas (source of truth for layout):** https://claude.ai/artifact/1egpChRjzosdERimummdHQ
- **Scrolling review page (all screens in order):** https://claude.ai/artifact/GpLbdnf7La7F2FfGZgF9dG
- **Reference HTML:** `mprvmnts-wireframes-reference.zip`. One static HTML file per screen; open them in a browser. These are wireframes: grey boxes stand in for images and `[brackets]` for copy. Take the measurements, type sizes, colors and structure from them, not the markup style. They use inline styles throughout.

---

## 1. Goals (from the owner)

- Mobile first, but it should still look great and use large screens, especially for art and photo posts.
- Simple typography and color: white/grey, a dark mode, one accent color.
- Excellent hierarchy and a straightforward interface.
- Minimal, grid-based, sans-serif. Reference point: Josef Müller-Brockmann / International Typographic Style.
- Posts must not need an image for the home page to look right.
- Fast on a phone, even for posts with many photos (the Dracula pinball post has 32).
- Updated a few times a year. Static site, posts written as Markdown files, no CMS.

## 2. Decisions made

| Topic | Decision |
|---|---|
| Accent color | Swiss red `#D81E05` (dark mode `#FF5A3D`). Approved: "kind of love it". |
| Typeface | Inter Tight (Google Fonts), one family for everything. |
| Phone home | **Home A**: category tiles as nav, then **Latest**, then a mixed feed. |
| Archive | **Home B, unchanged**: a type-only index grouped by year, at `/archive/`. |
| Navigation | A 4×2 tile grid on phone (7 categories + Archive). A numbered row on desktop. Same categories everywhere, fixed over time. |
| Category order | 01 Art · 02 Pinball · 03 Music · 04 Land · 05 Lists · 06 Writing · 07 The Grocer |
| Latest post | Shown big at the top of home (phone and desktop). Left out of the feed and its section below. |
| Desktop home | Latest, then one section per category in the fixed order above. |
| Year-end lists | Square cover image on the post. Desktop jump nav is a plain numbered list of track titles (not the earlier grid, which "reads like a calendar"). |
| Everything else | All post layouts approved as drawn. |

**Future (separate project, not now):** most posts in The Grocer will move to a dedicated historical site. Keep The Grocer as a normal category for now, but keep category config data-driven so it can be removed or turned into an external link later.

## 3. Information architecture

### Categories (fixed; drive nav, numbering and templates)

| # | Category | Slug | Default template | Home card (phone feed) | Desktop home section pattern |
|---|---|---|---|---|---|
| 01 | Art | `art` | `image` | Full-bleed first image, 4:5 | 1 large tile (5 cols, 1:1) + 2 smaller 3:2 tiles (4 cols) |
| 02 | Pinball | `pinball` | `image` or `video` | Image, or video poster 16:9 with play button | Video/image 6 cols + text list of older posts 3 cols |
| 03 | Music | `music` | `media` | Row: 88px square cover + title + "Listen on Bandcamp ↗" | 3 across: 96px cover + meta + title |
| 04 | Land | `land` | `image-text` | Two-up 1:1 pair | 4 square tiles; a text-only post fills its tile with the title |
| 05 | Lists | `lists` | `list` | Big numeral + "from YEAR" + first 3 entries | Big numerals (120px), 4 across; last cell "All lists →" |
| 06 | Writing | `writing` | `short` or `long` | Type-only card (big title + excerpt), or a whole short poem | Large title + excerpt (5 cols) + text list (4 cols) |
| 07 | The Grocer | `the-grocer` | `image-text` | Full-bleed first image, 3:2 | 3 tiles at 3:2 |

"Music" covers both his own music and music shares (the meta line says "Mine" or "Share"). Old tags like "Tiny Landscapes" sit under Art.

### Pages

- `/`: Home (see §5)
- `/archive/`: Archive (see §6)
- `/<category>/`: category listing. Not drawn yet; suggest reusing the Archive layout filtered to one category.
- `/<slug>/`: post, rendered with the template from front matter or the category default
- Old WordPress URLs (e.g. `/19-from-2025`, `/stern-dracula-pinball`) are flat slugs. Keep them or add redirects.

## 4. Design system

### Tokens

```css
:root {
  /* color: light */
  --bg: #FFFFFF;
  --ink: #111111;
  --mute: #6B6B6B;      /* meta text; 4.5:1+ on white and on --ph */
  --line: #E3E3E3;      /* hairlines */
  --ph: #EDEDED;        /* image placeholder / loading background */
  --acc: #D81E05;       /* category numbers, active nav, list numerals, Latest label */
  --body-2: #4A4A4A;    /* lyric lines, side notes */

  /* type */
  --font: 'Inter Tight', system-ui, sans-serif;

  /* grid */
  --gutter: 24px;
  --margin-desktop: 80px;
  --margin-phone: 20px;
  --max: 1440px;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #111111;
    --ink: #F2F2F2;
    --mute: #9A9A9A;
    --line: #2A2A2A;
    --ph: #262626;
    --acc: #FF5A3D;
    --body-2: #BDBDBD;
  }
}
```

Dark mode follows the system setting; there's no toggle on the site. Images and covers are never inverted.

Google Fonts: `family=Inter+Tight:ital,wght@0,400;0,500;0,700;1,400`. Self-hosting the woff2 files is fine (and faster). Alternatives considered: Neue Haas Unica, Söhne, Akzidenz-Grotesk Next (paid); Inter, Geist (free).

### Type scale

| Role | Desktop | Phone | Weight | Notes |
|---|---|---|---|---|
| List numeral (post) | 200 / 160 | 128 / 108 | 700 | `letter-spacing: -0.06em`, accent color |
| List numeral (home Latest) | 160 / 130 | 72 / 60 | 700 | accent |
| List numeral (home section) | 120 / 100 | 96 / 80 | 700 | accent for newest, ink for others |
| Post title (long-form) | 64 / 64 | 34 / 36 | 700 | `-0.035em` |
| Post title (other) | 40 / 42 | 34 / 36 | 700 | `-0.03em` |
| Section label (desktop home) | 32 / 36 | — | 700 | `-0.02em` |
| Card title | 17 / 23 | 20 / 26 | 500 | |
| Text-card title (no image) | 36 / 40 | 30 / 34 | 700 | |
| Body | 19 / 31 | 17 / 27 | 400 | about 65 characters a line desktop, 40–45 phone |
| Standfirst | 24 / 32 | 19 / 27 | 400 | |
| Poem | — | 22 / 33 | 400 | `white-space: pre-line`, no justification, no hyphenation |
| Meta | 13 / 18 | 12 / 16 | 400 | `--mute`, `font-feature-settings: "tnum"` |

No serif, no italics except lyric lines and poems where the author uses them. Hierarchy comes from size, weight and space. Labels are sentence case; no tracked caps.

### Grid

- **Desktop:** 12 columns, 24px gutter, 80px side margins, designed at 1440 wide. A common split is meta in cols 1–3 and content in cols 4–12.
  - Text column: cols 4–9. Side notes and small images: cols 10–12.
  - Wide images break out to cols 4–12.
  - The left column (cols 1–3) is sticky on post pages.
- **Phone:** 390 design width, 20px side margins. Images bleed to the screen edge (negative margin) unless they're in a pair or strip.

### Recurring components

- **Category code:** two-digit number in accent before the category name, e.g. `01  Art · Apr 2026`. It appears on every card, post meta line and nav item.
- **Meta line:** code, category, date (and image count / read time), 12–13px, `--mute`.
- **Category tile (phone nav):** 4-column grid, 4px gap, each tile 64px tall, 1px `--line` border, 8px padding, number on top and name at the bottom.
  - Archive tile: inverted (ink background).
  - On `/archive/` the first tile is "All · count" (inverted) and the categories follow.
- **Rules:** 1px `--line` between cards and rows. A 1px ink rule above each desktop home section and above prev/next. A 4px rule above home list numerals (accent for the newest).
- **Buttons:** 48px tall, square corners. Primary is ink fill; secondary is a 1px ink outline. Text 15px, arrow at the right.
- **Prev / next:** 2-column grid under a 1px ink rule. Meta label ("← Previous in Pinball"), then the title at 15–20px, weight 500.
- **Image placeholder:** `--ph` background at the image's aspect ratio, so the layout never jumps while images load.
- **Play button (video facade):** 56–64px white circle with a black triangle, centred on the poster; duration bottom right.

Touch targets are at least 44px. Text contrast is at least 4.5:1 in both themes.

## 5. Home page

### Phone (top to bottom)

1. **Header:** "mprvmnts" wordmark (22px, 700) left, "thinking and making stuff" meta right.
2. **Category tiles:** 01–07 plus Archive (see components).
3. **Latest** (the single newest post), with a 1px ink rule under it. Its shape depends on the post's template:
   - `list`: square cover (full width), big numeral + "from YEAR", 2 lines of intro, buttons "Read the list →" (primary) and "Play the mix" (secondary)
   - `image` / `image-text`: first image at its own aspect ratio, title, image count
   - `video`: poster 16:9 with play button, title
   - `short`: the whole poem, if it's under ~8 lines
   - `long`: big title (36px+), standfirst/excerpt, read time. **Not mocked yet; check that it doesn't look thin.**
   - `media`: cover square, title, listen link
4. **Feed:** the next posts, newest first with the reordering below, first 8 posts.
5. **"Older posts →"** full-width outline button to `/archive/`.
6. **Footer:** two columns, "Categories" (01–07) and "Elsewhere" (Bandcamp ↗, X ↗, RSS, Archive).

### Feed rules (applied at build time; the output is plain HTML)

1. Exclude the Latest post.
2. Never two posts from the same category back to back.
3. Never two big image cards in a row (full-bleed image, pair, video poster). A text, list, poem or music card sits between.
4. Each card shows at most one image, its first, at about 800w. Every other image loads only on the post page.
5. A post with no image gets a type card (big title + 2–3 line excerpt from the first paragraph). It should look intentional, not missing.
6. Stop at 8 posts. No infinite scroll.

Rules 2 and 3 can be done greedily: walk the date-sorted list, and if the next post breaks a rule, take the nearest later post that doesn't. When nothing fits, fall back to date order.

### Desktop

1. **Header (12-col):**
   - Cols 1–3: wordmark (28px) and tagline.
   - Cols 4–12: an 8-column row of nav items, each a code above a name: 01 Art … 07 The Grocer, then → Index (Archive).
2. **Latest (12-col):**
   - Cols 1–3: "Latest" in 32px accent, date and category under it.
   - Cols 4–7: the hero media. For a list, the square cover.
   - Cols 8–12: the numeral or title, intro excerpt and buttons.
   - The shape changes with the post's template, as on phone.
3. **Sections:** one per category in the fixed order 01→07, each:
   - a 1px ink top rule and 32px/44px vertical padding
   - cols 1–3: code, category name (32px, 700), "All art →"
   - cols 4–12: the category's own pattern (table in §3)
   - The Latest post is not repeated in its section.
   - A category with nothing new in about 2 years may be left off the home page (still in the nav).
4. **Footer:** © line, links, and a short note.

## 6. Archive (`/archive/`)

Approved as drawn (the "Home B" screen):

- Header: wordmark, with "Archive · N posts" as meta.
- The tile grid filters the list: "All · N" (selected, inverted), then 01–07. Filtering can be one page per category or client-side; client-side is just hiding rows.
- Posts grouped by year: the year in 40px/700 type, then rows of category code (accent), title (16px) with "· 12 img · video" meta, and month on the right, 1px rules between rows.
- No images by default. Optional later: a small thumbnail per row, loaded only on request.
- At the bottom, a link to earlier years.

## 7. Post templates

Every post has:

- **Header:** wordmark and "← All posts" on phone; full nav on desktop with the current category in accent.
- **Meta line:** code, category, full date.
- **Prev / next:** within the same category, at the bottom.

Tags go after the prev/next block, in meta style.

### `image`: image-led (Art, Pinball photo sets)

- **Phone:**
  - Title (34px) and a short paragraph.
  - The lead image at full width, loaded right away.
  - Then "All N photos · tap to view": a 4-column grid of square thumbnails (200w, lazy-loaded, 2px gaps).
  - Tapping a thumbnail opens a **full-screen viewer** (black background):
    - top bar: "5 / 32" left, a 48px close button right
    - the image at its own aspect ratio, full size (1600w) loaded now
    - an optional caption, Prev/Next buttons, swipe left/right, swipe down to close
    - the back button closes the viewer and returns to the same scroll position
  - Videos (`.mov`) show as a poster row ("Gameplay video · 0:42 · loads on tap").
- **Desktop:**
  - Cols 1–3 sticky: code, title (40px), a 1–2 line description, and a definition list (Date, Images, Medium).
  - Cols 4–12, images in order, using one rule:
    - landscape: full 9 columns
    - two portraits in a row: side by side
    - an odd portrait left over: cols 4–9 with its caption beside it in cols 10–12
  - Clicking any image opens the same viewer.

### `image-text`: image and text (Land, The Grocer)

- Title (34px), standfirst (19px), lead image (full bleed, with caption), then body paragraphs (17/27).
- How images in the Markdown are shown:
  - an image on its own line: full width
  - two images in a row: a pair
  - three or more in a row: a horizontal strip you swipe (each 280px wide, 3:2, scroll-snap, scrollbar hidden), with a small label like "Progress, Oct → Feb · swipe →"
- On desktop, use the long-form grid (§ `long`) with these image rules.

### `video`: video and media (Pinball, Music)

- Title, then a **YouTube facade**:
  - The poster image (about 20 KB) at full width and 16:9, with a play button and the duration.
  - The real player loads only on tap. Use `lite-youtube` or equivalent.
- Video title in meta, then body paragraphs.
- Optional photo strip (200w, 4:5, swipeable).
- "More media in this post": rows with a small poster or file-type box, title and meta (e.g. a second video, a PDF handout with its size).

### `short`: short form and poems (Writing)

- Lots of top space (96px). The text column is indented on phone (left padding 52px).
- Title small (15px, 700); the poem is the headline.
- Poem at 22/33, `white-space: pre-line`, line breaks kept exactly as written, blank lines between stanzas.
- An optional small square image (120px).
- Prev/next labels read "Previous poem / Next poem".

### `long`: long-form (Writing)

- **Desktop:**
  - Header block in cols 4–11: code, title (64px), standfirst (24px).
  - Cols 1–2 sticky: date, read time, and a contents list built from the `##` headings (the current one in accent).
  - Body in cols 4–9 at 19/31.
  - **Footnotes** become side notes in cols 10–12, set beside their marker (13/19). On phone they drop to the end of the paragraph.
  - Wide images break out to cols 4–12 (16:9). A small aside image can sit in cols 10–12.
  - **Pull quote:** cols 4–9, 32/38 at 500, with a 4px ink rule above it. It's the only display moment in the body.
- **Phone:** a single column at 17/27, using the `image-text` phone rules.

### `media`: music (own tracks, shares)

Not drawn as a separate post screen. Use `video` or `image-text` with a cover square and "Listen on Bandcamp ↗". Embeds use the same click-to-load facade.

### `list`: year-end music list (Lists)

The pattern comes from the existing posts "19 from 2025", "19 from 2024", "16 from 2023" and "16 from 2022":

1. A **square cover image** (he makes one for each list).
2. Title: the count as a big accent numeral, then "from YEAR".
3. An intro paragraph (why it's late, what ties it together, an invitation to write back).
4. **Playlist facade:** a black block with an accent play circle, "Play the mix", and "126 min · Spotify". The Spotify embed loads only on tap.
5. Numbered entries. Each has:
   - the number
   - **Title** (700) and Artist
   - an optional *lyric fragment* (italic, `--body-2`)
   - commentary (a single line up to a long paragraph)
   - an optional video facade or link, e.g. "Live performance · loads on tap"
6. Prev/next: "← Previous year" and "All lists →".

- **Phone:**
  - Cover full-bleed square at the top, numeral at 128px.
  - A sticky horizontal **jump strip** of numbers (44px cells) under the playlist block.
  - Entries use a 52px number column.
- **Desktop:**
  - Top row: cols 1–3 code + numeral (200px) + "from YEAR"; cols 4–8 square cover; cols 9–12 intro + playlist block, aligned to the bottom.
  - Below: cols 1–3 a sticky **jump list**:
    - a plain `<ol>` of rows, each 30px tall
    - a 36px number cell with a right border, then the track title at 13px
    - a 1px `--line` under each row and a 1px ink rule on top
    - the entry currently on screen is ink-filled (number in accent); use an IntersectionObserver
  - Entries in cols 4–12, each on its own 9-column grid:
    - number (56px) in col 1
    - text in cols 2–6
    - video facade (16:9) in cols 7–9

## 8. Front matter (proposed schema)

```yaml
---
title: "Stern Dracula Pinball"
date: 2025-04-17
category: pinball            # art | pinball | music | land | lists | writing | the-grocer
template: image              # optional; overrides the category default
                             # image | image-text | video | short | long | media | list
excerpt: ""                  # optional; else taken from the first paragraph
cover: cover.jpg             # optional; Latest/home card image (lists: the square cover)
tags: [dracula, stern]
music_kind: mine             # music only: mine | share
bandcamp: https://…          # optional
images:                      # image posts: ordered; orientation is read from the file at build time
  - src: IMG_9281.jpg
    alt: ""
    caption: ""
videos:
  - src: IMG_9308.mov        # local file → poster + loads on tap
    poster: IMG_9308.jpg
    duration: "0:42"
youtube:
  - id: XXXXXXXXXXX
    title: ""
    duration: "4:12"
---
```

Year-end list additions:

```yaml
---
title: "19 from 2025"
category: lists
template: list
date: 2026-07-20
year: 2025
cover: 19-from-2025-cover.jpg      # square
mix:
  service: spotify
  url: https://open.spotify.com/playlist/…
  minutes: 126
  genres: "folk, country, jazz"     # shown on home cards
entries:
  - title: "Track title"
    artist: "Artist"
    lyric: "optional lyric fragment"
    video: https://youtube.com/watch?v=…   # optional, rendered as a facade
    link: https://…                        # optional plain link
    note: |
      A few sentences. Markdown allowed.
---
Intro paragraph goes in the body.
```

The template builds the numbers, the jump strip and jump list, and the video facades from `entries`. Nothing is formatted by hand.

## 9. Performance requirements

- **Images:**
  - At build time, generate 400 / 800 / 1600w of every image as AVIF + JPEG (WebP acceptable).
  - Use `srcset`/`sizes` that match the real rendered widths.
  - Put `width` and `height` (or `aspect-ratio`) on every `<img>` so nothing jumps.
  - Load the lead image (and the Latest image on home) right away; everything else gets `loading="lazy"`.
  - Thumbnails are 200w. The viewer loads the 1600w file only when opened.
- **Home:** one image per card at most, and 8 cards at most.
- **Video:** YouTube and Spotify embeds are facades (poster + button) until tapped; no third-party iframe loads on page load. Local `.mov` files show a poster until played.
- **JavaScript:**
  - Only for the viewer, the desktop jump-list highlight, the facades, and optional archive filtering.
  - Pages must read fully without it.
- **Fonts:** one family, 4 styles; self-host and preload 400 and 700.

## 10. Open items

1. **Latest for text-only posts:** not mocked. Likely a big title (48–64px desktop) + standfirst + read time in cols 4–12, with no media column.
2. **Category listing pages** (`/art/` etc.): not drawn; suggest the Archive layout filtered to one category.
3. **The Grocer:** to be split out into its own historical site later. Keep the category config data-driven.
4. **Archive thumbnails:** optional, off by default.
5. **Older blog archives** found on the server are to be integrated. Decide which category or years they map to.
6. **Static site generator:** not chosen in this session. Anything that does Markdown + front matter + build-time image processing works (Eleventy, Hugo, Astro).

## 11. References

- Josef Müller-Brockmann, *Grid Systems in Graphic Design*: the grid approach.
- Khoi Vinh, *Ordering Disorder: Grid Principles for Web Design*.
- Frank Chimero's redesign series (frankchimero.com/blog/2019/redesign): a personal-site redesign written up step by step, including type scale and hierarchy.
- Craig Mod (craigmod.com): a writer and photographer whose essays and photo posts live on one site, built with Hugo.
- Jarrett Fuller (jarrettfuller.blog): photo sets and essays in one plain dated list (like the Archive).
- Paul Stamatiou, "About this website" (paulstamatiou.com/this-website): static site with separately hosted media.
- Swissted (Mike Joyce): Swiss-style gig posters; a mood reference for the Lists pages.
- web.dev, "How to implement an image gallery using Baseline features": lazy loading, dimensions, AVIF.
- minimal.gallery: browsing inspiration.

## 12. Reference files in the zip

| File | Screen |
|---|---|
| `Main.html` | Home: phone (tiles, Latest, feed) |
| `Home-index.html` | Archive: phone |
| `Home-desktop.html` | Home: desktop (Latest, sections) |
| `Post-image.html` | Image post: phone |
| `Post-image-viewer.html` | Image post: phone, viewer open |
| `Post-image-desktop.html` | Image post: desktop |
| `Post-image-text.html` | Image + text post: phone |
| `Post-short.html` | Short form / poem: phone |
| `Post-longform.html` | Long-form: desktop |
| `Post-video.html` | Video + media post: phone |
| `List-phone.html` | Year-end list: phone |
| `List-desktop.html` | Year-end list: desktop |
| `System.html` | Type, color, grid and category sheet |

Phone screens are 390px wide and desktop screens 1440px. Each file loads Inter Tight from Google Fonts.
