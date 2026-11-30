// Catalog view: one row per species/form, one box per variant Lee cares about.
(function () {
  // match(m): does a logged Pokémon count toward this box?
  // Completion is by functional kind (Lee, 2026-11-28): Regular, Shadow, Purified, Dynamax, Gigantamax.
  // Shiny and Lucky are cosmetic; they can be shown as extra boxes from Settings.
  const kindOf = (m) => m.kind || m.max || m.align || 'regular';
  const VARIANTS = [
    { key: 'normal', label: 'Regular', icon: 'kinds/regular.webp', match: (m) => kindOf(m) === 'regular' },
    { key: 'shadow', label: 'Shadow', icon: 'kinds/shadow.webp', applies: (e) => e.shadow, match: (m) => kindOf(m) === 'shadow' },
    { key: 'purified', label: 'Purified', icon: 'kinds/purified.webp', applies: (e) => e.shadow, match: (m) => kindOf(m) === 'purified' },
    { key: 'dynamax', label: 'Dynamax', icon: 'kinds/dynamax.webp', match: (m) => kindOf(m) === 'dynamax' },
    { key: 'gmax', label: 'Gigantamax', icon: 'kinds/gmax.webp', applies: (e) => !!(window.GOSPRITES_GMAX || {})[e.num], match: (m) => kindOf(m) === 'gmax' },
    { key: 'shiny', label: 'Shiny', icon: 'kinds/shiny.webp', extra: true, match: (m) => m.shiny },
    { key: 'lucky', label: 'Lucky', icon: 'kinds/lucky.webp', extra: true, match: (m) => m.lucky },
    { key: 'bb', label: 'Best Buddy', icon: 'kinds/buddy.webp', extra: true, match: (m) => m.bb },
    // PvP leagues: a role a Pokémon plays, not a kind. They have their own progress line.
    { key: 'gl', label: 'Great League', icon: 'gbl/great.webp', league: PvP.LEAGUES[0], applies: (e) => leagueShown(e, PvP.LEAGUES[0]),
      match: (m, e) => leagueMatch(m, e, PvP.LEAGUES[0]) },
    { key: 'ul', label: 'Ultra League', icon: 'gbl/ultra.webp', league: PvP.LEAGUES[1], applies: (e) => leagueShown(e, PvP.LEAGUES[1]),
      match: (m, e) => leagueMatch(m, e, PvP.LEAGUES[1]) },
    { key: 'lc', label: 'Little Cup', icon: 'gbl/little.webp', league: PvP.LEAGUES[2], applies: (e) => leagueShown(e, PvP.LEAGUES[2]),
      match: (m, e) => leagueMatch(m, e, PvP.LEAGUES[2]) },
  ];
  // A league box fills only from a logged Pokémon you've picked for that league (and whose CP fits the cap);
  // nothing fills it on its own, and it can't be ticked by hand (Lee, 2026-11-30).
  // A species below the league's minimum max CP only gets the box once one of its logged Pokémon is picked for it.
  function leagueMatch(m, e, L) {
    const cpOk = m.cp === '' || m.cp == null || Number(m.cp) <= L.cap;
    return (m.leagues || []).includes(L.tag) && cpOk;
  }
  function leagueShown(e, L) {
    return PvP.fits(e, L) || (PvP.allowed(e, L) && monsOf(e.id).some((m) => (m.leagues || []).includes(L.tag)));
  }
  const CATS = [
    { key: 'base', label: 'Main form of each Pokémon' },
    { key: 'regional', label: 'Regional forms (Alolan, Galarian…)' },
    { key: 'form', label: 'Other forms (Unown letters, Castform, Deoxys…)' },
    { key: 'costume', label: 'Costumes and event hats' },
  ];
  const PAGE = 120;
  const X = window.GODEX_EXTRA || {};
  const hidden = new Set(X.hide || []);
  // costumes that only exist as icons (old event costumes the game data no longer lists, see fetch_sprites.py):
  // a copy of the species' main entry under the costume's own id
  const firstOf = {};
  window.GODEX.forEach((e) => { if (e.cat === 'base' && !firstOf[e.num]) firstOf[e.num] = e; });
  const known = new Set(window.GODEX.concat(X.add || []).map((e) => e.id));
  const iconCostumes = Object.entries(window.GOCOSTUMES || {}).filter(([id, c]) => !known.has(id) && firstOf[c[0]])
    .map(([id, [num, form, noEvolve]]) => Object.assign({}, firstOf[num], { id, form, cat: 'costume', fe: noEvolve || firstOf[num].fe, fromIcon: true }));
  const DEX = window.GODEX.concat(X.add || [], iconCostumes).filter((e) => !hidden.has(e.id))
    .map((e) => Object.assign({ form: '', cat: 'base', types: [], shadow: false, mega: false }, e, (X.fix || {})[e.id]));
  DEX.sort((a, b) => a.num - b.num);
  const BYID = {};
  DEX.forEach((e) => { BYID[e.id] = e; });
  const $ = (id) => document.getElementById(id);
  let naMode = false;
  // display filters (Lee, 2026-11-30): generations (any of the picked ones) and kinds (must have every picked box).
  // Regional forms count in their species' generation; Meltan and Melmetal are in Gen VII (gen in dex.js).
  const genSel = new Set(), kindSel = new Set();
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  function chipsUI() {
    const gens = [...new Set(DEX.map((e) => e.gen))].sort((a, b) => a - b);
    $('genChips').innerHTML = `<span class="chips-lbl">Gen</span><button class="chip${genSel.size ? '' : ' on'}" data-gen="">All</button>`
      + gens.map((g) => `<button class="chip${genSel.has(g) ? ' on' : ''}" data-gen="${g}" title="Generation ${ROMAN[g] || g}">${ROMAN[g] || g}</button>`).join('');
    const act = activeVariants();
    [...kindSel].forEach((k) => { if (!act.some((v) => v.key === k)) kindSel.delete(k); });
    $('kindChips').innerHTML = `<span class="chips-lbl">Only</span><button class="chip${kindSel.size ? '' : ' on'}" data-kind="">All</button>`
      + act.map((v) => `<button class="chip k${kindSel.has(v.key) ? ' on' : ''}${v.league ? ' lg' : ''}" data-kind="${v.key}" title="Only Pokémon that have a ${v.label} box">${kindIcon(v)}<span>${v.label}</span></button>`).join('');
  }
  function onChip(ev) {
    const b = ev.target.closest('.chip'); if (!b) return;
    const toggle = (set, val) => { if (val === '') set.clear(); else if (set.has(val)) set.delete(val); else set.add(val); };
    if ('gen' in b.dataset) toggle(genSel, b.dataset.gen === '' ? '' : Number(b.dataset.gen));
    if ('kind' in b.dataset) toggle(kindSel, b.dataset.kind);
    chipsUI(); render();
  }
  let shown = PAGE;

  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9♀♂]+/g, ' ').trim();
  DEX.forEach((e) => { e._q = norm(`${e.name} ${e.form} ${e.num} #${String(e.num).padStart(3, '0')}`); });

  // icons: an entry's own icon, else its species' main icon
  const SPR = window.GOSPRITES || {};
  const mainIcon = {};
  DEX.forEach((e) => {
    if (!SPR[e.id]) return;
    const cur = mainIcon[e.num];
    if (!cur || (e.cat === 'base' && cur.cat !== 'base')) mainIcon[e.num] = e;
  });
  // the list always shows the regular (non-shiny) picture (Lee, 2026-11-30)
  function iconHTML(e) {
    const src = SPR[e.id] ? e : mainIcon[e.num];
    if (!src) return `<span class="ico none">#${e.num}</span>`;
    return `<img class="ico" loading="lazy" alt="" src="sprites/${encodeURIComponent(src.id)}.webp">`;
  }

  // Which boxes count, in order of priority:
  //   1. the kind must exist for this Pokémon (e.g. Shadow only where a shadow form exists)
  //   2. a per-species choice on the species page: 'on' (always count) or 'off' (never count)
  //   3. Settings: the kind is switched on, and if "fully evolved only" is set, the Pokémon is fully evolved
  function exists(e, v) { return !v.applies || v.applies(e); }
  function byDefault(e, v) {
    const S = Store.settings();
    if (!S.variants[v.key]) return false;
    if ((S.finalOnly || {})[v.key] && e.fe === false && !(v.league && v.league.young)) return false;
    return true;
  }
  function applies(e, v) {
    if (!exists(e, v)) return false;
    const sp = (Store.settings().species || {})[e.num] || {};
    if (sp[v.key] === 'on') return true;
    if (sp[v.key] === 'off') return false;
    return byDefault(e, v);
  }
  // kinds that could show anywhere (switched on globally, or forced on for some species)
  function activeVariants() {
    const S = Store.settings();
    const forced = new Set(Object.values(S.species || {}).flatMap((o) => Object.keys(o).filter((k) => o[k] === 'on')));
    return VARIANTS.filter((x) => S.variants[x.key] || forced.has(x.key));
  }

  // a box is "have" when ticked by hand or when a logged Pokémon matches it
  function monsOf(id) { return Store.mons().filter((m) => m.entry === id); }
  // League boxes ignore hand ticks (older saves may have some; they're kept in the save but no longer count).
  function state(e, v) {
    const manual = Store.get(e.id, v.key);
    const mons = monsOf(e.id).filter((m) => v.match(m, e));
    const count = mons.length;
    return { na: manual === 'na', count, mons, have: (manual === 1 && !v.league) || count > 0 };
  }
  // At-a-glance marks on a box (Lee, 2026-11-30), from the logged Pokémon that fill it:
  //   top:     a league box whose Pokémon has an IV rank at or under the "top rank" setting (default 100)
  //   trained: one of them is fully powered up for its job (MonPage.trained: battle-ready for its league, else level 50)
  function marks(e, v, st) {
    const out = { top: null, trained: false };
    if (!st.count || !window.MonPage) return out;
    const limit = Number(Store.settings().topRank) || 100;
    for (const m of st.mons) {
      if (v.league && !v.league.noRank) {
        const r = MonPage.rankFor(e, m, v.league);
        if (r && r.rank <= limit && (!out.top || r.rank < out.top)) out.top = r.rank;
      }
      if (MonPage.trained(e, m, v.league)) out.trained = true;
    }
    return out;
  }

  // a box counts toward completion if the variant applies and isn't marked "doesn't exist"
  function status(e, leagues) {
    let need = 0, have = 0;
    for (const v of activeVariants()) {
      if (!!v.league !== !!leagues) continue; // kinds and leagues are counted separately
      if (!applies(e, v)) continue;
      const st = state(e, v);
      if (st.na) continue;
      need++; if (st.have) have++;
    }
    return { need, have, done: need > 0 && have === need };
  }

  function filtered() {
    const q = norm($('search').value || '');
    const kinds = activeVariants().filter((v) => kindSel.has(v.key));
    const show = $('showFilter').value;
    const cats = Store.settings().cats;
    return DEX.filter((e) => {
      if (!cats[e.cat]) return false;
      if (genSel.size && !genSel.has(e.gen)) return false;
      // a kind filter keeps only Pokémon whose box for it counts (owned or not; "doesn't exist" ones are left out)
      if (kinds.length && !kinds.every((v) => applies(e, v) && Store.get(e.id, v.key) !== 'na')) return false;
      if (q && !q.split(' ').every((w) => e._q.includes(w))) return false;
      if (show !== 'all') { const s = status(e); if (show === 'done' ? !s.done : s.done) return false; }
      return true;
    });
  }

  // Each kind / league shows as its picture (img/kinds, img/gbl); the name is in the tooltip.
  function kindIcon(v, cls) {
    return v.icon ? `<img class="k-ico${cls ? ' ' + cls : ''}" src="img/${v.icon}" alt="" draggable="false">` : v.label;
  }
  // A Pokémon or move type as its game icon (img/types), the name in the tooltip
  function typeIcon(t, cls) {
    return t ? `<img class="t-ico${cls ? ' ' + cls : ''}" src="img/types/${String(t).toLowerCase()}.webp" alt="${t}" title="${t}" draggable="false">` : '';
  }
  function cellHTML(e, v) {
    if (!applies(e, v)) return `<span class="cell gap${v.league ? ' lg' : ''}" aria-hidden="true"></span>`; // keeps every kind in its own column
    const st = state(e, v);
    const mk = st.na ? {} : marks(e, v, st);
    const cls = (st.na ? 'na' : st.have ? 'have' : '') + (mk.trained ? ' trained' : '') + (mk.top ? ' top' : '');
    const badge = st.count ? ` <span class="cnt">${st.count}</span>` : st.have ? '' : '';
    const tip = `${v.label}${st.na ? ": doesn't exist" : st.have ? ': have' : ''}${st.count ? ` (${st.count} logged)` : ''}`
      + `${mk.top ? ` · IV rank #${mk.top}` : ''}${mk.trained ? ' · fully trained' : ''}${v.league && !st.count && !st.na ? ' · pick a logged one for this league on its page' : ''}`;
    const ok = st.have && !st.na ? '<span class="ok">✓</span>' : '';
    const top = mk.top ? `<span class="top-rk">#${mk.top}</span>` : '';
    return `<button class="cell ${cls}${v.league ? ' lg' : ''}" data-id="${e.id}" data-v="${v.key}" title="${tip}" aria-label="${tip}">${kindIcon(v)}${ok}${top}${badge}</button>`;
  }

  function rowHTML(e) {
    const s = status(e);
    const tag = e.cls ? `<span class="tag">${e.cls === 'ultra_beast' ? 'Ultra Beast' : e.cls === 'mythic' ? 'Mythical' : 'Legendary'}</span>` : '';
    return `<div class="row-e ${s.done ? 'done' : ''}" data-row="${e.id}">
      <button class="open" data-open="${e.id}" title="See and log your ${e.name}">${iconHTML(e)}<div class="who"><span class="num">#${String(e.num).padStart(4, '0')}</span><b>${e.name}</b>
        ${e.form ? `<span class="form"> · ${e.form}</span>` : ''}${tag}${monsOf(e.id).length ? `<span class="tag logged">${monsOf(e.id).length} logged</span>` : ''}</div></button>
      <div class="cells" style="--cols:${activeVariants().length}">${activeVariants().map((v) => cellHTML(e, v)).join('')}</div></div>`;
  }

  function render(keepPage) {
    if (!keepPage) shown = PAGE;
    const list = filtered();
    $('list').innerHTML = list.slice(0, shown).map(rowHTML).join('') || '<p class="more">Nothing matches.</p>';
    $('more').innerHTML = list.length > shown ? `Showing ${shown} of ${list.length}. <button class="btn ghost" id="moreBtn">Show more</button>` : '';
    progress();
  }

  function progress() {
    const cats = Store.settings().cats;
    let need = 0, have = 0, done = 0, total = 0, lneed = 0, lhave = 0;
    for (const e of DEX) {
      if (!cats[e.cat]) continue;
      const s = status(e); need += s.need; have += s.have; total++; if (s.done) done++;
      const l = status(e, true); lneed += l.need; lhave += l.have;
    }
    const pct = need ? Math.round((have / need) * 1000) / 10 : 0;
    $('pfill').style.width = pct + '%';
    $('ptext').textContent = `${have.toLocaleString()} of ${need.toLocaleString()} boxes (${pct}%) · ${done.toLocaleString()} of ${total.toLocaleString()} entries complete`;
    const lpct = lneed ? Math.round((lhave / lneed) * 1000) / 10 : 0;
    $('lprogress').hidden = !lneed;
    $('lfill').style.width = lpct + '%';
    $('ltext').textContent = `Leagues: ${lhave.toLocaleString()} of ${lneed.toLocaleString()} (${lpct}%)`;
  }

  function refreshRow(id) {
    const e = BYID[id];
    const row = document.querySelector(`[data-row="${CSS.escape(id)}"]`);
    if (row && e) row.outerHTML = rowHTML(e);
  }

  function onCell(btn) {
    const id = btn.dataset.id, v = btn.dataset.v;
    const cur = Store.get(id, v);
    const e = BYID[id];
    if (naMode) Store.set(id, v, cur === 'na' ? null : 'na');
    else if (cur === 'na') return; // greyed out: only changeable in "doesn't exist" mode
    else if (state(e, VARIANTS.find((x) => x.key === v)).count) { MonPage.open(e); return; } // filled by logged Pokémon
    else if (VARIANTS.find((x) => x.key === v).league) { MonPage.open(e); return; } // leagues fill only from a picked Pokémon
    else Store.set(id, v, cur === 1 ? null : 1);
    refreshRow(id);
    progress();
  }

  // ---- Event check ----
  const PREFIX = { alolan: 'Alolan', galarian: 'Galarian', hisuian: 'Hisuian', paldean: 'Paldean' };
  const VWORDS = { shiny: 'shiny', shadow: 'shadow', purified: 'purified', lucky: 'lucky', dynamax: 'dynamax', gigantamax: 'gmax', gmax: 'gmax' };
  function eventCheck(text) {
    const items = text.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
    const out = [];
    for (const raw of items) {
      let words = norm(raw).split(' ');
      let only = null, region = null;
      words = words.filter((w) => {
        if (VWORDS[w]) { only = VWORDS[w]; return false; }
        if (PREFIX[w]) { region = PREFIX[w]; return false; }
        return true;
      });
      const name = words.join(' ');
      let cands = DEX.filter((e) => norm(e.name) === name);
      if (!cands.length) cands = DEX.filter((e) => norm(e.name).startsWith(name));
      if (region) cands = cands.filter((e) => e.form.startsWith(region));
      else cands = cands.filter((e) => e.cat === 'base');
      if (!cands.length) { out.push(`<div class="ev-item">❓ <b>${raw}</b>: couldn't find it</div>`); continue; }
      const e = cands[0];
      const vs = activeVariants().filter((v) => applies(e, v) && (!only || v.key === only));
      if (only && !vs.length) { out.push(`<div class="ev-item">${raw}: "${only}" isn't one of your tracked variants</div>`); continue; }
      const miss = vs.filter((v) => Store.get(e.id, v.key) !== 1 && Store.get(e.id, v.key) !== 'na').map((v) => v.label);
      const label = `${e.name}${e.form ? ' (' + e.form + ')' : ''}`;
      out.push(miss.length
        ? `<div class="ev-item ev-miss">✗ <b>${label}</b>: missing ${miss.join(', ')}</div>`
        : `<div class="ev-item ev-ok">✓ <b>${label}</b>: you have everything</div>`);
    }
    return out.join('') || '<p class="hint">Paste some names first.</p>';
  }

  // ---- Settings ----
  function settingsUI() {
    const s = Store.settings();
    const fo = s.finalOnly || {};
    $('variantOpts').innerHTML = `<table class="rules"><tr><th></th><th>Counts</th><th>Fully evolved only</th></tr>` +
      VARIANTS.map((v) => `<tr><td>${kindIcon(v, 'sm')}${v.label}${v.extra ? ' <span class="hint">(looks only)</span>' : ''}${v.league ? ` <span class="hint">(PvP, ${v.league.cap.toLocaleString()} CP)</span>` : ''}</td>
        <td><input type="checkbox" data-sv="${v.key}" ${s.variants[v.key] ? 'checked' : ''} aria-label="${v.label} counts"></td>
        <td>${v.league && v.league.young ? '<span class="hint">unevolved only</span>' : `<input type="checkbox" data-sf="${v.key}" ${fo[v.key] ? 'checked' : ''} ${s.variants[v.key] ? '' : 'disabled'} aria-label="${v.label} fully evolved only">`}</td></tr>`).join('') +
      `</table><p class="hint">You can also change this for a single Pokémon from its own page. League boxes fill only from a logged Pokémon you pick for that league.</p>
      <label class="top-set">League boxes get a gold <span class="top-rk demo">#</span> mark when the Pokémon picked for them has an IV rank of
        <input type="number" min="1" max="4096" data-st="topRank" value="${Number(s.topRank) || 100}" aria-label="Top rank"> or better.</label>
      <p class="hint">A gold border means it's fully trained: battle-ready for its league, or level 50.</p>`;
    $('catOpts').innerHTML = CATS.map((c) => `<label><input type="checkbox" data-sc="${c.key}" ${s.cats[c.key] ? 'checked' : ''}> ${c.label}</label>`).join('');
    const m = window.GODEX_META || {};
    $('dexInfo').textContent = `Pokémon list: ${m.count} entries from the ${m.source}` + (m.gameData ? `, game data dated ${m.gameData}` : '') + `. Built ${m.built}.`;
  }

  function connUI(state) {
    const chip = $('connChip');
    if (Store.isLive()) { chip.textContent = 'Saved to folder ✓'; chip.className = 'chip live'; $('connectBtn').hidden = true; }
    else { chip.textContent = state === 'error' ? 'Folder lost: reconnect' : 'Saved in this browser only'; chip.className = 'chip'; $('connectBtn').hidden = false; }
  }

  // shared with pokemon.js
  const GMAX = window.GOSPRITES_GMAX || {};
  function iconSrc(e, shiny, gmax, female) {
    const g = gmax && GMAX[e.num];
    if (g) return `sprites/gmax-${e.num}${shiny && g.includes('s') ? '.s' : ''}.webp`;
    const src = SPR[e.id] ? e : mainIcon[e.num];
    if (!src) return null;
    const fl = SPR[src.id] || '';
    const fem = female && fl.includes(shiny ? 'g' : 'f');
    return `sprites/${encodeURIComponent(src.id)}${fem ? '.f' : ''}${shiny && fl.includes('s') ? '.s' : ''}.webp`;
  }
  window.Catalog = {
    kindIcon, typeIcon,
    DEX, BYID, VARIANTS, iconSrc, kindOf,
    formsOf: (num) => DEX.filter((e) => e.num === num),
    changed: (ids) => { ids.forEach(refreshRow); progress(); },
    rerender: () => render(true),
    exists, byDefault, applies,
  };

  // ---- wiring ----
  function init() {
    chipsUI();
    $('genChips').addEventListener('click', onChip);
    $('kindChips').addEventListener('click', onChip);
    ['search', 'showFilter'].forEach((id) => $(id).addEventListener('input', () => render()));
    $('list').addEventListener('click', (ev) => {
      const b = ev.target.closest('.cell'); if (b) return onCell(b);
      const o = ev.target.closest('[data-open]'); if (o) MonPage.open(BYID[o.dataset.open]);
    });
    $('more').addEventListener('click', (ev) => { if (ev.target.id === 'moreBtn') { shown += PAGE * 2; render(true); } });
    const setNa = (on) => { naMode = on; $('naBanner').hidden = !on; $('naModeBtn').classList.toggle('on', on); };
    $('naModeBtn').addEventListener('click', () => setNa(!naMode));
    $('naDone').addEventListener('click', () => setNa(false));
    $('eventBtn').addEventListener('click', () => $('eventDlg').showModal());
    $('eventRun').addEventListener('click', () => { $('eventOut').innerHTML = eventCheck($('eventText').value); });
    $('settingsBtn').addEventListener('click', () => { settingsUI(); $('settingsDlg').showModal(); });
    $('settingsDlg').addEventListener('change', (ev) => {
      const t = ev.target, s = Store.settings();
      if (t.dataset.sv) s.variants[t.dataset.sv] = t.checked;
      if (t.dataset.sf) (s.finalOnly = s.finalOnly || {})[t.dataset.sf] = t.checked;
      if (t.dataset.sc) s.cats[t.dataset.sc] = t.checked;
      if (t.dataset.st) s.topRank = Math.max(1, Math.min(4096, Number(t.value) || 100));
      if (t.dataset.sv || t.dataset.sf || t.dataset.sc || t.dataset.st) { Store.settingsChanged(); chipsUI(); render(); if (t.dataset.sv) settingsUI(); }
    });
    $('exportBtn').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([Store.exportJSON()], { type: 'application/json' }));
      a.download = `go-tool-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    });
    $('importFile').addEventListener('change', async (ev) => {
      const f = ev.target.files[0]; if (!f) return;
      try { Store.importJSON(await f.text()); } catch (e) { alert('That file is not a GO Tool backup.'); }
    });
    $('connectBtn').addEventListener('click', async () => {
      try { await Store.connect(); } catch (e) { if (e.name !== 'AbortError') alert(e.message); }
    });
    Store.on((ev) => { connUI(ev); if (ev === 'loaded') { chipsUI(); render(); } });
    Store.hasRemembered().then((r) => { if (r) $('connectBtn').textContent = 'Reconnect folder'; });
    connUI();
    render();
  }
  init();
})();
