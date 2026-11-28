// Fixes and additions on top of dex.js, for anything the game-master copy is missing or gets wrong
// (it can lag weeks or months behind the game). The app merges this in at start-up.
//
//   add:  new entries, same shape as a dex.js entry (at least id, num, name, form, cat, gen).
//   fix:  changes to an existing entry, by its id, e.g. { "PIKACHU_KURTA": { "cat": "costume" } }.
//   hide: ids to leave out of the Catalog entirely.
window.GODEX_EXTRA = {
  add: [],
  fix: {},
  hide: [],
};
