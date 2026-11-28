"""Downloads Pokémon GO's own icons (normal + shiny) for every Catalog entry and saves small WebP copies.

Usage:  python3 tools/fetch_sprites.py            (only fetches what's missing; safe to re-run)
        python3 tools/fetch_sprites.py --retry    (also re-tries entries that had no icon last time)

Source: PokeMiners pogo_assets, "Images/Pokemon - 256x256/Addressable Assets", named
  pm{dex}.icon.png / pm{dex}.f{FORM}.icon.png, with ".s." before "icon" for shiny.
Writes sprites/{id}.webp, sprites/{id}.s.webp and sprites/index.js
  (window.GOSPRITES = { id: flags }: n = normal icon, s = shiny, f = female, g = female shiny).
Entries with no icon of their own fall back to the species' main icon in the app.
Needs Pillow (pip install pillow).
"""
import argparse, io, json, os, subprocess, sys, tempfile, time, urllib.request, urllib.error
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
    with open(idx_path, 'w', encoding='utf-8') as f:
        f.write('// Generated by tools/fetch_sprites.py: which icons exist (n = normal, s = shiny, f = female, g = female shiny).\n')
        f.write('window.GOSPRITES = ' + json.dumps(ordered, separators=(',', ':')) + ';\n')
        f.write('window.GOSPRITES_GMAX = ' + json.dumps(gmax, separators=(',', ':')) + ';\n')
    missing = [e['id'] for e in dex if e['id'] not in ordered]
    print(f'{len(gmax)} Gigantamax icons.')
    print(f'{len(ordered)} of {len(dex)} entries have an icon; {sum("s" in v for v in ordered.values())} have a shiny icon.')
    print(f'{len(missing)} without their own icon:', ', '.join(missing[:80]))


if __name__ == '__main__':
    main()
