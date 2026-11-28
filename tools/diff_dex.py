"""Compares two dex.js files and writes a plain-language summary (used by the daily data refresh).

Usage: python3 tools/diff_dex.py OLD_DEX NEW_DEX OUT_MD
Exit code 0 = the Pokémon list changed, 1 = nothing changed (only the build date).
"""
import json, sys


def load(path):
    s = open(path, encoding='utf-8').read()
    arr = json.loads(s[s.index('window.GODEX = ') + len('window.GODEX = '):].rstrip().rstrip(';'))
    return {e['id']: e for e in arr}


old, new = load(sys.argv[1]), load(sys.argv[2])
label = lambda e: e['name'] + (f" ({e['form']})" if e['form'] else '')
added = [label(new[i]) for i in new if i not in old]
removed = [label(old[i]) for i in old if i not in new]
changed = [label(new[i]) for i in new if i in old and new[i] != old[i]]
if not (added or removed or changed):
    sys.exit(1)
out = ['The daily check found new Pokémon GO game data. Merge this to update the Catalog.', '']
for title, xs in (('New entries', added), ('Changed entries', changed), ('Removed entries', removed)):
    if xs:
        out.append(f'**{title} ({len(xs)}):** ' + ', '.join(xs[:60]) + (' …' if len(xs) > 60 else ''))
        out.append('')
out.append('_Changed entries usually mean new stats, a new shadow form, or a new Mega._')
open(sys.argv[3], 'w', encoding='utf-8').write('\n'.join(out) + '\n')
