#!/usr/bin/env python3
"""Convert a WordPress WXR export into Markdown posts for the Astro site.

Usage:
  python3 scripts/wxr-to-markdown.py EXPORT.xml [--out src/content/posts] [--source mprvmnts]

Writes one .md file per post, plus media-manifest.json listing every upload
the posts reference (used by scripts/import-media.mjs).

Requires: pip install lxml markdownify
Re-usable for the older blog archives: point it at their export file and give
a different --source name so their posts can be told apart.
"""
import argparse, json, re, sys, html
from pathlib import Path
from urllib.parse import urlparse, parse_qs
import lxml.etree as ET
from markdownify import markdownify as md

NS = {
    'wp': 'http://wordpress.org/export/1.2/',
    'content': 'http://purl.org/rss/1.0/modules/content/',
    'excerpt': 'http://wordpress.org/export/1.2/excerpt/',
}

ap = argparse.ArgumentParser()
ap.add_argument('xml')
ap.add_argument('--out', default='src/content/posts')
ap.add_argument('--source', default='mprvmnts')
ap.add_argument('--manifest', default='media-manifest.json')
args = ap.parse_args()

raw = Path(args.xml).read_text(encoding='utf-8')
raw = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', '', raw)  # stray control chars break XML parsing
root = ET.fromstring(raw.encode('utf-8'), ET.XMLParser(huge_tree=True, recover=True))
channel = root.find('channel')
base = (channel.findtext('wp:base_site_url', namespaces=NS) or '').rstrip('/')
host = urlparse(base).netloc

items = channel.findall('item')
attachments = {}
for it in items:
    if it.findtext('wp:post_type', namespaces=NS) == 'attachment':
        url = it.findtext('wp:attachment_url', namespaces=NS)
        attachments[it.findtext('wp:post_id', namespaces=NS)] = url
att_paths = {urlparse(u).path for u in attachments.values()}

used_media = set()


def media_path(url):
    """Map any upload URL (sized, CDN-proxied) to the full-size original's local path."""
    if not url:
        return url
    u = urlparse(url.strip())
    path = u.path
    if re.match(r'i\d\.wp\.com$', u.netloc):  # Jetpack CDN: i0.wp.com/host/wp-content/...
        path = '/' + path.lstrip('/').split('/', 1)[1]
    if '/wp-content/uploads/' not in path:
        return None
    candidates = [path]
    m = re.match(r'(.*)-\d+x\d+(\.\w+)$', path)
    if m:
        candidates += [m.group(1) + m.group(2), m.group(1) + '-scaled' + m.group(2)]
    chosen = next((c for c in candidates if c in att_paths), candidates[-2] if m else path)
    rel = chosen.split('/wp-content/uploads/', 1)[1]
    used_media.add(rel)
    return '/media/' + rel


def fix_links(h):
    """Rewrite upload URLs to /media and internal links to relative."""
    def rep(m):
        attr, url = m.group(1), m.group(2)
        mp = media_path(url) if ('wp-content/uploads' in url) else None
        if mp:
            return f'{attr}="{mp}"'
        pu = urlparse(url)
        if pu.netloc in (host, 'www.' + host):
            p = pu.path or '/'
            if not p.endswith('/') and '.' not in p.rsplit('/', 1)[-1]:
                p += '/'
            return f'{attr}="{p}{("#" + pu.fragment) if pu.fragment else ""}"'
        return m.group(0)
    return re.sub(r'(href|src)="([^"]+)"', rep, h)


def img_list(block_html):
    imgs = []
    for fig in re.finditer(r'<img\b[^>]*>', block_html):
        tag = fig.group(0)
        src = re.search(r'data-url="([^"]+)"', tag) or re.search(r'src="([^"]+)"', tag)
        alt = re.search(r'alt="([^"]*)"', tag)
        imgs.append((media_path(html.unescape(src.group(1))) if src else None, html.unescape(alt.group(1)) if alt else ''))
    return [i for i in imgs if i[0]]


def youtube_id(url):
    u = urlparse(url)
    if 'youtu.be' in u.netloc:
        return u.path.strip('/')
    if u.path.startswith('/shorts/') or u.path.startswith('/embed/'):
        return u.path.split('/')[2]
    return parse_qs(u.query).get('v', [''])[0]


def embed_html(url):
    url = url.strip()
    if 'youtu' in url:
        vid = youtube_id(url)
        return (f'<div class="embed embed-video"><iframe src="https://www.youtube-nocookie.com/embed/{vid}" '
                f'title="YouTube video" loading="lazy" allowfullscreen></iframe></div>')
    if 'spotify.com' in url:
        u = urlparse(url)
        kind = u.path.strip('/').split('/')[0]
        h = 152 if kind in ('track', 'episode') else 352
        return (f'<div class="embed embed-audio"><iframe src="https://open.spotify.com/embed{u.path}" height="{h}" '
                f'loading="lazy" allow="encrypted-media"></iframe></div>')
    return f'<p><a href="{url}">{url}</a></p>'


def convert(content):
    blocks = []

    def stash(s):
        blocks.append(s)
        return f'\n\n<p>@@BLOCK{len(blocks)-1}@@</p>\n\n'

    def gallery(m):
        imgs = img_list(m.group(0))
        cols = re.search(r'"columns":(\d+)', m.group(0))
        cols = cols.group(1) if cols else str(min(3, len(imgs)) or 1)
        inner = '\n'.join(f'  <a href="{s}"><img src="{s}" alt="{html.escape(a)}" loading="lazy"></a>' for s, a in imgs)
        return stash(f'<div class="gallery" style="--cols:{cols}">\n{inner}\n</div>')

    def image(m):
        imgs = img_list(m.group(0))
        if not imgs:
            return ''
        cap = re.search(r'<figcaption[^>]*>(.*?)</figcaption>', m.group(0), re.S)
        out = f'![{imgs[0][1]}]({imgs[0][0]})'
        if cap and cap.group(1).strip():
            out += '\n*' + md(fix_links(cap.group(1))).strip() + '*'
        return stash(out)

    def embed(m):
        u = re.search(r'"url":"([^"]+)"', m.group(0))
        return stash(embed_html(u.group(1).replace('\\/', '/'))) if u else ''

    def video(m):
        src = re.search(r'src="([^"]+)"', m.group(0))
        if not src:
            return ''
        s = media_path(src.group(1)) or src.group(1)
        return stash(f'<video controls preload="metadata" src="{s}"></video>')

    def rawhtml(m):
        inner = re.sub(r'<!--.*?-->', '', m.group(0), flags=re.S).strip()
        inner = inner.replace('<div align="center">', '<div class="embed embed-audio">')
        inner = re.sub(r'style="[^"]*width:\s*\d+px;[^"]*"', '', inner)
        return stash(fix_links(inner))

    c = content
    c = re.sub(r'<!-- wp:jetpack/tiled-gallery.*?<!-- /wp:jetpack/tiled-gallery -->', gallery, c, flags=re.S)
    c = re.sub(r'<!-- wp:gallery\b.*?<!-- /wp:gallery -->', gallery, c, flags=re.S)
    c = re.sub(r'<!-- wp:image\b.*?<!-- /wp:image -->', image, c, flags=re.S)
    c = re.sub(r'<!-- wp:(?:core-)?embed[/\w-]*\s.*?<!-- /wp:(?:core-)?embed[/\w-]* -->', embed, c, flags=re.S)
    c = re.sub(r'<!-- wp:video\b.*?<!-- /wp:video -->', video, c, flags=re.S)
    c = re.sub(r'<!-- wp:html\b.*?<!-- /wp:html -->', rawhtml, c, flags=re.S)
    # any leftover stray images (e.g. inside paragraphs)
    c = re.sub(r'<img\b[^>]*>', lambda m: stash(''.join(f'![{a}]({s})' for s, a in img_list(m.group(0)))), c)
    c = re.sub(r'<!--.*?-->', '', c, flags=re.S)
    c = fix_links(c)
    text = md(c, heading_style='ATX', bullets='-', escape_underscores=False, escape_asterisks=False)
    text = re.sub(r'@@BLOCK(\d+)@@', lambda m: blocks[int(m.group(1))], text)
    text = re.sub(r'[ \t]+\n', '\n', text)
    text = re.sub(r'\n{3,}', '\n\n', text).strip() + '\n'
    return text


def yaml_str(s):
    return json.dumps(s, ensure_ascii=False)


# category hierarchy for URLs like /category/art/landscape/
parents = {}
for c in channel.findall('wp:category', NS):
    parents[c.findtext('wp:category_nicename', namespaces=NS)] = c.findtext('wp:category_parent', namespaces=NS) or ''

out = Path(args.out)
out.mkdir(parents=True, exist_ok=True)
stats = {'written': 0, 'draft': 0}
seen_slugs = set()
for it in items:
    if it.findtext('wp:post_type', namespaces=NS) != 'post':
        continue
    status = it.findtext('wp:status', namespaces=NS)
    if status not in ('publish', 'private', 'draft', 'future', 'pending'):
        continue
    title = html.unescape(it.findtext('title') or '').strip()
    pid = it.findtext('wp:post_id', namespaces=NS)
    slug = it.findtext('wp:post_name', namespaces=NS) or re.sub(r'[^a-z0-9]+', '-', title.lower()).strip('-') or f'post-{pid}'
    if slug in seen_slugs:
        slug = f'{slug}-{pid}'
    seen_slugs.add(slug)
    date = it.findtext('wp:post_date', namespaces=NS)
    cats = [c.get('nicename') for c in it.findall('category') if c.get('domain') == 'category' and c.get('nicename') != 'uncategorized']
    tags = [c.get('nicename') for c in it.findall('category') if c.get('domain') == 'post_tag']
    body = convert(it.findtext('content:encoded', namespaces=NS) or '')
    excerpt = html.unescape(it.findtext('excerpt:encoded', namespaces=NS) or '').strip()
    cover = re.search(r'(?:!\[[^\]]*\]\(|<img src=")(/media/[^)"]+)', body)
    thumb_id = next((m.findtext('wp:meta_value', namespaces=NS) for m in it.findall('wp:postmeta', NS)
                     if m.findtext('wp:meta_key', namespaces=NS) == '_thumbnail_id'), None)
    if thumb_id and thumb_id in attachments:
        cover_path = media_path(attachments[thumb_id])
    else:
        cover_path = cover.group(1) if cover else None

    comments = []
    for cm in it.findall('wp:comment', NS):
        if cm.findtext('wp:comment_approved', namespaces=NS) != '1' or cm.findtext('wp:comment_type', namespaces=NS) in ('pingback', 'trackback'):
            continue
        comments.append({'author': cm.findtext('wp:comment_author', namespaces=NS),
                         'date': cm.findtext('wp:comment_date', namespaces=NS),
                         'text': md(cm.findtext('wp:comment_content', namespaces=NS) or '').strip()})

    fm = ['---', f'title: {yaml_str(title or "(untitled)")}', f'date: {date.replace(" ", "T")}']
    if cats:
        fm.append('categories: [' + ', '.join(yaml_str(c) for c in cats) + ']')
    if tags:
        fm.append('tags: [' + ', '.join(yaml_str(t) for t in tags) + ']')
    if cover_path:
        fm.append(f'cover: {yaml_str(cover_path)}')
    if excerpt:
        fm.append(f'description: {yaml_str(excerpt)}')
    if status != 'publish':
        fm.append('draft: true')
        stats['draft'] += 1
    if args.source != 'mprvmnts':
        fm.append(f'source: {yaml_str(args.source)}')
    if comments:
        fm.append('comments:')
        for cm in comments:
            fm += [f'  - author: {yaml_str(cm["author"])}', f'    date: {cm["date"].replace(" ", "T")}', f'    text: {yaml_str(cm["text"])}']
    fm.append('---')
    (out / f'{slug}.md').write_text('\n'.join(fm) + '\n\n' + body, encoding='utf-8')
    stats['written'] += 1

manifest = Path(args.manifest)
prev = set(json.loads(manifest.read_text())) if manifest.exists() else set()
manifest.write_text(json.dumps(sorted(prev | used_media), indent=1))
cat_paths = {}
for n in parents:
    p, chain = n, []
    while p:
        chain.insert(0, p)
        p = parents.get(p, '')
    cat_paths[n] = '/'.join(chain)
Path('src/data').mkdir(parents=True, exist_ok=True)
cp = Path('src/data/category-paths.json')
old = json.loads(cp.read_text()) if cp.exists() else {}
cp.write_text(json.dumps({**old, **cat_paths}, indent=1))
print(f"{stats['written']} posts written ({stats['draft']} drafts/private), {len(used_media)} media files referenced")
