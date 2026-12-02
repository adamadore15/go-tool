// PvP maths: league caps, max CP, and IV rank within a league (the usual "stat product" ranking).
// For each of the 4,096 IV spreads, take the highest level (up to 50) that stays under the CP cap, then
// rank spreads by attack x defense x HP at that level. Rank 1 is the best spread for that league.
window.PvP = (function () {
  const CPM = window.GOCPM || [];
  const MAX_LEVEL = 50;  // 51 for a Best Buddy (+1 level while it's your buddy)
  // min: a species only gets a league column if its max CP reaches this (95% of the cap), so ones that
  // can't get near the cap (Shuckle in Great League, Medicham in Ultra League) don't get a box by default.
  // Lee can still tick a logged one for the league by hand, and then its box shows and counts.
  const LEAGUES = [
    { key: 'gl', tag: 'great', name: 'Great League', short: 'GL', cap: 1500, min: 1425 },
    { key: 'ul', tag: 'ultra', name: 'Ultra League', short: 'UL', cap: 2500, min: 2375 },
    // Little Cup: only Pokémon that haven't evolved and still can (first stage, not fully evolved). No IV rank (Lee).
    { key: 'lc', tag: 'little', name: 'Little Cup', short: 'LC', cap: 500, min: 475, young: true, noRank: true },
    // Master League: no cap, no Catalog column; ticked ones go on the GBL roster, battle-ready at level 50
    { key: 'ml', tag: 'master', name: 'Master League', short: 'ML', cap: Infinity, min: 0, noRank: true, noColumn: true },
  ];
  const LEVELS = [];
  for (let l = 1; l <= MAX_LEVEL + 1; l += 0.5) LEVELS.push(l);

  function cpm(level) {
    const i = Math.floor(level) - 1;
    return level % 1 === 0 ? CPM[i] : Math.sqrt((CPM[i] ** 2 + CPM[i + 1] ** 2) / 2);
  }
  function cp(stats, iv, level) {
    const m = cpm(level);
    return Math.max(10, Math.floor((stats[0] + iv[0]) * Math.sqrt(stats[1] + iv[1]) * Math.sqrt(stats[2] + iv[2]) * m * m / 10));
  }
  // highest CP the species can reach (perfect IVs, level 50)
  const maxCP = (e, bb) => cp(e.stats, [15, 15, 15], MAX_LEVEL + (bb ? 1 : 0));
  // can this species play in the league at all (max CP at least the league's minimum)?
  // allowed: may it enter at all (Little Cup is first-stage, unevolved only); fits: allowed and gets near the cap
  const allowed = (e, L) => !L.young || (e.fs !== false && e.fe === false);
  const fits = (e, L) => allowed(e, L) && maxCP(e) >= L.min;

  function best(stats, iv, cap, top) {
    let lv = null;
    for (const l of LEVELS) { if (l > top) break; if (cp(stats, iv, l) <= cap) lv = l; else break; }
    if (lv == null) return null;
    const m = cpm(lv);
    const sp = (stats[0] + iv[0]) * m * (stats[1] + iv[1]) * m * Math.floor((stats[2] + iv[2]) * m);
    return { level: lv, cp: cp(stats, iv, lv), sp };
  }

  const cache = {};
  function table(e, cap, top) {
    const key = e.stats.join('/') + '@' + cap + '/' + top;
    if (cache[key]) return cache[key];
    const rows = [];
    for (let a = 0; a < 16; a++) for (let d = 0; d < 16; d++) for (let s = 0; s < 16; s++) {
      const b = best(e.stats, [a, d, s], cap, top);
      if (b) rows.push({ iv: a * 256 + d * 16 + s, sp: b.sp, level: b.level, cp: b.cp });
    }
    rows.sort((x, y) => y.sp - x.sp);
    const byIv = {};
    rows.forEach((r, i) => { byIv[r.iv] = { rank: i + 1, pct: Math.round(r.sp / rows[0].sp * 1000) / 10, level: r.level, cp: r.cp }; });
    return (cache[key] = { byIv, of: rows.length });
  }

  // rank of one IV spread: { rank, of, pct (of the best stat product), level, cp } or null.
  // bb: rank it among level-51 spreads (a Best Buddy while it's your buddy) instead of level 50.
  function rank(e, iv, cap, bb) {
    if (!iv || iv.some((x) => x === '' || x == null)) return null;
    const t = table(e, cap, MAX_LEVEL + (bb ? 1 : 0));
    const r = t.byIv[iv[0] * 256 + iv[1] * 16 + iv[2]];
    return r ? Object.assign({ of: t.of }, r) : null;
  }

  // Is a logged Pokémon battle-ready for a league? It is once it's at the best level its IVs allow under the cap
  // (level 50 if it can never reach the cap; level 50 in Master League). A Best Buddy gets +1 while it's your buddy.
  // -> { ok: true|false|null (can't tell yet), need: its own level it needs, over: CP above the cap, why }
  function ready(e, m, L) {
    const lv = m.level === '' || m.level == null ? null : Number(m.level), plus = m.bb ? 1 : 0;
    if (m.cp !== '' && m.cp != null && Number(m.cp) > L.cap) return { ok: false, over: true, why: 'CP is over the cap' };
    let target;
    if (L.cap === Infinity || maxCP(e, m.bb) <= L.cap) target = MAX_LEVEL + plus;
    else {
      const iv = m.iv || [];
      if (iv.length < 3 || iv.some((x) => x === '' || x == null)) return { ok: null, why: 'add its IVs to check' };
      const r = rank(e, iv.map(Number), L.cap, m.bb);
      if (!r) return { ok: false, why: 'can\u2019t get under the cap' };
      target = r.level;
    }
    const need = target - plus;
    if (lv == null) return { ok: null, need, why: 'add its level to check' };
    return lv >= need ? { ok: true, need } : { ok: false, need, why: `needs level ${need}` };
  }

  // ---- Mega Evolved / Primal (Mega Edition leagues and cups) ----
  // Since GO Battle League: Twilight Trails (Sept 2026), a Mega Evolved or Primal Pokémon whose CP is over a Mega
  // Edition league's cap has its level lowered for the battle, just enough to fit, using the Mega's own stats.
  // e.ms (dex.js) = { M | X | Y: { s: [atk, def, hp], t: [types] } }. megaOf turns one into an entry-like object that
  // cp / rank / ready accept, so the same maths works on Mega stats.
  function megaOf(e, k) {
    const x = (e.ms || {})[k];
    return x ? { id: e.id + '@' + k, num: e.num, name: e.name, stats: x.s, types: x.t, fe: true } : null;
  }
  // level and CP a Mega battles at under a cap: its own level (+1 for a Best Buddy), lowered in half levels until it fits
  function megaScaled(me, iv, level, cap) {
    let lv = level;
    while (lv > 1 && cp(me.stats, iv, lv) > cap) lv -= 0.5;
    return { level: lv, cp: cp(me.stats, iv, lv), scaled: lv < level };
  }
  // battle-ready as a Mega: its own level reaches the best level its IVs allow under the cap (extra levels are just
  // trimmed off in battle). Its regular CP doesn't matter. Master League: level 50.
  const megaReady = (me, m, L) => ready(me, Object.assign({}, m, { cp: '' }), L);

  return { LEAGUES, maxCP, allowed, fits, rank, cp, ready, megaOf, megaScaled, megaReady };
})();
