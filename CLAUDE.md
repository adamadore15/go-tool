# GO Tool — project memory (read this first)

A **personal Pokémon GO companion** for one user (Lee). It tracks what the GO app itself doesn't:
1. **Catalog** — completion by **functional kind** per species/form: Regular, Shadow, Purified, Dynamax,
   Gigantamax (Lee's model, 2026-11-28). Boxes can be ticked by hand **or** fill themselves from logged Pokémon.
   Each species has a page listing every individual Lee has **logged**, in three layers: kind (counts for
   completion), looks (form/costume, gender with dimorphic icon, shiny, lucky), growth (CP, IVs, level, moves,
   second move, Mega level Base/High/Max/Super Max, Max move levels). Shiny/Lucky boxes are optional extras in
   Settings. Logging is done **on the PC** (no phone sync needed).
2. **GO Battle League log** — per-season sets, rank, rating chart with milestones, teams, roster (built 2026-11-28).
3. **Solo Raid log** — a "Solo Dex" of raid bosses with clear times, revisited to beat them (built 2026-12-19), with a
   phone page (`raid.html`) for logging on the spot and phone↔PC sync through a secret GitHub Gist.

Sister project: **Trainer's Table** (`adamadore15/trainers-table`, Pokémon TCG). GO Tool copies its setup on purpose.

## How it runs
- Plain HTML/CSS/JS, **no build step, no framework, no server**. Open `index.html` in Chrome or Edge.
- The save lives in the browser (localStorage) **and**, once Lee clicks **Connect folder** and picks the
  GO Tool folder, in `data/go-tool.json` there (File System Access API; the folder handle is remembered in
  IndexedDB). On connect, whichever copy has the newer `savedAt` wins.
- Lee's live copy is a OneDrive folder (`Documents\GO Tool`), so it also opens on the phone (browser-only save there).

## Files
| File | What it is |
|---|---|
| `index.html`, `styles.css` | the page |
| `dex.js` | **generated** Pokémon list (`window.GODEX`, `GODEX_META`). Never hand-edit. |
| `dex-extra.js` | hand-kept fixes on top of `dex.js` (`add` / `fix` / `hide`) for anything the game data lags on |
| `store.js` | `Store`: the save, localStorage + folder file |
| `catalog.js` | the Catalog view; exposes `window.Catalog` (DEX, BYID, VARIANTS, iconSrc, formsOf, changed) |
| `pokemon.js` | `MonPage`: species page + log form for individual Pokémon; CP/level maths (`cpOf`, `levelsFor`) |
| `pvp.js` | `PvP`: league caps (`LEAGUES`: Great 1,500 / Ultra 2,500 / Little 500), `maxCP(e)` (15/15/15 at level 50), `rank(e, iv, cap)` = IV rank by stat product at the highest level ≤50 under the cap, of 4,096 spreads (cached per species+cap) |
| `gbl-data.js` | `GBL_DATA`: rating milestones (Ace 2,000 / Veteran 2,500 / Expert 2,750 / Legend 3,000), formats with rules (`types`, `banTypes`, `ban`, `note` = a rule Lee judges), and hand-kept seasons (`blocks: [[start, end, [format keys]]]`, Lee's calendar days; weeks switch at 1 PM PST = 3 PM Honduras, so a switch day offers both weeks). Add each new season here from its pokemongo.com news page, or Lee pastes it in the tool. |
| `gbl.js` | `GBL`: the Battle League tab. Season page (tiles, SVG rating chart with milestone lines/markers, rank dates, by-format and by-team tables, sets by day, schedule), Roster page (ticked Pokémon for the format's league, by `PvP.ready`, filtered by the format's type rules), log-a-set dialog, "Add a season" paste parser (`parseSchedule`). Records only, no team advice. |
| `raids.js` | `Raids`: the Solo Raid log. Shared by the PC Raids tab (Solo Dex: one card per boss + Mega/Shadow variant, best clear time; boss page with every attempt; edit dialog with the team of 6 picked from logged Pokémon or typed names, snapshotting each logged one's CP/moves) and the phone page. Raid shape at the top of the file. |
| `raid.html`, `manifest.json`, `sw.js` | the phone page: quick entry only (boss search + recent bosses, Mega/Shadow raid pills, Win/Loss, time elapsed, boss fast/charged move pills with type icons, optional weather icons, note). After a save it keeps the boss for the next attempt. `sw.js` makes it work offline once served from a web address. |
| `bosses.js`, `tools/fetch_bosses.py` | **generated** list of raid bosses now + upcoming raid events for the phone's "Raiding now" panel (see Solo Raid log) |
| `sync.js` | `RaidSync`: swaps **raids** (and the Raiding now edits) with one secret gist holding `go-tool-raids.json`, found by file name (created if missing). Key = a classic GitHub token with only the `gist` scope, kept in each browser's localStorage. Per-raid merge by `updated`; deletes are tombstones `{id, deleted, updated}` (`Store.allRaids()` keeps them, `Store.raids()` hides them). Syncs on open, after each change, when back online. |
| `img/gbl/` | Battle League pictures, 96px trimmed WebP. This season's format icons (`great-mega`, `ultra-mega`, `master-mega`, `master`, `mountain`, `fighting`, `jungle`, `love`, `mega-catch`, `gocs`) come from the season's pokemongo.com news page (images on `lh3.googleusercontent.com`, allowed in the cloud environment). League icons (`great`, `ultra`, `little`), `holiday`, rank shields `rank-1..4` (`CombatRank00-03`, number drawn on top in the page) and the `ace`/`veteran`/`expert`/`legend` badges (`special_combat_rank_1-4`) come from PokeMiners `pogo_assets` "Images/Combat". A format names its picture with `icon` in `gbl-data.js`; without one it shows its league's icon. |
| `moves.js` | **generated** `GOMOVES` (`{n, t, f, pve:[power, energy, ms], pvp:[power, energy, turns]}`) + `GOCPM` (CP multiplier per whole level) + `GOMAX` (Max Attack names: `types` = Max move per fast-move type from `BREAD_MOVE_MAPPING_SETTINGS`; `species` = G-Max move per Gigantamax (`gmax: true`) or signature move (Crowned Zacian/Zamazenta, Eternatus) from `SOURDOUGH_MOVE_MAPPING_SETTINGS`; names built from each `VN_BM_*` move's `vfxName`, multi-word ones spelled out in `MAX_WORDS` in `build_dex.py`) |
| `img/kinds/`, `img/types/` | Catalog box icons per kind (Poké Ball, Shadow, Purified, Shiny, Lucky from PokeMiners; Dynamax, G-Max and the Best Buddy ribbon supplied by Lee) and the 18 type icons (PokeMiners `Images/Types/POKEMON_TYPE_*`). Lee prefers to find a missing asset themselves rather than get a drawn stand-in, so ask first. |
| `tools/build_dex.py` | rebuilds `dex.js` from the game master |
| `sprites/` | **generated** GO icons, 96px WebP: `{id}.webp`, `{id}.s.webp` (shiny), `index.js` (`window.GOSPRITES = {id: flags}`, n/s = normal/shiny, f/g = female normal/shiny `{id}.f[.s].webp`; `GOSPRITES_GMAX = {dex: 'ns'}` for `gmax-{dex}.webp`; the G-Max box only shows for those species). Entries without their own icon show their species' main icon. |
| `tools/fetch_sprites.py` | fetches icons from PokeMiners `pogo_assets` ("Images/Pokemon - 256x256/Addressable Assets": `pm{dex}[.f{FORM}|.c{COSTUME}][.s].icon.png`). Lists files via a blob-less git clone, trims margins, saves WebP. `--retry` re-tries entries without icons. |
| `tools/diff_dex.py` | summarises what changed between two `dex.js` files (for the refresh PR) |
| `.github/workflows/refresh-data.yml` | **daily** at 13:00 UTC: re-downloads the data, rebuilds `dex.js`, and fetches missing icons, and opens/updates a `data-refresh` PR only if `dex.js` or `sprites/` changed. Also runnable from the Actions tab. Needs the repo setting "Allow GitHub Actions to create and approve pull requests". After Lee merges it, copy `dex.js` and `sprites/` to OneDrive. |

## Pokémon data
- Source: **alexelgt game master** (`raw.githubusercontent.com/alexelgt/game_masters/master/GAME_MASTER.json`), the
  same raw format as PokeMiners. Chosen 2026-11-28 because PokeMiners' `latest/latest.json` had stalled at
  2026-08-28 (no Kowtow Cleave, no Halloween 2026 costumes) while alexelgt had both. Names: PokeAPI `pokemon_species_names.csv`.
  `--gm-date` records the date the file was fetched (alexelgt publishes no timestamp file).
- **PvPoke** (`raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/gamemaster.json`, has a `timestamp`) is the
  planned complement for the GBL log: cups/formats, a `released` flag, shadow list, readable move names.
- Any source can lag; put anything missing in `dex-extra.js` rather than waiting.
- Entries come from `pokemonSettings` rows (so unreleased species like Basculegion are left out). `cat` is
  `base` / `regional` / `form` / `costume`; costume = `isCostume` flag or a year in the form name. `_S`,
  `_SHADOW`, `_PURIFIED` form rows are dropped. `shadow` = species has a shadow form (drives Shadow/Purified boxes).
- **Several Megas** (2026-11-30): `megas` in dex.js (e.g. `['X','Y']`, `'M'` = plain Mega; only when 2+, from each row's
  `tempEvoOverrides`) gives each Mega its own level: `m.mega = {X: 0..4, Y: 0..4}` (an older single number counts for all
  until next edit). Card: one row of pips per Mega, stacked top-right, led by its letter (Lee's pick). Z Megas (Absol,
  Lucario, Garchomp) will follow on their own once the game data lists them. Mega icons: `sprites/mega-{dex}-{k}.webp` for **every** Mega/Primal since 2026-12-19 (`GOSPRITES_MEGA`; single Megas use their `ms` key, Primals `pm{dex}.fPRIMAL`).
- Purified Pokémon also get Return, Shadow ones Frustration, in the charged-move pickers (`KIND_MOVES` in pokemon.js).
- Crowned Zacian/Zamazenta and Eternatus (`maxMoves: true`) call their moves just "Guard" and "Spirit".
- **Icon-only costumes**: the game data drops old event costumes (Party Hat Blastoise, Sleep Cap Snorlax…) but PokeMiners
  keeps their icons. `fetch_sprites.py` lists those as `GOCOSTUMES` in `sprites/index.js` and the Catalog adds them as
  copies of the species' main entry, id `{SPECIES}_{CODE}` (the game's own naming). Rename with a `fix` in dex-extra.js.
- The Catalog list always shows the regular (non-shiny) sprite.
- **Mega stats** (2026-12-02): `ms` in dex.js = each Mega's / Primal's own stats and types from `tempEvoOverrides`, keyed like
  `megas` (`M` = plain Mega or Primal, `X`, `Y`). `PvP.megaOf(e, k)` turns one into an entry-like object for `cp`/`rank`/`ready`.
  The log form's "While Mega Evolved" panel shows types, stats (base + IVs), CP at its level, and per Mega Edition league the
  level/CP it is scaled down to (`PvP.megaScaled`) and its IV rank as a Mega.
- Shadow Pokémon can't Mega Evolve: no Mega level field or circles for `kind: shadow` (`canMega` in pokemon.js).
- `primal` (Kyogre/Groudon: their Mega level is shown as "Primal level") and `sm` (species can reach Mega level 4,
  "Super Max", from `MEGA_EVOLUTION_LEVEL_4_*` templates; added to the game a few at a time) come from the game master.
- Max moves on a Regular Pokémon: `maxMoves: true` in `dex-extra.js` (Crowned Zacian/Zamazenta, Eternatus).
- **Display filters** (2026-11-30): chip rows under the search bar. Gen (any picked; regional forms in their species' gen,
  Meltan/Melmetal in Gen VII via `gen_of`) and Only (every picked box must count for the entry and not be `'na'`). The game
  data doesn't say which species have Dynamax released, so the Dynamax filter is only exact once Lee greys out the rest.
- Catalog boxes sit in fixed columns (one per active kind); a kind that doesn't apply leaves an invisible gap.
- Not in the game master: shiny availability, raid bosses, events. Lee greys out boxes that don't exist
  ("doesn't exist" mode, stored as `'na'`).

## PvP leagues (2026-11-28)
- Great League and Ultra League are extra Catalog columns (purple, `lg` cells) with their **own progress bar**; they are
  not kinds. Variants `gl`/`ul` in `catalog.js`; `finalOnly` defaults on for both. A league column shows when the
  species' max CP reaches the league's `min` (95% of the cap: GL 1,425, UL 2,375; `PvP.fits`), so Shuckle has no GL box
  and Medicham/Azumarill/Altaria have no UL box. Below the minimum, the box still shows (and counts) once a logged
  Pokémon of that entry is ticked for the league (Lee's call: hide irrelevant boxes, keep the option). Below the
  minimum there is no "counts on its own"; only ticked ones count.
- A league box fills **only** from a logged Pokémon picked for that league (`m.leagues`) whose CP isn't over the cap
  (Lee, 2026-11-30). No auto-fill, no hand ticks (old ones stay in the save but don't count); clicking opens the species page.
  So one Pokémon can fill its kind box and a league box at once.
- **Marks on boxes** (2026-11-30): gold `#rank` tag on a league box when its Pokémon's IV rank ≤ `settings.topRank`
  (default 100, in Settings); a gold border when one of its Pokémon is fully trained (`MonPage.trained`:
  battle-ready for the league; for kind boxes, battle-ready for its picked capped league, else level 50).
- **Little Cup** (`lc`, 500 CP, min 475) comes after Ultra League. Only Pokémon that haven't evolved and still can:
  `fs` (first stage, no `parentPokemonId`, from `build_dex.py`) and `fe === false` (`PvP.allowed`). So Pikachu (from Pichu)
  and Ivysaur are out. It ignores "fully evolved only". **No IV rank for Little Cup** (Lee's call, `noRank`).
- The log form shows each league's IV rank live once all three IVs are in. Since 2026-11-29 a Pokémon is kept for **one** league
  (radio buttons, `m.leagues` holds at most one; older saves with several keep the lowest-cap one it's under on next edit).
  Cards show that league's icon with a rank pill next to the level bar, which follows the same league (`mainLeague`).
- **Best Buddy** (`m.bb`, Looks): ranked among level-51 spreads (`PvP.rank(..., bb)`), with the level-50 rank shown beside it;
  its auto-count uses the level-51 max CP. The level reading also tries the CP as a buddy-boosted one (`levelOptions`).
  Optional "Best Buddy" box in Settings (extra, off by default).

## GO Battle League (2026-11-28)
- First season: **Daydream Destinations**, Dec 1 2026 to Mar 2 2027 (13 weeks).
- A set: date, format (only those live that day), wins 0–5 (Lee's choice, not per-battle), rank after it (1–20, then
  21–24 = Ace/Veteran/Expert/Legend), rating (asked once rank ≥ 20, optional), team of 3 (lead/swap/closer), note.
- Team slots pick from the **roster**: logged Pokémon ticked for that league (`m.leagues`: great/ultra/master; Master
  League is a tick with no Catalog column). Battle-ready ones first; still-powering-up ones can still be picked; or any
  species typed by name (Lee hasn't started logging). A species' own "fills on its own" league box does NOT put it on
  the roster; only the tick does.
- **Battle-ready** (`PvP.ready`): GL/UL at the best level its IVs allow under the cap (level 50 if it can't reach the
  cap); ML at level 50. A Best Buddy counts +1 level.
- **Mega Edition scaling** (game rule since Twilight Trails, Sept 2026): a Mega Evolved / Primal Pokémon over the cap has its
  level lowered for the battle to fit. Formats whose name has "Mega" (or `mega: true`) are Mega formats: every logged Pokémon
  with a Mega level unlocked (≥ Base) joins the roster on its own, once per Mega, ticked for a league or not (Lee). It uses the
  Mega's types for type rules, shows its scaled CP, and is battle-ready once its own level reaches the best level under the cap
  (`PvP.megaReady`). Team slot `{ uid, mega: 'M'|'X'|'Y' }`. Mega-unlocked Pokémon do NOT fill Catalog league boxes (Lee:
  those boxes stay for regular leagues).
- Mega Catch Cup's "caught this season" rule and Love Cup's colour rule are not checked (Lee decides, by choice).
- Stats: battles, win rate, 5–0 sets and best run of them in a row, best day, peak/current rating, first date per rank
  and milestone (rank or rating, whichever comes first).

## Solo Raid log (2026-12-19)
- All raids are solo (Lee): no friendship or party fields. Time is **time elapsed** (what the summary screen shows); typed as
  `1:42` or just `142`; stored as seconds.
- Phone = on-the-spot fields only; the team is filled in later on the PC from a screenshot ("needs team" tags/filter).
- A Shadow raid can't be a Mega raid (picking one turns the other off); 1★, 3★ and Legendary can be Shadow. Mega bosses use the
  base species' movepool. Shadow raids look different (Lee): the Catalog's dark Shadow aura on the boss, the Shadow icon by its
  name, a purple-tinted card/row, a purple "Shadow raid" pill.
- **Tiers** (Lee, 2026-12-19, from Bulbapedia "Raid Battle (GO)"): only One-star (180 s), Three-star (180 s), Mega (300 s),
  Legendary (300 s). A Mega boss is always (and only) the Mega tier, so the form offers just that pill; non-Mega bosses get 1★/3★/Legendary. Auto-picked: `cls` legendary/mythic/ultra_beast → Legendary; else the tier last used
  for that boss. Ultra Beasts + Necrozma (dex 793–800, 803–806, `ULTRA` in raids.js) show the Ultra Wormhole instead of the
  Legendary egg. Pictures go in `img/raids/` (`egg-1`, `egg-3`, `egg-mega`, `egg-legendary`, `ultra-wormhole`, .webp), supplied
  by Lee (not in PokeMiners' Images), 96px trimmed WebP, listed in `TIER_PICS`.
- Weather is picked by icon (Lee): `img/weather/{sunny,rainy,partly,cloudy,windy,snow,fog}.webp` from PokeMiners
  `Images/Weather/weatherIcon_large_*Day.png`.
- Weather boost (Lee): in attempt lists (not the entry form) a boss move whose type the raid's weather boosts gets a gold
  outline (`BOOST` in raids.js); the weather icon already shows on the row, so none beside the move (Lee).
- Adventure effects (Lee): **one at most** (they can't be combined), `effects: [] | ['blade'|'bash'|'dpunch']` = Behemoth Blade, Behemoth Bash,
  Dynamic Punch+ (Mega raids only; dropped on save otherwise). Picked on banner cards (greyed until picked), shown in lists as tags with the Pokémon's portrait (`EFFECTS` in raids.js).
  Pictures in `img/effects/`: `{blade,bash,dpunch}.webp` (portraits, 96px) and `{k}-banner.webp` (384×98). Zacian/Zamazenta from
  PokeMiners `Images/AdventureEffect/`; Mega Mewtwo X portrait and the Dynamic Punch+ banner supplied by Lee.
- **Phone screens** (Lee, 2026-12-19): home (+ Log a raid, "Another attempt vs <last boss>", recent attempts) → entry form
  with "← Back" → after saving, back home. Tapping a saved raid opens a **read-only view** with an Edit button (so nothing
  gets overwritten by accident); Delete lives in the edit form.
- **Team screenshot** (`raid.shot`): taken on the phone, shrunk to ≤1400px JPEG (~150 KB). The picture never goes in the save:
  it waits in IndexedDB (`Shots` in sync.js, key = raid id while `shot: 'pending'`), then sync uploads it as **its own secret
  gist** and `shot` becomes that gist id. The PC downloads it once (cached by gist id). Saving a team on the PC offers
  "Remove the screenshot" (ticked when the team has anyone); removed screenshots' gists are deleted on the next sync (`cfg.trash`).
- **Team picker** (PC): six slot cards; "+ Pokémon N" opens a search over logged Pokémon (CP order, with moves), then any
  species. Logged picks snapshot species, kind, CP and moves (the phone has no logged Pokémon, so it shows the team from the
  snapshot; older teams get the species added when the PC opens); any-species picks get CP and fast + 2 charged dropdowns and a Shadow toggle.
  Mega pills show for Mega-capable slots (logged: Mega level unlocked; never Shadow); **one Mega per team**, turning one on turns
  the others off (Lee). A Mega Evolved slot shows its **Mega CP in the Mega pink** (`cp-mega`, #e84a85): exact from a logged
  Pokémon's IVs + level, else estimated from its normal CP assuming 15/15/15 and shown "≈"; saved as `mcp`/`mcpEst` for the phone.
- **Raiding now** (phone home, Lee 2026-12-19): cards for the bosses in rotation, by tier (Mega, Legendary, 3★, 1★), each with
  Lee's best time; one tap starts a log with boss/tier/Mega/Shadow filled in. An **Up next** strip shows upcoming raid weeks,
  Raid Hours and Raid Days. Data: `bosses.js` (`window.GOBOSSES = {fetched, changed, source, now: [boss], next: [{kind, title,
  start, end, bosses}]}`, LeekDuck's local times), **generated** by `tools/fetch_bosses.py` from ScrapedDuck's `raids.json` /
  `events.json` (LeekDuck scraped into JSON; X/Twitter was ruled out: paid API). `.github/workflows/raid-bosses.yml` runs it every
  4 hours and **commits straight to main** (no PR) when it changed, or once a day so `fetched` stays fresh. Safety nets (Lee asked):
  our own copy (last list stays, labelled old after 2 days), hand edits (`Store.bossEdits` `{updated, add, hide}`, synced in the
  gist file as `bossEdits`, count only while newer than `GOBOSSES.changed`), and the page only reads our format, so a new source
  only changes the script.
- Time bar: share of the tier's time limit used (green < 50%, amber < 80%, red), with "time left" on the form and boss page.

## Save shape (`data/go-tool.json`)
`{ version, savedAt, settings: { variants: {normal, shiny, …}, cats: {base, regional, form, costume} }, owned: { <entryId>: { <variant>: 1 | 'na' } }, mons: [ …logged Pokémon, fields documented at the top of pokemon.js ], gbl: { sets: [ …see top of gbl.js ], seasons: [ …pasted seasons, same shape as GBL_DATA.seasons + formats ] }, raids: [ …see top of raids.js ] }`
Save `version: 2` reset the box choices to the functional kinds; older ticks in `owned` are kept.
Which boxes count (`catalog.js applies`): the kind must exist for the Pokémon → per-species choice
(`settings.species[dex][kind] = 'on'|'off'`, set on the species page) → Settings (`variants[kind]` on, and if
`finalOnly[kind]` the entry must be fully evolved, `fe` in dex.js = no further evolution in `evolutionBranch`).
A box is "have" if ticked (`owned`) or any logged Pokémon of that entry matches the variant (`VARIANTS[].match`).

## Working with Lee
- **No coding background.** Plain language, click-by-click steps, readable PR descriptions.
- Workflow: branch → PR → Lee merges → Claude copies changed files into the OneDrive folder → Lee checks it.
- Don't build features that "solve" things for Lee (pick teams, counters) unless asked — same philosophy as Trainer's Table.

## Testing
Headless Playwright on `file://.../index.html` (localStorage works there); `node --check *.js` for syntax.
