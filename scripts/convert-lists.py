#!/usr/bin/env python3
"""One-time conversion of the year-end list posts to structured front matter.

    python3 scripts/convert-lists.py            # converts, prints a summary
    python3 scripts/convert-lists.py --check    # parse only, change nothing

Each `**N. Title** - Artist` block (with an optional *"lyric"* line, a note,
and an optional YouTube embed) becomes an item in `entries:`. The intro (the
text before the first track) stays as the post body, minus the cover image
and the Spotify embed, which the list template draws itself.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POSTS = ROOT / 'src/content/posts'
LISTS = {  # slug: (year, genres shown on home cards)
    '19-from-2025': (2025, 'folk, country, instrumentals, jazz'),
    '19-from-2024': (2024, 'country, instrumentals, jazz, pop'),
    '16-from-2023': (2023, 'indie, country, jazz, electronic'),
    '16-from-2022': (2022, 'jazz, ambient country'),
    'mix-15-from-2019': (2019, 'indie, folk, hip hop'),
    'twenty-from-eighteen': (2018, 'hip hop, indie rock, folk'),
}
ENTRY = re.compile(r'^\*\*(\d+(?:-\d+)?)\.\s*(.+?)\*\*(.*)$')
LYRIC = re.compile(r'^\*[“"](.+?)[”"]\*\s*(.*)$')
YT = re.compile(r'<div class="embed embed-video"><iframe src="https://www\.youtube-nocookie\.com/embed/([\w-]+)"[^>]*></iframe></div>')
SPOTIFY = re.compile(r'<div class="embed embed-audio"><iframe src="https://open\.spotify\.com/embed/playlist/(\w+)"[^>]*></iframe></div>\n?')


def q(s):  # a YAML-safe double-quoted string (JSON strings are valid YAML)
    return json.dumps(s, ensure_ascii=False)


def block(s, indent):
    pad = ' ' * indent
    return '|\n' + '\n'.join(pad + l if l else '' for l in s.splitlines())


def parse(slug):
    f = POSTS / f'{slug}.md'
    _, fm, body = f.read_text().split('---\n', 2)
    lines = body.splitlines()
    first = next(i for i, l in enumerate(lines) if ENTRY.match(l))
    intro, rest = '\n'.join(lines[:first]), lines[first:]
    entries, cur = [], None
    for l in rest:
        m = ENTRY.match(l)
        if m:
            num, inside, after = m.group(1), m.group(2).strip(), m.group(3).strip()
            if inside.endswith('-'):
                title, artist = inside.rstrip(' -'), after
            else:
                extra = re.match(r'^(\([^)]*\))\s*(.*)$', after)
                if extra:
                    inside, after = f'{inside} {extra.group(1)}', extra.group(2)
                title, artist = inside, re.sub(r'^-\s*', '', after)
            cur = {'num': num, 'title': title, 'artist': artist.strip(), 'note': []}
            entries.append(cur)
            continue
        lm = LYRIC.match(l)
        if lm and 'lyric' not in cur and not ''.join(cur['note']).strip():
            cur['lyric'] = lm.group(1).strip()
            if lm.group(2).strip():
                cur['note'].append(lm.group(2).strip())
            continue
        if 'lyric' not in cur and not ''.join(cur['note']).strip() and l.startswith('*') and '"' in l:
            cur['lyric'] = l.replace('*', '').strip()  # e.g. *She said* "*...*" *I said* "*...*"
            continue
        ym = YT.search(l)
        if ym:
            cur['video'] = f'https://www.youtube.com/watch?v={ym.group(1)}'
            continue
        cur['note'].append(l)
    for e in entries:
        e['note'] = re.sub(r'\n{3,}', '\n\n', '\n'.join(e['note'])).strip()
    sp = SPOTIFY.search(intro)
    mix_url = f'https://open.spotify.com/playlist/{sp.group(1)}' if sp else None
    if not mix_url:
        lm = re.search(r'\(https://open\.spotify\.com/(?:user/\w+/)?playlist/(\w+)', intro)
        mix_url = f'https://open.spotify.com/playlist/{lm.group(1)}' if lm else None
    minutes = re.search(r'(\d+)[- ]minute', intro)
    minutes = int(minutes.group(1)) if minutes else (60 if 'one-hour' in intro else None)
    intro = SPOTIFY.sub('', intro)
    intro = re.sub(r'^!\[[^\]]*\]\([^)]+\)\s*$', '', intro, flags=re.M)
    intro = re.sub(r'\n{3,}', '\n\n', intro).strip() + '\n'
    return f, fm, intro, entries, mix_url, minutes


check = '--check' in sys.argv
for slug, (year, genres) in LISTS.items():
    f, fm, intro, entries, mix_url, minutes = parse(slug)
    print(f'{slug}: {len(entries)} entries, last #{entries[-1]["num"]}, mix={bool(mix_url)}, {minutes} min, '
          f'{sum("lyric" in e for e in entries)} lyrics, {sum("video" in e for e in entries)} videos')
    if check:
        for e in entries:
            if 'lyric' not in e and e['note'].lstrip().startswith('*'):
                print('   unparsed lyric?', e['num'], e['note'][:100])
        continue
    fm = fm.rstrip('\n').split('\n')
    fm = [l for l in fm if not re.match(r'(template|year):', l)]
    out = fm + [f'year: {year}', 'mix:', '  service: spotify']
    if mix_url: out.append(f'  url: {q(mix_url)}')
    if minutes: out.append(f'  minutes: {minutes}')
    out.append(f'  genres: {q(genres)}')
    out.append('entries:')
    for e in entries:
        out.append(f'  - num: {q(e["num"])}')
        out.append(f'    title: {q(e["title"])}')
        out.append(f'    artist: {q(e["artist"])}')
        if 'lyric' in e: out.append(f'    lyric: {q(e["lyric"])}')
        if 'video' in e: out.append(f'    video: {q(e["video"])}')
        if e['note']: out.append('    note: ' + block(e['note'], 6))
    f.write_text('---\n' + '\n'.join(out) + '\n---\n\n' + intro)
