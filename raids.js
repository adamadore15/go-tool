// Solo Raid log ("Solo Dex"): every solo raid attempt Lee makes, so returning bosses can be beaten faster.
// Two screens share this file:
//   - raid.html, the phone page: log an attempt on the spot in a few taps (boss, win/loss, time elapsed from the
//     summary screen, the boss's moves, optional weather and note). No team there (Lee screenshots it).
//   - the Raids tab in index.html (PC): the Solo Dex (one card per boss, best clear time first) and each boss's
//     attempts, where the team of 6 is filled in later from the logged Pokémon in the Catalog.
// All raids are solo, so there are no friendship or party fields (Lee, 2026-12-19).
// The two devices swap raids through RaidSync (sync.js).
//
// A raid (Store.raids()): { id, added, updated, date: 'YYYY-MM-DD',
//   boss: dex entry id, mega: '' | 'M' | 'X' | 'Y' (a Mega or Primal raid), shadow: true (a Shadow raid),
//   tier: '1' | '3' | 'mega' | 'legendary' (Lee's four, from Bulbapedia's Raid Battle (GO) table),
//   win: true | false, time: seconds elapsed (number, may have tenths) | '',
//   fast, charged: the boss's moves (ids in moves.js) | '', weather: key of WEATHER | '',
//   effects: [] | ['blade' | 'bash' | 'dpunch'] the adventure effect used, one at most (Dynamic Punch+ only in Mega raids),
//   team: [slot x6] (slot = { uid, mega?, snap: { cp, fast, charged } } a logged Pokémon, its moves and CP as they were
//         when the team was filled in | { entry, kind?: 'shadow', mega?, cp?, fast?, charged?: [] } a Pokémon picked
//         by name, with the CP and moves typed in by hand | null). One Mega at most per team (Lee).
//   shot: '' | 'pending' | gist id: a team screenshot taken on the phone, to be replaced by a real team on the PC
//         (the picture lives in Shots/its own gist, see sync.js),
//   note, from: 'phone' | 'pc' }
window.Raids = (function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MOVES = window.GOMOVES || {};
  const SPR = window.GOSPRITES || {};
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const WEATHER = [
    ['sunny', 'Sunny / Clear'], ['rainy', 'Rainy'], ['partly', 'Partly cloudy'], ['cloudy', 'Cloudy'],
    ['windy', 'Windy'], ['snow', 'Snow'], ['fog', 'Fog'],
  ];
  const WNAME = Object.fromEntries(WEATHER);
  // the game's weather icons (PokeMiners Images/Weather, day versions), in img/weather/
  const weatherIcon = (k, cls) => (k ? `<img class="w-ico ${cls || ''}" src="img/weather/${k}.webp" alt="${WNAME[k]}" title="${WNAME[k]}">` : '');
  const PHONE = !!document.body.dataset.phone;

  // ---- the Pokémon list: the Catalog's when it's on the page (PC), else built the same way (phone) ----
  const DEX = window.Catalog ? Catalog.DEX : (() => {
    const X = window.GODEX_EXTRA || {}, hidden = new Set(X.hide || []);
    return window.GODEX.concat(X.add || []).filter((e) => !hidden.has(e.id))
      .map((e) => Object.assign({ form: '', cat: 'base', types: [], shadow: false, mega: false }, e, (X.fix || {})[e.id]))
      .sort((a, b) => a.num - b.num);
  })();
  const BYID = window.Catalog ? Catalog.BYID : Object.fromEntries(DEX.map((e) => [e.id, e]));
  const mainIcon = {};
  DEX.forEach((e) => { if (SPR[e.id] && (!mainIcon[e.num] || e.cat === 'base' && mainIcon[e.num].cat !== 'base')) mainIcon[e.num] = e; });
  function icon(e, mega) {
    const mf = mega && ((window.GOSPRITES_MEGA || {})[e.num] || {})[mega];
    if (mf) return `sprites/mega-${e.num}-${mega}.webp`;
    if (window.Catalog) return Catalog.iconSrc(e);
    const src = SPR[e.id] ? e : mainIcon[e.num];
    return src ? `sprites/${encodeURIComponent(src.id)}.webp` : null;
  }
  // a boss's picture; a Shadow raid's boss gets the Catalog's dark Shadow aura (Lee: tell Shadow raids apart at a glance)
  const bossImg = (r, cls) => { const e = BYID[r.boss]; const pic = img(e ? icon(e, r.mega) : null, cls, '');
    return r.shadow ? `<span class="ico-wrap aura-shadow">${pic}</span>` : pic; };
  const shadowMark = (r) => (r.shadow ? '<img class="tier-ico shadow-mark" src="img/kinds/shadow.webp" alt="Shadow" title="Shadow raid">' : '');
  const img = (src, cls, alt) => src ? `<img class="${cls}" src="${src}" alt="${esc(alt || '')}" loading="lazy">` : `<span class="${cls} none">?</span>`;
  const moveName = (id) => (MOVES[id] && MOVES[id].n) || String(id || '').replace(/_FAST$/, '').toLowerCase().replace(/(^|_)(\w)/g, (_, a, b) => (a ? ' ' : '') + b.toUpperCase());
  // a move's type icon (img/types/, the same ones the Catalog uses), shown before its name
  const moveType = (id) => { const t = MOVES[id] && MOVES[id].t; return t ? `<img class="mt-ico" src="img/types/${t.toLowerCase()}.webp" alt="${esc(t)}" title="${esc(t)}">` : ''; };
  // which move types each weather boosts (the game's rule)
  const BOOST = { sunny: ['Fire', 'Grass', 'Ground'], rainy: ['Water', 'Electric', 'Bug'], partly: ['Normal', 'Rock'],
    cloudy: ['Fairy', 'Fighting', 'Poison'], windy: ['Dragon', 'Flying', 'Psychic'], snow: ['Ice', 'Steel'], fog: ['Dark', 'Ghost'] };
  // adventure effects Lee uses (2026-12-19); Dynamic Punch+ only exists in Mega raids
  const EFFECTS = [
    { k: 'blade', n: 'Behemoth Blade', t: 'Steel' },
    { k: 'bash', n: 'Behemoth Bash', t: 'Steel' },
    { k: 'dpunch', n: 'Dynamic Punch+', t: 'Fighting', mega: true },
  ];
  const typeImg = (t, cls) => `<img class="${cls || 'mt-ico'}" src="img/types/${t.toLowerCase()}.webp" alt="${t}">`;
  // pictures in img/effects/: {k}.webp = the Pokémon's Adventure Effect portrait, {k}-banner.webp = the effect's banner
  // (Zacian/Zamazenta from PokeMiners Images/AdventureEffect; Mega Mewtwo X and the Dynamic Punch+ banner from Lee)
  const fxPortrait = (x, cls) => `<img class="fx-por ${cls || ''}" src="img/effects/${x.k}.webp" alt="">`;
  const effectTags = (r) => (r.effects || []).map((k) => EFFECTS.find((x) => x.k === k)).filter(Boolean)
    .map((x) => `<span class="fx-tag" title="Adventure effect: ${x.n}">${fxPortrait(x)}${x.n}</span>`).join('');
  const boosted = (id, w) => !!(w && MOVES[id] && (BOOST[w] || []).includes(MOVES[id].t));
  // the boss's moves in a list; with the raid's weather, a boosted move is marked (Lee: for looking back, not while entering)
  const moveLine = (ids, w) => ids.filter(Boolean).map((id) => boosted(id, w)
    ? `<span class="mv-name boosted" title="Weather boosted (${WNAME[w]})">${moveType(id)}${esc(moveName(id))}</span>`
    : `<span class="mv-name">${moveType(id)}${esc(moveName(id))}</span>`).join(' ');
  const megaKeys = (e) => (e && e.ms ? (e.megas && e.megas.length > 1 ? e.megas : Object.keys(e.ms).slice(0, 1)) : []);
  const megaLabel = (e, k) => (e.primal ? 'Primal' : k === 'M' ? 'Mega' : 'Mega ' + k);
  const entryName = (e) => e.name + (e.form ? ` (${e.form})` : '');
  function bossName(r) {
    const e = BYID[r.boss];
    if (!e) return r.boss || '?';
    const base = r.mega ? (e.primal ? `Primal ${e.name}` : `Mega ${e.name}${r.mega === 'M' ? '' : ' ' + r.mega}`) : e.name;
    return (r.shadow ? 'Shadow ' : '') + base + (e.form ? ` (${e.form})` : '');
  }
  const bossKey = (r) => `${r.boss}|${r.mega || ''}|${r.shadow ? 1 : 0}`;

  // ---- raid tiers (Lee, 2026-12-19): only these four. Time limits from Bulbapedia's Raid Battle (GO) table. ----
  const TIERS = [
    { k: '1', name: 'One-star', short: '1★', limit: 180 },
    { k: '3', name: 'Three-star', short: '3★', limit: 180 },
    { k: 'mega', name: 'Mega', short: 'Mega', limit: 300 },
    { k: 'legendary', name: 'Legendary', short: 'Legendary', limit: 300 },
  ];
  const TIER = Object.fromEntries(TIERS.map((t) => [t.k, t]));
  // Ultra Beasts (and Necrozma) show the Ultra Wormhole instead of the Legendary egg (Lee's list)
  const ULTRA = new Set([793, 794, 795, 796, 797, 798, 799, 800, 803, 804, 805, 806]);
  // pictures in img/raids/ (Lee supplies them); a tier without one shows its name
  const TIER_PICS = new Set(['egg-1', 'egg-3', 'egg-mega', 'egg-legendary', 'ultra-wormhole']);
  function tierPic(k, e) { return k === 'legendary' && e && ULTRA.has(e.num) ? 'ultra-wormhole' : k ? 'egg-' + k : null; }
  function tierBadge(r, cls) {
    const t = TIER[r.tier];
    if (!t) return '';
    const e = BYID[r.boss], pic = tierPic(t.k, e);
    const name = t.k === 'legendary' && e && ULTRA.has(e.num) ? 'Ultra Beast' : t.name;
    return TIER_PICS.has(pic) ? `<img class="tier-ico ${cls || ''}" src="img/raids/${pic}.webp" alt="${name}" title="${name} raid">`
      : `<span class="tier-tag t-${t.k} ${cls || ''}" title="${name} raid">${t.k === 'legendary' && e && ULTRA.has(e.num) ? 'UB' : t.short}</span>`;
  }
  // a Mega raid is Mega; a Legendary, Mythical or Ultra Beast boss is Legendary; else the tier last used for that boss
  function autoTier(r) {
    const e = BYID[r.boss];
    if (!e) return '';
    if (r.mega) return 'mega';
    if (e.cls || ULTRA.has(e.num)) return 'legendary';
    const prev = Store.raids().filter((x) => x.boss === r.boss && x.tier && x.id !== r.id).sort((a, b) => ((b.updated || '') > (a.updated || '') ? 1 : -1))[0];
    return prev && prev.tier !== 'mega' ? prev.tier : '';
  }
  // how much of the tier's time limit the attempt used: green under half, amber to 80%, red past that
  function timeBar(r, big) {
    const t = TIER[r.tier];
    if (!t || r.time === '' || r.time == null) return '';
    const f = Math.min(1, r.time / t.limit), left = Math.max(0, t.limit - r.time);
    const lvl = f < 0.5 ? 'ok' : f < 0.8 ? 'mid' : 'hi';
    return `<span class="tbar ${lvl}${big ? ' big' : ''}" title="${fmtTime(r.time)} of ${fmtTime(t.limit)} (${Math.round(f * 100)}%), ${fmtTime(left)} left"><span style="width:${(f * 100).toFixed(1)}%"></span></span>${big ? `<span class="hint">${fmtTime(left)} left of ${fmtTime(t.limit)}</span>` : ''}`;
  }

  // ---- dates and times ----
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function dayLabel(s) {
    if (!s) return '';
    const [y, m, d] = s.split('-').map(Number);
    return `${MONTHS[m - 1]} ${d}${y !== new Date().getFullYear() ? ', ' + y : ''}`;
  }
  // "142" -> 102 s, "1:42" -> 102, "1:42.5" -> 102.5, "95" -> 95 (two digits or fewer = seconds)
  function parseTime(t) {
    t = String(t || '').trim().replace(',', '.');
    if (!t) return '';
    let m = t.match(/^(\d+):(\d{1,2}(?:\.\d+)?)$/);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
    m = t.match(/^(\d+)(\.\d+)?$/);
    if (!m) return null;
    const d = m[1], frac = m[2] ? Number(m[2]) : 0;
    if (d.length <= 2) return Number(d) + frac;
    return Number(d.slice(0, -2)) * 60 + Number(d.slice(-2)) + frac;
  }
  function fmtTime(s) {
    if (s === '' || s == null || isNaN(s)) return '';
    const whole = Math.floor(s + 1e-6), tenths = Math.round((s - whole) * 10);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}${tenths ? '.' + tenths : ''}`;
  }

  // ---- the Solo Dex: attempts grouped by boss ----
  function groups() {
    const map = new Map();
    for (const r of Store.raids()) {
      const k = bossKey(r);
      if (!map.has(k)) map.set(k, { key: k, boss: r.boss, mega: r.mega || '', shadow: !!r.shadow, list: [] });
      map.get(k).list.push(r);
    }
    for (const g of map.values()) {
      g.list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (a.added || '') < (b.added || '') ? 1 : -1));
      const wins = g.list.filter((r) => r.win && r.time !== '' && r.time != null);
      g.best = wins.length ? wins.reduce((a, b) => (b.time < a.time ? b : a)) : null;
      g.wins = g.list.filter((r) => r.win).length;
      g.last = g.list[0].date;
      g.noTeam = g.list.filter((r) => !hasTeam(r)).length;
    }
    return [...map.values()];
  }
  const hasTeam = (r) => (r.team || []).some(Boolean);
  // first-ever clear and each time the record was beaten, oldest first (for the record line on a boss page)
  function records(g) {
    const out = [];
    let best = Infinity;
    [...g.list].reverse().forEach((r) => { if (r.win && r.time !== '' && r.time < best) { best = r.time; out.push(r); } });
    return out;
  }

  // ---- boss search ----
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const CAT_ORDER = { base: 0, regional: 1, form: 2, costume: 3 };
  function searchBoss(q) {
    q = norm(q);
    if (!q) return [];
    const words = q.split(' ');
    const out = [];
    for (const e of DEX) {
      const n = norm(e.name), full = norm(e.name + ' ' + e.form);
      let score;
      if (String(e.num) === q) score = 0;
      else if (n === q) score = 1;
      else if (n.startsWith(q)) score = 2;
      else if (words.every((w) => full.includes(w))) score = 3;
      else continue;
      out.push([score * 10 + (CAT_ORDER[e.cat] || 0), e]);
    }
    return out.sort((a, b) => a[0] - b[0] || a[1].num - b[1].num).slice(0, 8).map((x) => x[1]);
  }
  // bosses fought lately, newest first: one tap to log another attempt
  function recentBosses(n) {
    const seen = new Set(), out = [];
    const all = Store.raids().slice().sort((a, b) => ((b.updated || '') > (a.updated || '') ? 1 : -1));
    for (const r of all) { const k = bossKey(r); if (!seen.has(k) && BYID[r.boss]) { seen.add(k); out.push(r); } if (out.length >= n) break; }
    return out;
  }

  // ---- team (PC): logged Pokémon from the Catalog, or any Pokémon typed by name ----
  const KIND_WORD = { shadow: 'Shadow ', purified: 'Purified ', dynamax: 'Dynamax ', gmax: 'G-Max ' };
  function monLabel(m, mega) {
    const e = BYID[m.entry];
    if (!e) return null;
    const kind = window.Catalog ? Catalog.kindOf(m) : m.kind || 'regular';
    const name = mega ? `${e.primal ? 'Primal ' + e.name : 'Mega ' + e.name + (mega === 'M' ? '' : ' ' + mega)}` : (KIND_WORD[kind] || '') + e.name;
    const moves = [m.fast, ...(m.charged || [])].filter(Boolean).map(moveName).join(', ');
    return `${m.nick ? m.nick + ' · ' : ''}${name}${e.form ? ` (${e.form})` : ''}${m.cp ? ` · CP ${m.cp}` : ''}${moves ? ` · ${moves}` : ''}`;
  }
  let pickCache = null;
  function pickList() {
    if (pickCache) return pickCache;
    const byLabel = new Map();
    const add = (label, slot) => { let l = label, n = 2; while (byLabel.has(l)) l = `${label} #${n++}`; byLabel.set(l, slot); };
    const mons = Store.mons().slice().sort((a, b) => (Number(b.cp) || 0) - (Number(a.cp) || 0));
    for (const m of mons) {
      const l = monLabel(m); if (l) add(l, { uid: m.uid });
      const e = BYID[m.entry];
      if (e && e.mega && Catalog.kindOf(m) !== 'shadow') {
        for (const k of megaKeys(e)) {
          const lv = m.mega && typeof m.mega === 'object' ? Number(m.mega[k]) || 0 : Number(m.mega) || 0;
          if (lv > 0) add(monLabel(m, k), { uid: m.uid, mega: k });
        }
      }
    }
    for (const e of DEX) add(entryName(e), { entry: e.id });
    return (pickCache = byLabel);
  }
  function slotLabel(slot) {
    if (!slot) return '';
    if (slot.uid) {
      const m = Store.mons().find((x) => x.uid === slot.uid);
      if (m) { for (const [l, s] of pickList()) if (s.uid === slot.uid && (s.mega || '') === (slot.mega || '')) return l; return monLabel(m, slot.mega) || '?'; }
      const x = slotInfo(slot);
      return x ? x.name + (x.cp ? ` · CP ${x.cp}` : '') : '(a Pokémon no longer logged)';
    }
    const e = BYID[slot.entry];
    return e ? (slot.kind === 'shadow' ? 'Shadow ' : '') + (slot.mega ? megaLabel(e, slot.mega) + ' ' : '') + entryName(e) : '?';
  }
  // typed text -> slot; "Shadow Machamp" and "Mega Gengar" are understood for Pokémon not logged yet
  function readSlot(text) {
    const t = String(text || '').trim();
    if (!t) return null;
    const hit = pickList().get(t);
    if (hit) return Object.assign({}, hit);
    let n = norm(t), kind = '', mega = '';
    if (n.startsWith('shadow ')) { kind = 'shadow'; n = n.slice(7); }
    if (n.startsWith('mega ') || n.startsWith('primal ')) { mega = 'M'; n = n.replace(/^(mega|primal) /, ''); const xy = n.match(/ (x|y)$/); if (xy) { mega = xy[1].toUpperCase(); n = n.slice(0, -2); } }
    const key = (s) => norm(s).split(' ').sort().join(' ');
    const want = key(n);
    const e = DEX.find((x) => key(x.name + ' ' + x.form) === want) || DEX.find((x) => key(x.name) === want && x.cat === 'base');
    if (!e) return undefined;
    const s = { entry: e.id };
    if (kind) s.kind = kind;
    if (mega && e.ms) s.mega = mega;
    return s;
  }
  function snapOf(slot) {
    if (!slot || !slot.uid) return slot;
    const m = Store.mons().find((x) => x.uid === slot.uid);
    if (!m) return slot;
    // the species and kind travel with the snapshot, since the phone has no logged Pokémon to look them up in
    return Object.assign({}, slot, { snap: { entry: m.entry, kind: window.Catalog ? Catalog.kindOf(m) : m.kind || 'regular',
      cp: m.cp || '', fast: m.fast || '', charged: (m.charged || []).filter(Boolean) } });
  }
  // teams saved before the snapshot carried the species: add it, so they show on the phone too
  function backfillSnaps() {
    for (const r of Store.raids()) {
      if (!(r.team || []).some((x) => x && x.uid && (!x.snap || !x.snap.entry) && Store.mons().some((m) => m.uid === x.uid))) continue;
      r.team = r.team.map((x) => {
        if (!x || !x.uid || (x.snap && x.snap.entry)) return x;
        const now = snapOf({ uid: x.uid }).snap;
        if (!now) return x;
        // keep the CP and moves as they were when the team was saved; only add the species and kind
        return Object.assign({}, x, { snap: Object.assign({}, now, x.snap || {}, { entry: now.entry, kind: now.kind }) });
      });
      Store.putRaid(r);
    }
  }
  function slotEntry(slot) {
    if (!slot) return null;
    const m = slot.uid ? Store.mons().find((x) => x.uid === slot.uid) : null;
    return BYID[m ? m.entry : slot.entry || (slot.snap && slot.snap.entry)] || null;
  }
  // CP while Mega Evolved (Lee): exact for a logged Pokémon with IVs and level (Mega stats at its own level, +1 for a
  // Best Buddy); otherwise worked out from its normal CP, assuming 15/15/15 (off by about 1%), and marked "≈".
  // Worked out on the PC (pvp.js) and kept in the slot as mcp / mcpEst, so the phone can show it too.
  function megaCP(s, e, m, cp) {
    if (!s.mega || !e || !e.ms || !e.ms[s.mega] || !window.PvP) return null;
    const ms = e.ms[s.mega].s;
    if (m && m.iv && m.iv.every((x) => x !== '' && x != null) && m.level !== '' && m.level != null) {
      return { cp: PvP.cp(ms, m.iv.map(Number), Number(m.level) + (m.bb ? 1 : 0)), est: false };
    }
    if (!cp || !e.stats) return null;
    const q = (st) => (st[0] + 15) * Math.sqrt((st[1] + 15) * (st[2] + 15));
    return { cp: Math.floor(Number(cp) * q(ms) / q(e.stats)), est: true };
  }
  // what a slot shows: species, kind, CP and moves (a logged Pokémon's snapshot, else what was typed in)
  function slotInfo(s) {
    if (!s) return null;
    const m = s.uid ? Store.mons().find((x) => x.uid === s.uid) : null;
    const e = BYID[m ? m.entry : s.entry || (s.snap && s.snap.entry)];
    if (!e) return null;
    const kind = m ? (window.Catalog ? Catalog.kindOf(m) : m.kind || 'regular') : s.kind || (s.snap && s.snap.kind) || 'regular';
    const snap = s.snap || (m ? { cp: m.cp, fast: m.fast, charged: m.charged } : s);
    let megas = [];
    if (kind !== 'shadow' && e.ms) {
      megas = megaKeys(e);
      if (m) megas = megas.filter((k) => (m.mega && typeof m.mega === 'object' ? Number(m.mega[k]) || 0 : Number(m.mega) || 0) > 0);
    }
    const live = megaCP(s, e, m, snap.cp);
    const mcp = live ? live.cp : s.mega && s.mcp ? s.mcp : '', mest = live ? live.est : !!s.mcpEst;
    return { e, m, kind, megas, cp: snap.cp || '', mcp, mest, fast: snap.fast || '', charged: (snap.charged || []).filter(Boolean),
      name: (s.mega ? (e.primal ? 'Primal ' : 'Mega ') : KIND_WORD[kind] || '') + e.name + (s.mega && s.mega !== 'M' ? ' ' + s.mega : '') + (e.form ? ` (${e.form})` : '') };
  }
  // "CP 3100" normally; for a Mega Evolved slot its Mega CP in the Mega pink, with the normal CP as a tooltip
  const cpText = (x) => (x.mcp ? `<span class="cp-mega" title="${x.cp ? 'CP ' + esc(x.cp) + ' before Mega Evolving' : ''}${x.mest ? ' (Mega CP estimated from it)' : ''}">CP ${x.mest ? '≈' : ''}${esc(x.mcp)}</span>` : x.cp ? `CP ${esc(x.cp)}` : '');
  const shotTag = (r) => (r.shot ? '<span class="tag shot" title="Team screenshot from the phone">📷 screenshot</span>' : '');
  function teamHTML(team, small) {
    const t = (team || []).filter(Boolean);
    if (!t.length) return '<span class="tag warn">needs team</span>';
    if (!small) return `<div class="team-view">${t.map((s) => { const x = slotInfo(s); return x ? `<div class="tv-mon">${img(icon(x.e, s.mega), 'ico sm', '')}<div><b>${esc(x.name)}</b>${x.cp || x.mcp ? ` <span class="hint">${cpText(x)}</span>` : ''}<div class="hint">${moveLine([x.fast, ...x.charged])}</div></div></div>` : ''; }).join('')}</div>`;
    return `<span class="r-team">${t.map((s) => { const e = slotEntry(s); return e ? img(icon(e, s.mega), small ? 'ico tiny' : 'ico sm', slotLabel(s)).replace('<img', `<img title="${esc(slotLabel(s))}"`) : ''; }).join('')}</span>`;
  }

  // a phone screenshot, made small enough to sync (about 150 KB) but still readable
  function shrink(file) {
    return new Promise((ok, bad) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const k = Math.min(1, 1400 / im.height, 900 / im.width);
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', 0.72));
      };
      im.onerror = () => { URL.revokeObjectURL(url); bad(new Error('That file isn’t a picture.')); };
      im.src = url;
    });
  }
  function dropShot(shot, id) {
    if (!shot) return;
    if (shot === 'pending') Shots.del(id); else if (window.RaidSync) RaidSync.trash(shot);
  }
  function loadShot(r, el) {
    if (!el) return;
    const src = r._shot || null;
    if (src) { el.src = src; return; }
    if (!window.RaidSync) return;
    RaidSync.shot(r).then((d) => { if (d) el.src = d; else el.replaceWith(Object.assign(document.createElement('span'), { className: 'hint', textContent: RaidSync.connected() ? 'The screenshot hasn’t arrived from the phone yet.' : 'Turn on phone sync to see the screenshot.' })); })
      .catch(() => el.replaceWith(Object.assign(document.createElement('span'), { className: 'hint', textContent: 'Couldn’t download the screenshot. Try again when online.' })));
  }

  // ---- the entry form (phone and PC) ----
  // opts: { team: show the team section (PC), back: a "← Back" button on top (phone), onDone(saved|null, 'deleted'?) }
  function form(host, raid, opts) {
    opts = opts || {};
    const isNew = !raid || !raid.id;
    let r = raid ? JSON.parse(JSON.stringify(raid)) : { date: today(), boss: '', mega: '', shadow: false, win: null, time: '', fast: '', charged: '', weather: '', note: '', team: [null, null, null, null, null, null] };
    if (!r.team) r.team = [];
    while (r.team.length < 6) r.team.push(null);
    let query = '';
    let focusSearch = opts.focus !== false;
    let pickSlot = null, pickQ = '';   // the team slot whose picker is open (PC)

    function bossPart() {
      const e = BYID[r.boss];
      if (!e) {
        return `<label class="big-label">Boss</label>
          <input id="rqSearch" class="big-input" type="search" placeholder="Type the boss's name" value="${esc(query)}" autocomplete="off" enterkeyhint="search">
          <div id="rqResults">${resultsHTML()}</div>`;
      }
      const megas = megaKeys(e);
      return `<label class="big-label">Boss</label>
        <div class="boss-pick">${bossImg(r, 'ico big')}<div class="boss-pick-name"><b>${esc(bossName(r))}</b><span class="num">#${e.num}</span></div>
          <button type="button" class="btn ghost" id="rqChange">Change</button></div>
        ${megas.length || e.shadow ? `<div class="seg-row">
          ${megas.length ? `<button type="button" class="pill${!r.mega ? ' on' : ''}" data-mega="">Normal</button>${megas.map((k) => `<button type="button" class="pill${r.mega === k ? ' on' : ''}" data-mega="${k}">${megaLabel(e, k)}</button>`).join('')}` : ''}
          ${e.shadow ? `<button type="button" class="pill shadow-pill${r.shadow ? ' on' : ''}" data-shadow="1"><img class="tier-ico" src="img/kinds/shadow.webp" alt="">Shadow raid</button>` : ''}
        </div>` : ''}
        <div class="hint">Raid tier</div>
        <div class="seg-row tiers">${TIERS.filter((t) => (t.k === 'mega') === !!r.mega).map((t) => `<button type="button" class="pill tier${r.tier === t.k ? ' on' : ''}" data-tier="${t.k}">${tierBadge({ tier: t.k, boss: r.boss })}<span>${t.k === 'legendary' && ULTRA.has(e.num) ? 'Ultra Beast' : t.name}</span></button>`).join('')}</div>`;
    }
    function resultsHTML() {
      const res = searchBoss(query);
      const rec = query ? [] : recentBosses(PHONE ? 8 : 10);
      return `<div class="boss-results">${res.map((x) => `<button type="button" class="boss-hit" data-pick="${esc(x.id)}">${img(icon(x), 'ico sm', '')}<span>${esc(x.name)}${x.form ? ` <span class="form">${esc(x.form)}</span>` : ''}</span><span class="num">#${x.num}</span></button>`).join('')}</div>
        ${rec.length ? `<div class="hint">Recent bosses</div><div class="boss-chips">${rec.map((x) => `<button type="button" class="boss-chip" data-again="${esc(bossKey(x))}">${bossImg(x, 'ico sm')}<span>${esc(bossName(x))}</span></button>`).join('')}</div>` : ''}`;
    }
    function movePills(list, sel, attr) {
      return list.map((id) => `<button type="button" class="pill mv${sel === id ? ' on' : ''}" data-${attr}="${esc(id)}">${moveType(id)}${esc(moveName(id))}</button>`).join('');
    }
    function draw() {
      const e = BYID[r.boss];
      const fast = e ? [...(e.fm || []), ...(e.efm || [])] : [], charged = e ? [...(e.cm || []), ...(e.ecm || [])] : [];
      if (r.fast && !fast.includes(r.fast)) fast.push(r.fast);
      if (r.charged && !charged.includes(r.charged)) charged.push(r.charged);
      const tl = parseTime(r.timeText != null ? r.timeText : fmtTime(r.time));
      host.innerHTML = `
        ${opts.back ? '<button type="button" class="btn ghost back" data-cancel="1">← Back</button>' : ''}
        ${opts.title !== false ? `<h2>${isNew ? 'Log a raid' : 'Edit raid'}</h2>` : ''}
        <section class="rq-sec">${bossPart()}</section>
        ${e ? `
        <section class="rq-sec">
          <div class="win-row">
            <button type="button" class="big-btn win${r.win === true ? ' on' : ''}" data-win="1">Win</button>
            <button type="button" class="big-btn loss${r.win === false ? ' on' : ''}" data-win="0">Loss</button>
          </div>
        </section>
        <section class="rq-sec">
          <label class="big-label" for="rqTime">Time elapsed</label>
          <div class="time-row"><input id="rqTime" class="big-input time" inputmode="decimal" placeholder="m:ss" value="${esc(r.timeText != null ? r.timeText : fmtTime(r.time))}" autocomplete="off">
            <span class="hint" id="rqTimeHint">${tl === null ? 'Type it like 1:42 or 142' : tl !== '' ? '= ' + fmtTime(tl) : 'From the summary screen. Digits only is fine: 142 = 1:42'}</span></div>
          <div class="time-bar-row" id="rqBar">${tl ? timeBar({ tier: r.tier, time: tl }, true) : ''}</div>
        </section>
        <section class="rq-sec">
          <label class="big-label">Boss's moves</label>
          <div class="hint">Fast</div><div class="pills">${movePills(fast, r.fast, 'fast')}</div>
          <div class="hint">Charged</div><div class="pills">${movePills(charged, r.charged, 'charged')}</div>
        </section>
        <section class="rq-sec">
          <label class="big-label">Weather <span class="hint">(optional)</span></label>
          <div class="pills weather">${WEATHER.map(([k, n]) => `<button type="button" class="pill w-pill${r.weather === k ? ' on' : ''}" data-weather="${k}" title="${n}" aria-label="${n}">${weatherIcon(k)}</button>`).join('')}</div>
        </section>
        <section class="rq-sec">
          <label class="big-label">Adventure effects <span class="hint">(optional)</span></label>
          <div class="fx-cards">${EFFECTS.filter((x) => !x.mega || r.tier === 'mega').map((x) => `<button type="button" class="fx-card${(r.effects || []).includes(x.k) ? ' on' : ''}" data-effect="${x.k}" style="background-image:url('img/effects/${x.k}-banner.webp')">${fxPortrait(x, 'big')}<span>${x.n}</span></button>`).join('')}</div>
        </section>
        <section class="rq-sec">
          <label class="big-label">Team screenshot <span class="hint">(optional${opts.team ? '' : ': fill the team in later on the PC'})</span></label>
          ${shotHTML()}
        </section>
        ${opts.team ? `<section class="rq-sec">
          <label class="big-label">Your team <span class="hint">(pick from your logged Pokémon, or any Pokémon; one Mega at most)</span></label>
          <div class="team-grid">${r.team.map(slotHTML).join('')}</div>
          ${pickSlot != null ? pickerHTML() : ''}
          <div class="row"><button type="button" class="btn ghost" id="rqLastTeam">Same team as last time vs this boss</button>
            <button type="button" class="btn ghost" id="rqClearTeam">Clear team</button></div>
        </section>` : ''}
        <section class="rq-sec">
          <div class="grid">
            <label>Date <input type="date" id="rqDate" value="${esc(r.date)}" max="${today()}"></label>
            <label class="full">Note <input id="rqNote" value="${esc(r.note)}" placeholder="optional"></label>
          </div>
        </section>` : ''}
        <div class="row rq-actions">
          ${e ? `<button type="button" class="btn big" id="rqSave">Save</button>` : ''}
          ${opts.cancel !== false ? '<button type="button" class="btn ghost" id="rqCancel">Cancel</button>' : ''}
          ${!isNew ? '<button type="button" class="btn danger" id="rqDelete">Delete</button>' : ''}
        </div>`;
      const s = $('rqSearch');
      if (s && focusSearch) s.focus();
      focusSearch = false;
      loadShot(r, $('rqShotImg'));
      const pq = $('rqPickQ');
      if (pq) { pq.focus(); pq.setSelectionRange(pq.value.length, pq.value.length); }
    }
    const shotOn = () => (r._shot !== undefined ? !!r._shot : !!r.shot);
    function shotHTML() {
      const has = shotOn();
      const drop = r._drop !== undefined ? r._drop : hasTeam(r);
      return `<div class="shot-row">${has ? '<img id="rqShotImg" class="shot-thumb" alt="Team screenshot" title="Click to enlarge">' : ''}
          <div class="shot-btns"><label class="btn ghost">${has ? 'Replace' : '📷 Add screenshot'}<input type="file" accept="image/*" id="rqShotFile" hidden></label>
          ${has ? '<button type="button" class="btn ghost" id="rqShotDel">Remove</button>' : ''}</div></div>
        ${opts.team && has && r._shot === undefined ? `<label class="chk"><input type="checkbox" id="rqShotDrop"${drop ? ' checked' : ''}> Remove the screenshot when I save (the team below replaces it)</label>` : ''}`;
    }
    function slotHTML(s, i) {
      const x = slotInfo(s);
      if (!x) return `<button type="button" class="tslot empty${pickSlot === i ? ' on' : ''}" data-schange="${i}">+ Pokémon ${i + 1}</button>`;
      const typed = !s.uid;
      const fastL = [...(x.e.fm || []), ...(x.e.efm || [])], chL = [...(x.e.cm || []), ...(x.e.ecm || [])];
      if (x.kind === 'shadow') chL.push('FRUSTRATION'); else if (x.kind === 'purified') chL.push('RETURN');
      const opt = (list, sel) => `<option value="">—</option>${[...new Set([...list, sel].filter(Boolean))].map((id) => `<option value="${esc(id)}"${id === sel ? ' selected' : ''}>${esc(moveName(id))}</option>`).join('')}`;
      return `<div class="tslot${x.kind === 'shadow' ? ' shadow' : ''}${pickSlot === i ? ' on' : ''}">
        ${img(icon(x.e, s.mega), 'ico sm', '')}
        <div class="tslot-body">
          <div><b>${esc(x.name)}</b>${!typed ? ` <span class="hint">${cpText(x)}${x.m && x.m.nick ? ' · ' + esc(x.m.nick) : ''}</span>` : ''}</div>
          ${typed ? `<div class="tslot-edit"><label>CP <input type="number" min="10" max="9999" data-scp="${i}" value="${esc(x.cp)}"></label>${x.mcp ? ` <span class="hint">→ ${cpText(x)}</span>` : ''}
            <select data-smove="${i}|fast" title="Fast move">${opt(fastL, x.fast)}</select>
            <select data-smove="${i}|0" title="Charged move">${opt(chL, x.charged[0])}</select>
            <select data-smove="${i}|1" title="Second charged move">${opt(chL, x.charged[1])}</select></div>`
          : `<div class="hint">${moveLine([x.fast, ...x.charged]) || 'moves not logged'}</div>`}
          ${x.megas.length || (typed && x.e.shadow) ? `<div class="seg-row small">${x.megas.map((k) => `<button type="button" class="pill${s.mega === k ? ' on' : ''}" data-smega="${i}|${k}">${megaLabel(x.e, k)}</button>`).join('')}
            ${typed && x.e.shadow ? `<button type="button" class="pill shadow-pill${x.kind === 'shadow' ? ' on' : ''}" data-sshadow="${i}">Shadow</button>` : ''}</div>` : ''}
        </div>
        <div class="tslot-act"><button type="button" class="btn ghost" data-schange="${i}" title="Pick another">Change</button><button type="button" class="btn ghost" data-sclear="${i}" title="Empty this slot">✕</button></div>
      </div>`;
    }
    function pickerHTML() {
      return `<div class="tpick"><div class="row"><input id="rqPickQ" class="big-input" type="search" placeholder="Pokémon ${pickSlot + 1}: search your logged Pokémon, or any Pokémon" value="${esc(pickQ)}" autocomplete="off">
        <button type="button" class="btn ghost" id="rqPickClose">Close</button></div><div id="rqPickRes">${pickResults()}</div></div>`;
    }
    function pickResults() {
      const q = norm(pickQ);
      const mons = Store.mons().filter((m) => { const e = BYID[m.entry]; return e && (!q || norm(`${m.nick || ''} ${e.name} ${e.form || ''} ${KIND_WORD[Catalog.kindOf(m)] || ''}`).includes(q)); })
        .sort((a, b) => (Number(b.cp) || 0) - (Number(a.cp) || 0)).slice(0, 40);
      const others = q ? searchBoss(pickQ).slice(0, 12) : [];
      return `${mons.length ? `<div class="hint">Your logged Pokémon</div><div class="pick-list">${mons.map((m) => { const x = slotInfo({ uid: m.uid });
          return `<button type="button" class="pick-row${x.kind === 'shadow' ? ' shadow' : ''}" data-pmon="${esc(m.uid)}">${img(icon(x.e), 'ico sm', '')}<span><b>${esc(x.name)}</b>${m.nick ? ' · ' + esc(m.nick) : ''}<br><span class="hint">${moveLine([x.fast, ...x.charged])}</span></span><span class="num">${m.cp ? 'CP ' + esc(m.cp) : ''}</span></button>`; }).join('')}</div>`
        : `<p class="hint">${Store.mons().length ? 'None of your logged Pokémon match.' : 'No Pokémon logged in the Catalog yet: type a name to pick any Pokémon.'}</p>`}
        ${others.length ? `<div class="hint">Any Pokémon (type its CP and moves after)</div><div class="pick-list">${others.map((e) => `<button type="button" class="pick-row" data-pentry="${esc(e.id)}">${img(icon(e), 'ico sm', '')}<span>${esc(entryName(e))}</span><span class="num">#${e.num}</span></button>`).join('')}</div>` : ''}`;
    }
    function readInputs() {
      const t = $('rqTime'); if (t) r.timeText = t.value;
      const d = $('rqDate'); if (d) r.date = d.value || r.date;
      const n = $('rqNote'); if (n) r.note = n.value.trim();
    }
    host.oninput = (ev) => {
      if (ev.target.id === 'rqSearch') {
        query = ev.target.value;
        $('rqResults').innerHTML = resultsHTML();
      } else if (ev.target.id === 'rqTime') {
        const tl = parseTime(ev.target.value);
        $('rqTimeHint').textContent = tl === null ? 'Type it like 1:42 or 142' : tl === '' ? '' : '= ' + fmtTime(tl);
        $('rqBar').innerHTML = tl ? timeBar({ tier: r.tier, time: tl }, true) : '';
      } else if (ev.target.id === 'rqPickQ') {
        pickQ = ev.target.value;
        $('rqPickRes').innerHTML = pickResults();
      }
    };
    host.onchange = (ev) => {
      const t = ev.target, d = t.dataset;
      if (t.id === 'rqShotFile' && t.files && t.files[0]) {
        readInputs();
        shrink(t.files[0]).then((data) => { r._shot = data; draw(); }).catch((e) => alert(e.message));
      }
      if (t.id === 'rqShotDrop') r._drop = t.checked;
      if (d.scp) { const s = r.team[Number(d.scp)]; if (s) { s.cp = t.value ? Number(t.value) : ''; if (!s.cp) delete s.cp; } }
      if (d.smove) {
        const [i, which] = d.smove.split('|'); const s = r.team[Number(i)]; if (!s) return;
        if (which === 'fast') { s.fast = t.value; if (!s.fast) delete s.fast; }
        else { const c = (s.charged || []).slice(); c[Number(which)] = t.value; s.charged = c.filter(Boolean); if (!s.charged.length) delete s.charged; }
      }
    };
    host.onkeydown = (ev) => {
      if (ev.target.id === 'rqSearch' && ev.key === 'Enter') { ev.preventDefault(); const first = host.querySelector('[data-pick]'); if (first) first.click(); }
      if (ev.target.id === 'rqPickQ' && ev.key === 'Enter') { ev.preventDefault(); const first = host.querySelector('[data-pmon],[data-pentry]'); if (first) first.click(); }
      if (ev.target.id === 'rqPickQ' && ev.key === 'Escape') { ev.preventDefault(); pickSlot = null; draw(); }
    };
    host.onclick = (ev) => {
      if (ev.target.id === 'rqShotImg' || ev.target.classList.contains('shot-thumb')) { ev.target.classList.toggle('zoom'); return; }
      const b = ev.target.closest('button');
      if (!b) return;
      readInputs();
      if (b.dataset.pick) { r.boss = b.dataset.pick; r.mega = ''; r.shadow = false; r.fast = ''; r.charged = ''; r.tier = autoTier(r); query = ''; return draw(); }
      if (b.dataset.again) { const [boss, mega, sh] = b.dataset.again.split('|'); Object.assign(r, { boss, mega, shadow: sh === '1', fast: '', charged: '' }); r.tier = autoTier(r); return draw(); }
      if (b.dataset.tier) { r.tier = b.dataset.tier; return draw(); }
      if (b.id === 'rqChange') { r.boss = ''; query = ''; focusSearch = true; return draw(); }
      if ('mega' in b.dataset) { r.mega = b.dataset.mega; if (r.mega) r.shadow = false; r.tier = autoTier(r); if (!r.mega) r.effects = (r.effects || []).filter((k) => k !== 'dpunch'); return draw(); }
      if (b.dataset.shadow) { r.shadow = !r.shadow; if (r.shadow && r.mega) { r.mega = ''; r.tier = autoTier(r); r.effects = (r.effects || []).filter((k) => k !== 'dpunch'); } return draw(); }
      if (b.dataset.win) { r.win = b.dataset.win === '1'; return draw(); }
      if (b.dataset.fast) { r.fast = r.fast === b.dataset.fast ? '' : b.dataset.fast; return draw(); }
      if (b.dataset.charged) { r.charged = r.charged === b.dataset.charged ? '' : b.dataset.charged; return draw(); }
      // one adventure effect at a time (Lee: they can't be combined); tap the picked one again to clear it
      if (b.dataset.effect) { r.effects = (r.effects || []).includes(b.dataset.effect) ? [] : [b.dataset.effect]; return draw(); }
      if (b.dataset.weather) { r.weather = r.weather === b.dataset.weather ? '' : b.dataset.weather; return draw(); }
      // team slots (PC)
      if (b.dataset.schange) { pickSlot = Number(b.dataset.schange); pickQ = ''; return draw(); }
      if (b.id === 'rqPickClose') { pickSlot = null; return draw(); }
      if (b.dataset.sclear) { r.team[Number(b.dataset.sclear)] = null; return draw(); }
      if (b.dataset.pmon || b.dataset.pentry) {
        r.team[pickSlot] = b.dataset.pmon ? snapOf({ uid: b.dataset.pmon }) : { entry: b.dataset.pentry };
        const next = r.team.findIndex((x, j) => !x && j > pickSlot);
        pickSlot = next >= 0 ? next : null; pickQ = '';
        return draw();
      }
      // one Mega per team (Lee): turning one on turns any other off
      if (b.dataset.smega) {
        const [i, k] = b.dataset.smega.split('|'); const s = r.team[Number(i)];
        if (s.mega === k) delete s.mega;
        else { r.team.forEach((x) => { if (x) delete x.mega; }); s.mega = k; }
        return draw();
      }
      if (b.dataset.sshadow) { const s = r.team[Number(b.dataset.sshadow)]; if (s.kind === 'shadow') delete s.kind; else { s.kind = 'shadow'; delete s.mega; } return draw(); }
      if (b.id === 'rqShotDel') { r._shot = null; return draw(); }
      if (b.id === 'rqLastTeam') {
        const g = groups().find((x) => x.key === bossKey(r));
        const prev = g && g.list.find((x) => x.id !== r.id && hasTeam(x));
        if (!prev) { alert('No earlier attempt against this boss has a team yet.'); return; }
        r.team = prev.team.map((s) => (s ? JSON.parse(JSON.stringify(s)) : null));
        return draw();
      }
      if (b.id === 'rqClearTeam') { r.team = [null, null, null, null, null, null]; pickSlot = null; return draw(); }
      if (b.id === 'rqCancel' || b.dataset.cancel) return opts.onDone && opts.onDone(null);
      if (b.id === 'rqDelete') {
        if (!confirm('Delete this raid?')) return;
        dropShot(raid && raid.shot, r.id);
        Store.deleteRaid(r.id);
        return opts.onDone && opts.onDone(null, 'deleted');
      }
      if (b.id === 'rqSave') {
        if (!r.tier) { alert('Pick the raid tier.'); return; }
        if (r.win == null) { alert('Tap Win or Loss.'); return; }
        const tl = parseTime(r.timeText);
        if (tl === null) { alert('The time should look like 1:42 (or just 142).'); return; }
        r.time = tl;
        delete r.timeText;
        r.effects = (r.effects || []).filter((k) => k !== 'dpunch' || r.tier === 'mega');
        r.team = r.team.map((s) => (s && s.uid && !s.snap ? snapOf(s) : s));
        r.team.forEach((s) => {
          if (!s) return;
          const x = s.mega ? slotInfo(s) : null;
          if (x && x.mcp) { s.mcp = x.mcp; if (x.mest) s.mcpEst = true; else delete s.mcpEst; } else { delete s.mcp; delete s.mcpEst; }
        });
        if (isNew) r.from = PHONE ? 'phone' : 'pc';
        // the screenshot: a new one waits on this device until sync sends it; a removed one's gist is deleted
        const oldShot = (raid && raid.shot) || '';
        const data = r._shot || null;
        if (data) r.shot = 'pending';
        else if (r._shot === null) r.shot = '';
        else if (opts.team && oldShot && (r._drop !== undefined ? r._drop : hasTeam(r))) r.shot = '';
        delete r._shot; delete r._drop;
        if (!r.shot) delete r.shot;
        const saved = Store.putRaid(r);
        if (oldShot && oldShot !== (saved.shot || '')) dropShot(oldShot, saved.id);
        if (data) Shots.put(saved.id, data).then(() => window.RaidSync && RaidSync.connected() && RaidSync.sync());
        return opts.onDone && opts.onDone(saved);
      }
    };
    draw();
    return { reset: (next) => { r = next; query = ''; draw(); } };
  }

  // ---- sync status and setup (both screens) ----
  function syncText() {
    if (!window.RaidSync) return '';
    const st = RaidSync.state();
    return { off: 'Phone sync: off', idle: 'Phone sync: on', syncing: 'Syncing…', ok: 'Synced ✓', error: 'Sync problem', offline: 'Offline: will sync later' }[st] || '';
  }
  function syncChip(el) {
    if (!el || !window.RaidSync) return;
    const draw = () => {
      const st = RaidSync.state();
      el.textContent = syncText();
      el.className = 'chip sync ' + (st === 'ok' || st === 'idle' ? 'live' : st === 'error' ? 'bad' : '');
      el.title = RaidSync.message() || (RaidSync.last() ? 'Last synced ' + new Date(RaidSync.last()).toLocaleString() : '');
    };
    RaidSync.on(draw); draw();
  }
  function syncSetup() {
    let d = $('syncDlg');
    if (!d) { d = document.createElement('dialog'); d.id = 'syncDlg'; d.innerHTML = '<div class="dlg" id="syncBody"></div>'; document.body.appendChild(d); }
    const body = $('syncBody');
    const draw = (err) => {
      const on = RaidSync.connected();
      body.innerHTML = `<h2>Phone ↔ PC sync</h2>
        ${on ? `<p>Raids sync through a secret GitHub Gist on your account. ${esc(RaidSync.message() || (RaidSync.last() ? 'Last synced ' + new Date(RaidSync.last()).toLocaleString() + '.' : ''))}</p>
          <div class="row"><button type="button" class="btn" id="syncNow">Sync now</button>
          <button type="button" class="btn ghost" id="syncOff">Turn off on this device</button>
          <button type="button" class="btn ghost" id="syncClose">Close</button></div>`
        : `<p class="hint">Paste your GitHub key (it starts with <b>ghp_</b>). Do this once on the PC and once on the phone, with the same key.
            It's kept only in this browser and can only read and write Gists.</p>
          <input id="syncToken" class="big-input" placeholder="ghp_…" autocomplete="off" autocapitalize="off" spellcheck="false">
          ${err ? `<p class="ev-miss">${esc(err)}</p>` : ''}
          <div class="row"><button type="button" class="btn" id="syncGo">Connect</button><button type="button" class="btn ghost" id="syncClose">Close</button></div>`}`;
    };
    body.onclick = async (ev) => {
      const id = ev.target.id;
      if (id === 'syncClose') d.close();
      if (id === 'syncOff') { if (confirm('Stop syncing on this device? Raids already here stay here.')) { RaidSync.disconnect(); draw(); } }
      if (id === 'syncNow') { ev.target.disabled = true; await RaidSync.sync(); draw(); }
      if (id === 'syncGo') {
        const t = $('syncToken').value.trim();
        if (!t) return;
        ev.target.disabled = true; ev.target.textContent = 'Connecting…';
        try { await RaidSync.connect(t); draw(); } catch (e) { draw(e.message); }
      }
    };
    draw();
    d.showModal();
  }

  // ---- PC: the Raids tab ----
  let pcQuery = '', pcShow = 'all', openKey = null;
  function bossCard(g) {
    const e = BYID[g.boss];
    return `<button type="button" class="boss-card${g.best ? ' cleared' : ''}${g.shadow ? ' shadow' : ''}" data-boss="${esc(g.key)}">
      ${bossImg(g, 'ico big')}
      <div class="boss-card-body">
        <b>${esc(bossName(g))} ${tierBadge(g.list[0])}${shadowMark(g)}</b>
        <div class="best">${g.best ? `<span class="best-time">${fmtTime(g.best.time)}</span> <span class="hint">best clear</span>${timeBar(g.best)}` : '<span class="hint">not cleared yet</span>'}</div>
        <div class="hint">${g.list.length} attempt${g.list.length === 1 ? '' : 's'} · ${g.wins} win${g.wins === 1 ? '' : 's'} · last ${dayLabel(g.last)}</div>
        ${g.noTeam ? `<span class="tag warn">${g.noTeam} need${g.noTeam === 1 ? 's' : ''} a team</span>` : ''}
      </div></button>`;
  }
  function attemptRow(r, best) {
    return `<button type="button" class="attempt${r === best ? ' best' : ''}" data-raid="${esc(r.id)}">
      <span class="a-date">${dayLabel(r.date)}</span>
      <span class="a-res ${r.win ? 'win' : 'loss'}">${r.win ? 'Win' : 'Loss'}</span>
      <span class="a-time">${fmtTime(r.time) || '—'}${r === best ? ' 🏆' : ''}${timeBar(r)}</span>
      <span class="a-moves">${moveLine([r.fast, r.charged], r.weather) || '<span class="hint">moves not noted</span>'}</span>
      <span class="a-team">${teamHTML(r.team, true)}${shotTag(r)}</span>
      <span class="a-note hint">${weatherIcon(r.weather, 'sm')}${effectTags(r)}${esc(r.note || '')}</span>
    </button>`;
  }
  function bossPage(g) {
    const e = BYID[g.boss];
    const rec = records(g);
    return `<div class="boss-page">
      <div class="mon-head">${bossImg(g, 'ico big')}<div><h2>${esc(bossName(g))} ${tierBadge(g.list[0])}${shadowMark(g)}</h2>
        <div class="hint">${g.best ? `Best clear <b class="best-time">${fmtTime(g.best.time)}</b> on ${dayLabel(g.best.date)} ${timeBar(g.best, true)}` : 'Not cleared yet'}${rec.length > 1 ? ` · record beaten ${rec.length - 1} time${rec.length === 2 ? '' : 's'} (${rec.map((x) => fmtTime(x.time)).join(' → ')})` : ''}</div></div>
        <div class="row" style="margin-left:auto"><button type="button" class="btn" id="raidAgain">+ Log another attempt</button><button type="button" class="btn ghost" id="raidBack">All bosses</button></div></div>
      <div class="attempts">${g.list.map((r) => attemptRow(r, g.best)).join('')}</div>
    </div>`;
  }
  function renderPC() {
    const v = $('view-raids');
    if (!v || v.hidden) return;
    let gs = groups();
    const body = $('raidBody');
    const open = openKey && gs.find((g) => g.key === openKey);
    if (open) { body.innerHTML = bossPage(open); return; }
    openKey = null;
    const q = norm(pcQuery);
    if (q) gs = gs.filter((g) => norm(bossName(g)).includes(q));
    if (pcShow === 'team') gs = gs.filter((g) => g.noTeam);
    if (pcShow === 'uncleared') gs = gs.filter((g) => !g.best);
    gs.sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : 0));
    const all = groups(), cleared = all.filter((g) => g.best).length, need = all.reduce((n, g) => n + g.noTeam, 0);
    body.innerHTML = `<section class="progress"><div class="ptext">${all.length} boss${all.length === 1 ? '' : 'es'} faced · ${cleared} cleared solo${need ? ` · <b>${need}</b> attempt${need === 1 ? '' : 's'} need a team` : ''}</div></section>
      ${gs.length ? `<div class="boss-grid">${gs.map(bossCard).join('')}</div>`
        : `<p class="hint">${all.length ? 'Nothing matches.' : 'No raids yet. Log one here or on your phone (raid.html).'}</p>`}`;
  }
  function editPC(raid, after) {
    const d = $('raidDlg');
    pickCache = null;
    form($('raidForm'), raid, { team: true, focus: !raid, onDone: (saved) => { d.close(); if (saved) openKey = bossKey(saved); renderPC(); if (after) after(saved); } });
    d.showModal();
  }
  function initPC() {
    if (!$('view-raids')) return;
    backfillSnaps();
    Store.on((ev) => { if (ev === 'loaded') backfillSnaps(); });
    $('raidSearch').addEventListener('input', (ev) => { pcQuery = ev.target.value; openKey = null; renderPC(); });
    $('raidShow').addEventListener('change', (ev) => { pcShow = ev.target.value; openKey = null; renderPC(); });
    $('raidLog').onclick = () => editPC(null);
    $('raidSyncBtn').onclick = syncSetup;
    $('raidSyncChip').onclick = syncSetup;
    syncChip($('raidSyncChip'));
    $('raidBody').addEventListener('click', (ev) => {
      const c = ev.target.closest('[data-boss]'); if (c) { openKey = c.dataset.boss; return renderPC(); }
      const a = ev.target.closest('[data-raid]'); if (a) return editPC(Store.raids().find((r) => r.id === a.dataset.raid));
      if (ev.target.id === 'raidBack') { openKey = null; return renderPC(); }
      if (ev.target.id === 'raidAgain') { const g = groups().find((x) => x.key === openKey); if (g) editPC({ date: today(), boss: g.boss, mega: g.mega, shadow: g.shadow, tier: g.list[0].tier || '', win: null, time: '', fast: '', charged: '', weather: '', note: '', team: [] }); }
    });
    document.querySelectorAll('.tab[data-view]').forEach((t) => t.addEventListener('click', () => setTimeout(renderPC)));
    Store.on((ev) => { if (ev === 'raids' || ev === 'loaded') renderPC(); });
  }

  // ---- "Raiding now" (phone home): bosses in rotation now and raid events coming up (Lee, 2026-12-19) ----
  // bosses.js (window.GOBOSSES) is our own copy of LeekDuck's list, refreshed every few hours by a GitHub Action
  // (tools/fetch_bosses.py). Lee's own edits (Store.bossEdits: add / hide) count until the list next changes
  // (GOBOSSES.changed), so a stalled source can be patched by hand and a fresh list starts clean again.
  const TIER_ORDER = ['mega', 'legendary', '3', '1'];
  const STALE_DAYS = 2;
  function bossList() {
    const B = window.GOBOSSES || { now: [], next: [] };
    const ed = Store.bossEdits ? Store.bossEdits() : { add: [], hide: [] };
    const on = ed.updated && (!B.changed || ed.updated.slice(0, 16) > B.changed);
    const hide = new Set(on ? ed.hide || [] : []);
    const seen = new Set(), out = [];
    for (const b of [...(B.now || []), ...(on ? ed.add || [] : [])]) {
      const k = bossKey(b);
      if (hide.has(k) || seen.has(k) || !BYID[b.boss]) continue;
      seen.add(k); out.push(b);
    }
    return { list: out, B, ed: on ? ed : { add: [], hide: [] } };
  }
  function localWhen(s) {   // LeekDuck's times are local ("2026-12-23T18:00")
    const [d, t] = s.split('T');
    const [y, m, dd] = d.split('-').map(Number);
    const h = Number((t || '0').split(':')[0]);
    return { day: `${MONTHS[m - 1]} ${dd}`, date: new Date(y, m - 1, dd), hour: h % 12 === 0 ? 12 : h % 12, ampm: h < 12 ? 'AM' : 'PM' };
  }
  function nextCard(ev) {
    const a = localWhen(ev.start), b = ev.end ? localWhen(ev.end) : null;
    const when = ev.kind === 'raid-battles' ? (b && b.day !== a.day ? `${a.day} – ${b.day.split(' ')[0] === a.day.split(' ')[0] ? b.day.split(' ')[1] : b.day}` : a.day)
      : `${a.day}, ${a.hour}${b && b.ampm === a.ampm ? '' : ' ' + a.ampm}${b ? `–${b.hour} ${b.ampm}` : ''}`;
    const label = { 'raid-hour': 'Raid Hour', 'raid-day': 'Raid Day', 'raid-weekend': 'Raid Weekend' }[ev.kind] || '';
    const pics = ev.bosses.map((x) => bossImg(x, 'ico sm')).join('');
    return `<div class="next-card${ev.bosses.some((x) => x.shadow) ? ' shadow' : ''}"><div class="next-when">${esc(when)}${label ? ` <span class="tag">${label}</span>` : ''}</div>
      <div class="next-pics">${pics || '<span class="hint">?</span>'}</div><div class="next-title hint">${esc(ev.title)}</div></div>`;
  }

  // ---- phone: raid.html ----
  // Three screens (Lee, 2026-12-19): home (log a raid, another attempt, recent attempts), the entry form (with a way
  // back), and a read-only view of a saved raid with an Edit button, so a saved one isn't changed by accident.
  function initPhone() {
    syncChip($('syncChip'));
    $('syncChip').onclick = syncSetup;
    const toast = (t) => { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2500); };
    const newest = () => Store.raids().slice().sort((a, b) => ((b.added || '') > (a.added || '') ? 1 : -1));
    // another attempt keeps the last boss, tier and weather, since repeat attempts are the usual case
    const fresh = (prev) => ({ date: today(), boss: prev ? prev.boss : '', mega: prev ? prev.mega || '' : '', shadow: prev ? !!prev.shadow : false, tier: prev ? prev.tier || '' : '',
      win: null, time: '', fast: '', charged: '', weather: prev ? prev.weather || '' : '', note: '', team: [] });
    const top = () => window.scrollTo({ top: 0 });
    let screen = 'home';
    let bzEdit = false, bzQ = '', bzPick = null;   // editing the "Raiding now" list; the boss being added
    function panel() {
      const el = $('nowPanel');
      const hadQ = document.activeElement && document.activeElement.id === 'bzQ';
      el.hidden = screen !== 'home';
      if (el.hidden) return;
      const { list, B } = bossList();
      const best = Object.fromEntries(groups().map((g) => [g.key, g]));
      const old = B.fetched && (Date.now() - Date.parse(B.fetched + 'Z')) / 864e5 > STALE_DAYS;
      const tierName = (k) => (k === 'legendary' ? 'Legendary' : TIER[k] ? TIER[k].name : 'Other');
      const byTier = TIER_ORDER.map((k) => [k, list.filter((b) => b.tier === k)]).concat([['', list.filter((b) => !TIER_ORDER.includes(b.tier))]]).filter(([, l]) => l.length);
      const upcoming = (B.next || []).filter((ev) => !ev.end || localWhen(ev.end).date >= new Date(new Date().toDateString()));
      el.innerHTML = `<div class="now-head"><h3>Raiding now</h3><button type="button" class="btn ghost small" id="bzEdit">${bzEdit ? 'Done' : 'Edit'}</button></div>
        ${old ? `<p class="hint stale">This list is from ${dayLabel(B.fetched.slice(0, 10))} and may be out of date. Tap Edit to fix it by hand.</p>` : ''}
        ${!list.length ? '<p class="hint">No bosses listed. Tap Edit to add the ones you see in game.</p>' : ''}
        ${byTier.map(([k, l]) => `<div class="now-tier">${k ? tierBadge({ tier: k, boss: l[0].boss }) : ''}<span>${tierName(k)}</span></div>
          <div class="now-grid">${l.map((b) => { const g = best[bossKey(b)];
            return `<div class="now-cell"><button type="button" class="now-card${b.shadow ? ' shadow' : ''}" data-now="${esc(bossKey(b))}|${esc(b.tier || '')}">${bossImg(b, 'ico')}
              <span class="now-name">${esc(bossName(b))}</span>
              <span class="now-best">${g && g.best ? `🏆 ${fmtTime(g.best.time)}` : g ? `${g.list.length} tr${g.list.length === 1 ? 'y' : 'ies'}` : 'new'}</span></button>
              ${bzEdit ? `<button type="button" class="now-x" data-nowhide="${esc(bossKey(b))}" title="Remove from the list">✕</button>` : ''}</div>`; }).join('')}</div>`).join('')}
        ${bzEdit ? addHTML() : ''}
        ${upcoming.length ? `<h3 class="next-head">Up next</h3><div class="next-strip">${upcoming.map(nextCard).join('')}</div>` : ''}
        ${B.source ? `<p class="hint src">List from ${esc(B.source)}${B.fetched ? `, checked ${dayLabel(B.fetched.slice(0, 10))}` : ''}.${bzEdit ? ' Your changes last until the list next changes.' : ''}</p>` : ''}`;
      const q = $('bzQ'); if (q && hadQ) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    }
    function addHTML() {
      if (bzPick) {
        const e = BYID[bzPick.boss];
        const tiers = TIERS.filter((t) => (t.k === 'mega') === !!bzPick.mega);
        return `<div class="bz-add"><div class="boss-pick">${bossImg(bzPick, 'ico sm')}<b>${esc(bossName(bzPick))}</b></div>
          <div class="seg-row">${megaKeys(e).length ? `<button type="button" class="pill${!bzPick.mega ? ' on' : ''}" data-bzmega="">Normal</button>${megaKeys(e).map((k) => `<button type="button" class="pill${bzPick.mega === k ? ' on' : ''}" data-bzmega="${k}">${megaLabel(e, k)}</button>`).join('')}` : ''}
            ${e.shadow ? `<button type="button" class="pill shadow-pill${bzPick.shadow ? ' on' : ''}" data-bzshadow="1">Shadow raid</button>` : ''}</div>
          <div class="seg-row tiers">${tiers.map((t) => `<button type="button" class="pill tier${bzPick.tier === t.k ? ' on' : ''}" data-bztier="${t.k}">${tierBadge({ tier: t.k, boss: bzPick.boss })}<span>${t.name}</span></button>`).join('')}</div>
          <div class="row"><button type="button" class="btn" id="bzAddGo"${bzPick.tier ? '' : ' disabled'}>Add to the list</button><button type="button" class="btn ghost" id="bzAddCancel">Cancel</button></div></div>`;
      }
      return `<div class="bz-add"><input id="bzQ" class="big-input" type="search" placeholder="+ Add a boss: type its name" value="${esc(bzQ)}" autocomplete="off">
        <div id="bzRes" class="boss-results">${bzResults()}</div></div>`;
    }
    const bzResults = () => (bzQ ? searchBoss(bzQ).slice(0, 8).map((x) => `<button type="button" class="boss-hit" data-bzpick="${esc(x.id)}">${img(icon(x), 'ico sm', '')}<span>${esc(entryName(x))}</span><span class="num">#${x.num}</span></button>`).join('') : '');
    $('nowPanel').addEventListener('input', (ev) => { if (ev.target.id === 'bzQ') { bzQ = ev.target.value; $('bzRes').innerHTML = bzResults(); } });
    $('nowPanel').addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      const d = b.dataset, ed = bossList().ed;
      const save = (x) => Store.putBossEdits({ add: x.add || [], hide: x.hide || [] });
      if (b.id === 'bzEdit') { bzEdit = !bzEdit; bzPick = null; bzQ = ''; return panel(); }
      if (d.now) { const [boss, mega, sh, tier] = d.now.split('|'); return edit(fresh({ boss, mega, shadow: sh === '1', tier })); }
      if (d.nowhide) {
        const add = (ed.add || []).filter((x) => bossKey(x) !== d.nowhide);
        const hide = add.length < (ed.add || []).length ? ed.hide || [] : [...new Set([...(ed.hide || []), d.nowhide])];
        return save({ add, hide });
      }
      if (d.bzpick) { const e = BYID[d.bzpick]; bzPick = { boss: e.id, mega: '', shadow: false, tier: '' }; bzPick.tier = autoTier(bzPick) === 'legendary' ? 'legendary' : ''; return panel(); }
      if ('bzmega' in d) { bzPick.mega = d.bzmega; if (bzPick.mega) { bzPick.shadow = false; bzPick.tier = 'mega'; } else if (bzPick.tier === 'mega') bzPick.tier = ''; return panel(); }
      if (d.bzshadow) { bzPick.shadow = !bzPick.shadow; if (bzPick.shadow && bzPick.mega) { bzPick.mega = ''; bzPick.tier = ''; } return panel(); }
      if (d.bztier) { bzPick.tier = d.bztier; return panel(); }
      if (b.id === 'bzAddCancel') { bzPick = null; return panel(); }
      if (b.id === 'bzAddGo') {
        const x = { boss: bzPick.boss, tier: bzPick.tier }; if (bzPick.mega) x.mega = bzPick.mega; if (bzPick.shadow) x.shadow = true;
        const k = bossKey(x);
        bzPick = null; bzQ = '';
        return save({ add: [...(ed.add || []).filter((y) => bossKey(y) !== k), x], hide: (ed.hide || []).filter((h) => h !== k) });
      }
    });
    function home(stay) {
      screen = 'home';
      const last = newest()[0];
      $('quick').innerHTML = `<div class="home-actions">
          <button type="button" class="btn big" id="phNew">+ Log a raid</button>
          ${last && BYID[last.boss] ? `<button type="button" class="btn big ghost again" id="phAgain">${bossImg(last, 'ico sm')}<span>Another attempt vs ${esc(bossName(last))}</span></button>` : ''}
        </div>`;
      $('recent').hidden = false;
      recent();
      panel();
      if (!stay) top();
    }
    function edit(raid) {
      screen = 'form';
      const editing = !!raid.id;
      $('recent').hidden = true; panel();
      form($('quick'), raid, { back: true, cancel: false, focus: !raid.boss, onDone: (saved, how) => {
        if (saved) toast(editing ? 'Changes saved ✓' : `Saved ✓ ${saved.win ? 'Win' : 'Loss'}${saved.time !== '' ? ' in ' + fmtTime(saved.time) : ''}`);
        if (how === 'deleted') toast('Deleted');
        if (editing && how !== 'deleted') view(saved || Store.raids().find((x) => x.id === raid.id)); else home();
      } });
      top();
    }
    function view(r) {
      if (!r) return home();
      screen = 'view';
      $('recent').hidden = true; panel();
      const fx = effectTags(r);
      $('quick').innerHTML = `<button type="button" class="btn ghost back" id="phBack">← Back</button>
        <div class="raid-view${r.shadow ? ' shadow' : ''}">
          <div class="boss-pick">${bossImg(r, 'ico big')}<div class="boss-pick-name"><b>${esc(bossName(r))} ${tierBadge(r)}${shadowMark(r)}</b><span class="hint">${dayLabel(r.date)}</span></div></div>
          <div class="rv-res"><span class="a-res ${r.win ? 'win' : 'loss'}">${r.win ? 'Win' : 'Loss'}</span><span class="best-time">${fmtTime(r.time) || '—'}</span>${timeBar(r, true)}</div>
          <div class="rv-line"><span class="hint">Boss's moves</span> ${moveLine([r.fast, r.charged], r.weather) || '<span class="hint">not noted</span>'}</div>
          ${r.weather ? `<div class="rv-line"><span class="hint">Weather</span> ${weatherIcon(r.weather)} ${WNAME[r.weather]}</div>` : ''}
          ${fx ? `<div class="rv-line"><span class="hint">Adventure effect</span> ${fx}</div>` : ''}
          ${r.note ? `<div class="rv-line"><span class="hint">Note</span> ${esc(r.note)}</div>` : ''}
          <div class="rv-line"><span class="hint">Team</span> ${hasTeam(r) ? teamHTML(r.team) : '<span class="hint">to be filled in on the PC</span>'}</div>
          ${r.shot ? '<img id="phShot" class="shot-thumb" alt="Team screenshot">' : ''}
        </div>
        <div class="row rq-actions"><button type="button" class="btn big" id="phEdit">Edit</button><button type="button" class="btn ghost" id="phBack2">Back</button></div>`;
      loadShot(r, $('phShot'));
      $('quick').dataset.raid = r.id;
      top();
    }
    $('quick').addEventListener('click', (ev) => {
      const id = ev.target.closest('button') && ev.target.closest('button').id;
      if (ev.target.classList.contains('shot-thumb') && screen === 'view') ev.target.classList.toggle('zoom');
      if (id === 'phNew') edit(fresh(null));
      if (id === 'phAgain') edit(fresh(newest()[0]));
      if (id === 'phBack' || id === 'phBack2') home();
      if (id === 'phEdit') edit(Store.raids().find((x) => x.id === $('quick').dataset.raid));
    });
    function recent() {
      const list = newest().slice(0, 20);
      $('recent').innerHTML = list.length ? `<h3>Recent attempts</h3>${list.map((r) => `<button type="button" class="recent-row${r.shadow ? ' shadow' : ''}" data-raid="${esc(r.id)}">
        ${bossImg(r, 'ico sm')}<span class="r-name">${esc(bossName(r))} ${tierBadge(r)}${shadowMark(r)}${weatherIcon(r.weather, 'sm')}${r.shot ? ' 📷' : ''}<br><span class="hint">${dayLabel(r.date)}${r.fast || r.charged ? ' · ' + moveLine([r.fast, r.charged], r.weather) : ''}${effectTags(r)}</span></span>
        <span class="a-res ${r.win ? 'win' : 'loss'}">${r.win ? 'Win' : 'Loss'}</span><span class="a-time">${fmtTime(r.time)}${timeBar(r)}</span></button>`).join('')}` : '<p class="hint">No raids logged yet.</p>';
    }
    $('recent').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-raid]'); if (!b) return;
      view(Store.raids().find((r) => r.id === b.dataset.raid));
    });
    // a sync that brings changes refreshes what's on screen, but never a form being filled in
    Store.on((ev) => {
      if (ev !== 'raids') return;
      if (screen === 'home') home(true);
      else if (screen === 'view') { const r = Store.raids().find((x) => x.id === $('quick').dataset.raid); if (r) { const y = window.scrollY; view(r); window.scrollTo({ top: y }); } else home(); }
    });
    home();
    const nudge = () => { $('syncNudge').hidden = RaidSync.connected(); };
    $('syncNudge').onclick = syncSetup;
    RaidSync.on(nudge); nudge();
  }

  if (PHONE) initPhone(); else initPC();
  return { TIERS, groups, parseTime, fmtTime, searchBoss, readSlot, render: renderPC, bossName };
})();
