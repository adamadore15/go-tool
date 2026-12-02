// GO Battle League log: one season at a time. Lee logs each set (date, format, wins out of 5, rank after it,
// rating from rank 20, team of 3, a note); the season page turns that into a rating chart with the
// Ace/Veteran/Expert/Legend milestones, the day each rank was reached, and win rates per format and per team.
// The Roster page lists the logged Pokémon ticked for a league, battle-ready ones first (PvP.ready).
// Records only: nothing here suggests teams or counters (Lee's rule).
//
// A set (Store.gbl().sets): { id, season, date: 'YYYY-MM-DD', format: key, wins: 0..5, rank: 1..24,
//   rating: number | '', team: [slot, slot, slot] (slot = { uid } a logged Pokémon | { uid, mega: 'M'|'X'|'Y' } one
//   Mega Evolved, in a Mega Edition format | { entry } a species | null),
//   note, added }
window.GBL = (function () {
  const D = window.GBL_DATA;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtN = (n) => Number(n).toLocaleString('en-US');
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const LEAGUE_TAG = { great: 'great', ultra: 'ultra', master: 'master', little: 'little' };
  const LEAGUE_OF = Object.fromEntries(PvP.LEAGUES.map((L) => [L.tag, L]));
  let page = 'season';   // 'season' | 'roster'
  let seasonId = null;
  let rosterFormat = null;

  // ---- dates (Lee's calendar days, as text 'YYYY-MM-DD') ----
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function dayLabel(s, year) {
    const [y, m, d] = s.split('-').map(Number);
    return `${MONTHS[m - 1]} ${d}${year ? ', ' + y : ''}`;
  }

  // ---- seasons and formats ----
  function seasons() { return D.seasons.concat(Store.gbl().seasons || []); }
  const startOf = (s) => s.blocks[0][0];
  const endOf = (s) => s.blocks[s.blocks.length - 1][1];
  function season() {
    const all = seasons(), t = today();
    let s = all.find((x) => x.id === seasonId);
    if (!s) s = all.find((x) => startOf(x) <= t && t <= endOf(x))
      || all.filter((x) => startOf(x) > t).sort((a, b) => startOf(a) < startOf(b) ? -1 : 1)[0] || all[all.length - 1];
    seasonId = s && s.id;
    return s;
  }
  function fmt(s, key) {
    return (s && s.formats && s.formats[key]) || D.formats[key] || { name: key, league: 'great', cap: 1500 };
  }
  // formats live on a day (both weeks' on a switch day, since blocks change at 1 PM PST)
  function formatsOn(s, date) {
    const out = [];
    for (const [a, b, keys] of s.blocks) if (a <= date && date <= b) keys.forEach((k) => { if (!out.includes(k)) out.push(k); });
    return out;
  }
  function seasonFormats(s) {
    const out = [];
    s.blocks.forEach(([, , keys]) => keys.forEach((k) => { if (!out.includes(k)) out.push(k); }));
    return out;
  }

  // ---- pictures ----
  const img = (name, cls, alt) => `<img class="${cls}" src="img/gbl/${name}.webp" alt="${esc(alt || '')}" loading="lazy">`;
  function fmtIcon(f, cls) { return img(f.icon || (D.leagueIcons || {})[f.league] || 'great', cls || 'f-ico', f.name); }
  // rank badge: Ace..Legend have their own; 1-20 use a shield (four tiers) with the number on it
  function rankBadge(r, cls) {
    r = Number(r);
    if (!r) return '';
    const m = MS.find((x) => x.rank === r);
    if (m) return img((D.milestoneIcons || {})[m.name], 'r-ico ' + (cls || ''), m.name);
    const tier = (D.rankIcons || [])[Math.min(3, Math.floor((r - 1) / 5))];
    return `<span class="r-ico r-num ${cls || ''}" title="Rank ${r}">${img(tier, '', 'Rank ' + r)}<b>${r}</b></span>`;
  }

  // ---- ranks ----
  const MS = D.milestones;
  function rankLabel(r) {
    r = Number(r);
    const m = MS.find((x) => x.rank === r);
    return m ? m.name : r ? `Rank ${r}` : '';
  }

  // ---- sets ----
  function setsOf(s) {
    return Store.gbl().sets.filter((x) => x.season === s.id)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.added || '') < (b.added || '') ? -1 : 1));
  }
  function monOf(slot) { return slot && slot.uid ? Store.mons().find((m) => m.uid === slot.uid) : null; }
  function slotName(slot) {
    if (!slot) return '';
    const m = monOf(slot);
    const e = Catalog.BYID[m ? m.entry : slot.entry];
    if (!e) return m ? m.nick || '?' : '?';
    const mg = m && slot.mega ? MonPage.megaForms(e, m, true).find((x) => x.k === slot.mega) : null;
    const name = (mg ? mg.name : e.name) + (e.form ? ` (${e.form})` : '');
    return m && m.nick ? `${m.nick} (${name})` : name;
  }
  function teamLabel(team) { return (team || []).filter(Boolean).map(slotName).join(' / '); }

  // ---- season numbers ----
  function stats(s) {
    const sets = setsOf(s);
    const st = { sets: sets.length, wins: 0, fiveO: 0, run: 0, bestRun: 0, byFormat: {}, byTeam: {}, byDay: {},
      ranks: [], miles: {}, ratings: [], peak: null, lastRank: null, lastRating: null };
    let top = 0;
    for (const x of sets) {
      const w = Number(x.wins) || 0;
      st.wins += w;
      if (w === 5) { st.fiveO++; st.run++; st.bestRun = Math.max(st.bestRun, st.run); } else st.run = 0;
      const f = st.byFormat[x.format] || (st.byFormat[x.format] = { sets: 0, wins: 0 });
      f.sets++; f.wins += w;
      const tl = teamLabel(x.team);
      if (tl) { const t = st.byTeam[tl] || (st.byTeam[tl] = { sets: 0, wins: 0 }); t.sets++; t.wins += w; }
      const d = st.byDay[x.date] || (st.byDay[x.date] = { sets: 0, wins: 0 });
      d.sets++; d.wins += w;
      const r = Number(x.rank) || 0;
      if (r > top) { for (let k = top + 1; k <= r; k++) st.ranks.push({ rank: k, date: x.date }); top = r; }
      if (r) st.lastRank = r;
      const rt = x.rating === '' || x.rating == null ? null : Number(x.rating);
      if (rt != null) { st.ratings.push({ date: x.date, rating: rt, id: x.id }); st.lastRating = rt; st.peak = Math.max(st.peak || 0, rt); }
      for (const m of MS) if (!st.miles[m.name] && (r >= m.rank || (rt != null && rt >= m.rating))) st.miles[m.name] = { date: x.date, id: x.id, rating: rt };
    }
    st.battles = st.sets * 5;
    st.rate = st.battles ? Math.round(st.wins / st.battles * 1000) / 10 : 0;
    const days = Object.entries(st.byDay).sort((a, b) => b[1].wins - a[1].wins || b[1].sets - a[1].sets);
    st.bestDay = days[0] ? { date: days[0][0], ...days[0][1] } : null;
    return st;
  }

  // ---- rating chart (inline SVG) ----
  function chartSVG(st) {
    const pts = st.ratings;
    if (!pts.length) return '<p class="hint">Your rating chart starts once you add a rating (from rank 20).</p>';
    const W = 720, H = 240, L = 46, R = 120, T = 34, B = 28;
    const vals = pts.map((p) => p.rating);
    const lo0 = Math.min(...vals), hi0 = Math.max(...vals);
    const next = MS.find((m) => m.rating > hi0);
    let lo = Math.floor((lo0 - 50) / 50) * 50, hi = Math.ceil((Math.max(hi0, next ? next.rating : hi0) + 50) / 50) * 50;
    if (hi - lo < 200) hi = lo + 200;
    const x = (i) => L + (pts.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (pts.length - 1));
    const y = (v) => T + (hi - v) * (H - T - B) / (hi - lo);
    const lines = MS.filter((m) => m.rating >= lo && m.rating <= hi).map((m) =>
      `<line x1="${L}" x2="${W - R}" y1="${y(m.rating)}" y2="${y(m.rating)}" class="ms-line"/>
       <image href="img/gbl/${(D.milestoneIcons || {})[m.name]}.webp" x="${W - R + 4}" y="${y(m.rating) - 11}" width="22" height="22"/>
       <text x="${W - R + 30}" y="${y(m.rating) + 4}" class="ms-label">${m.name} ${fmtN(m.rating)}</text>`).join('');
    const ticks = [];
    for (let v = lo; v <= hi; v += (hi - lo > 800 ? 200 : 100)) ticks.push(`<text x="${L - 6}" y="${y(v) + 4}" class="ax" text-anchor="end">${fmtN(v)}</text>`);
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.rating).toFixed(1)}`).join(' ');
    const hits = MS.filter((m) => st.miles[m.name] && st.miles[m.name].rating != null).map((m) => {
      const i = pts.findIndex((p) => p.id === st.miles[m.name].id);
      return i < 0 ? '' : `<image href="img/gbl/${(D.milestoneIcons || {})[m.name]}.webp" x="${x(i) - 13}" y="${y(pts[i].rating) - 40}" width="26" height="26"/><circle cx="${x(i)}" cy="${y(pts[i].rating)}" r="7" class="ms-dot"/>`;
    }).join('');
    const dots = pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.rating)}" r="3" class="pt"><title>${dayLabel(p.date)}: ${fmtN(p.rating)}</title></circle>`).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Rating over the season">
      ${ticks.join('')}${lines}<path d="${path}" class="rt-line"/>${dots}${hits}
      <text x="${L}" y="${H - 6}" class="ax">${dayLabel(pts[0].date)}</text>
      <text x="${W - R}" y="${H - 6}" class="ax" text-anchor="end">${dayLabel(pts[pts.length - 1].date)}</text></svg>`;
  }

  // ---- season page ----
  function seasonHTML(s) {
    const st = stats(s), t = today();
    const live = formatsOn(s, t);
    const status = t < startOf(s) ? `Starts ${dayLabel(startOf(s))} at 1 PM PST (3 PM in Honduras).`
      : t > endOf(s) ? `Ended ${dayLabel(endOf(s), true)}.` : `This week: ${live.map((k) => `<span class="f-line">${fmtIcon(fmt(s, k), 'f-ico sm')}${esc(fmt(s, k).name)}</span>`).join(' ')}`;
    const tile = (label, val, sub) => `<div class="tile"><div class="tile-v">${val}</div><div class="tile-l">${label}</div>${sub ? `<div class="hint">${sub}</div>` : ''}</div>`;
    const table = (rows, head) => rows.length ? `<table class="rules gbl-t"><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.join('')}</table>` : '<p class="hint">Nothing yet.</p>';
    const rate = (o) => `${Math.round(o.wins / (o.sets * 5) * 1000) / 10}%`;
    const fRows = Object.entries(st.byFormat).sort((a, b) => b[1].sets - a[1].sets)
      .map(([k, o]) => `<tr><td>${fmtIcon(fmt(s, k), 'f-ico sm')}${esc(fmt(s, k).name)}</td><td>${o.sets}</td><td>${o.wins}–${o.sets * 5 - o.wins}</td><td>${rate(o)}</td></tr>`);
    const tRows = Object.entries(st.byTeam).sort((a, b) => b[1].sets - a[1].sets)
      .map(([k, o]) => `<tr><td>${esc(k)}</td><td>${o.sets}</td><td>${o.wins}–${o.sets * 5 - o.wins}</td><td>${rate(o)}</td></tr>`);
    const sets = setsOf(s).slice().reverse();
    const byDate = [];
    sets.forEach((x) => { let g = byDate[byDate.length - 1]; if (!g || g.date !== x.date) byDate.push(g = { date: x.date, sets: [] }); g.sets.push(x); });
    return `
      <section class="gbl-head">
        <div><h2>${esc(s.name)}</h2>
        <div class="hint">${dayLabel(startOf(s), true)} to ${dayLabel(endOf(s), true)}${s.url ? ` · <a href="${esc(s.url)}" target="_blank" rel="noopener">season page</a>` : ''}</div>
        <div>${status}</div></div>
      </section>
      <section class="tiles">
        ${tile('Rank now', st.lastRank ? `<span class="tile-rank">${rankBadge(st.lastRank, 'big')}${rankLabel(st.lastRank)}</span>` : '—')}
        ${tile('Rating now', st.lastRating != null ? fmtN(st.lastRating) : '—', st.peak ? `Peak ${fmtN(st.peak)}` : '')}
        ${tile('Battles', fmtN(st.battles), `${st.sets} set${st.sets === 1 ? '' : 's'}`)}
        ${tile('Win rate', st.battles ? st.rate + '%' : '—', st.battles ? `${st.wins}–${st.battles - st.wins}` : '')}
        ${tile('5–0 sets', st.fiveO, st.bestRun > 1 ? `Best run: ${st.bestRun} in a row` : '')}
        ${tile('Best day', st.bestDay ? dayLabel(st.bestDay.date) : '—', st.bestDay ? `${st.bestDay.wins} wins in ${st.bestDay.sets} set${st.bestDay.sets === 1 ? '' : 's'}` : '')}
      </section>
      <section class="panel"><h3>Rating</h3>${chartSVG(st)}
        <div class="miles">${MS.map((m) => `<span class="mile${st.miles[m.name] ? ' got' : ''}">${img((D.milestoneIcons || {})[m.name], 'm-ico', '')}${m.name} <span class="hint">${fmtN(m.rating)}</span>${st.miles[m.name] ? ` · ${dayLabel(st.miles[m.name].date)}` : ''}</span>`).join('')}</div></section>
      <section class="panel"><h3>Rank progress</h3>${st.ranks.length ? `<div class="miles">${st.ranks.map((r) => `<span class="mile got">${rankBadge(r.rank, 'sm')}${rankLabel(r.rank)} · ${dayLabel(r.date)}</span>`).join('')}</div>` : '<p class="hint">Log a set with your rank to start.</p>'}</section>
      <section class="panel two">
        <div><h3>By format</h3>${table(fRows, ['Format', 'Sets', 'W–L', 'Win rate'])}</div>
        <div><h3>By team</h3>${table(tRows, ['Team', 'Sets', 'W–L', 'Win rate'])}</div>
      </section>
      <section class="panel"><h3>Sets</h3>${byDate.length ? byDate.map((g) => `<div class="day"><div class="day-h">${dayLabel(g.date, true)} <span class="hint">${g.sets.reduce((a, x) => a + Number(x.wins || 0), 0)}–${g.sets.reduce((a, x) => a + 5 - Number(x.wins || 0), 0)}</span></div>
        ${g.sets.map((x) => `<button type="button" class="set-row" data-set="${x.id}">
          <span class="pips">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < x.wins ? 'w' : 'l'}"></i>`).join('')}</span>
          <span class="set-f">${fmtIcon(fmt(s, x.format), 'f-ico sm')}${esc(fmt(s, x.format).name)}</span>
          <span class="set-r">${x.rank ? rankBadge(x.rank, 'sm') + rankLabel(x.rank) : ''}${x.rating !== '' && x.rating != null ? ` · ${fmtN(x.rating)}` : ''}</span>
          ${teamLabel(x.team) ? `<span class="hint set-t">${esc(teamLabel(x.team))}</span>` : ''}
          ${x.note ? `<span class="hint set-t">${esc(x.note)}</span>` : ''}</button>`).join('')}</div>`).join('') : '<p class="hint">No sets yet. Use "+ Log a set" after you play.</p>'}</section>
      <details class="counts"><summary>Season schedule</summary>
        <table class="rules gbl-t">${s.blocks.map(([a, b, keys]) => `<tr class="${a <= t && t <= b ? 'now' : ''}"><td>${dayLabel(a)} – ${dayLabel(b)}</td><td>${keys.map((k) => `<div class="f-line">${fmtIcon(fmt(s, k), 'f-ico sm')}${esc(fmt(s, k).name)}</div>`).join('')}</td></tr>`).join('')}</table>
        <p class="hint">Each week starts and ends at 1 PM PST (3 PM in Honduras).</p></details>`;
  }

  // ---- roster: logged Pokémon ticked for the format's league, by readiness ----
  function typeOk(f, e) {
    const ts = e.types || [];
    if (f.types && !ts.some((t) => f.types.includes(t))) return false;
    if (f.banTypes && ts.some((t) => f.banTypes.includes(t))) return false;
    if (f.ban && f.ban.includes(e.name)) return false;
    return true;
  }
  // Mega Edition formats (and Mega cups): Mega Evolved / Primal Pokémon may play, their level lowered to fit the cap
  const megaFormat = (f) => (f.mega != null ? !!f.mega : /\bmega\b/i.test(f.name || ''));
  function roster(f) {
    const L = LEAGUE_OF[LEAGUE_TAG[f.league]];
    const out = { ready: [], up: [], unsure: [] };
    if (!L) return out;
    const iv = (m) => (m.iv && m.iv.every((x) => x !== '' && x != null) ? m.iv.map(Number) : null);
    // every logged Pokémon with a Mega level unlocked joins, ticked for a league or not (Lee, 2026-12-02), once per Mega
    if (megaFormat(f)) for (const m of Store.mons()) {
      const e = Catalog.BYID[m.entry];
      if (!e) continue;
      for (const mg of MonPage.megaForms(e, m)) {
        if (!typeOk(f, { types: mg.me.types, name: e.name })) continue;
        const rd = PvP.megaReady(mg.me, m, L), v = iv(m);
        const r = !L.noRank && v ? PvP.rank(mg.me, v, L.cap, m.bb) : null;
        const lv = m.level === '' || m.level == null ? null : Number(m.level) + (m.bb ? 1 : 0);
        const sc = v && lv ? (L.cap === Infinity ? { level: lv, cp: PvP.cp(mg.me.stats, v, lv) } : PvP.megaScaled(mg.me, v, lv, L.cap)) : null;
        const item = { m, e, rd, r, mg, sc };
        (rd.ok ? out.ready : rd.ok === false ? out.up : out.unsure).push(item);
      }
    }
    for (const m of Store.mons()) {
      if (!(m.leagues || []).includes(L.tag)) continue;
      const e = Catalog.BYID[m.entry];
      if (!e || !typeOk(f, e)) continue;
      const rd = PvP.ready(e, m, L);
      if (rd.over) continue;
      const iv = m.iv && m.iv.every((x) => x !== '' && x != null) ? m.iv.map(Number) : null;
      const r = !L.noRank && iv ? PvP.rank(e, iv, L.cap, m.bb) : null;
      const item = { m, e, rd, r };
      (rd.ok ? out.ready : rd.ok === false ? out.up : out.unsure).push(item);
    }
    const by = (a, b) => (a.r ? a.r.rank : 1e9) - (b.r ? b.r.rank : 1e9) || (b.m.cp || 0) - (a.m.cp || 0);
    out.ready.sort(by); out.up.sort(by); out.unsure.sort(by);
    return out;
  }
  function rosterHTML(s) {
    const keys = seasonFormats(s), live = formatsOn(s, today());
    if (!keys.includes(rosterFormat)) rosterFormat = live[0] || keys[0];
    const f = fmt(s, rosterFormat), R = roster(f), L = LEAGUE_OF[f.league];
    const card = ({ m, e, rd, r, mg, sc }) => {
      const icon = (mg && mg.icon) || Catalog.iconSrc(e, m.shiny, Catalog.kindOf(m) === 'gmax', m.gender === 'f');
      const cls = `cp-mega ${e.primal ? (e.num === 382 ? 'primal-alpha' : 'primal-omega') : 'mega'}`;
      const cpLine = mg ? (sc ? `<b class="${cls}">CP ${fmtN(sc.cp)}</b>${sc.scaled ? ` (scaled to Lv ${sc.level})` : ` · Lv ${sc.level}`}` : 'Add its IVs and level to see its CP')
        : [m.cp ? `CP ${m.cp}` : '', m.level ? `Lv ${m.level}` : ''].filter(Boolean).join(' · ');
      return `<button type="button" class="mon-card${mg ? ' mega' : ''}" data-entry="${esc(e.id)}">
        ${icon ? `<img class="ico" src="${icon}" alt="">` : '<span class="ico none"></span>'}
        <div class="mon-body"><div><b>${esc(mg ? (m.nick ? `${m.nick} · ${mg.name}` : mg.name) : m.nick || e.name)}</b>${e.form ? ` <span class="form">${esc(e.form)}</span>` : ''}</div>
        <div class="mon-stats"><span>${[cpLine, r ? `${L.short} #${r.rank}` : ''].filter(Boolean).join(' · ')}</span></div>
        <div class="hint">${rd.ok ? '<span class="ev-ok">Battle-ready</span>' : esc(rd.why)}</div></div></button>`;
    };
    const group = (title, list, cls) => list.length ? `<h3>${title} <span class="hint">(${list.length})</span></h3><div class="mon-list ${cls || ''}">${list.map(card).join('')}</div>` : '';
    const total = R.ready.length + R.up.length + R.unsure.length;
    return `
      <section class="bar roster-bar">${fmtIcon(f, 'f-ico')}<label class="hint">Format
        <select id="rosterFormat">${keys.map((k) => `<option value="${esc(k)}"${k === rosterFormat ? ' selected' : ''}>${esc(fmt(s, k).name)}${live.includes(k) ? ' (this week)' : ''}</option>`).join('')}</select></label></section>
      ${f.note ? `<p class="hint">${esc(f.note)}</p>` : ''}
      ${megaFormat(f) && L && L.cap !== Infinity ? `<p class="hint">Mega Evolved Pokémon are listed with their Mega stats and types, at the level the game lowers them to so they fit under ${fmtN(L.cap)} CP. Ones with a Mega level unlocked join on their own.</p>` : ''}
      ${f.types ? `<p class="hint">Types allowed: ${f.types.join(', ')}${f.banTypes ? `. Not allowed: ${f.banTypes.join(', ')}` : ''}.</p>` : ''}
      ${total ? group('Battle-ready', R.ready) + group('Still powering up', R.up, 'dim') + group('Can’t tell yet', R.unsure, 'dim')
        : `<p class="hint">Nobody on this roster yet. On a logged Pokémon's page, tick <b>${esc(L ? L.name : f.name)}</b> under PvP leagues to add it here.${megaFormat(f) ? ' Any Pokémon with its Mega level unlocked shows up here on its own.' : ''}</p>`}`;
  }

  // ---- the log-a-set form ----
  function speciesList() {
    if (speciesList.cache) return speciesList.cache;
    const map = {};
    for (const e of Catalog.DEX) map[e.name + (e.form ? ` (${e.form})` : '')] = e.id;
    return (speciesList.cache = map);
  }
  // a typed Pokémon name -> entry id; accepts "Stunfisk (Galarian)", "Galarian Stunfisk" or "stunfisk galarian"
  function findSpecies(text) {
    const t = String(text || '').trim();
    if (!t) return null;
    if (speciesList()[t]) return speciesList()[t];
    const n = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').sort().join(' ');
    const key = (e) => `${e.name} ${e.form}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').sort().join(' ');
    const e = Catalog.DEX.find((x) => key(x) === n);
    return e ? e.id : null;
  }
  function slotOptions(f, sel) {
    const R = roster(f), L = LEAGUE_OF[f.league];
    const o = (v, label, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(label)}</option>`;
    const val = (x) => (x.mg ? `g:${x.m.uid}:${x.mg.k}` : 'u:' + x.m.uid);
    const selV = sel ? (sel.uid ? (sel.mega ? `g:${sel.uid}:${sel.mega}` : 'u:' + sel.uid) : 'e:' + sel.entry) : '';
    const lab = (x) => { const { m, e, rd, r, mg, sc } = x;
      return `${mg ? (m.nick ? `${m.nick} · ${mg.name}` : mg.name) : m.nick || e.name}${e.form ? ` (${e.form})` : ''}${mg ? (sc ? ` · CP ${sc.cp}` : '') : m.cp ? ` · CP ${m.cp}` : ''}${r ? ` · ${L.short} #${r.rank}` : ''}${rd.ok ? '' : ` · ${rd.why}`}`; };
    const grp = (t, list) => list.length ? `<optgroup label="${t}">${list.map((x) => o(val(x), lab(x), selV === val(x))).join('')}</optgroup>` : '';
    let extra = '';
    const inList = [...R.ready, ...R.up, ...R.unsure].some((x) => val(x) === selV);
    if (selV && !inList) extra = o(selV, slotName(sel), true);
    return o('', '—', !selV) + extra + grp('Battle-ready', R.ready) + grp('Still powering up', R.up) + grp('Can’t tell yet', R.unsure)
      + o('__other', 'Another Pokémon (not on my roster)…', false);
  }
  function editSet(x) {
    const s = season();
    const isNew = !x;
    const prev = setsOf(s).slice(-1)[0];
    x = x ? JSON.parse(JSON.stringify(x)) : { season: s.id, date: today(), format: prev ? prev.format : '', wins: '', rank: prev ? prev.rank : '', rating: '', team: [null, null, null], note: '' };
    const f = $('setForm');
    const draw = () => {
      let keys = formatsOn(s, x.date);
      const off = !keys.length;
      if (off) keys = seasonFormats(s);
      if (!keys.includes(x.format)) {
        x.format = keys[0];
        if (isNew) { const last = setsOf(s).filter((y) => y.format === x.format).slice(-1)[0]; if (last) x.team = last.team.slice(); }
      }
      const fm = fmt(s, x.format);
      const rankOpts = ['<option value="">—</option>'].concat(Array.from({ length: 24 }, (_, i) => i + 1)
        .map((r) => `<option value="${r}"${Number(x.rank) === r ? ' selected' : ''}>${rankLabel(r)}</option>`)).join('');
      f.innerHTML = `
        <h2>${isNew ? 'Log a set' : 'Edit set'}</h2>
        <div class="grid">
          <label>Date <input type="date" name="date" value="${esc(x.date)}" min="${startOf(s)}" max="${endOf(s)}"></label>
          <div class="full"><div class="hint">Format</div><div class="kinds fmt-pick">${keys.map((k) => `<label class="kind-pick"><input type="radio" name="format" value="${esc(k)}"${k === x.format ? ' checked' : ''}>${fmtIcon(fmt(s, k), 'f-ico')}${esc(fmt(s, k).name)}</label>`).join('')}</div></div>
          ${off ? '<p class="hint full">That day isn’t in this season, so every format is listed.</p>' : ''}
          ${fm.note ? `<p class="hint full">${esc(fm.note)}</p>` : ''}
        </div>
        <h3>Wins in this set</h3>
        <div class="kinds">${[0, 1, 2, 3, 4, 5].map((w) => `<label class="kind-pick"><input type="radio" name="wins" value="${w}"${String(x.wins) === String(w) ? ' checked' : ''}> ${w}–${5 - w}</label>`).join('')}</div>
        <div class="grid">
          <label>Rank after the set <select name="rank">${rankOpts}</select></label>
          <label${Number(x.rank) >= 20 ? '' : ' hidden'} id="ratingBox">Rating after the set <input type="number" name="rating" min="0" max="5000" inputmode="numeric" value="${esc(x.rating)}" placeholder="optional"></label>
        </div>
        <h3>Team <span class="hint">(optional: lead, swap, closer)</span></h3>
        <div class="grid three">${['Lead', 'Swap', 'Closer'].map((n, i) => `<label>${n}
          <select name="slot${i}">${slotOptions(fm, x.team[i])}</select>
          <input name="other${i}" list="gblSpecies" placeholder="Type a Pokémon" hidden></label>`).join('')}</div>
        <div class="grid"><label class="full">Note <input name="note" value="${esc(x.note)}" placeholder="optional"></label></div>
        <div class="row">
          <button type="submit" class="btn">Save</button>
          <button type="button" class="btn ghost" id="setCancel">Cancel</button>
          ${isNew ? '' : '<button type="button" class="btn danger" id="setDelete">Delete</button>'}
        </div>`;
      $('setCancel').onclick = () => $('setDlg').close();
      const del = $('setDelete');
      if (del) del.onclick = () => {
        if (!confirm('Delete this set?')) return;
        Store.gbl().sets = Store.gbl().sets.filter((y) => y.id !== x.id);
        Store.gblChanged(); $('setDlg').close(); render();
      };
    };
    let missing = [];
    const read = () => {
      const fd = new FormData(f), g = (k) => (fd.get(k) == null ? '' : String(fd.get(k)).trim());
      x.date = g('date') || x.date; x.format = g('format') || x.format;
      x.wins = g('wins') === '' ? '' : Number(g('wins'));
      x.rank = g('rank') === '' ? '' : Number(g('rank'));
      x.rating = x.rank >= 20 && g('rating') !== '' ? Number(g('rating')) : '';
      x.note = g('note');
      missing = [];
      x.team = [0, 1, 2].map((i) => {
        const v = g('slot' + i);
        if (v === '__other') { const id = findSpecies(g('other' + i)); if (!id && g('other' + i)) missing.push(g('other' + i)); return id ? { entry: id } : null; }
        if (v.startsWith('g:')) { const [, uid, mega] = v.split(':'); return { uid, mega }; }
        return v.startsWith('u:') ? { uid: v.slice(2) } : v.startsWith('e:') ? { entry: v.slice(2) } : null;
      });
    };
    f.onchange = (ev) => {
      const n = ev.target.name;
      if (/^slot\d$/.test(n)) { f.elements['other' + n.slice(4)].hidden = ev.target.value !== '__other'; if (ev.target.value === '__other') f.elements['other' + n.slice(4)].focus(); return; }
      if (/^other\d$/.test(n)) return;
      read();
      if (n === 'date' || n === 'format') return draw();
      if (n === 'rank') $('ratingBox').hidden = !(x.rank >= 20);
    };
    f.onsubmit = (ev) => {
      ev.preventDefault();
      read();
      if (x.wins === '') { alert('Pick how many battles you won in this set.'); return; }
      if (missing.length) { alert(`Couldn't find ${missing.join(', ')}. Pick a name from the suggestions as you type.`); return; }
      const all = Store.gbl().sets;
      if (!x.id) { x.id = Store.uid(); x.added = new Date().toISOString(); all.push(x); }
      else { const i = all.findIndex((y) => y.id === x.id); if (i >= 0) all[i] = x; else all.push(x); }
      Store.gblChanged();
      $('setDlg').close();
      render();
    };
    draw();
    $('setDlg').showModal();
  }

  // ---- adding a season by pasting its schedule from the news page ----
  const MONTH_N = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function parseSchedule(text, year) {
    const known = {};
    for (const [k, f] of Object.entries(D.formats)) known[norm(f.name)] = k;
    for (const s of Store.gbl().seasons || []) for (const [k, f] of Object.entries(s.formats || {})) known[norm(f.name)] = k;
    const blocks = [], formats = {};
    let y = year, lastM = 0, cur = null;
    const day = (mon, d) => {
      const m = MONTH_N[mon.slice(0, 3).toLowerCase()];
      if (!m) return null;
      if (lastM && m < lastM) y++;
      lastM = m;
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    };
    for (let line of text.split(/\r?\n/)) {
      line = line.replace(/\*+/g, '').trim();
      if (!line) continue;
      const dm = line.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:,\s*\d{4})?\s*[-–—]\s*([A-Za-z]{3,9})?\.?\s*(\d{1,2})/);
      if (dm) {
        const a = day(dm[1], +dm[2]), b = day(dm[3] || dm[1], +dm[4]);
        if (a && b) { blocks.push(cur = [a, b, []]); continue; }
      }
      if (!cur || line.length > 60 || !/league|cup/i.test(line)) continue;
      const n = norm(line);
      let key = known[n];
      if (!key) {
        key = n.replace(/ /g, '-');
        const league = /ultra/.test(n) ? 'ultra' : /master/.test(n) ? 'master' : /little/.test(n) ? 'little' : 'great';
        formats[key] = { name: line, league, cap: { great: 1500, ultra: 2500, master: Infinity, little: 500 }[league] };
        known[n] = key;
      }
      if (!cur[2].includes(key)) cur[2].push(key);
    }
    return { blocks: blocks.filter((b) => b[2].length), formats };
  }
  function addSeason() {
    const f = $('seasonForm');
    let parsed = null;
    f.innerHTML = `
      <h2>Add a season</h2>
      <p class="hint">Open the season's news page on pokemongo.com, select the schedule (from the first date down to the last
        week's leagues), copy it, and paste it below.</p>
      <div class="grid">
        <label>Season name <input name="name" placeholder="e.g. Daydream Destinations"></label>
        <label>Year it starts <input name="year" type="number" value="${new Date().getFullYear()}"></label>
        <label class="full">News page link <input name="url" placeholder="optional"></label>
        <label class="full">Schedule <textarea name="text" rows="8" placeholder="December 1 - December 8&#10;Great League: Mega Edition&#10;Ultra League: Mega Edition&#10;…"></textarea></label>
      </div>
      <div id="seasonPreview"></div>
      <div class="row"><button type="button" class="btn ghost" id="seasonRead">Read schedule</button>
        <button type="submit" class="btn" id="seasonSave" disabled>Save season</button>
        <button type="button" class="btn ghost" id="seasonCancel">Cancel</button></div>`;
    $('seasonCancel').onclick = () => $('seasonDlg').close();
    $('seasonRead').onclick = () => {
      parsed = parseSchedule(f.elements.text.value, Number(f.elements.year.value) || new Date().getFullYear());
      const fm = (k) => (parsed.formats[k] || D.formats[k] || {}).name || k;
      $('seasonPreview').innerHTML = parsed.blocks.length
        ? `<table class="rules gbl-t">${parsed.blocks.map(([a, b, ks]) => `<tr><td>${dayLabel(a, true)} – ${dayLabel(b, true)}</td><td>${ks.map((k) => esc(fm(k)) + (parsed.formats[k] ? ' <span class="hint">(new)</span>' : '')).join('<br>')}</td></tr>`).join('')}</table>
           <p class="hint">${parsed.blocks.length} weeks found. Check it looks right, then save. "(new)" formats have no type rules; you decide what fits.</p>`
        : '<p class="ev-miss">No weeks found. Make sure the dates (like "December 1 - December 8") are in what you pasted.</p>';
      $('seasonSave').disabled = !parsed.blocks.length;
    };
    f.onsubmit = (ev) => {
      ev.preventDefault();
      if (!parsed || !parsed.blocks.length) return;
      const name = f.elements.name.value.trim() || `Season starting ${dayLabel(parsed.blocks[0][0], true)}`;
      const s = { id: `${parsed.blocks[0][0]}-${norm(name).replace(/ /g, '-')}`, name, url: f.elements.url.value.trim(), blocks: parsed.blocks, formats: parsed.formats, added: true };
      const list = Store.gbl().seasons || (Store.gbl().seasons = []);
      const i = list.findIndex((x) => x.id === s.id);
      if (i >= 0) list[i] = s; else list.push(s);
      Store.gblChanged();
      seasonId = s.id;
      $('seasonDlg').close();
      render();
    };
    $('seasonDlg').showModal();
  }

  // ---- page ----
  function render() {
    const v = $('view-gbl');
    if (!v || v.hidden) return;
    const s = season();
    $('gblSeason').innerHTML = seasons().map((x) => `<option value="${esc(x.id)}"${x.id === s.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
    document.querySelectorAll('[data-gpage]').forEach((b) => b.classList.toggle('active', b.dataset.gpage === page));
    $('gblBody').innerHTML = page === 'roster' ? rosterHTML(s) : seasonHTML(s);
  }

  function init() {
    if (!$('view-gbl')) return;
    $('gblSpecies').innerHTML = Object.keys(speciesList()).map((n) => `<option value="${esc(n)}">`).join('');
    document.querySelectorAll('.tab[data-view]').forEach((t) => t.addEventListener('click', () => {
      if (t.disabled) return;
      document.querySelectorAll('.tab[data-view]').forEach((x) => x.classList.toggle('active', x === t));
      document.querySelectorAll('main[id^="view-"]').forEach((m) => { m.hidden = m.id !== 'view-' + t.dataset.view; });
      render();
    }));
    $('gblSeason').onchange = (ev) => { seasonId = ev.target.value; render(); };
    $('gblLog').onclick = () => editSet(null);
    $('gblAddSeason').onclick = addSeason;
    document.querySelectorAll('[data-gpage]').forEach((b) => b.onclick = () => { page = b.dataset.gpage; render(); });
    $('gblBody').addEventListener('click', (ev) => {
      const row = ev.target.closest('[data-set]');
      if (row) return editSet(Store.gbl().sets.find((x) => x.id === row.dataset.set));
      const mon = ev.target.closest('[data-entry]');
      if (mon) MonPage.open(Catalog.BYID[mon.dataset.entry]);
    });
    $('gblBody').addEventListener('change', (ev) => { if (ev.target.id === 'rosterFormat') { rosterFormat = ev.target.value; render(); } });
    // the species page can change ticks/levels; refresh the roster when it closes
    document.addEventListener('close', (ev) => { if (ev.target.id === 'monDlg' || ev.target.id === 'editDlg') render(); }, true);
    Store.on((ev) => { if (ev === 'loaded') render(); });
  }
  init();

  return { render, parseSchedule, stats, season };
})();
