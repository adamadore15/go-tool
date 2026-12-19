// RaidSync: keeps the Solo Raid log the same on the phone and the PC through a secret GitHub Gist
// (Lee's pick, 2026-12-19: no new account). Each device keeps its own copy in the browser (Store) and,
// once Lee pastes a GitHub key ("classic" token with only the "gist" box ticked), swaps raids with
// one secret gist holding go-tool-raids.json. Both devices find the same gist by that file name.
// Merging is per raid: the most recently changed copy of each raid wins; deleted raids travel as
// { id, deleted: true, updated } so a delete on one device reaches the other.
// Only raids are synced. The Catalog and Battle League stay in the PC save (folder file).
// Shots: team screenshots taken on the phone (Lee, 2026-12-19). The picture itself never goes in the save
// (it would bloat it): it waits in this browser's IndexedDB, keyed by the raid id while it is "pending",
// then travels as its own small secret gist (one per screenshot) and the raid keeps only that gist's id
// in raid.shot. Viewing it elsewhere downloads it once and keeps a copy here, keyed by the gist id.
// When the team is filled in on the PC and the screenshot is removed, its gist is deleted.
window.Shots = (function () {
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((ok, bad) => {
      const q = indexedDB.open('gotool-shots', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('shots');
      q.onsuccess = () => ok(q.result);
      q.onerror = () => bad(q.error);
    });
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((ok, bad) => {
      const t = d.transaction('shots', mode); const st = t.objectStore('shots');
      const q = fn(st);
      t.oncomplete = () => ok(q && q.result); t.onerror = () => bad(t.error);
    });
  }
  return {
    get: (k) => tx('readonly', (st) => st.get(k)).catch(() => null),
    put: (k, v) => tx('readwrite', (st) => st.put(v, k)),
    del: (k) => tx('readwrite', (st) => st.delete(k)).catch(() => null),
    keys: () => tx('readonly', (st) => st.getAllKeys()).catch(() => []),
  };
})();

window.RaidSync = (function () {
  const KEY = 'gotool.raidsync.v1';     // { token, gist, last, trash: [screenshot gist ids to delete] }  (kept in this browser only)
  const FILE = 'go-tool-raids.json';
  const API = 'https://api.github.com';
  let cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { cfg = {}; }
  const saveCfg = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ } };
  const listeners = [];
  let state = cfg.token ? 'idle' : 'off';   // off | idle | syncing | ok | error | offline
  let message = '';
  let busy = null, again = false, timer = null;

  function emit() { listeners.forEach((f) => f(state, message)); }
  function setState(s, m) { state = s; message = m || ''; emit(); }

  async function gh(path, opts) {
    const r = await fetch(API + path, Object.assign({ cache: 'no-store' }, opts, {
      headers: Object.assign({ Authorization: 'token ' + cfg.token, Accept: 'application/vnd.github+json' },
        opts && opts.body ? { 'Content-Type': 'application/json' } : {}),
    }));
    if (r.status === 401) throw new Error('GitHub didn’t accept the key. Make a new one and paste it again.');
    if (r.status === 404 && path.startsWith('/gists/')) { const e = new Error('gone'); e.gone = true; throw e; }
    if (!r.ok) throw new Error(`GitHub said ${r.status}. Try again in a minute.`);
    return r.status === 204 ? null : r.json();
  }

  // the gist that holds the raids: remembered, else found by its file name, else made (secret)
  async function findGist() {
    if (cfg.gist) return cfg.gist;
    for (let page = 1; page <= 10; page++) {
      const list = await gh(`/gists?per_page=100&page=${page}`);
      const g = list.find((x) => x.files && x.files[FILE]);
      if (g) { cfg.gist = g.id; saveCfg(); return g.id; }
      if (list.length < 100) break;
    }
    const g = await gh('/gists', { method: 'POST', body: JSON.stringify({
      description: 'GO Tool: Solo Raid log (synced between phone and PC)', public: false,
      files: { [FILE]: { content: JSON.stringify({ raids: [] }) } } }) });
    cfg.gist = g.id; saveCfg();
    return g.id;
  }

  async function readGist(id) {
    const g = await gh('/gists/' + id);
    const f = g.files && g.files[FILE];
    if (!f) return {};
    let text = f.content;
    if (f.truncated) text = await (await fetch(f.raw_url, { cache: 'no-store' })).text();
    try { return JSON.parse(text) || {}; } catch (e) { return {}; }
  }

  // screenshots waiting on this device go up as their own secret gist; the raid then names that gist
  async function shotsUp() {
    for (const r of Store.raids().filter((x) => x.shot === 'pending')) {
      const data = await Shots.get(r.id);
      if (!data) continue;   // taken on the other device; it uploads it
      const g = await gh('/gists', { method: 'POST', body: JSON.stringify({
        description: 'GO Tool: team screenshot for a Solo Raid log entry', public: false,
        files: { [`team-${r.id}.txt`]: { content: data } } }) });
      await Shots.put(g.id, data);
      await Shots.del(r.id);
      const now = Store.raids().find((x) => x.id === r.id);
      if (now && now.shot === 'pending') { now.shot = g.id; Store.putRaid(now); } else trash(g.id);
    }
  }
  // delete removed screenshots' gists, and local copies no raid points to any more
  async function shotsTidy() {
    for (const id of (cfg.trash || []).slice()) {
      try { await gh('/gists/' + id, { method: 'DELETE' }); } catch (e) { if (!e.gone) continue; }
      cfg.trash = cfg.trash.filter((x) => x !== id); saveCfg();
    }
    const used = new Set();
    Store.raids().forEach((r) => { if (r.shot) used.add(r.shot === 'pending' ? r.id : r.shot); });
    for (const k of await Shots.keys()) if (!used.has(k)) await Shots.del(k);
  }
  function trash(id) {
    if (!id || id === 'pending') return;
    cfg.trash = [...new Set([...(cfg.trash || []), id])]; saveCfg();
    Shots.del(id);
  }
  // the picture for a raid: from this device, else downloaded once from its gist
  async function shot(r) {
    if (!r || !r.shot) return null;
    if (r.shot === 'pending') return Shots.get(r.id);
    const have = await Shots.get(r.shot);
    if (have) return have;
    if (!cfg.token) return null;
    const g = await gh('/gists/' + r.shot);
    const f = g.files && Object.values(g.files)[0];
    if (!f) return null;
    const text = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
    await Shots.put(r.shot, text);
    return text;
  }

  async function run() {
    if (!cfg.token) { setState('off'); return; }
    if (!navigator.onLine) { setState('offline', 'No signal: raids are saved on this device and will sync later.'); return; }
    setState('syncing');
    try {
      let id = await findGist();
      let theirs;
      try { theirs = await readGist(id); }
      catch (e) { if (!e.gone) throw e; cfg.gist = null; id = await findGist(); theirs = await readGist(id); }
      const tRaids = theirs.raids || [];
      Store.mergeRaids(tRaids);
      Store.mergeBossEdits(theirs.bossEdits);
      await shotsUp();
      const mine = Store.allRaids(), edits = Store.bossEdits();
      // only write when this device has something the gist doesn't
      const tMap = new Map(tRaids.map((r) => [r.id, r.updated || '']));
      const ahead = mine.some((r) => !tMap.has(r.id) || (r.updated || '') > tMap.get(r.id))
        || (edits.updated || '') > ((theirs.bossEdits || {}).updated || '');
      if (ahead) await gh('/gists/' + id, { method: 'PATCH', body: JSON.stringify({ files: { [FILE]: { content: JSON.stringify({ raids: mine, bossEdits: edits }) } } }) });
      await shotsTidy();
      cfg.last = new Date().toISOString(); saveCfg();
      setState('ok');
    } catch (e) {
      setState(navigator.onLine ? 'error' : 'offline', navigator.onLine ? e.message : 'No signal: raids are saved on this device and will sync later.');
    }
  }

  // one sync at a time; a request while one runs queues one more round
  function sync() {
    if (busy) { again = true; return busy; }
    busy = run().finally(() => { busy = null; if (again) { again = false; sync(); } });
    return busy;
  }
  function soon() { clearTimeout(timer); timer = setTimeout(sync, 800); }

  async function connect(token) {
    cfg = { token: String(token || '').trim() };
    saveCfg();
    await sync();
    if (state === 'error') { const m = message; cfg = {}; saveCfg(); setState('off'); throw new Error(m); }
  }
  function disconnect() { cfg = {}; saveCfg(); setState('off'); }

  Store.on((ev) => { if (ev === 'raids' && cfg.token && state !== 'syncing') soon(); else if (ev === 'raids' && cfg.token) again = true; });
  window.addEventListener('online', () => { if (cfg.token) sync(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && cfg.token) soon(); });
  if (cfg.token) setTimeout(sync, 300);

  return {
    sync, connect, disconnect, shot, trash,
    on: (f) => listeners.push(f),
    state: () => state, message: () => message,
    connected: () => !!cfg.token,
    last: () => cfg.last || null,
  };
})();
