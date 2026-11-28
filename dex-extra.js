// Fixes and additions on top of dex.js, for anything the game-master copy is missing or gets wrong
// (it can lag weeks or months behind the game). The app merges this in at start-up.
//
//   add:  new entries, same shape as a dex.js entry (at least id, num, name, form, cat, gen).
//   fix:  changes to an existing entry, by its id, e.g. { "PIKACHU_KURTA": { "cat": "costume" } }.
//         maxMoves: true shows Max move levels even on a Regular one.
//   hide: ids to leave out of the Catalog entirely.
window.GODEX_EXTRA = {
  add: [],
  fix: {
    // these have Max moves in their regular form (Lee, 2026-11-28)
    ZACIAN_CROWNED_SWORD: { maxMoves: true },
    ZAMAZENTA_CROWNED_SHIELD: { maxMoves: true },
    ETERNATUS_NORMAL: { maxMoves: true },
  },
  hide: [],
};
