#!/usr/bin/env python3
"""Build bosses.js: the raid bosses in rotation now and the raid events coming up, for the phone's
"Raiding now" panel (Lee, 2026-12-19).

Source: LeekDuck (leekduck.com) as turned into JSON by the ScrapedDuck project
(raw.githubusercontent.com/bigfoott/ScrapedDuck/data/raids.json and events.json). It's an unofficial fan
source, so the app never reads it directly: this script copies it into our own small format, and the page
reads only bosses.js. If the source stops or changes, the last list stays (the page labels it as old) and
only this script needs changing. Lee can also add or remove bosses by hand in the page.

Run by .github/workflows/raid-bosses.yml every few hours; it commits bosses.js straight to main when the
list changed (no PR, so GitHub Pages serves the phone the new list within minutes).

  python3 tools/fetch_bosses.py [--raids raids.json --events events.json] [--out bosses.js]
"""
import argparse
import datetime as dt
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = 'https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/'
TIERS = {'1-star raids': '1', '3-star raids': '3', '5-star raids': 'legendary', 'mega raids': 'mega',
         'mega legendary raids': 'mega', 'legendary mega raids': 'mega', 'primal raids': 'mega'}
REGIONAL = {'alolan': 'alola', 'galarian': 'galarian', 'hisuian': 'hisuian', 'paldean': 'paldea'}
EVENTS = {'raid-battles', 'raid-hour', 'raid-day', 'raid-weekend'}


def load_js_json(path, var):
    text = path.read_text(encoding='utf-8')
    m = re.search(r'window\.' + var + r'\s*=\s*', text)
    return json.JSONDecoder().raw_decode(text[m.end():])[0]


def get(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return json.loads(r.read().decode('utf-8'))


class Matcher:
    def __init__(self, dex):
        self.by_name = {}
        for e in dex:
            self.by_name.setdefault(e['name'].lower(), []).append(e)

    def entry(self, name, form_words):
        cands = self.by_name.get(name.lower())
        if not cands:
            return None
        if form_words:
            want = [w.lower() for w in form_words]
            hit = [e for e in cands if all(w in (e['form'] or '').lower() or w in e['id'].lower() for w in want)]
            if hit:
                return sorted(hit, key=lambda e: (e['cat'] != 'base' and e['cat'] != 'regional', len(e['form'] or '')))[0]
        base = [e for e in cands if e['cat'] == 'base']
        return (base or cands)[0]

    def parse(self, text, tier=None, shadow_raid=False):
        """'Shadow Lapras', 'Mega Charizard Y', 'Alolan Golem', 'Tornadus (Therian Forme)' -> boss dict or None"""
        t = re.sub(r'\s+', ' ', text.replace('’', "'")).strip()
        shadow = shadow_raid
        if t.lower().startswith('shadow '):
            shadow, t = True, t[7:]
        mega = ''
        m = re.match(r'(mega|primal) (.+)', t, re.I)
        if m:
            t = m.group(2)
            mega = 'M'
            xy = re.match(r'(.+) ([XY])$', t)
            if xy:
                t, mega = xy.group(1), xy.group(2)
        words = []
        p = re.search(r'\(([^)]*)\)', t)
        if p:
            words += [w for w in re.sub(r'formes?|forms?|styles?', '', p.group(1), flags=re.I).split() if w]
            t = (t[:p.start()] + t[p.end():]).strip()
        first = t.split(' ')[0].lower()
        if first in REGIONAL and len(t.split(' ')) > 1:
            words.append(REGIONAL[first])
            t = t.split(' ', 1)[1]
        e = self.entry(t, words)
        if not e:
            return None
        if not mega and tier == 'mega':
            mega = 'M'   # "Froslass Super Mega Raid Day": a Mega raid whose name leaves out "Mega"
        # a brand-new Mega can be missing from dex.js for a few days; the page then shows the regular icon
        if not tier:
            tier = 'mega' if mega else 'legendary' if e.get('cls') or (793 <= e['num'] <= 806) else ''
        b = {'boss': e['id'], 'tier': tier}
        if mega:
            b['mega'] = mega
        if shadow:
            b['shadow'] = True
        return b


def event_bosses(matcher, title):
    """'Tornadus, Thundurus, and Landorus (Therian Formes) in 5-star Raid Battles' -> [boss, ...]"""
    low = title.lower()
    shadow = 'shadow raid' in low
    tier = 'mega' if 'mega raid' in low else 'legendary' if '5-star' in low else None
    t = re.sub(r'\s+in\s+.*$', '', title)
    t = re.sub(r'\s*(super mega |special )?raid (hour|day|weekend)$', '', t, flags=re.I)
    common = ''
    p = re.search(r'\(([^)]*)\)\s*$', t)
    if p:
        common, t = p.group(0), t[:p.start()]
    out = []
    for part in re.split(r',\s*(?:and\s+)?|\s+and\s+', t):
        part = part.strip()
        if not part:
            continue
        b = matcher.parse(part + (' ' + common if common and '(' not in part else ''), tier, shadow)
        if b:
            out.append(b)
    return out


def build(raids, events, dex, prev, now):
    matcher = Matcher(dex)
    cur, missed = [], []
    for r in raids:
        tier = TIERS.get((r.get('tier') or '').lower())
        b = matcher.parse(r.get('name', ''), tier) if tier else None
        if b and b not in cur:
            cur.append(b)
        elif not b:
            missed.append(f"{r.get('name')} ({r.get('tier')})")
    nxt = []
    for ev in events:
        if ev.get('eventType') not in EVENTS:
            continue
        start, end = ev.get('start') or '', ev.get('end') or ''
        if not start or start[:16] <= now[:16] or (end and end[:16] < now[:16]):
            continue   # only what hasn't started yet
        nxt.append({'kind': ev['eventType'], 'title': ev.get('name', ''), 'start': start[:16], 'end': end[:16],
                    'bosses': event_bosses(matcher, ev.get('name', ''))})
    nxt.sort(key=lambda x: x['start'])
    changed = now
    if prev and prev.get('now') == cur:
        changed = prev.get('changed', now)
    out = {'fetched': now, 'changed': changed, 'source': 'LeekDuck (leekduck.com) via ScrapedDuck',
           'now': cur, 'next': nxt[:16]}
    return out, missed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--raids')
    ap.add_argument('--events')
    ap.add_argument('--out', default=str(ROOT / 'bosses.js'))
    a = ap.parse_args()
    raids = json.loads(Path(a.raids).read_text()) if a.raids else get(SRC + 'raids.json')
    events = json.loads(Path(a.events).read_text()) if a.events else get(SRC + 'events.json')
    dex = load_js_json(ROOT / 'dex.js', 'GODEX')
    out_path = Path(a.out)
    prev = load_js_json(out_path, 'GOBOSSES') if out_path.exists() else None
    now = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M')
    data, missed = build(raids, events, dex, prev, now)
    if not data['now']:
        sys.exit('No raid bosses could be read; keeping the old list.')
    # write when the list changed, and once a day anyway so the page can tell a live source from a stalled one
    same = prev and {k: v for k, v in prev.items() if k != 'fetched'} == {k: v for k, v in data.items() if k != 'fetched'}
    if same and prev.get('fetched', '')[:10] == now[:10]:
        print('No change.')
        return
    out_path.write_text('// Generated by tools/fetch_bosses.py from ' + data['source'] + '. Do not edit by hand.\n'
                        'window.GOBOSSES = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n',
                        encoding='utf-8')
    print(f"{len(data['now'])} bosses now, {len(data['next'])} events coming up.")
    for m in missed:
        print('Could not match:', m)


if __name__ == '__main__':
    main()
