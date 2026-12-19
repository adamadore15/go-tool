// RaidSync: keeps the Solo Raid log the same on the phone and the PC through a secret GitHub Gist
// (Lee's pick, 2026-12-19: no new account). Each device keeps its own copy in the browser (Store) and,
// once Lee pastes a GitHub key ("classic" token with only the "gist" box ticked), swaps raids with
// one secret gist holding go-tool-raids.json. Both devices find the same gist by that file name.
// Merging is per raid: the most recently changed copy of each raid wins; deleted raids travel as
// { id, deleted: true, updated } so a delete on one device reaches the other.
// Only raids are synced. The Catalog and Battle League stay in the PC save (folder file).
window.RaidSync = (function () {
  const KEY = 'gotool.raidsync.v1';     // { token, gist, last }  (kept in this browser only)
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
    return r.json();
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
    if (!f) return [];
    let text = f.content;
    if (f.truncated) text = await (await fetch(f.raw_url, { cache: 'no-store' })).text();
    try { return JSON.parse(text).raids || []; } catch (e) { return []; }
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
      Store.mergeRaids(theirs);
      const mine = Store.allRaids();
      // only write when this device has something the gist doesn't
      const tMap = new Map(theirs.map((r) => [r.id, r.updated || '']));
      const ahead = mine.some((r) => !tMap.has(r.id) || (r.updated || '') > tMap.get(r.id));
      if (ahead) await gh('/gists/' + id, { method: 'PATCH', body: JSON.stringify({ files: { [FILE]: { content: JSON.stringify({ raids: mine }) } } }) });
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
    sync, connect, disconnect,
    on: (f) => listeners.push(f),
    state: () => state, message: () => message,
    connected: () => !!cfg.token,
    last: () => cfg.last || null,
  };
})();
