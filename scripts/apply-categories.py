#!/usr/bin/env python3
"""Set each post's `category` and `template` from docs/post-categories.csv.

    python3 scripts/apply-categories.py

Safe to re-run after editing the CSV. `template` is only written when it
differs from the category's default (see DEFAULTS, which must match
src/data/categories.ts). Also renames the old WordPress `description` field
to `excerpt` and drops the old `categories:` list.
"""
import csv, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POSTS = ROOT / 'src/content/posts'
DEFAULTS = {'art': 'image', 'pinball': 'image', 'music': 'media', 'projects': 'image-text',
            'photography': 'image', 'writing': 'long', 'the-grocer': 'image-text'}
TEMPLATES = {'image', 'image-text', 'video', 'short', 'long', 'media', 'list'}

rows = {r['slug']: r for r in csv.DictReader(open(ROOT / 'docs/post-categories.csv'))}
changed = 0
for f in sorted(POSTS.glob('*.md')):
    slug = f.stem
    if slug not in rows:
        sys.exit(f'{slug} is not in the CSV')
    cat, tpl = rows[slug]['category'].strip(), rows[slug]['template'].strip()
    if cat not in DEFAULTS: sys.exit(f'{slug}: unknown category {cat!r}')
    if tpl not in TEMPLATES: sys.exit(f'{slug}: unknown template {tpl!r}')
    text = f.read_text()
    _, fm, body = text.split('---\n', 2)
    lines = [l for l in fm.splitlines() if not re.match(r'(categories|category|template):', l)]
    lines = [re.sub(r'^description:', 'excerpt:', l) for l in lines]
    at = next(i for i, l in enumerate(lines) if l.startswith('date:')) + 1
    new = [f'category: "{cat}"'] + ([f'template: "{tpl}"'] if tpl != DEFAULTS[cat] else [])
    lines[at:at] = new
    out = '---\n' + '\n'.join(lines) + '\n---\n' + body
    if out != text:
        f.write_text(out); changed += 1
print(f'Updated {changed} of {len(rows)} posts.')
