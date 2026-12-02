"""Builds dex.js (the baked Pokémon list GO Tool uses) from the Pokémon GO game master.

Usage:
    python3 tools/build_dex.py --gm latest.json --names pokemon_species_names.csv --gm-date 2026-08-28

Sources (both public):
  - Game master: https://raw.githubusercontent.com/alexelgt/game_masters/master/GAME_MASTER.json
    (same format as PokeMiners' latest/latest.json, which stalled at 2026-08-28; either works)
  - English names: https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species_names.csv

Anything the game master is missing or wrong about goes in dex-extra.js, which the app merges in
on top of this file, so a late game-master update never blocks Lee.
"""
import argparse, csv, json, os, re, datetime

REGIONAL = {'ALOLA': 'Alolan', 'GALARIAN': 'Galarian', 'HISUIAN': 'Hisuian', 'PALDEA': 'Paldean'}
TYPES = lambda t: t.replace('POKEMON_TYPE_', '').title() if t else None
GENS = [(151, 1), (251, 2), (386, 3), (493, 4), (649, 5), (721, 6), (809, 7), (905, 8), (1025, 9)]


def gen_of(n):
    if n in (808, 809):  # Meltan / Melmetal are Gen 7 by number but GO-only; keep by number
        return 7
    for top, g in GENS:
        if n <= top:
            return g
    return 9


def form_label(species_id, form):
    """'RATTATA_ALOLA' -> 'Alolan', 'PIKACHU_FALL_2019' -> 'Fall 2019'."""
    rest = form[len(species_id) + 1:] if form.startswith(species_id + '_') else form
    words = rest.split('_')
    out = []
    for w in words:
        out.append(REGIONAL.get(w, w.title() if not w.isdigit() else w))
    return ' '.join(out)


def mega_stats(r):
    out = {}
    for o in r.get('tempEvoOverrides', []):
        tid, st = o.get('tempEvoId', ''), o.get('stats') or {}
        if not tid.startswith(('TEMP_EVOLUTION_MEGA', 'TEMP_EVOLUTION_PRIMAL')) or not st.get('baseAttack'):
            continue
        k = tid.replace('TEMP_EVOLUTION_MEGA', '').replace('TEMP_EVOLUTION_PRIMAL', '').lstrip('_') or 'M'
        types = [x for x in (TYPES(o.get('typeOverride1')), TYPES(o.get('typeOverride2'))) if x] or \
            [x for x in (TYPES(r.get('type')), TYPES(r.get('type2'))) if x]
        out[k] = {'s': [st.get('baseAttack'), st.get('baseDefense'), st.get('baseStamina')], 't': types}
        # the extra "plus" charged move this Mega knows (Mega Finale, Sept 2026; a move id in moves.js)
        if o.get('specialMove'):
            out[k]['pm'] = o['specialMove']
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--gm', required=True)
    ap.add_argument('--names', required=True)
    ap.add_argument('--gm-date', default='', help='date of the game master (latest/timestamp.txt), YYYY-MM-DD')
    ap.add_argument('--source', default='alexelgt game master')
    ap.add_argument('--out', default='dex.js')
    a = ap.parse_args()

    names = {}
    with open(a.names, encoding='utf-8') as f:
        for row in csv.DictReader(f):
            if row['local_language_id'] == '9':
                names[int(row['pokemon_species_id'])] = row['name']

    gm = json.load(open(a.gm, encoding='utf-8'))
    costume = set()
    for t in gm:
        fs = t['data'].get('formSettings')
        if fs:
            for fm in fs.get('forms', []):
                if fm.get('isCostume'):
                    costume.add(fm['form'])

    genders = {}
    for t in gm:
        g = t['data'].get('genderSettings')
        if g and t['templateId'].startswith('SPAWN_'):
            gg = g.get('gender', {})
            genders.setdefault(g['pokemon'], 'n' if gg.get('genderlessPercent') else
                               ('mf' if gg.get('malePercent') and gg.get('femalePercent') else
                                ('m' if gg.get('malePercent') else 'f')))

    # moves: raid/gym (moveSettings) and PvP (combatMove) numbers
    moves = {}
    NAME_FIX = {'FUTURESIGHT': 'Future Sight'}   # move ids the game spells as one word
    def mname(mid):
        return NAME_FIX.get(mid) or ' '.join(w.title() for w in mid.replace('_FAST', '').split('_'))
    for t in gm:
        d = t['data']
        ms = d.get('moveSettings')
        if ms:
            mid = str(ms.get('movementId'))
            m = moves.setdefault(mid, {'n': mname(mid), 't': TYPES(ms.get('pokemonType')), 'f': mid.endswith('_FAST')})
            m['pve'] = [ms.get('power', 0), ms.get('energyDelta', 0), ms.get('durationMs', 0)]
        cm = d.get('combatMove')
        if cm and isinstance(cm.get('uniqueId'), str):
            mid = cm['uniqueId']
            m = moves.setdefault(mid, {'n': mname(mid), 't': TYPES(cm.get('type')), 'f': mid.endswith('_FAST')})
            m['pvp'] = [cm.get('power', 0), cm.get('energyDelta', 0), cm.get('durationTurns', 0) + 1 if m['f'] else 0]
    # a Mega's plus move (id TEMP_EVOLUTION_MEGA_..._POKEMON_X) only has an effect name (vfxName); it's named after the
    # regular move with the same effect plus "+" ("myst_fire" -> Mystical Fire+), else the effect name in title case
    by_vfx = {}
    for t in gm:
        x = t['data'].get('moveSettings')
        if x and x.get('vfxName') and not str(x.get('movementId', '')).startswith(('TEMP_EVOLUTION_', 'VN_BM_')):
            by_vfx.setdefault(x['vfxName'], mname(str(x['movementId'])))
    for t in gm:
        x = t['data'].get('moveSettings') or t['data'].get('combatMove')
        mid = x and str(x.get('movementId') or x.get('uniqueId') or '')
        if mid and mid.startswith('TEMP_EVOLUTION_') and x.get('vfxName'):
            moves[mid]['n'] = by_vfx.get(x['vfxName'], ' '.join(w.title() for w in x['vfxName'].split('_'))) + '+'
    # Max moves (Max Battles): the Max Attack is named by the fast move's type; a Gigantamax uses its own G-Max move
    # (and Crowned Zacian/Zamazenta and Eternatus their signature one). The game only has effect names (vfxName,
    # e.g. "gmax_vinelash"), so words are split here; a new one falls back to title case until added to MAX_WORDS.
    MAX_WORDS = {'overgrowth': 'Overgrowth', 'steelspike': 'Steelspike', 'airstream': 'Airstream', 'vinelash': 'Vine Lash',
                 'goldrush': 'Gold Rush', 'chistrike': 'Chi Strike', 'foamburst': 'Foam Burst', 'windrage': 'Wind Rage',
                 'stonesurge': 'Stonesurge', 'stun_shock': 'Stun Shock', 'steelsurge': 'Steelsurge', 'drumsolo': 'Drum Solo',
                 'hydrosnipe': 'Hydrosnipe', 'oneblow': 'One Blow', 'rapidflow': 'Rapid Flow', 'behemoth_blade': 'Behemoth Blade',
                 'behemoth_bash': 'Behemoth Bash', 'dynamax_cannon': 'Dynamax Cannon', 'centiferno': 'Centiferno'}
    def max_name(vfx):
        pre, rest = (('G-Max ', vfx[5:]) if vfx.startswith('gmax_') else ('' if vfx.startswith('max_dynamax') or
                     vfx.startswith('max_behemoth') else 'Max ', vfx[4:]))
        return pre + MAX_WORDS.get(rest, ' '.join(w.title() for w in rest.split('_')))
    vfx = {}
    for t in gm:
        ms = t['data'].get('moveSettings')
        if ms and str(ms.get('movementId', '')).startswith('VN_BM_') and ms.get('vfxName'):
            vfx[ms['movementId']] = (max_name(ms['vfxName']), TYPES(ms.get('pokemonType')), ms['vfxName'].startswith('gmax_'))
    gomax = {'types': {}, 'species': {}}
    for t in gm:
        d = t['data']
        for m in (d.get('breadMoveMappings') or {}).get('mappings', []):
            if m.get('move') in vfx:
                gomax['types'][TYPES(m['type'])] = vfx[m['move']][0]
        for m in (d.get('sourdoughMoveMappingSettings') or {}).get('mappings', []):
            if m.get('move') in vfx:
                n, ty, g = vfx[m['move']]
                gomax['species'][m.get('form') or m['pokemonId']] = {'n': n, 't': ty, 'gmax': g}
    cpm = []
    for t in gm:
        pl = t['data'].get('playerLevel')
        if pl and pl.get('cpMultiplier'):
            cpm = pl['cpMultiplier']

    # species that can reach Mega level 4 ("Super Max"); added to the game a few at a time
    super_max = {t['data']['megaEvoLevelSettings'].get('pokemonId') for t in gm
                 if t['templateId'].startswith('MEGA_EVOLUTION_LEVEL_4_') and 'megaEvoLevelSettings' in t['data']}

    by_species = {}
    for t in gm:
        p = t['data'].get('pokemonSettings')
        if not p:
            continue
        m = re.match(r'^V(\d{4})_POKEMON_', t['templateId'])
        if not m:
            continue
        num = int(m.group(1))
        by_species.setdefault(p['pokemonId'], {'num': num, 'rows': []})['rows'].append(p)

    entries = []
    for sid, s in by_species.items():
        rows = s['rows']
        formed = [r for r in rows if r.get('form')]
        # drop the formless duplicate when the species has real form rows
        if formed:
            rows = [r for r in formed if not re.search(r'_(SHADOW|PURIFIED|S)$', r['form'])]
        is_regional = lambda f: any('_' + k in f for k in REGIONAL)
        has_normal = any(r.get('form', '').endswith('_NORMAL') for r in rows)
        base_form = None
        if not has_normal and rows:
            plain = [r for r in rows if not is_regional(r.get('form') or '')]
            base_form = (plain or rows)[0].get('form') or ''
        seen = set()
        for r in rows:
            form = r.get('form') or ''
            if form in seen:
                continue
            seen.add(form)
            if form in costume or (re.search(r'_20\d\d', form) and not is_regional(form)):
                costume.add(form)
            if not form or form.endswith('_NORMAL') or form == base_form:
                cat, label = 'base', ''
            elif is_regional(form) and form not in costume:
                cat, label = 'regional', form_label(sid, form)
            elif form in costume:
                cat, label = 'costume', form_label(sid, form)
            else:
                cat, label = 'form', form_label(sid, form)
            if cat == 'base' and form and not form.endswith('_NORMAL'):
                label = form_label(sid, form)
            st = r.get('stats', {})
            # species with more than one Mega (Charizard / Mewtwo / Raichu X and Y, later Z Megas): each has its own
            # Mega level. 'megas' lists them by letter ('M' = the plain Mega), only when there are two or more.
            temps = [o.get('tempEvoId', '') for o in r.get('tempEvoOverrides', []) if o.get('tempEvoId', '').startswith('TEMP_EVOLUTION_MEGA')]
            megas = sorted({t.replace('TEMP_EVOLUTION_MEGA', '').lstrip('_') or 'M' for t in temps}, key=lambda k: (k != 'M', k))
            entries.append({
                'id': form or sid,
                'num': s['num'],
                'name': names.get(s['num'], sid.replace('_', ' ').title()),
                'form': label,
                'cat': cat,
                'gen': gen_of(s['num']),
                'types': [x for x in (TYPES(r.get('type')), TYPES(r.get('type2'))) if x],
                'cls': (r.get('pokemonClass') or '').replace('POKEMON_CLASS_', '').lower() or None,
                'shadow': 'shadow' in r,
                'mega': bool(r.get('tempEvoOverrides')),
                'primal': any(o.get('tempEvoId') == 'TEMP_EVOLUTION_PRIMAL' for o in r.get('tempEvoOverrides', [])),
                'sm': sid in super_max,
                **({'megas': megas} if len(megas) > 1 else {}),
                # each Mega's / Primal's own stats and types, by the same letter as 'megas' ('M' = plain Mega or
                # Primal). Used for 'While Mega Evolved' and Mega Edition leagues (level scaled to fit the cap).
                **({'ms': ms} if (ms := mega_stats(r)) else {}),
                'stats': [st.get('baseAttack'), st.get('baseDefense'), st.get('baseStamina')],
                'g': genders.get(sid, 'mf'),
                'fe': not any('evolution' in b for b in r.get('evolutionBranch', [])),
                'fs': not r.get('parentPokemonId'),  # first stage: doesn't evolve from anything (Little Cup)
                'fm': [m for m in r.get('quickMoves', []) if isinstance(m, str)],
                'cm': [m for m in r.get('cinematicMoves', []) if isinstance(m, str)],
                'efm': [m for m in r.get('eliteQuickMove', []) if isinstance(m, str)],
                'ecm': [m for m in r.get('eliteCinematicMove', []) if isinstance(m, str)],
            })

    order = {'base': 0, 'regional': 1, 'form': 2, 'costume': 3}
    entries.sort(key=lambda e: (e['num'], order[e['cat']], e['form']))
    meta = {'built': datetime.date.today().isoformat(), 'gameData': a.gm_date or None, 'source': a.source, 'count': len(entries)}
    with open(a.out, 'w', encoding='utf-8') as f:
        f.write('// Generated by tools/build_dex.py. Do not edit by hand; put fixes in dex-extra.js.\n')
        f.write('window.GODEX_META = ' + json.dumps(meta) + ';\n')
        f.write('window.GODEX = [\n')
        f.write(',\n'.join(json.dumps(e, ensure_ascii=False, separators=(',', ':')) for e in entries))
        f.write('\n];\n')
    # Return (Purified) and Frustration (Shadow) aren't in any species' move list; the log form adds them by kind
    used = {m for e in entries for k in ('fm', 'cm', 'efm', 'ecm') for m in e[k]} | {'RETURN', 'FRUSTRATION'}
    used |= {x['pm'] for e in entries for x in (e.get('ms') or {}).values() if x.get('pm')}
    with open(os.path.join(os.path.dirname(a.out) or '.', 'moves.js'), 'w', encoding='utf-8') as f:
        f.write('// Generated by tools/build_dex.py. Move stats: pve = [power, energy, ms] for raids/gyms,\n')
        f.write('// pvp = [power, energy, turns]. GOCPM[i] = CP multiplier at level 1 + i (whole levels).\n')
        f.write('window.GOMOVES = {\n')
        f.write(',\n'.join(json.dumps(k) + ':' + json.dumps(moves[k], separators=(',', ':')) for k in sorted(used) if k in moves))
        f.write('\n};\n')
        f.write('window.GOCPM = ' + json.dumps(cpm) + ';\n')
        f.write('// Max Attack names: types = by fast-move type; species = G-Max (gmax: true, Gigantamax only) or signature moves\n')
        f.write('window.GOMAX = ' + json.dumps(gomax, ensure_ascii=False, sort_keys=True) + ';\n')
    from collections import Counter
    print(meta, Counter(e['cat'] for e in entries))


if __name__ == '__main__':
    main()
