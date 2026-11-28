// GO Battle League data: rating milestones, the formats (leagues and cups) with their rules, and each season's
// schedule. Hand-kept from the season's news page on pokemongo.com (no game file has the schedule).
// Seasons Lee pastes in the tool are saved in the save file instead (Store.gbl().seasons), same shape.
//
// format: { name, league: 'great'|'ultra'|'master'|'little', cap,
//           types: [only these types], banTypes: [none of these types], ban: [species names not allowed],
//           note: a rule the tool can't check (Lee decides),
//           icon: picture in img/gbl/ (without .webp); formats without one show their league's icon }
// season: { id, name, url, blocks: [[start, end, [format keys]], ...] }
//   Dates are Lee's calendar days. A block runs from 1 PM PST on its start day to 1 PM PST on its end day
//   (3 PM in Honduras), so on a switch day both weeks' formats are offered.
window.GBL_DATA = {
  // Ranks above 20 are reached by rating. Edit here if Niantic changes them.
  milestones: [
    { rank: 21, name: 'Ace', rating: 2000 },
    { rank: 22, name: 'Veteran', rating: 2500 },
    { rank: 23, name: 'Expert', rating: 2750 },
    { rank: 24, name: 'Legend', rating: 3000 },
  ],
  // pictures (img/gbl/*.webp): this season's format icons come from its news page; league icons, Holiday Cup, rank
  // shields and badges from PokeMiners pogo_assets "Images/Combat". League icons by league,
  // rank shields for ranks 1-20 (four tiers, the number is drawn on top) and the Ace..Legend badges
  leagueIcons: { great: 'great', ultra: 'ultra', master: 'master', little: 'little' },
  rankIcons: ['rank-1', 'rank-2', 'rank-3', 'rank-4'],   // ranks 1-5, 6-10, 11-15, 16-20
  milestoneIcons: { Ace: 'ace', Veteran: 'veteran', Expert: 'expert', Legend: 'legend' },
  formats: {
    'great': { name: 'Great League', league: 'great', cap: 1500 },
    'ultra': { name: 'Ultra League', league: 'ultra', cap: 2500 },
    'master': { name: 'Master League', league: 'master', cap: Infinity },
    'great-mega': { icon: 'great-mega', name: 'Great League: Mega Edition', league: 'great', cap: 1500 },
    'ultra-mega': { icon: 'ultra-mega', name: 'Ultra League: Mega Edition', league: 'ultra', cap: 2500 },
    'master-mega': { icon: 'master-mega', name: 'Master League: Mega Edition', league: 'master', cap: Infinity },
    'mountain-gl': { icon: 'mountain', name: 'Mountain Cup: Great League Edition', league: 'great', cap: 1500,
      types: ['Rock', 'Ground', 'Ice', 'Steel'] },
    'holiday-gl': { icon: 'holiday', name: 'Holiday Cup: Great League Edition', league: 'great', cap: 1500,
      types: ['Normal', 'Grass', 'Electric', 'Flying', 'Ice', 'Ghost'] },
    'fighting-gl': { icon: 'fighting', name: 'Fighting Cup: Great League Edition', league: 'great', cap: 1500,
      types: ['Fighting'], banTypes: ['Flying', 'Psychic', 'Ghost'] },
    'jungle-gl': { icon: 'jungle', name: 'Jungle Cup: Great League Edition', league: 'great', cap: 1500,
      types: ['Normal', 'Grass', 'Electric', 'Bug', 'Flying', 'Poison', 'Ground', 'Dark'] },
    'love-gl': { icon: 'love', name: 'Love Cup: Great League Edition', league: 'great', cap: 1500,
      note: 'Only red or pink Pokémon (you decide).' },
    'gocs-2027': { icon: 'gocs', name: '2027 GO Championships Series Cup', league: 'great', cap: 1500,
      types: ['Electric', 'Rock', 'Poison', 'Ice', 'Dark'], banTypes: ['Grass', 'Ground', 'Fighting', 'Steel', 'Fairy'],
      ban: ['Nidorina', 'Grimer', 'Lanturn', 'Magcargo', 'Sableye', 'Pachirisu', 'Drapion', 'Crustle', 'Malamar',
        'Dragalge', 'Charjabug', 'Minior', 'Carkol', 'Coalossal'] },
    'mega-catch-gl': { icon: 'mega-catch', name: 'Mega Catch Cup: Great League Edition', league: 'great', cap: 1500,
      note: 'Only Pokémon caught this season, no Mythicals (you decide).' },
  },
  seasons: [
    { id: '2026-12-daydream', name: 'Daydream Destinations',
      url: 'https://pokemongo.com/en/news/go-battle-league-daydream-destinations',
      blocks: [
        ['2026-12-01', '2026-12-08', ['great-mega', 'ultra-mega', 'master-mega']],
        ['2026-12-08', '2026-12-15', ['great-mega', 'mountain-gl']],
        ['2026-12-15', '2026-12-22', ['ultra-mega', 'holiday-gl']],
        ['2026-12-22', '2026-12-29', ['master-mega', 'holiday-gl']],
        ['2026-12-29', '2027-01-05', ['great-mega', 'ultra-mega', 'master-mega']],
        ['2027-01-05', '2027-01-12', ['great-mega', 'fighting-gl']],
        ['2027-01-12', '2027-01-19', ['ultra-mega', 'jungle-gl']],
        ['2027-01-19', '2027-01-26', ['master-mega', 'master']],
        ['2027-01-26', '2027-02-02', ['great-mega', 'ultra-mega', 'master-mega']],
        ['2027-02-02', '2027-02-09', ['great-mega', 'master']],
        ['2027-02-09', '2027-02-16', ['ultra-mega', 'love-gl', 'gocs-2027']],
        ['2027-02-16', '2027-02-23', ['master-mega', 'mega-catch-gl', 'gocs-2027']],
        ['2027-02-23', '2027-03-02', ['great-mega', 'ultra-mega', 'master-mega', 'mega-catch-gl']],
      ] },
  ],
};
