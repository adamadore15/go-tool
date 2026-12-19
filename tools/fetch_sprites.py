"""Downloads Pokémon GO's own icons (normal + shiny) for every Catalog entry and saves small WebP copies.

Usage:  python3 tools/fetch_sprites.py            (only fetches what's missing; safe to re-run)
        python3 tools/fetch_sprites.py --retry    (also re-tries entries that had no icon last time)

Source: PokeMiners pogo_assets, "Images/Pokemon - 256x256/Addressable Assets", named
  pm{dex}.icon.png / pm{dex}.f{FORM}.icon.png, with ".s." before "icon" for shiny.
Writes sprites/{id}.webp, sprites/{id}.s.webp and sprites/index.js
  (window.GOSPRITES = { id: flags }: n = normal icon, s = shiny, f = female, g = female shiny).
Entries with no icon of their own fall back to the species' main icon in the app.
Also: Gigantamax icons (gmax-{dex}.webp), one icon per Mega for species with two or more (mega-{dex}-{X|Y|Z|M}.webp,
GOSPRITES_MEGA), and costumes that have an icon but no entry in the game data (old event costumes such as the
Sleep Cap Snorlax): they are listed in GOCOSTUMES = { id: [dex, label, noEvolve] } and the Catalog adds them.
Needs Pillow (pip install pillow).
"""
import argparse, io, json, os, re, subprocess, sys, tempfile, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

BASE = 'https://raw.githubusercontent.com/PokeMiners/pogo_assets/master/Images/Pokemon%20-%20256x256/Addressable%20Assets/'
SIZE = 96
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'sprites')


def load_dex():
    s = open(os.path.join(ROOT, 'dex.js'), encoding='utf-8').read()
    return json.loads(s[s.index('window.GODEX = ') + len('window.GODEX = '):].rstrip().rstrip(';'))


ICON_DIR = 'Images/Pokemon - 256x256/Addressable Assets/'
AVAILABLE = set()


def list_icons():
    """File names in the icon folder, read from a blob-less clone (one request, no images downloaded)."""
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['git', 'clone', '-q', '--depth', '1', '--filter=blob:none', '--no-checkout',
                        'https://github.com/PokeMiners/pogo_assets', tmp], check=True,
                       env=dict(os.environ, GIT_LFS_SKIP_SMUDGE='1'))
        out = subprocess.run(['git', '-C', tmp, 'ls-tree', '-r', '--name-only', 'HEAD', '--', ICON_DIR],
                             check=True, capture_output=True, text=True).stdout
    return {line.rsplit('/', 1)[-1] for line in out.splitlines()}


def candidates(e):
    """Icon names (without .icon.png) that exist for an entry, most specific first."""
    n, fid = e['num'], e['id']
    names = []
    if '_' in fid or e['form']:
        parts = fid.split('_')
        for k in range(len(parts)):
            suffix = '_'.join(parts[k:])
            names += [f'pm{n}.f{suffix}', f'pm{n}.c{suffix}']
    if e['cat'] == 'base':
        names.append(f'pm{n}')
    return [x for x in names if x + '.icon.png' in AVAILABLE]


# Readable names for icon-only costumes (otherwise the event code, e.g. "Spring 2020"). Lee can rename any entry
# with a "fix" in dex-extra.js, e.g. { "BLASTOISE_SPRING_2020_NOEVOLVE": { "form": "Pikachu Hat" } }.
COSTUME_NAMES = {'NIGHTCAP': 'Sleep Cap', 'JAN_2020': 'Party Hat 2020'}
WORDS = {'GOFEST': 'GO Fest', 'GOTOUR': 'GO Tour', 'TCG': 'TCG', 'PI': 'Pi', 'JAN': 'January', 'FEB': 'February'}


def icon_costumes(dex):
    """Costume icons (pm{dex}.c{CODE}) with no entry in dex.js: the game data drops old event costumes, but
    PokeMiners keeps their icons. Their id follows the game's own naming ({SPECIES}_{CODE}), so if the game data
    lists one again later, it is the same entry and anything logged on it stays."""
    base = {}
    for e in dex:
        if e['cat'] == 'base' and e['num'] not in base:
            base[e['num']] = e['id'][:-len('_NORMAL')] if e['id'].endswith('_NORMAL') else e['id']
    have = {}
    for e in dex:
        have.setdefault(e['num'], []).append(e['id'])
    out = {}
    for name in sorted(AVAILABLE):
        m = re.match(r'^pm(\d+)\.c([A-Z0-9_]+)\.icon\.png$', name)
        if not m or int(m.group(1)) not in base:
            continue
        num, code = int(m.group(1)), m.group(2)
        if any(i.endswith('_' + code) for i in have[num]):
            continue
        # the same costume can be listed twice, with and without _NOEVOLVE; keep one
        if code.endswith('_NOEVOLVE') and f'pm{num}.c{code[:-9]}.icon.png' in AVAILABLE:
            continue
        label = COSTUME_NAMES.get(code.replace('_NOEVOLVE', '')) or ' '.join(
            WORDS.get(w, w if w.isdigit() else w.title()) for w in code.split('_') if w != 'NOEVOLVE')
        out[f'{base[num]}_{code}'] = [num, label, code.endswith('NOEVOLVE')]
    return out


def get(url):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as err:
            if err.code == 404:
                return None
            if err.code == 429 and attempt < 5:
                time.sleep(5 * (attempt + 1))
                continue
            raise


def save(png, path):
    im = Image.open(io.BytesIO(png)).convert('RGBA')
    box = im.getbbox()  # GO icons carry lots of empty margin; trim it so small Pokémon stay visible
    if box:
        im = im.crop(box)
    im.thumbnail((SIZE, SIZE), Image.LANCZOS)
    im.save(path, 'WEBP', quality=82, method=6)


def fetch(e):
    fid = e['id']
    have_n = os.path.exists(os.path.join(OUT, fid + '.webp'))
    have_s = os.path.exists(os.path.join(OUT, fid + '.s.webp'))
    for name in candidates(e):
        png = None if have_n else get(BASE + name + '.icon.png')
        if png is None and not have_n:
            continue
        if png:
            save(png, os.path.join(OUT, fid + '.webp'))
        flags = 'n'
        if not have_s and name + '.s.icon.png' in AVAILABLE:
            spng = get(BASE + name + '.s.icon.png')
            if spng:
                save(spng, os.path.join(OUT, fid + '.s.webp'))
                have_s = True
        if have_s:
            flags += 's'
        # gender differences: a separate female icon (".g2"), normal and shiny
        for suffix, out, flag in (('.g2.icon.png', '.f.webp', 'f'), ('.g2.s.icon.png', '.f.s.webp', 'g')):
            path = os.path.join(OUT, fid + out)
            if not os.path.exists(path) and name + suffix in AVAILABLE:
                data = get(BASE + name + suffix)
                if data:
                    save(data, path)
            if os.path.exists(path):
                flags += flag
        return fid, flags
    return fid, ''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--retry', action='store_true')
    ap.add_argument('--all', action='store_true', help='re-check every entry (downloads only files that are missing)')
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    idx_path = os.path.join(OUT, 'index.js')
    old = {}
    if os.path.exists(idx_path):
        s = open(idx_path, encoding='utf-8').read()
        line = s.split('window.GOSPRITES = ')[1].split(';\n')[0]
        old = json.loads(line)
    AVAILABLE.update(list_icons())
    dex = load_dex()
    costumes = icon_costumes(dex)
    dex = dex + [{'id': cid, 'num': c[0], 'form': c[1], 'cat': 'costume'} for cid, c in costumes.items()]
    todo = [e for e in dex if a.retry or a.all or e['id'] not in old or old[e['id']] == 'n']
    result = {e['id']: old[e['id']] for e in dex if e['id'] in old}
    with ThreadPoolExecutor(4) as pool:
        for fid, flags in pool.map(fetch, todo):
            if flags:
                result[fid] = flags
            else:
                result.pop(fid, None)
    ordered = {e['id']: result[e['id']] for e in dex if e['id'] in result}

    # Gigantamax looks: one per species, saved as sprites/gmax-{dex}.webp (+ .s.webp)
    gmax = {}
    for n in sorted({e['num'] for e in dex}):
        name = f'pm{n}.fGIGANTAMAX'
        if name + '.icon.png' not in AVAILABLE:
            continue
        flags = ''
        for suffix, out in (('.icon.png', f'gmax-{n}.webp'), ('.s.icon.png', f'gmax-{n}.s.webp')):
            path = os.path.join(OUT, out)
            if not os.path.exists(path) and name + suffix in AVAILABLE:
                data = get(BASE + name + suffix)
                if data:
                    save(data, path)
            if os.path.exists(path):
                flags += 'n' if suffix == '.icon.png' else 's'
        if flags:
            gmax[n] = flags
    # one icon per Mega / Primal (Mega Gengar, Charizard X / Y, Primal Kyogre...): mega-{dex}-{letter}.webp
    # (the raid log shows a Mega boss with its Mega icon; Lee, 2026-12-19)
    megas = {}
    for e in dex:
        if not e.get('mega') or e['num'] in megas:
            continue
        keys = e['megas'] if len(e.get('megas') or []) >= 2 else (list((e.get('ms') or {}).keys())[:1] or ['M'])
        got = {}
        for k in keys:
            name = f"pm{e['num']}.fPRIMAL" if e.get('primal') else f"pm{e['num']}.fMEGA" + ('' if k == 'M' else '_' + k)
            flags = ''
            for suffix, out, flag in (('.icon.png', '', 'n'), ('.s.icon.png', '.s', 's')):
                path = os.path.join(OUT, f"mega-{e['num']}-{k}{out}.webp")
                if not os.path.exists(path) and name + suffix in AVAILABLE:
                    data = get(BASE + name + suffix)
                    if data:
                        save(data, path)
                if os.path.exists(path):
                    flags += flag
            if flags:
                got[k] = flags
        if got:
            megas[e['num']] = got
    costumes = {cid: c for cid, c in costumes.items() if cid in ordered}
    with open(idx_path, 'w', encoding='utf-8') as f:
        f.write('// Generated by tools/fetch_sprites.py: which icons exist (n = normal, s = shiny, f = female, g = female shiny).\n')
        f.write('window.GOSPRITES = ' + json.dumps(ordered, separators=(',', ':')) + ';\n')
        f.write('window.GOSPRITES_GMAX = ' + json.dumps(gmax, separators=(',', ':')) + ';\n')
        f.write('window.GOSPRITES_MEGA = ' + json.dumps(megas, separators=(',', ':')) + ';\n')
        f.write('// costumes with an icon but no game-data entry: id -> [dex, label, no-evolve]\n')
        f.write('window.GOCOSTUMES = ' + json.dumps(costumes, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'{len(costumes)} costumes added from icons; Megas with their own icon: {megas}')
    missing = [e['id'] for e in dex if e['id'] not in ordered]
    print(f'{len(gmax)} Gigantamax icons.')
    print(f'{len(ordered)} of {len(dex)} entries have an icon; {sum("s" in v for v in ordered.values())} have a shiny icon.')
    print(f'{len(missing)} without their own icon:', ', '.join(missing[:80]))


if __name__ == '__main__':
    main()
