// Catalog view: one row per species/form, one box per variant Lee cares about.
(function () {
  const VARIANTS = [
    { key: 'normal', label: 'Normal' },
    { key: 'shiny', label: 'Shiny' },
    { key: 'shadow', label: 'Shadow', applies: (e) => e.shadow },
    { key: 'purified', label: 'Purified', applies: (e) => e.shadow },
    { key: 'lucky', label: 'Lucky' },
    { key: 'mega', label: 'Mega', applies: (e) => e.mega },
    { key: 'dynamax', label: 'Dynamax' },
  ];
  const CATS = [
    { key: 'base', label: 'Main form of each Pokémon' },
    { key: 'regional', label: 'Regional forms (Alolan, Galarian…)' },
    { key: 'form', label: 'Other forms (Unown letters, Castform, Deoxys…)' },
    { key: 'costume', label: 'Costumes and event hats' },
  ];
  const PAGE = 120;
  const X = window.GODEX_EXTRA || {};
  const hidden = new Set(X.hide || []);
  const DEX = window.GODEX.concat(X.add || []).filter((e) => !hidden.has(e.id))
    .map((e) => Object.assign({ form: '', cat: 'base', types: [], shadow: false, mega: false }, e, (X.fix || {})[e.id]));
  DEX.sort((a, b) => a.num - b.num);
  const $ = (id) => document.getElementById(id);
  let naMode = false;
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
  function iconHTML(e) {
    const own = SPR[e.id] ? e : null;
    const src = own || mainIcon[e.num];
    if (!src) return `<span class="ico none">#${e.num}</span>`;
    const shiny = Store.get(e.id, 'shiny') === 1 && (SPR[src.id] || '').includes('s');
    return `<img class="ico" loading="lazy" alt="" src="sprites/${encodeURIComponent(src.id)}${shiny ? '.s' : ''}.webp"${shiny ? ' title="Shiny"' : ''}>`;
  }

  function activeVariants() { const v = Store.settings().variants; return VARIANTS.filter((x) => v[x.key]); }
  function applies(e, v) { return !v.applies || v.applies(e); }

  // a box counts toward completion if the variant applies and isn't marked "doesn't exist"
  function status(e) {
    let need = 0, have = 0;
    for (const v of activeVariants()) {
      if (!applies(e, v)) continue;
      const s = Store.get(e.id, v.key);
      if (s === 'na') continue;
      need++; if (s === 1) have++;
    }
    return { need, have, done: need > 0 && have === need };
  }

  function filtered() {
    const q = norm($('search').value || '');
    const gen = $('genFilter').value;
    const show = $('showFilter').value;
    const cats = Store.settings().cats;
    return DEX.filter((e) => {
      if (!cats[e.cat]) return false;
      if (gen && String(e.gen) !== gen) return false;
      if (q && !q.split(' ').every((w) => e._q.includes(w))) return false;
      if (show !== 'all') { const s = status(e); if (show === 'done' ? !s.done : s.done) return false; }
      return true;
    });
  }

  function cellHTML(e, v) {
    if (!applies(e, v)) return '';
    const s = Store.get(e.id, v.key);
    const cls = s === 1 ? 'have' : s === 'na' ? 'na' : '';
    return `<button class="cell ${cls}" data-id="${e.id}" data-v="${v.key}">${s === 1 ? '✓ ' : ''}${v.label}</button>`;
  }

  function rowHTML(e) {
    const s = status(e);
    const tag = e.cls ? `<span class="tag">${e.cls === 'ultra_beast' ? 'Ultra Beast' : e.cls === 'mythic' ? 'Mythical' : 'Legendary'}</span>` : '';
    return `<div class="row-e ${s.done ? 'done' : ''}" data-row="${e.id}">
      ${iconHTML(e)}<div class="who"><span class="num">#${String(e.num).padStart(4, '0')}</span><b>${e.name}</b>
        ${e.form ? `<span class="form"> · ${e.form}</span>` : ''}${tag}</div>
      <div class="cells">${activeVariants().map((v) => cellHTML(e, v)).join('')}</div></div>`;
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
    let need = 0, have = 0, done = 0, total = 0;
    for (const e of DEX) {
      if (!cats[e.cat]) continue;
      const s = status(e); need += s.need; have += s.have; total++; if (s.done) done++;
    }
    const pct = need ? Math.round((have / need) * 1000) / 10 : 0;
    $('pfill').style.width = pct + '%';
    $('ptext').textContent = `${have.toLocaleString()} of ${need.toLocaleString()} boxes (${pct}%) · ${done.toLocaleString()} of ${total.toLocaleString()} entries complete`;
  }

  function onCell(btn) {
    const id = btn.dataset.id, v = btn.dataset.v;
    const cur = Store.get(id, v);
    if (naMode) Store.set(id, v, cur === 'na' ? null : 'na');
    else if (cur === 'na') return; // greyed out: only changeable in "doesn't exist" mode
    else Store.set(id, v, cur === 1 ? null : 1);
    const e = DEX.find((x) => x.id === id);
    const row = document.querySelector(`[data-row="${CSS.escape(id)}"]`);
    if (row) row.outerHTML = rowHTML(e);
    progress();
  }

  // ---- Event check ----
  const PREFIX = { alolan: 'Alolan', galarian: 'Galarian', hisuian: 'Hisuian', paldean: 'Paldean' };
  const VWORDS = { shiny: 'shiny', shadow: 'shadow', purified: 'purified', lucky: 'lucky', mega: 'mega', dynamax: 'dynamax' };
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
    $('variantOpts').innerHTML = VARIANTS.map((v) => `<label><input type="checkbox" data-sv="${v.key}" ${s.variants[v.key] ? 'checked' : ''}> ${v.label}</label>`).join('');
    $('catOpts').innerHTML = CATS.map((c) => `<label><input type="checkbox" data-sc="${c.key}" ${s.cats[c.key] ? 'checked' : ''}> ${c.label}</label>`).join('');
    const m = window.GODEX_META || {};
    $('dexInfo').textContent = `Pokémon list: ${m.count} entries from the ${m.source}` + (m.gameData ? `, game data dated ${m.gameData}` : '') + `. Built ${m.built}.`;
  }

  function connUI(state) {
    const chip = $('connChip');
    if (Store.isLive()) { chip.textContent = 'Saved to folder ✓'; chip.className = 'chip live'; $('connectBtn').hidden = true; }
    else { chip.textContent = state === 'error' ? 'Folder lost: reconnect' : 'Saved in this browser only'; chip.className = 'chip'; $('connectBtn').hidden = false; }
  }

  // ---- wiring ----
  function init() {
    const gens = [...new Set(DEX.map((e) => e.gen))].sort((a, b) => a - b);
    $('genFilter').innerHTML += gens.map((g) => `<option value="${g}">Gen ${g}</option>`).join('');
    ['search', 'genFilter', 'showFilter'].forEach((id) => $(id).addEventListener('input', () => render()));
    $('list').addEventListener('click', (ev) => { const b = ev.target.closest('.cell'); if (b) onCell(b); });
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
      if (t.dataset.sc) s.cats[t.dataset.sc] = t.checked;
      if (t.dataset.sv || t.dataset.sc) { Store.settingsChanged(); render(); }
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
    Store.on((ev) => { connUI(ev); if (ev === 'loaded') render(); });
    Store.hasRemembered().then((r) => { if (r) $('connectBtn').textContent = 'Reconnect folder'; });
    connUI();
    render();
  }
  init();
})();
