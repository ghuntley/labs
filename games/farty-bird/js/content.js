// Words, wardrobe and unlocks. Purely cosmetic: every bird flies the same.

export const VENUES = [
  { name: 'Bean County Fair', sub: 'Nobody here will notice. Probably.', snobs: ['Farmer Giles', 'Prize Judge', 'Mayor Muckspreader'] },
  { name: 'Royal Garden Party', sub: 'Hats required. Beans forbidden.', snobs: ['Lady Fanshawe', 'The Duke of Earl', 'Jeeves'] },
  { name: 'Grand Opera House', sub: 'Shh. This is the quiet part.', snobs: ['Maestro Fussolini', 'Dame Soprano', 'The Critic'] },
  { name: 'Moon Cheese Gala', sub: 'In space, everyone can smell you.', snobs: ['Commander Sniff', 'Ambassador Glorp', 'Dr. Brie'] },
];

export const BIRDS = [
  { id: 'gus', name: 'Gus', blurb: 'Wings: decorative. Beans: structural.', body: '#ffb627', shade: '#f08a1c', belly: '#fff0c2', wing: '#ff8f1f', cheek: '#ff7a6b', crest: '#ff5d3a', voice: 1, need: null },
  { id: 'pete', name: 'Pigeon Pete', blurb: 'Has never once said sorry.', body: '#9aa7c7', shade: '#6f7ca3', belly: '#d5dcef', wing: '#7c88ad', cheek: '#c79bd8', crest: '#58c4a8', voice: 0.86, need: ['gates', 25] },
  { id: 'dot', name: 'Duchess Dot', blurb: 'Blames the corgi. Every time.', body: '#ff8fc0', shade: '#e0609c', belly: '#ffe3f0', wing: '#f472ad', cheek: '#ff4f8b', crest: '#fff4fa', voice: 1.28, need: ['gassed', 15] },
  { id: 'bruno', name: 'Bruno', blurb: 'A tuba with feathers.', body: '#6fcf6a', shade: '#3fa65a', belly: '#e6f7c8', wing: '#4cb860', cheek: '#ff9a6b', crest: '#ffd23f', voice: 0.72, need: ['smashed', 15] },
  { id: 'flo', name: 'Flamingo Flo', blurb: 'Legs sold separately.', body: '#ff6f61', shade: '#d9434e', belly: '#ffd0c4', wing: '#f2545b', cheek: '#ffd166', crest: '#3b2a4a', voice: 1.14, need: ['best', 1500] },
  { id: 'nebu', name: 'Sir Hoot', blurb: 'Silent. But deadly. Mostly deadly.', body: '#8f7bff', shade: '#6450d6', belly: '#e2dcff', wing: '#7560f0', cheek: '#ff9de2', crest: '#ffe066', voice: 0.95, need: ['wins', 3] },
  { id: 'goldie', name: 'Golden Goose', blurb: 'Lays something. It is not an egg.', body: '#f7d046', shade: '#b8860b', belly: '#fff6b0', wing: '#fff1a0', cheek: '#ff8fab', crest: '#7ef9ff', voice: 1.05, need: ['best', 6000] },
];

export const HATS = [
  { id: 'none', name: 'No hat', need: null },
  { id: 'party', name: 'Party hat', need: ['runs', 3] },
  { id: 'propeller', name: 'Propeller cap', need: ['gates', 60] },
  { id: 'top', name: 'Top hat', need: ['gassed', 40] },
  { id: 'chef', name: 'Chef toque', need: ['smashed', 40] },
  { id: 'viking', name: 'Viking helm', need: ['wins', 1] },
  { id: 'crown', name: 'Crown', need: ['best', 3000] },
  { id: 'plunger', name: 'Plunger', need: ['runs', 40] },
];

const NEED = {
  gates: n => `Pass ${n} gates in total`,
  gassed: n => `Gas ${n} snobs`,
  smashed: n => `Smash ${n} barricades`,
  best: n => `Score ${n.toLocaleString('en')} in one flight`,
  wins: n => (n === 1 ? 'Win a Flock Battle' : `Win ${n} Flock Battles`),
  runs: n => `Take ${n} flights`,
};
export const unlocked = (item, rec) => !item.need || (rec[item.need[0]] ?? 0) >= item.need[1];
export const needText = item => (item.need ? NEED[item.need[0]](item.need[1]) : '');
export const needFrac = (item, rec) => (item.need ? Math.min(1, (rec[item.need[0]] ?? 0) / item.need[1]) : 1);

export function nextUnlock(rec) {
  let best = null, bf = -1;
  for (const it of [...BIRDS, ...HATS]) {
    if (unlocked(it, rec)) continue;
    const f = needFrac(it, rec);
    if (f > bf) { bf = f; best = it; }
  }
  return best;
}
export const newUnlocks = (a, b) => [...BIRDS, ...HATS].filter(it => !unlocked(it, a) && unlocked(it, b));

export const MEDALS = [
  { at: 200, name: 'Bronze Bean', color: '#d98b4a' },
  { at: 700, name: 'Silver Sprout', color: '#c9d6e3' },
  { at: 1500, name: 'Golden Gas', color: '#ffc928' },
  { at: 3000, name: 'Platinum Pong', color: '#8ff0e4' },
  { at: 6000, name: 'Legendary Legume', color: '#ff7ad9' },
];
export const medalFor = s => MEDALS.reduce((m, x) => (s >= x.at ? x : m), null);
export const nextMedal = s => MEDALS.find(x => x.at > s) ?? null;

export const TOOT_WORDS = ['PFFFT', 'TOOT', 'PRRT', 'FRRP', 'BRAAP', 'PBBT', 'THPP', 'FWEEP', 'PARP', 'BLORT'];
export const RIP_WORDS = ['BRRRAAAAP!', 'PFRRRRRT!', 'TOOOT-ALOO!', 'KRA-POOOT!', 'FRRRRPPPP!'];
export const SNOB_IDLE = [
  ['Lovely marrow.', 'Howdy!', 'Smell that hay!', 'Nice day!'],
  ['How divine.', 'One is amused.', 'Spiffing!', 'More tea?'],
  ['Bravissimo.', 'Shh!', 'Exquisite.', 'Hush now.'],
  ['Moon cheese!', 'Greetings.', 'Zero gravity!', 'Bleep.'],
];
export const SNOB_HIT = [
  ['MY WORD!', 'Not again!', 'Blame the cow!', 'LAWD!', 'Smells like Tuesday'],
  ['I say!!', 'My pearls!', 'GOOD HEAVENS', 'Jeeves! Air!', 'One feels faint'],
  ['Philistine!', 'Is that in G?', 'BRAVO?', 'My aria!', 'Two stars.'],
  ['HULL BREACH', 'Suit leak!', 'Is that cheddar?', 'Houston?!', 'Vent! VENT!'],
];
export const SHOUTS = {
  shave: ['CLOSE SHAVE', 'SQUEAKY BUM', 'TOO CLOSE', 'CHEEKY!'],
  perfect: ['SMOOTH', 'ELEGANT', 'DIGNIFIED', 'GRACEFUL'],
  smash: ['SMASH!', 'KERRUNCH!', 'OBLITERATED!', 'WHOOPSIE!'],
  boom: ['KA-BOOOM!', 'WHOOOSH!', 'FLAMBÉ!'],
  swat: ['CLOGGED!', 'OUT-STUNK!', 'NOT TODAY!', 'NOZZLED!'],
  dust: ['CROP DUSTED!', 'EAT MY EXHAUST!', 'FRESH AIR? NO.'],
  wreck: ['KABLAM!', 'TOASTY!', 'DEMOLISHED!'],
};

export const EPITAPHS = {
  top: ['Headbutted the architecture.', 'One toot too many.', 'Overachieved vertically.', 'That ceiling had it coming.'],
  bottom: ['Should have tooted sooner.', 'Misjudged the upholstery.', 'Landed early. On purpose. No.', 'A bold, low approach.'],
  ground: ['Forgot to toot entirely.', 'Gravity: undefeated.', 'Returned to sender.', 'The ground came out of nowhere.'],
  plug: ['That was breakable. Hold to rip!', 'Beaten by a snack.', 'Hold the button. Go THROUGH it.'],
};

export const RIVALS = ['Baron von Toot', 'Wheezy', 'Count Flapula', 'Beans Malone', 'Sir Rumbold', 'Gassy Gary', 'Lady Windermere', 'Professor Parp', 'Nacho', 'Old Faithful'];

// Deterministic, friendlier callsigns for anonymous guests.
const FIRST = ['Captain', 'Duke', 'Lady', 'Colonel', 'Madame', 'Sir', 'Agent', 'Chef', 'Major', 'Auntie', 'Lord', 'Doctor'];
const LAST = ['Parsnip', 'Cabbage', 'Rumble', 'Sprout', 'Breeze', 'Chutney', 'Gust', 'Prune', 'Trumpet', 'Lentil', 'Whiff', 'Sprocket', 'Baked'];
export function callsign(id = '') {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
  return `${FIRST[h % FIRST.length]} ${LAST[(h >>> 8) % LAST.length]}`;
}

// Short goals offered three at a time; finishing one pays bragging rights
// and counts toward nothing grindy. Chosen from the run counter.
export const GOALS = [
  { text: 'Pass 10 gates', stat: 'gates', n: 10 },
  { text: 'Gas 3 snobs', stat: 'snobs', n: 3 },
  { text: 'Smash 2 barricades', stat: 'smashes', n: 2 },
  { text: 'Eat 25 beans', stat: 'beans', n: 25 },
  { text: 'Pull off 3 close shaves', stat: 'shaves', n: 3 },
  { text: 'Fly 4 graceful passes', stat: 'perfects', n: 4 },
  { text: 'Ignite a candle blast', stat: 'booms', n: 1 },
  { text: 'Reach a ×3 streak', stat: 'mult', n: 3 },
  { text: 'Blast 2 air fresheners', stat: 'pests', n: 2 },
  { text: 'Pass 25 gates', stat: 'gates', n: 25 },
  { text: 'Gas 8 snobs', stat: 'snobs', n: 8 },
  { text: 'Reach a ×5 streak', stat: 'mult', n: 5 },
];
export function goalsFor(runs, best) {
  const tier = best > 1200 ? GOALS.length : 8;
  const out = [];
  for (let k = 0; out.length < 3; k++) {
    const g = GOALS[(runs * 3 + k * 3 + (k > 2 ? k : 0) + Math.floor(k / 3)) % tier];
    if (!out.includes(g)) out.push(g);
    if (k > 30) break;
  }
  return out;
}
