// Species page + log form: every individual Pokémon Lee has logged, grouped by species.
//
// A logged Pokémon (Store.mons()) looks like:
// { uid, added, entry: dex id (form/costume),
//   kind: 'regular'|'shadow'|'purified'|'dynamax'|'gmax'      <- what counts for completion
//   nick, gender: 'm'|'f'|'', shiny, lucky, bb (Best Buddy)    <- looks
//   cp, iv: [atk, def, hp], level (its own level; a Best Buddy shows +1 while it's your buddy), fast, charged: [move, move|''],
//   mega: 0..4 (none/Base/High/Max/Super Max); for a species with several Megas (e.megas, e.g. ['X', 'Y']) one level
//         each: { X: 0..4, Y: 0..4 }. An older save's single number counts for every one of them until it's next edited.
//   maxMoves: [attack, guard, spirit]  <- growth
//   leagues: ['great'|'ultra'|'little'|'master'] (the one PvP league it is for, since 2026-11-29 one at most: its GBL roster
//            and, since 2026-11-30, the only thing that fills a Catalog league box),
//   tags: [..], notes }
window.MonPage = (function () {
  const MOVES = window.GOMOVES || {};
  const CPM = window.GOCPM || [];
  const MEGA = ['', 'Base', 'High', 'Max', 'Super Max'];
  // Max moves: Dynamax and Gigantamax Pokémon, plus a few that have them in their regular form
  // (Crowned Zacian, Crowned Zamazenta, Eternatus; flagged maxMoves in dex-extra.js)
  const hasMaxMoves = (e, kind) => kind === 'dynamax' || kind === 'gmax' || !!e.maxMoves;
  // The Max Attack's name (GOMAX in moves.js, from the game data): a Gigantamax uses its species' G-Max move, Crowned
  // Zacian/Zamazenta and Eternatus their signature move, anything else the Max move of its fast move's type.
  const GOMAX = window.GOMAX || { types: {}, species: {} };
  function maxAttack(e, kind, fast) {
    const sp = GOMAX.species[e.id] || GOMAX.species[e.id.replace(/_NORMAL$/, '')];
    if (sp && (!sp.gmax || kind === 'gmax')) return sp;
    const t = MOVES[fast] && MOVES[fast].t;
    return t && GOMAX.types[t] ? { n: GOMAX.types[t], t } : null;
  }
  // Crowned Zacian / Zamazenta and Eternatus call theirs just "Guard" and "Spirit" (Lee, 2026-11-30)
  const guardSpirit = (e) => (e.maxMoves ? ['Guard', 'Spirit'] : ['Max Guard', 'Max Spirit']);
  const tempLabel = (e) => (e.primal ? 'Primal' : 'Mega');
  // several Megas (Charizard / Mewtwo / Raichu X and Y; Z Megas later): one Mega level each
  const megaKeys = (e) => (e.megas && e.megas.length > 1 ? e.megas : null);
  const megaName = (k) => (k === 'M' ? 'Mega' : 'Mega ' + k);
  const megaLv = (m, k) => (m.mega && typeof m.mega === 'object' ? Number(m.mega[k]) || 0 : Number(m.mega) || 0);
  const megaIcon = (e, k, shiny) => { const f = ((window.GOSPRITES_MEGA || {})[e.num] || {})[k];
    return f ? `sprites/mega-${e.num}-${k}${shiny && f.includes('s') ? '.s' : ''}.webp` : null; };
  // the Megas (or Primal) a logged Pokémon can turn into, each with its Mega stats (PvP.megaOf) and its unlocked level.
  // all: include ones not unlocked yet (the log form shows them; the GBL roster only takes unlocked ones)
  const megaFull = (e, k) => (e.primal ? 'Primal ' + e.name : 'Mega ' + e.name + (k === 'M' ? '' : ' ' + k));
  function megaForms(e, m, all) {
    if (!canMega(e, m) || !e.ms) return [];
    const keys = megaKeys(e) || Object.keys(e.ms).slice(0, 1);
    return keys.map((k) => ({ k, me: PvP.megaOf(e, k), lv: megaKeys(e) ? megaLv(m, k) : megaLv(m), name: megaFull(e, k), icon: megaIcon(e, k, m.shiny) }))
      .filter((x) => x.me && (all || x.lv > 0));
  }
  // the Mega's extra "plus" charged move (a move id in moves.js), if it has one
  const plusMove = (e, k) => { const id = ((e.ms || {})[k] || {}).pm; return id && MOVES[id] ? id : null; };
  // Mega CP at its own level (+1 for a Best Buddy), when its IVs and level are in
  function megaCP(mg, m) {
    if (!m.iv || m.iv.some((x) => x === '' || x == null) || m.level === '' || m.level == null) return null;
    return PvP.cp(mg.me.stats, m.iv.map(Number), Number(m.level) + (m.bb ? 1 : 0)).toLocaleString('en-US');
  }
  // Mega level colour: pink, or Kyogre blue / Groudon red
  const megaSym = (e) => (e.primal ? (e.num === 382 ? 'primal-alpha' : 'primal-omega') : 'mega');
  // the card's Mega switch: shows the Mega icon; on, it names the Mega it's showing
  function megaSwitch(e, m, mg) {
    return `<span class="mg-toggle ${megaSym(e)}${mg ? ' on' : ''}" role="button" tabindex="0" data-mtoggle="${m.uid}"
      title="${mg ? 'Showing ' + esc(mg.name) + '. Click to switch' : 'Show it ' + (e.primal ? 'in Primal Reversion' : 'Mega Evolved')}"><img src="img/kinds/${megaSym(e)}.webp" alt="">${mg ? (mg.k === 'M' ? 'On' : mg.k) : 'Off'}</span>`;
  }
  // Return for Purified Pokémon, Frustration for Shadow ones (Lee, 2026-11-30): not in any species' own move list
  const KIND_MOVES = { purified: ['RETURN'], shadow: ['FRUSTRATION'] };
  const KINDS = { regular: 'Regular', shadow: 'Shadow', purified: 'Purified', dynamax: 'Dynamax', gmax: 'Gigantamax' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const moveName = (id) => (MOVES[id] && MOVES[id].n) || String(id || '').replace(/_FAST$/, '').toLowerCase().replace(/(^|_)(\w)/g, (_, a, b) => (a ? ' ' : '') + b.toUpperCase());
  let current = null; // species entry the page is showing
  const megaView = {};  // uid -> Mega letter a card is showing Mega Evolved (not saved; every card starts regular)

  // ---- CP / level maths (from the game data) ----
  function cpmAt(level) {
    const i = Math.floor(level) - 1;
    if (level % 1 === 0) return CPM[i];
    return Math.sqrt((CPM[i] ** 2 + CPM[i + 1] ** 2) / 2);
  }
  function cpOf(e, iv, level) {
    const [a, d, s] = e.stats, m = cpmAt(level);
    return Math.max(10, Math.floor((a + iv[0]) * Math.sqrt(d + iv[1]) * Math.sqrt(s + iv[2]) * m * m / 10));
  }
  function levelsFor(e, iv, cp) {
    const out = [];
    for (let l = 1; l <= 51; l += 0.5) if (cpOf(e, iv, l) === cp) out.push(l);
    return out;
  }
  // Level a logged Pokémon is at, from its CP and IVs. A Best Buddy's CP may have been read while it was your
  // buddy (+1 level), so both readings are tried. -> [{ level, boosted }] with unique levels (max 50)
  function levelOptions(e, iv, cp, bb) {
    const seen = {}, out = [];
    for (const l of levelsFor(e, iv, cp)) {
      if (l <= 50 && !seen[l]) { seen[l] = 1; out.push({ level: l, boosted: false }); }
      if (bb && l - 1 >= 1 && !seen[l - 1]) { seen[l - 1] = 1; out.push({ level: l - 1, boosted: true }); }
    }
    return out.sort((a, b) => a.level - b.level);
  }

  // ---- dialogs ----
  function ensureDom() {
    if (document.getElementById('monDlg')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="monDlg" class="wide"><div class="dlg">
        <div class="mon-head" id="monHead"></div>
        <div class="row"><button class="btn" id="monAdd">+ Log a Pokémon</button>
          <button class="btn ghost" id="monClose">Close</button></div>
        <details class="counts" id="monCounts"><summary>What counts for this Pokémon</summary><div id="monRules"></div></details>
        <div id="monList" class="mon-list"></div>
      </div></dialog>
      <dialog id="editDlg" class="wide"><form class="dlg" id="editForm" autocomplete="off"></form></dialog>`);
    document.getElementById('monClose').onclick = () => document.getElementById('monDlg').close();
    document.getElementById('monAdd').onclick = () => edit(null);
    document.getElementById('monRules').addEventListener('change', onRule);
    document.getElementById('monList').addEventListener('click', (ev) => {
      // the Mega switch on a card flips it between regular and Mega Evolved (each Mega in turn) instead of opening it
      const t = ev.target.closest('[data-mtoggle]');
      if (t) {
        const m = Store.mons().find((x) => x.uid === t.dataset.mtoggle), e = m && (Catalog.BYID[m.entry] || current);
        const ks = e ? megaForms(e, m).map((x) => x.k) : [], i = ks.indexOf(megaView[m.uid]);
        megaView[m.uid] = ks[i + 1];   // regular -> first Mega -> second Mega -> regular
        render(); return;
      }
      const c = ev.target.closest('[data-uid]');
      if (c) edit(Store.mons().find((m) => m.uid === c.dataset.uid));
    });
  }

  function open(e) {
    ensureDom();
    current = e;
    render();
    const d = document.getElementById('monDlg');
    if (!d.open) d.showModal();
  }

  function render() {
    const e = current;
    const forms = Catalog.formsOf(e.num);
    const ids = new Set(forms.map((f) => f.id));
    const mons = Store.mons().filter((m) => ids.has(m.entry))
      .sort((a, b) => forms.findIndex((f) => f.id === a.entry) - forms.findIndex((f) => f.id === b.entry) || (b.cp || 0) - (a.cp || 0));
    const icon = Catalog.iconSrc(e);
    document.getElementById('monHead').innerHTML = `
      ${icon ? `<img class="ico big" src="${icon}" alt="">` : ''}
      <div><h2>${esc(e.name)} <span class="num">#${String(e.num).padStart(4, '0')}</span></h2>
      <div class="hint"><span class="types">${e.types.map((t) => `<span class="type">${Catalog.typeIcon(t)}${t}</span>`).join('')}</span> · Attack ${e.stats[0]} · Defense ${e.stats[1]} · HP ${e.stats[2]}</div>
      <div class="hint">${mons.length ? `${mons.length} logged` : 'Nothing logged yet.'}</div></div>`;
    document.getElementById('monList').innerHTML = mons.map(cardHTML).join('');
    rulesUI();
  }

  // per-species choice: follow Settings, always count, or never count
  function rulesUI() {
    const e = current;
    const sp = (Store.settings().species || {})[e.num] || {};
    const kinds = Catalog.VARIANTS.filter((v) => Catalog.exists(e, v));
    document.getElementById('monRules').innerHTML = `<table class="rules">${kinds.map((v) => {
      const def = Catalog.byDefault(e, v) ? 'counts' : 'doesn\u2019t count';
      return `<tr><td>${Catalog.kindIcon(v, 'sm')}${v.label}</td><td><select data-rule="${v.key}">
        ${opt('', `Same as Settings (${def})`, !sp[v.key])}${opt('on', 'Always count', sp[v.key] === 'on')}${opt('off', 'Don\u2019t count', sp[v.key] === 'off')}
      </select></td></tr>`;
    }).join('')}</table><p class="hint">Applies to all forms of ${esc(e.name)}.</p>`;
  }
  function onRule(ev) {
    const k = ev.target.dataset.rule; if (!k) return;
    const S = Store.settings();
    const all = S.species || (S.species = {});
    const sp = all[current.num] || (all[current.num] = {});
    if (ev.target.value) sp[k] = ev.target.value; else delete sp[k];
    if (!Object.keys(sp).length) delete all[current.num];
    Store.settingsChanged();
    Catalog.rerender();
    rulesUI();
  }

  // an empty, invisible Max Battles box keeps every card the same height (Lee, 2026-11-29)
  const MAX_PH = `<div class="max-box"><div class="mx-head">Max Battles</div><div class="mx-cols">${'<div class="mx-row"><span class="mx-name"><span>Max</span></span><span class="tanks"><i></i><i></i><i></i></span></div>'.repeat(3)}</div></div>`;
  function cardHTML(m) {
    const e = Catalog.BYID[m.entry] || current;
    const kind = Catalog.kindOf(m);
    const megas = megaForms(e, m), mg = megas.find((x) => x.k === megaView[m.uid]);
    const icon = (mg && mg.icon) || Catalog.iconSrc(e, m.shiny, kind === 'gmax', m.gender === 'f');
    const badges = [];
    const sex = m.gender === 'm' ? '♂' : m.gender === 'f' ? '♀' : '';
    const tags = (m.tags || []).map((t) => '#' + t);
    // fast move on its own line, the charged move(s) on the next
    const mv = (id) => `<span class="move">${Catalog.typeIcon(MOVES[id] && MOVES[id].t)}${esc(moveName(id))}</span>`;
    // three rows, each beside one IV bar: fast move / charged move / second charged move (its row stays, even if empty)
    // Mega Evolved, a Mega with a plus move shows it as a fourth row
    const ivs = ivRows(m), mvIds = [m.fast, (m.charged || [])[0], (m.charged || [])[1]], plus = mg && plusMove(e, mg.k);
    if (plus) mvIds.push(plus);
    const stats = ivs || mvIds.some(Boolean) ? `<div class="c-stats">${mvIds.map((id, i) =>
      `<span class="st-iv">${ivs ? ivs[i] || '' : ''}</span><span class="st-mv hint${id === plus ? ' plus' : ''}">${id ? mv(id) : ''}</span>`).join('')}</div>` : '';
    const maxm = hasMaxMoves(e, kind) && m.maxMoves && m.maxMoves.some(Boolean)
      ? maxLine(e, kind, m) : '';
    // card layout (grid): picture | name + CP, then IV bars beside fast / charged / 2nd charged move (c-stats, full width), then the Max Battles box (full width), then tags and notes; Mega level sits on the CP line and the rest
    const pic = `<span class="ico-wrap${kind !== 'regular' ? ' aura-' + kind : ''}">${icon ? `<img class="ico" src="${icon}" alt="">` : '<span class="ico none"></span>'}${m.shiny ? '<img class="mark shiny-mark" src="img/kinds/shiny.webp" alt="Shiny" title="Shiny">' : ''}${m.lucky ? '<img class="mark lucky-mark" src="img/kinds/lucky.webp" alt="Lucky" title="Lucky">' : ''}</span>`;
    const main = mainLeague(e, m);
    return `<button type="button" class="mon-card" data-uid="${m.uid}">
      <span class="c-pic">${pic}</span>
      <div class="c-head">
        <div class="c-name">${kind !== 'regular' ? `<span class="kind k-${kind}">${KINDS[kind]}</span> ` : ''}${m.bb ? '<img class="bb-ribbon" src="img/kinds/buddy.webp" alt="Best Buddy" title="Best Buddy">' : ''}<b${mg && m.nick ? ` title="${esc(m.nick)}"` : ''}>${esc(mg ? mg.name : m.nick || e.name)}</b>${sex ? ` <span class="sex ${m.gender}" title="${m.gender === 'm' ? 'Male' : 'Female'}">${sex}</span>` : ''}${e.form ? ` <span class="form">${esc(e.form)}</span>` : ''}</div>
        <div class="mon-stats">${mg ? `<b class="cp-mega ${megaSym(e)}" title="CP while ${mg.name.replace(/^Primal/, 'in Primal Reversion').replace(/^Mega/, 'Mega Evolved')}">CP ${megaCP(mg, m) || '?'}</b>` : m.cp ? `<b>CP ${m.cp}</b>` : ''}${megaPips(e, m)}${megas.length ? megaSwitch(e, m, mg) : ''}</div>
      </div>
      ${stats}
      <div class="c-bar">${levelBar(e, m, main)}</div>
      ${maxm ? `<div class="c-max">${maxm}</div>` : `<div class="c-max ph" aria-hidden="true">${MAX_PH}</div>`}
      <div class="c-rest">
        ${badges.length + tags.length ? `<div class="badges">${badges.map((b) => `<span class="tag">${esc(b)}</span>`).join('')}${tags.map((b) => `<span class="tag">${esc(b)}</span>`).join('')}</div>` : ''}
        ${m.notes ? `<div class="hint notes">${esc(m.notes)}</div>` : ''}
      </div></button>`;
  }

  const lvOk = (m) => m.cp !== '' && m.cp != null && m.iv.every((x) => x !== '' && x != null);
  function lvList(e, m) { return lvOk(m) ? levelOptions(e, m.iv.map(Number), Number(m.cp), m.bb) : []; }
  function lvText(m, lv) {
    const say = (o) => o.boosted ? `${o.level} (that CP was shown at ${o.level + 1}, while it was your buddy)` : `${o.level}`;
    return lv.length === 1 ? `Your CP and IVs mean level <b>${say(lv[0])}</b>.` : lv.length ? `Could be level ${lv.map(say).join(' or ')}.`
      : lvOk(m) ? 'Those numbers don\u2019t match any level. Double-check the CP and IVs.' : 'Enter CP and all three IVs and the level is worked out for you.';
  }
  function kindOk(e, k) {
    if (k === 'shadow' || k === 'purified') return e.shadow;
    if (k === 'gmax') return !!(window.GOSPRITES_GMAX || {})[e.num];
    return true;
  }

  // ---- PvP leagues: which ones it's for, CP check, IV rank ----
  const ivOk = (m) => m.iv && m.iv.every((x) => x !== '' && x != null);
  const fmt = (n) => n.toLocaleString('en-US');
  // bb: a Best Buddy is ranked among level-51 spreads (its boosted level while it's your buddy)
  function leagueRank(e, m, L, bb) { return ivOk(m) ? PvP.rank(e, m.iv.map(Number), L.cap, bb) : null; }
  function leagueHTML(e, m) {
    return PvP.LEAGUES.map((L) => {
      const top = PvP.maxCP(e, m.bb), fits = PvP.fits(e, L), auto = fits && top <= L.cap && !L.noColumn;
      // Ultra League makes no sense for a species that can't even pass the Great League cap
      if (!PvP.allowed(e, L) || (!fits && L.key === 'ul' && top <= PvP.LEAGUES[0].cap)) return '';
      const on = (m.leagues || []).includes(L.tag);
      const over = m.cp !== '' && m.cp != null && Number(m.cp) > L.cap;
      const r = leagueRank(e, m, L, m.bb), r0 = m.bb ? leagueRank(e, m, L) : null;
      const lines = [];
      if (L.noColumn) lines.push(`Pick it to put it on your ${L.name} roster.`);
      else if (!fits) lines.push(`Max CP ${fmt(top)} is low for ${L.name}, so it has no box unless you pick it.`);
      if (auto) lines.push(`Can never go over ${fmt(L.cap)} CP (max ${fmt(top)}). Pick it to fill its ${L.name} box and put it on your roster.`);
      else if (over) lines.push(`<span class="ev-miss">CP ${fmt(Number(m.cp))} is over the ${fmt(L.cap)} cap, so it won't count here.</span>`);
      if (L.noRank && !over && !L.noColumn) lines.push(`Pick it if you're keeping it for ${L.name} (${fmt(L.cap)} CP).`);
      if (on && !over) { const rd = PvP.ready(e, m, L);
        lines.push(rd.ok ? '<span class="ev-ok">Battle-ready.</span>' : rd.ok === false ? `Not battle-ready yet: ${rd.why}.` : `Battle-ready? ${rd.why[0].toUpperCase() + rd.why.slice(1)}.`); }
      if (!L.noRank) lines.push(r ? `IV rank <b>${fmt(r.rank)}</b> of ${fmt(r.of)}${m.bb ? ' as Best Buddy' : ''} (${r.pct}% of the best), best at level ${r.level} / CP ${fmt(r.cp)}.`
        + (r0 ? ` Without the buddy boost: rank ${fmt(r0.rank)} (${r0.pct}%).` : '')
        : ivOk(m) ? 'These IVs can’t get under the cap at any level.' : 'Enter all three IVs to see its rank.');
      return `<div class="lg-row${on ? ' on' : ''}">
        ${`<label class="chk"><input type="radio" name="lg" value="${L.tag}"${on ? ' checked' : ''}> <b>${L.name}</b></label>`}
        <div class="hint">${lines.join(' ')}</div></div>`;
    }).join('') + `<div class="lg-row"><label class="chk"><input type="radio" name="lg" value=""${(m.leagues || []).length ? '' : ' checked'}> <b>None</b></label></div>`;
  }
  // "While Mega Evolved": each Mega's types, stats (base + IVs), CP at its level, and in the Mega Edition leagues the
  // level/CP it's scaled down to and its IV rank as a Mega (Lee, 2026-12-02)
  function megaHTML(e, m) {
    const list = megaForms(e, m, true);
    if (!list.length) return '';
    const iv = ivOk(m) ? m.iv.map(Number) : null;
    const lv = m.level === '' || m.level == null ? null : Number(m.level) + (m.bb ? 1 : 0);
    return list.map(({ k, me, lv: ml, name, icon }) => {
      const st = me.stats.map((b, i) => `<span class="mg-st"><span class="hint">${['Attack', 'Defense', 'HP'][i]}</span> <b>${iv ? b + iv[i] : b}</b>${iv ? ` <span class="hint">(${b} + ${iv[i]})</span>` : ''}</span>`).join('');
      const now = iv && lv ? PvP.cp(me.stats, iv, lv) : null, pm = plusMove(e, k), P = pm && MOVES[pm];
      const rows = PvP.LEAGUES.filter((L) => L.tag !== 'little').map((L) => {
        const head = `<img class="t-ico" src="img/gbl/${L.tag}-mega.webp" alt=""><b>${L.name}: Mega Edition</b>`;
        if (!iv) return `<div class="mg-lg">${head} <span class="hint">Enter all three IVs to see this.</span></div>`;
        if (L.cap === Infinity) return `<div class="mg-lg">${head} <span class="hint">No cap${now ? `: CP <b>${fmt(now)}</b> at its level` : ''}.</span></div>`;
        const r = PvP.rank(me, iv, L.cap, m.bb), parts = [];
        if (lv) {
          const sc = PvP.megaScaled(me, iv, lv, L.cap);
          parts.push(sc.scaled ? `Scaled down to level <b>${sc.level}</b>, CP <b>${fmt(sc.cp)}</b>.` : `CP <b>${fmt(sc.cp)}</b> at its level, under the cap.`);
          const rd = PvP.megaReady(me, m, L);
          if (ml) parts.push(rd.ok ? '<span class="ev-ok">Battle-ready.</span>' : rd.need ? `Battle-ready at level ${rd.need}.` : '');
        } else parts.push('Add its level to see its scaled CP.');
        if (r) parts.push(`IV rank as a Mega <b>${fmt(r.rank)}</b> of ${fmt(r.of)} (${r.pct}% of the best), best at level ${r.level} / CP ${fmt(r.cp)}.`);
        return `<div class="mg-lg">${head} <span class="hint">${parts.join(' ')}</span></div>`;
      }).join('');
      return `<div class="mg-box${ml ? '' : ' locked'}">
        <div class="mg-head">${icon ? `<img class="mg-pic" src="${icon}" alt="">` : ''}<b>${esc(name)}</b> ${me.types.map((t) => Catalog.typeIcon(t, 'sm')).join('')}
          <span class="hint">${ml ? `${tempLabel(e)} level ${MEGA[ml]}` : `${tempLabel(e)} level not unlocked yet, so it can't join Mega Edition rosters`}</span></div>
        <div class="mg-stats">${st}${now ? `<span class="mg-st"><span class="hint">CP at level ${lv}</span> <b class="cp-mega ${megaSym(e)}">${fmt(now)}</b></span>` : ''}</div>
        ${P ? `<div class="mg-plus"><span class="hint">Extra charged move</span> <span class="move">${Catalog.typeIcon(P.t, 'sm')}<b>${esc(P.n)}</b></span>
          <span class="hint">Battle League: ${P.pvp ? `${P.pvp[0]} power, ${-P.pvp[1]} energy` : '?'} · Raids: ${P.pve ? `${P.pve[0]} power` : '?'}</span></div>` : ''}
        ${rows}</div>`;
    }).join('');
  }
  // short card badges: "GL #37" for the leagues it's for (or counts for on its own)
  // Max moves, in a Dynamax-coloured box (Max Battles only): each with its icon and 3 "energy tank" segments for its level
  function maxLine(e, kind, m) {
    const a = maxAttack(e, kind, m.fast);
    const row = (ico, n, x) => `<div class="mx-row${x ? '' : ' locked'}" title="${n}: ${x ? 'level ' + x : 'not unlocked'}">
      <span class="mx-name">${ico}<span>${n}</span></span><span class="tanks">${[1, 2, 3].map((i) => `<i class="${i <= x ? 'on' : ''}"></i>`).join('')}</span></div>`;
    const img = (f) => `<img class="t-ico" src="img/kinds/${f}.webp" alt="">`;
    return `<div class="max-box"><div class="mx-head"><img src="img/kinds/dynamax.webp" alt="">Max Battles</div><div class="mx-cols">
      ${row(a ? Catalog.typeIcon(a.t) : img('dynamax'), a ? a.n : 'Max Attack', Number(m.maxMoves[0]) || 0)}
      ${row(img('max-guard'), guardSpirit(e)[0], Number(m.maxMoves[1]) || 0)}
      ${row(img('max-spirit'), guardSpirit(e)[1], Number(m.maxMoves[2]) || 0)}</div></div>`;
  }

  // Mega / Primal level as a row of pips in the card's top-right corner (3, or 4 for Super Max species), filled up to
  // its level. Kyogre shows the Primal Alpha symbol, Groudon Primal Omega.
  // Shadow Pokémon can't Mega Evolve (Lee, 2026-11-29): no Mega level for them
  const canMega = (e, m) => !!e.mega && m.kind !== 'shadow';
  function megaPips(e, m) {
    if (!canMega(e, m)) return '';
    const n = e.sm ? 4 : 3;
    const sym = e.primal ? (e.num === 382 ? 'primal-alpha' : 'primal-omega') : 'mega';
    const pips = (lv) => Array.from({ length: n }, (_, i) => `<i class="${i < lv ? 'on' : ''}"><img src="img/kinds/${sym}.webp" alt=""></i>`).join('');
    const keys = megaKeys(e);
    if (!keys) {
      const lv = megaLv(m);
      return `<span class="mega-pips ${sym}" title="${tempLabel(e)} level: ${lv ? MEGA[lv] : 'not yet'}">${pips(lv)}</span>`;
    }
    // one row per Mega, stacked in the card's top-right corner: its letter, then its pips (Lee, 2026-11-30)
    return `<span class="mega-pips multi ${sym}">${keys.map((k) => {
      const lv = megaLv(m, k);
      return `<span class="mg-row" title="${megaName(k)} level: ${lv ? MEGA[lv] : 'not yet'}"><b class="mg-k">${k === 'M' ? '' : k}</b>${pips(lv)}</span>`;
    }).join('')}</span>`;
  }

  // Level bar under the CP: how far along it is toward its top level, like the CP arc in the game.
  // Ticked for a capped league (Little Cup, Great, Ultra): the top is the best level under that cap (the lowest cap if
  // several are ticked), coloured green / blue / yellow. Otherwise (or Master League) purple, up to level 50.
  const BAR = { little: 'lc', great: 'gl', ultra: 'ul' };
  // The one league a card shows: the lowest-cap ticked league whose cap it's still under (else the lowest ticked one,
  // marked over the cap), else Master League if ticked, else none. The level bar follows the same league.
  function mainLeague(e, m) {
    const ticked = PvP.LEAGUES.filter((L) => (m.leagues || []).includes(L.tag) && PvP.allowed(e, L));
    const capped = ticked.filter((L) => L.cap !== Infinity).sort((a, b) => a.cap - b.cap)
      .map((L) => ({ L, r: PvP.ready(e, m, L) }));
    return capped.find((x) => !x.r.over) || capped[0] || (ticked.find((L) => L.cap === Infinity) ? { L: PvP.LEAGUES.find((L) => L.cap === Infinity), r: {} } : null);
  }
  function levelBar(e, m, main) {
    const mark = main ? leagueMark(e, m, main) : '';
    if (m.level === '' || m.level == null) return main ? `<div class="lv-row">${mark}<span class="lv-txt">Add its level to see the bar</span></div>` : '';
    const lv = Number(m.level);
    let top = 50, cls = 'ml', what = 'max level';
    if (main && main.L.cap !== Infinity && main.r.need) { top = main.r.need; cls = BAR[main.L.tag]; what = `best for ${main.L.name}`; }
    const pct = Math.max(2, Math.min(100, (lv - 1) / Math.max(1, top - 1) * 100));
    const done = lv >= top;
    return `<div class="lv-row">${mark}<span class="lv-bar ${cls}${done ? ' full' : ''}" title="Level ${lv} of ${top} (${what})"><i style="width:${pct}%"></i></span>
      <span class="lv-txt">Lv <b>${lv}</b>/${top}${done ? ' ✓' : ''}</span></div>`;
  }
  // IV bar rows like the game's appraisal: Attack / Defense / HP out of 15, in three segments of 5; a 15 turns red
  function ivRows(m) {
    if (!m.iv || !m.iv.some((x) => x !== '' && x != null)) return null;
    return ['Atk', 'Def', 'HP'].map((n, i) => {
      const v = m.iv[i] === '' || m.iv[i] == null ? null : Number(m.iv[i]);
      return `<span class="iv-row" title="${['Attack', 'Defense', 'HP'][i]} IV: ${v == null ? 'not entered' : v + ' of 15'}"><span class="iv-n">${n}</span>
        <span class="iv-bar${v === 15 ? ' max' : ''}"><i style="width:${v == null ? 0 : v / 15 * 100}%"></i></span><b>${v == null ? '–' : v}</b></span>`;
    });
  }

  // The card's league mark, at the start of the level bar: the league's icon, then its rank pill (no rank for LC / ML)
  function leagueMark(e, m, { L, r }) {
    const over = !!(r && r.over), rk = !over && !L.noRank ? leagueRank(e, m, L, m.bb) : null;
    const tip = `${L.name}${over ? ': CP is over the cap' : rk ? `: IV rank #${rk.rank} of 4,096` : ''}`;
    return `<span class="lg-mark ${L.tag}${over ? ' over' : ''}" title="${tip}"><img src="img/gbl/${L.tag}.webp" alt="${L.short}">${over ? '<b>!</b>' : rk ? `<b>#${String(rk.rank).padStart(3, '0')}</b>` : ''}</span>`;
  }

  // ---- the log form ----
  function opt(v, label, sel) { return `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(label)}</option>`; }
  const maxName = (e, m) => { const a = maxAttack(e, m.kind, m.fast); return a ? `${Catalog.typeIcon(a.t, 'sm')}${a.n}` : 'Max Attack'; };
  const mvType = (id) => (MOVES[id] ? `${Catalog.typeIcon(MOVES[id].t, 'sm')}${MOVES[id].t}` : '');
  // kind: a Purified one also gets Return, a Shadow one Frustration
  function moveOpts(list, elite, sel, blank, kind) {
    const extra = (KIND_MOVES[kind] || []).filter((id) => !list.includes(id) && !elite.includes(id));
    const all = list.map((id) => [id, '']).concat(elite.map((id) => [id, ' ★ Elite TM']), extra.map((id) => [id, ` · ${KINDS[kind]}`]));
    return (blank ? opt('', blank, !sel) : '') + all.map(([id, tag]) => opt(id, moveName(id) + (MOVES[id] ? ` (${MOVES[id].t})` : '') + tag, id === sel)).join('');
  }

  function edit(m) {
    const isNew = !m;
    m = m ? JSON.parse(JSON.stringify(m)) : { entry: current.id, kind: 'regular', iv: ['', '', ''], charged: ['', ''], maxMoves: [0, 0, 0], leagues: [], tags: [] };
    m.kind = Catalog.kindOf(m); delete m.align; delete m.max;
    if ((m.leagues || []).length > 1) { const ml = mainLeague(Catalog.BYID[m.entry] || current, m); m.leagues = ml ? [ml.L.tag] : []; } // older saves could tick several
    const origEntry = m.entry;
    const f = document.getElementById('editForm');
    const forms = Catalog.formsOf(current.num);
    const draw = () => {
      const e = Catalog.BYID[m.entry] || current;
      if (!kindOk(e, m.kind)) m.kind = 'regular';
      const lv = lvList(e, m);
      f.innerHTML = `
        <h2>${isNew ? 'Log' : 'Edit'} ${esc(current.name)}</h2>
        <h3>Kind <span class="hint">(this is what counts toward completion)</span></h3>
        <div class="kinds">${Object.entries(KINDS).filter(([k]) => kindOk(e, k)).map(([k, label]) =>
          `<label class="kind-pick"><input type="radio" name="kind" value="${k}"${m.kind === k ? ' checked' : ''}> ${label}</label>`).join('')}</div>
        <h3>Looks</h3>
        <div class="grid">
          ${forms.length > 1 ? `<label class="full">Form / costume<select name="entry">${forms.map((x) => opt(x.id, x.form || 'Regular', x.id === m.entry)).join('')}</select></label>` : ''}
          ${e.g === 'mf' ? `<label>Gender<select name="gender">${opt('', '—', !m.gender)}${opt('m', '♂ Male', m.gender === 'm')}${opt('f', '♀ Female', m.gender === 'f')}</select></label>` : ''}
          <label>Nickname <input name="nick" value="${esc(m.nick)}" placeholder="optional"></label>
          <label class="chk"><input type="checkbox" name="shiny"${m.shiny ? ' checked' : ''}> Shiny</label>
          <label class="chk"><input type="checkbox" name="lucky"${m.lucky ? ' checked' : ''}> Lucky</label>
          <label class="chk"><input type="checkbox" name="bb"${m.bb ? ' checked' : ''}> Best Buddy</label>
        </div>
        <h3>Growth</h3>
        <div class="grid four">
          <label>CP <input name="cp" type="number" min="10" inputmode="numeric" value="${esc(m.cp)}"></label>
          <label>Attack IV <input name="iv0" type="number" min="0" max="15" inputmode="numeric" value="${esc(m.iv[0])}"></label>
          <label>Defense IV <input name="iv1" type="number" min="0" max="15" inputmode="numeric" value="${esc(m.iv[1])}"></label>
          <label>HP IV <input name="iv2" type="number" min="0" max="15" inputmode="numeric" value="${esc(m.iv[2])}"></label>
          <label>Level <input name="level" type="number" min="1" max="51" step="0.5" inputmode="decimal" value="${esc(m.level)}"></label>
          <div class="hint lvhint" id="lvHint">${lvText(m, lv)}</div>
        </div>
        <div class="grid">
          <label class="full"><span>Fast move <span class="mv-t" data-for="fast">${mvType(m.fast)}</span></span><select name="fast">${moveOpts(e.fm || [], e.efm || [], m.fast, '—')}</select></label>
          <label><span>Charged move <span class="mv-t" data-for="c0">${mvType(m.charged[0])}</span></span><select name="c0">${moveOpts(e.cm || [], e.ecm || [], m.charged[0], '—', m.kind)}</select></label>
          <label><span>Second charged move <span class="mv-t" data-for="c1">${mvType(m.charged[1])}</span></span><select name="c1">${moveOpts(e.cm || [], e.ecm || [], m.charged[1], 'Not unlocked', m.kind)}</select></label>
        </div>
        <h3>PvP league <span class="hint">(pick the one you're keeping it for)</span></h3>
        <div class="lg-box" id="lgBox">${leagueHTML(e, m)}</div>
        <div class="grid four">
          ${!canMega(e, m) ? '' : megaKeys(e) ? megaKeys(e).map((k) => `<label><span>${megaIcon(e, k) ? `<img class="t-ico sm mg-ico" src="${megaIcon(e, k)}" alt="">` : ''}${megaName(k)} level</span><select name="mega_${k}">${MEGA.slice(0, e.sm ? 5 : 4).map((x, i) => opt(i, x || 'None yet', megaLv(m, k) === i)).join('')}</select></label>`).join('')
            : `<label>${tempLabel(e)} level<select name="mega">${MEGA.slice(0, e.sm ? 5 : 4).map((x, i) => opt(i, x || 'None yet', megaLv(m) === i)).join('')}</select></label>`}
          ${hasMaxMoves(e, m.kind) ? ['Max Attack', ...guardSpirit(e)].map((n, i) => `<label title="${n}"><span${i ? '' : ' id="maxName"'}>${i ? `<img class="t-ico sm" src="img/kinds/${['', 'max-guard', 'max-spirit'][i]}.webp" alt="">${n}` : maxName(e, m)}</span><select name="mm${i}">${[0, 1, 2, 3].map((x) => opt(x, x ? 'Level ' + x : 'Not unlocked', Number(m.maxMoves[i]) === x)).join('')}</select></label>`).join('') : ''}
        </div>
        ${canMega(e, m) && e.ms ? `<h3>${e.primal ? 'During Primal Reversion' : 'While Mega Evolved'} <span class="hint">(Mega stats; in Mega Edition leagues its level is lowered to fit the cap)</span></h3>
        <div class="mg-wrap" id="megaBox">${megaHTML(e, m)}</div>` : ''}
        <h3>Notes</h3>
        <div class="grid">
          <label class="full">Tags <input name="tags" value="${esc((m.tags || []).join(', '))}" placeholder="e.g. Great League, raid attacker"></label>
          <label class="full">Notes <textarea name="notes" rows="2">${esc(m.notes)}</textarea></label>
        </div>
        <div class="row">
          <button type="submit" class="btn">Save</button>
          <button type="button" class="btn ghost" id="editCancel">Cancel</button>
          ${isNew ? '' : '<button type="button" class="btn danger" id="editDelete">Delete</button>'}
        </div>`;
      document.getElementById('editCancel').onclick = () => document.getElementById('editDlg').close();
      const del = document.getElementById('editDelete');
      if (del) del.onclick = () => {
        if (!confirm('Delete this Pokémon from your log?')) return;
        Store.deleteMon(m.uid); done();
      };
    };
    const read = () => {
      const fd = new FormData(f), g = (k) => (fd.get(k) == null ? '' : String(fd.get(k)).trim());
      const num = (k) => (g(k) === '' ? '' : Number(g(k)));
      if (fd.has('entry')) m.entry = g('entry');
      m.kind = g('kind') || 'regular';
      m.nick = g('nick'); m.gender = g('gender');
      m.shiny = fd.has('shiny'); m.lucky = fd.has('lucky'); m.bb = fd.has('bb');
      m.cp = num('cp'); m.iv = [num('iv0'), num('iv1'), num('iv2')]; m.level = num('level');
      m.fast = g('fast'); m.charged = [g('c0'), g('c1')];
      m.maxMoves = [0, 1, 2].map((i) => Number(g('mm' + i) || 0));
      const e = Catalog.BYID[m.entry] || current, keys = megaKeys(e);
      if (m.kind === 'shadow') m.mega = 0;
      else if (keys) { const old = m.mega; m.mega = {}; keys.forEach((k) => { m.mega[k] = fd.has('mega_' + k) ? Number(g('mega_' + k) || 0) : megaLv({ mega: old }, k); }); }
      else m.mega = fd.has('mega') ? Number(g('mega') || 0) : megaLv(m, (megaKeys(current) || [])[0]);
      m.leagues = fd.get('lg') ? [fd.get('lg')] : [];   // one league per Pokémon (Lee, 2026-11-29)
      m.tags = g('tags').split(',').map((t) => t.trim()).filter(Boolean);
      m.notes = g('notes');
    };
    const done = () => {
      document.getElementById('editDlg').close();
      Catalog.changed([origEntry, m.entry]);
      render();
    };
    // redraw when a choice changes what the form shows; fill the level when it's certain
    f.onchange = (ev) => {
      read();
      if (['entry', 'kind'].includes(ev.target.name)) return draw();
      const mt = f.querySelector(`.mv-t[data-for="${ev.target.name}"]`);
      if (mt) mt.innerHTML = mvType(ev.target.value);
      const mx = document.getElementById('maxName');
      if (mx && ev.target.name === 'fast') mx.innerHTML = maxName(Catalog.BYID[m.entry] || current, m);
      if (ev.target.name === 'level' || ev.target.name === 'lg') {
        document.getElementById('lgBox').innerHTML = leagueHTML(Catalog.BYID[m.entry] || current, m);
      }
      const mb = document.getElementById('megaBox');
      if (mb) mb.innerHTML = megaHTML(Catalog.BYID[m.entry] || current, m);
      if (['cp', 'iv0', 'iv1', 'iv2', 'bb'].includes(ev.target.name)) {
        const e = Catalog.BYID[m.entry] || current;
        const lv = lvList(e, m);
        if (lv.length === 1) { m.level = lv[0].level; f.elements.level.value = lv[0].level; }
        document.getElementById('lgBox').innerHTML = leagueHTML(e, m);
        document.getElementById('lvHint').innerHTML = lvText(m, lv);
        if (mb) mb.innerHTML = megaHTML(e, m);
      }
    };
    f.onsubmit = (ev) => {
      ev.preventDefault();
      read();
      Store.putMon(m);
      done();
    };
    draw();
    document.getElementById('editDlg').showModal();
  }

  // for the Catalog's at-a-glance marks:
  // rankFor: IV rank in a league (null if no rank, CP over the cap, or IVs missing)
  function rankFor(e, m, L) {
    if (L.noRank || (m.cp !== '' && m.cp != null && Number(m.cp) > L.cap)) return null;
    return leagueRank(e, m, L, m.bb);
  }
  // trained: fully powered up for its job. For a league box: battle-ready in that league. Otherwise: battle-ready in
  // the capped league it's picked for, else level 50 (a Best Buddy's own level 50, shown as 51 while it's your buddy).
  function trained(e, m, L) {
    if (L) return PvP.ready(e, m, L).ok === true;
    const main = mainLeague(e, m);
    if (main && main.L.cap !== Infinity) return main.r.ok === true;
    return m.level !== '' && m.level != null && Number(m.level) >= 50;
  }
  return { open, cpOf, levelsFor, rankFor, trained, megaForms };
})();
