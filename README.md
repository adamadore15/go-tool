# GO Tool

Lee's personal Pokémon GO companion: a variant Catalog, a GO Battle League log, and a Raid Challenge log.

**To use it:** open `index.html` in Chrome or Edge. Click **Connect folder** once and pick the GO Tool folder so
your progress is saved there (in `data/go-tool.json`) as well as in the browser.

**Updating the Pokémon list:**
```
curl -o latest.json https://raw.githubusercontent.com/alexelgt/game_masters/master/GAME_MASTER.json
curl -O https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species_names.csv
python3 tools/build_dex.py --gm latest.json --names pokemon_species_names.csv --gm-date YYYY-MM-DD
```
Anything still missing goes in `dex-extra.js`. See `CLAUDE.md` for how it all fits together.
