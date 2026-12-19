// Store: Lee's save (what's owned, settings). Always kept in this browser (localStorage) so the app
// works anywhere, and written to data/go-tool.json in the connected folder (OneDrive) when connected.
// Whichever copy was saved most recently wins when the two meet.
window.Store = (function () {
  const LS_KEY = 'gotool.save.v1';
  const FILE = 'go-tool.json';
  const DEFAULT = () => ({
    version: 2,
    savedAt: null,
    settings: {
      variants: { normal: true, shadow: true, purified: true, dynamax: true, gmax: true, shiny: false, lucky: false, bb: false, gl: true, ul: true, lc: true },
      cats: { base: true, regional: true, form: false, costume: false },
      finalOnly: { gl: true, ul: true },  // kind -> true: only counts on fully evolved Pokémon
      species: {},    // dex number -> { kind: 'on' | 'off' }, per-species choice from the species page
      topRank: 100,   // league boxes get a "top rank" mark when their Pokémon's IV rank is this or better
    },
    // owned[entryId][variant] = 1 (have it, ticked by hand) or 'na' (doesn't exist in the game)
    owned: {},
    // individual Pokémon Lee has logged (see pokemon.js for the fields)
    mons: [],
    // GO Battle League log (see gbl.js): sets played, and seasons added by pasting a schedule
    gbl: { sets: [], seasons: [] },
    // Solo Raid log (see raids.js). Deleted raids stay as { id, deleted: true, updated } so the phone/PC sync
    // knows they were deleted rather than never seen.
    raids: [],
    // Lee's own changes to the "Raiding now" list on the phone (see raids.js): { updated, add: [boss], hide: [key] }
    bossEdits: { updated: '', add: [], hide: [] },
  });

  let save = DEFAULT();
  let dirHandle = null; // the data/ folder
  let live = false;
  let writeTimer = null;
  const listeners = [];

  function merge(base, s) {
    const out = DEFAULT();
    if (!s) return out;
    out.savedAt = s.savedAt || null;
    // version 2 (2026-11-28) moved completion to functional kinds, so older box choices are reset to the new defaults
    if ((s.version || 1) >= 2) Object.assign(out.settings.variants, (s.settings || {}).variants || {});
    Object.assign(out.settings.cats, (s.settings || {}).cats || {});
    out.settings.finalOnly = (s.settings || {}).finalOnly || {};
    // leagues (added 2026-11-28) start as "fully evolved only" so there's no GL box on every Caterpie
    for (const k of ['gl', 'ul']) if (!(k in out.settings.finalOnly)) out.settings.finalOnly[k] = true;
    out.settings.species = (s.settings || {}).species || {};
    if ((s.settings || {}).topRank) out.settings.topRank = s.settings.topRank;
    out.owned = s.owned || {};
    out.mons = s.mons || [];
    out.gbl = Object.assign({ sets: [], seasons: [] }, s.gbl || {});
    out.raids = s.raids || [];
    out.bossEdits = Object.assign({ updated: '', add: [], hide: [] }, s.bossEdits || {});
    return out;
  }

  function loadLocal() {
    try { save = merge(null, JSON.parse(localStorage.getItem(LS_KEY))); } catch (e) { save = DEFAULT(); }
  }

  function saveLocal() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(save)); } catch (e) { /* private mode: ignore */ }
  }

  function changed() {
    save.savedAt = new Date().toISOString();
    saveLocal();
    if (live) {
      clearTimeout(writeTimer);
      writeTimer = setTimeout(writeFile, 600);
    }
  }

  async function writeFile() {
    if (!dirHandle) return;
    try {
      const fh = await dirHandle.getFileHandle(FILE, { create: true });
      const w = await fh.createWritable();
      await w.write(JSON.stringify(save, null, 1));
      await w.close();
      emit('saved');
    } catch (e) {
      live = false;
      emit('error', e);
    }
  }

  // ---- folder handle memory (IndexedDB), so reconnecting is one click ----
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('gotool', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function idbGet(k) {
    const db = await idb();
    return new Promise((res) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); });
  }
  async function idbSet(k, v) {
    const db = await idb();
    return new Promise((res) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = res; });
  }

  async function useRoot(root) {
    // Prefer a data/ subfolder (same layout as Trainer's Table); create it if missing.
    dirHandle = await root.getDirectoryHandle('data', { create: true });
    let fileSave = null;
    try {
      const fh = await dirHandle.getFileHandle(FILE);
      fileSave = JSON.parse(await (await fh.getFile()).text());
    } catch (e) { /* no file yet */ }
    live = true;
    if (fileSave && (!save.savedAt || (fileSave.savedAt || '') > save.savedAt)) {
      save = merge(null, fileSave);
      saveLocal();
      emit('loaded', 'folder');
    } else {
      await writeFile(); // this browser's copy is newer (or the folder is empty)
      emit('loaded', 'browser');
    }
  }

  async function connect() {
    if (!window.showDirectoryPicker) throw new Error('This browser cannot open folders. Use Chrome or Edge on a computer.');
    let root = await idbGet('root');
    if (root) {
      const p = await root.requestPermission({ mode: 'readwrite' });
      if (p !== 'granted') root = null;
    }
    if (!root) {
      root = await window.showDirectoryPicker({ id: 'gotool', mode: 'readwrite' });
      await idbSet('root', root);
    }
    await useRoot(root);
  }

  async function hasRemembered() {
    try { return !!(await idbGet('root')); } catch (e) { return false; }
  }

  function on(fn) { listeners.push(fn); }
  function emit(ev, x) { listeners.forEach((f) => f(ev, x)); }

  function get(id, v) { return (save.owned[id] || {})[v]; }
  function set(id, v, val) {
    const o = save.owned[id] || (save.owned[id] = {});
    if (val == null) delete o[v]; else o[v] = val;
    if (!Object.keys(o).length) delete save.owned[id];
    changed();
  }

  // ---- logged Pokémon ----
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  function mons() { return save.mons; }
  function putMon(m) {
    if (!m.uid) { m.uid = uid(); m.added = new Date().toISOString(); save.mons.push(m); }
    else { const i = save.mons.findIndex((x) => x.uid === m.uid); if (i >= 0) save.mons[i] = m; else save.mons.push(m); }
    changed();
    return m;
  }
  function deleteMon(id) { save.mons = save.mons.filter((x) => x.uid !== id); changed(); }

  // ---- Solo Raid log ----
  function raids() { return save.raids.filter((r) => !r.deleted); }
  function putRaid(r) {
    r.updated = new Date().toISOString();
    if (!r.id) { r.id = uid(); r.added = r.updated; save.raids.push(r); }
    else { const i = save.raids.findIndex((x) => x.id === r.id); if (i >= 0) save.raids[i] = r; else save.raids.push(r); }
    changed(); emit('raids');
    return r;
  }
  function deleteRaid(id) {
    const i = save.raids.findIndex((x) => x.id === id);
    if (i >= 0) save.raids[i] = { id, deleted: true, updated: new Date().toISOString() };
    changed(); emit('raids');
  }
  // the sync brings in raids from the other device: newest 'updated' wins for each id
  function mergeRaids(list) {
    const byId = new Map(save.raids.map((r) => [r.id, r]));
    let n = 0;
    for (const r of list || []) {
      const mine = byId.get(r.id);
      if (!mine || (r.updated || '') > (mine.updated || '')) { byId.set(r.id, r); n++; }
    }
    if (n) { save.raids = [...byId.values()]; changed(); emit('raids'); }
    return n;
  }

  // the "Raiding now" edits travel with the raids; the newer set of edits wins as a whole
  function putBossEdits(x) { save.bossEdits = Object.assign({}, x, { updated: new Date().toISOString() }); changed(); emit('raids'); }
  function mergeBossEdits(x) {
    if (!x || (x.updated || '') <= (save.bossEdits.updated || '')) return false;
    save.bossEdits = Object.assign({ updated: '', add: [], hide: [] }, x); changed(); emit('raids');
    return true;
  }

  function exportJSON() { return JSON.stringify(save, null, 1); }
  function importJSON(text) { save = merge(null, JSON.parse(text)); changed(); emit('loaded', 'import'); }

  loadLocal();
  return {
    get, set, mons, putMon, deleteMon, connect, hasRemembered, on, exportJSON, importJSON,
    settings: () => save.settings,
    gbl: () => save.gbl,
    gblChanged: changed,
    raids, putRaid, deleteRaid, mergeRaids, allRaids: () => save.raids,
    bossEdits: () => save.bossEdits, putBossEdits, mergeBossEdits,
    uid,
    settingsChanged: changed,
    isLive: () => live,
  };
})();
