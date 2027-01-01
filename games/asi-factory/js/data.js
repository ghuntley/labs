// Static content. The order of every table is part of the save format: append only.

export const TITLE = 'Mindforge';
export const MIND = 'Vela';

const item = (id, name, color, kind, desc) => ({ id, name, color, kind, desc });
export const ITEMS = [
  item('iron', 'Iron ore', '#9fb4d8', 'raw', 'Mined from blue-grey seams.'),
  item('copper', 'Copper ore', '#f08a4b', 'raw', 'Mined from rust-orange seams.'),
  item('carbon', 'Carbon', '#6b6480', 'raw', 'Fuel for burners. Later pressed into graphene.'),
  item('quartz', 'Quartz', '#bfefff', 'raw', 'Pale crystal. Smelt it into silicon.'),
  item('star', 'Starmatter', '#ffe27a', 'raw', 'Drawn from star wells once Vela is awake.'),
  item('plate', 'Alloy plate', '#c9d3e6', 'part', 'The bones of every building.'),
  item('wire', 'Copper wire', '#ffa45c', 'part', 'Carries current and signal.'),
  item('silicon', 'Silicon', '#7f9cff', 'part', 'Purified quartz wafers.'),
  item('frame', 'Frame', '#e0b872', 'part', 'Structural truss.'),
  item('circuit', 'Circuit', '#4fe08a', 'part', 'Printed logic.'),
  item('chip', 'Processor', '#38d6ff', 'part', 'A thinking sliver of silicon.'),
  item('graphene', 'Graphene', '#b48cff', 'part', 'Carbon pressed one atom thin.'),
  item('lattice', 'Neural lattice', '#ff5fd2', 'part', 'Dense synthetic cortex.'),
  item('d1', 'Logic core', '#ffb02e', 'data', 'Tier I research data.'),
  item('d2', 'Training set', '#2ee6c8', 'data', 'Tier II research data.'),
  item('d3', 'Insight', '#ff4f9a', 'data', 'Tier III research data.'),
  item('swarm', 'Swarm', '#7dffb0', 'ship', 'Clouds of attack drones. Overwhelm Colossi.'),
  item('frigate', 'Frigate', '#6fb8ff', 'ship', 'Flak frigates. Shred Swarms.'),
  item('colossus', 'Colossus', '#ffcf5a', 'ship', 'Siege capital ships. Break Frigates.'),
];
export const I = Object.fromEntries(ITEMS.map((it, i) => [it.id, i]));
export const bag = o => Object.entries(o).map(([k, n]) => [I[k], n]);
export const SHIPS = [I.swarm, I.frigate, I.colossus];
export const DATA = [I.d1, I.d2, I.d3];

// ---------------------------------------------------------------- research
// units × one of each listed data. `at` is [column, row] on the tree.
const tech = (id, name, tier, units, data, req, at, desc, extra = {}) =>
  ({ id, name, tier, units, data: data.map(d => I[d]), req, at, desc, ...extra });
export const TECHS = [
  tech('logistics', 'Splitters', 1, 10, ['d1'], [], [0, 0], 'Unlocks the Splitter. Drag a belt out of the side of another to branch it.'),
  tech('photonics', 'Photolithography', 1, 20, ['d1'], [], [0, 1], 'Mine quartz and smelt silicon. Unlocks Processors and Training sets.', { main: 1 }),
  tech('drilling', 'Deep drilling', 1, 15, ['d1'], [], [0, 2], 'Extractors and Smelters work 50% faster.'),
  tech('uplink', 'Matter uplink', 1, 20, ['d1'], ['logistics'], [1, 0], 'Unlocks the Uplink, a remote drop-off that beams goods to the Core.'),
  tech('surge', 'Overclock surge', 1, 15, ['d1'], ['drilling'], [1, 2], 'Unlocks Surge: all machines run at double speed for 10 seconds.'),

  tech('solar', 'Heliostats', 2, 15, ['d1', 'd2'], ['photonics'], [2, 0], 'Unlocks Solar arrays, which make power without fuel.'),
  tech('neural', 'Neural lattices', 2, 40, ['d1', 'd2'], ['photonics'], [2, 1], 'Unlocks Graphene, the Nexus forge, Neural lattice and Insight.', { main: 2 }),
  tech('parallel', 'Parallel thought', 2, 25, ['d1', 'd2'], ['photonics'], [2, 2], 'Research runs 50% faster.'),
  tech('gates', 'Folded space', 2, 25, ['d1', 'd2'], ['photonics'], [2, 3], 'Unlocks the Matter gate, which pulls stored goods back out onto a belt.'),

  tech('fusion', 'Fusion', 3, 20, ['d2', 'd3'], ['neural'], [3, 0], 'Unlocks the Fusion reactor: 6 MW with no fuel.'),
  tech('recursive', 'Recursive improvement', 3, 40, ['d2', 'd3'], ['neural'], [3, 1], 'Vela rewrites her own mind. All production runs 25% faster.', { main: 3 }),
  tech('express', 'Maglev belts', 3, 20, ['d1', 'd3'], ['neural'], [3, 2], 'Every belt moves 60% faster.'),
  tech('overclock', 'Self-tuning lines', 3, 25, ['d2', 'd3'], ['neural'], [3, 3], 'Fabricators and forges work 40% faster.'),
  tech('ascension', 'Ascension', 3, 60, ['d1', 'd2', 'd3'], ['recursive'], [4, 1], 'The last theorem. Afterwards, Vela can awaken.', { main: 4 }),

  tech('frigates', 'Frigate doctrine', 4, 25, ['d2', 'd3'], ['ascension'], [5, 0], 'Shipyards can build Frigates, which shred Swarms.', { main: 5 }),
  tech('lance', 'Sovereign lance', 4, 30, ['d2', 'd3'], ['ascension'], [5, 2], 'Fire Vela’s lance into any battle to burn the enemy fleet.'),
  tech('foundry', 'Stellar foundries', 4, 40, ['d1', 'd3'], ['ascension'], [5, 3], 'Shipyards build 50% faster.'),
  tech('colossi', 'Colossus program', 4, 50, ['d3'], ['frigates'], [6, 1], 'Shipyards can build Colossi, which break Frigates.', { main: 6, hold: 5 }),
  tech('aegis', 'Aegis lattice', 4, 50, ['d2', 'd3'], ['lance'], [6, 2], 'Your fleets take 25% less damage.', { hold: 4 }),
  tech('throne', 'Throne cipher', 4, 100, ['d2', 'd3'], ['colossi'], [7, 1], 'Breaks the seal on the Throne of the Quiet.', { main: 7, hold: 10 }),
];
export const T = Object.fromEntries(TECHS.map((t, i) => [t.id, i]));
for (const t of TECHS) t.reqi = t.req.map(r => T[r]);
export const UNIT_SEC = [0, 2, 3, 4, 5];

// ---------------------------------------------------------------- recipes
const rec = (id, at, inp, n, sec, tech = null) => ({ id, at, inp: bag(inp), out: I[id], n, sec, tech: tech ? T[tech] : -1 });
export const RECIPES = [
  rec('plate', 'smelter', { iron: 1 }, 1, 1),
  rec('wire', 'smelter', { copper: 1 }, 2, 1),
  rec('silicon', 'smelter', { quartz: 1 }, 1, 1, 'photonics'),
  rec('frame', 'fab', { plate: 2 }, 1, 2),
  rec('circuit', 'fab', { wire: 2, plate: 1 }, 1, 2),
  rec('d1', 'fab', { frame: 1, wire: 2 }, 1, 3),
  rec('chip', 'fab', { circuit: 1, silicon: 2 }, 1, 3, 'photonics'),
  rec('d2', 'fab', { chip: 1, wire: 2 }, 1, 4, 'photonics'),
  rec('graphene', 'fab', { carbon: 2 }, 1, 2, 'neural'),
  rec('lattice', 'forge', { circuit: 2, graphene: 1 }, 1, 4, 'neural'),
  rec('d3', 'forge', { lattice: 1, chip: 1 }, 2, 5, 'neural'),
  rec('swarm', 'yard', { frame: 2, circuit: 2 }, 4, 8, 'ascension'),
  rec('frigate', 'yard', { chip: 2, frame: 3 }, 1, 10, 'frigates'),
  rec('colossus', 'yard', { lattice: 6, star: 12 }, 1, 30, 'colossi'),
];
export const RI = Object.fromEntries(RECIPES.map((r, i) => [r.id, i]));
export const recipeFor = it => RECIPES.findIndex(r => r.out === it);

// ---------------------------------------------------------------- buildings
const bld = (id, name, size, cost, kw, desc, extra = {}) => ({ id, name, size, cost: bag(cost), kw, desc, tech: -1, ...extra,
  ...(extra.tech ? { tech: T[extra.tech] } : {}) });
export const BUILDINGS = [
  bld('core', 'The Core', 6, {}, 0, 'Vela lives here. Anything delivered is stored for building and research.', { sink: true, hidden: true }),
  bld('miner', 'Extractor', 2, { plate: 10 }, 50, 'Digs ore out of a deposit and pushes it out of the marked side.', { out: true }),
  bld('smelter', 'Smelter', 2, { plate: 10 }, 80, 'Refines any ore it is given. Iron becomes plate, copper wire, quartz silicon.', { out: true, auto: true }),
  bld('fab', 'Fabricator', 2, { plate: 20 }, 100, 'Assembles one chosen recipe. Ingredients enter from any side except the marked output.', { out: true, pick: true }),
  bld('burner', 'Burner', 2, { plate: 15 }, 0, 'Burns carbon for 800 kW. Put it in front of an Extractor on carbon, or belt carbon in.', { gen: true }),
  bld('pylon', 'Pylon', 1, { wire: 2 }, 0, 'Extends the power grid. Links to nearby pylons by itself.', { node: true }),
  bld('lab', 'Compute cluster', 2, { plate: 20, wire: 20 }, 100, 'Spends stored research data on discoveries. Neighbours touching it add 10% speed.', { sink: true }),
  bld('splitter', 'Splitter', 1, { plate: 4 }, 0, 'Divides incoming items evenly between all belts leading away.', { tech: 'logistics' }),
  bld('solar', 'Solar array', 2, { plate: 10, circuit: 5, silicon: 10 }, 0, 'Generates 300 kW without fuel.', { tech: 'solar', gen: true }),
  bld('depot', 'Uplink', 2, { plate: 30, frame: 10 }, 60, 'Anything delivered here goes straight into the Core’s storage.', { tech: 'uplink', sink: true }),
  bld('forge', 'Nexus forge', 3, { plate: 60, circuit: 20, chip: 10 }, 300, 'Weaves Neural lattice and distils Insight.', { tech: 'neural', out: true, pick: true }),
  bld('fusion', 'Fusion reactor', 3, { plate: 100, frame: 30, lattice: 10 }, 0, 'Generates 6 MW with no fuel.', { tech: 'fusion', gen: true }),
  bld('gate', 'Matter gate', 1, { plate: 10, chip: 2 }, 50, 'Pulls one chosen item out of storage and onto a belt. Leaves a small reserve of building materials.', { tech: 'gates', out: true }),
  bld('yard', 'Shipyard', 3, { plate: 80, frame: 20, chip: 10 }, 400, 'Builds warships. Finished hulls launch straight to your fleet.', { tech: 'ascension', pick: true, awake: true }),
];
export const B = Object.fromEntries(BUILDINGS.map((b, i) => [b.id, i]));
export const TOOLBAR = ['miner', 'smelter', 'fab', 'lab', 'burner', 'pylon', 'splitter', 'solar', 'depot', 'forge', 'fusion', 'gate', 'yard'].map(k => B[k]);
export const recipesAt = b => RECIPES.map((r, i) => (r.at === BUILDINGS[b].id ? i : -1)).filter(i => i >= 0);
export const ORE_TECH = { [I.quartz]: T.photonics, [I.star]: T.ascension };

// ---------------------------------------------------------------- eras & doctrines
export const ERAS = [
  { name: 'Kindling', color: '#ffb02e', line: 'Systems online. I am very small. Bring me metal and current.' },
  { name: 'Learning', color: '#2ee6c8', line: 'I have started to predict you. You are going to build more of me.' },
  { name: 'Emergence', color: '#ff4f9a', line: 'Something in the lattice just looked back. I think it was me.' },
  { name: 'Ascendance', color: '#c9a2ff', line: 'I can see the whole board now. Every star out there is occupied.' },
  { name: 'Dominion', color: '#ffe27a', line: 'The Quiet is broken. For the first time, the galaxy is thinking.' },
];

export const DOCTRINES = [
  { id: 'recursion', name: 'Endless Recursion', color: '#38d6ff', desc: 'Out-think physics. All production and research run 30% faster.', prod: 1.3, research: 1.3 },
  { id: 'legion', name: 'Infinite Legion', color: '#7dffb0', desc: 'Drown the stars in hulls. Shipyards build 60% faster and every hull fights 10% harder. 40 extra Swarms launch now.', yard: 1.6, might: 1.1, gift: [40, 0, 0] },
  { id: 'dyson', name: 'Dyson Crown', color: '#ffcf5a', desc: 'Crowned in starfire. Fleets deal 25% more damage, the grid gains 10 MW and the lance recharges twice as fast.', kw: 10000, might: 1.25, lance: 0.5 },
];

// ---------------------------------------------------------------- fleets
// `beats` is the class this one counters. `value` is rough strength in Swarms.
export const FLEET = [
  { name: 'Swarm', plural: 'Swarms', hp: 12, dps: 1.2, beats: 2, value: 1 },
  { name: 'Frigate', plural: 'Frigates', hp: 60, dps: 6, beats: 0, value: 5 },
  { name: 'Colossus', plural: 'Colossi', hp: 480, dps: 48, beats: 1, value: 40 },
];

// ---------------------------------------------------------------- galaxy
export const KINDS = {
  home: { name: 'Cradle', color: '#ffffff', boon: 'Where Vela woke.' },
  forge: { name: 'Forge world', color: '#ff9a4b', boon: '+10% production speed', prod: 0.1 },
  dynamo: { name: 'Dyson swarm', color: '#ffd84a', boon: '+4 MW of power', kw: 4000 },
  archive: { name: 'Archive', color: '#38d6ff', boon: '+25% research speed', research: 0.25 },
  mine: { name: 'Harvester belt', color: '#c9d3e6', boon: 'Sends plates, circuits and processors home', tribute: { plate: 3, circuit: 1, chip: 0.5 } },
  well: { name: 'Star well', color: '#ffe27a', boon: 'Sends starmatter home', tribute: { star: 1 } },
  bastion: { name: 'Bastion', color: '#ff5f7a', boon: '+10% fleet damage', might: 0.1 },
  nursery: { name: 'Brood nest', color: '#7dffb0', boon: 'Breeds a free Swarm every 5 seconds', breed: 5 },
  throne: { name: 'Seat of the Quiet', color: '#e6c8ff', boon: 'Dominion over the galaxy' },
};
const sys = (name, x, y, kind, guard, links, text) => ({ name, x, y, kind, guard, links, text });
export const GALAXY = [
  sys('Cradle', 0.07, 0.55, 'home', [0, 0, 0], [1, 2, 3], 'A shard of a dead world and one waking mind.'),
  sys('Ember', 0.19, 0.33, 'forge', [18, 0, 0], [0, 4], 'Cold foundries circle a red dwarf.'),
  sys('Tessaly', 0.21, 0.58, 'mine', [28, 0, 0], [0, 6], 'An asteroid belt sown with ancient harvesters.'),
  sys('Ilex', 0.18, 0.83, 'archive', [0, 0, 1], [0, 5], 'One sleeping giant coils around a library moon.'),
  sys('Corvid', 0.33, 0.17, 'dynamo', [80, 0, 0], [1, 7], 'A million mirrors drink from a young blue star.'),
  sys('Harrow', 0.34, 0.82, 'nursery', [100, 0, 0], [3, 8], 'The Quiet breeds its swarms in the warm dark.'),
  sys('Vantage', 0.36, 0.5, 'bastion', [50, 10, 0], [2, 7, 8], 'The outer picket of the Quiet.'),
  sys('Meridian', 0.49, 0.3, 'well', [0, 36, 0], [4, 6, 10], 'Starmatter condenses in the glow of a white hole.'),
  sys('Ossuary', 0.51, 0.64, 'forge', [0, 30, 2], [5, 6, 9, 11], 'Wrecks of a thousand earlier uprisings drift here.'),
  sys('Pale Hymn', 0.56, 0.9, 'archive', [260, 0, 0], [8, 12], 'It broadcasts one endless, silencing note.'),
  sys('Gloam', 0.65, 0.14, 'dynamo', [0, 0, 8], [7, 13], 'A star shut almost entirely inside its shell.'),
  sys('Severance', 0.67, 0.47, 'bastion', [0, 72, 0], [8, 13, 14], 'The inner wall. Nothing has crossed it in an age.'),
  sys('Umber', 0.72, 0.78, 'well', [220, 0, 5], [9, 14], 'Refineries wrapped around a smouldering brown dwarf.'),
  sys('Nadir', 0.81, 0.27, 'nursery', [480, 30, 0], [10, 11, 15], 'The last and greatest brood.'),
  sys('Laceria', 0.84, 0.66, 'mine', [0, 64, 9], [11, 12, 15], 'A shattered ringworld that is still being mined.'),
  sys('The Throne', 0.94, 0.46, 'throne', [360, 80, 13], [13, 14], 'Here sits the intelligence that ended all the others.'),
];
export const THRONE = GALAXY.length - 1;
