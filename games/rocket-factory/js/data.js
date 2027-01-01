// Static content: items, recipes, machines, project phases and the site map.
// Order of every table is part of the save and wire formats. Append only.

export const ITEMS = [
  { id: 'iron', name: 'Iron ore', color: '#8fa3b8', raw: true },
  { id: 'copper', name: 'Copper ore', color: '#d9824a', raw: true },
  { id: 'coal', name: 'Coal', color: '#3a3d46', raw: true },
  { id: 'quartz', name: 'Quartz', color: '#e9d8f2', raw: true },
  { id: 'crude', name: 'Crude oil', color: '#5b3f8c', raw: true },
  { id: 'plate', name: 'Iron plate', color: '#c3ced9', build: true },
  { id: 'wire', name: 'Copper wire', color: '#f09a4a' },
  { id: 'gear', name: 'Gear', color: '#9aa7b4', build: true },
  { id: 'circuit', name: 'Circuit', color: '#3fbf6a', build: true },
  { id: 'steel', name: 'Steel beam', color: '#5d7fa8', build: true },
  { id: 'glass', name: 'Glass', color: '#8fe3f0' },
  { id: 'fuel', name: 'Rocket fuel', color: '#ffcf33' },
  { id: 'frame', name: 'Hull frame', color: '#f2f0e6' },
  { id: 'engine', name: 'Rocket engine', color: '#ff6a3d' },
  { id: 'avionics', name: 'Avionics', color: '#b48cff' },
];
export const I = Object.fromEntries(ITEMS.map((it, i) => [it.id, i]));
const bag = (o) => Object.entries(o).map(([k, n]) => [I[k], n]);

// machine, inputs, output, count, ticks, unlock phase
const R = (id, machine, inp, out, n, ticks, phase) => ({ id, machine, inp: bag(inp), out: I[out], n, ticks, phase });
export const RECIPES = [
  R('plate', 'smelter', { iron: 1 }, 'plate', 1, 10, 0),
  R('wire', 'smelter', { copper: 1 }, 'wire', 2, 10, 0),
  R('gear', 'assembler', { plate: 2 }, 'gear', 1, 20, 1),
  R('circuit', 'assembler', { wire: 2, plate: 1 }, 'circuit', 1, 20, 1),
  R('steel', 'smelter', { iron: 1, coal: 1 }, 'steel', 1, 10, 2),
  R('frame', 'assembler', { steel: 2, plate: 2 }, 'frame', 1, 20, 2),
  R('glass', 'smelter', { quartz: 1 }, 'glass', 1, 10, 3),
  R('fuel', 'refinery', { crude: 1 }, 'fuel', 1, 10, 3),
  R('engine', 'fabricator', { steel: 3, gear: 1 }, 'engine', 1, 40, 3),
  R('avionics', 'fabricator', { circuit: 1, glass: 3 }, 'avionics', 1, 40, 4),
];
export const RI = Object.fromEntries(RECIPES.map((r, i) => [r.id, i]));
export const recipeFor = (item) => RECIPES.findIndex((r) => r.out === item);

// `auto` machines pick a single-input recipe from whatever arrives.
const M = (id, name, o) => ({ id, name, size: 2, kw: 0, phase: 0, ...o, cost: bag(o.cost || {}) });
export const MACHINES = [
  M('drill', 'Drill', { cost: { plate: 10 }, kw: 40, desc: 'Extracts 60 ore a minute. Place it on any deposit. On oil it becomes a pump.' }),
  M('smelter', 'Smelter', { cost: { plate: 12 }, kw: 60, auto: true, desc: 'Melts ore into plates, wire or glass. Later it can alloy steel.' }),
  M('generator', 'Generator', { cost: { plate: 15 }, phase: 1, desc: 'Burns coal for 600 kW, or rocket fuel for 900 kW.' }),
  M('assembler', 'Assembler', { cost: { plate: 20 }, kw: 80, phase: 1, desc: 'Builds components. Choose what it makes before placing.' }),
  M('solar', 'Solar array', { cost: { plate: 15, circuit: 6 }, phase: 2, desc: '200 kW of clean power with no fuel line.' }),
  M('depot', 'Cargo depot', { cost: { plate: 20, gear: 10 }, kw: 30, phase: 2, desc: 'A remote drop-off. Drones fly whatever you feed it to the Launch Hub.' }),
  M('refinery', 'Refinery', { cost: { plate: 30, steel: 15 }, kw: 120, phase: 3, auto: true, desc: 'Refines crude oil into rocket fuel.' }),
  M('fabricator', 'Fabricator', { cost: { steel: 25, circuit: 15 }, kw: 160, phase: 3, desc: 'Heavy assembly for rocket engines and avionics.' }),
];
export const MI = Object.fromEntries(MACHINES.map((m, i) => [m.id, i]));
export const recipesOf = (machine) => RECIPES.map((r, i) => (r.machine === machine ? i : -1)).filter((i) => i >= 0);
// Deposit unlocks.
export const ORE_PHASE = [0, 0, 1, 3, 3];

export const SPLITTER_PHASE = 1;

export const UPGRADES = [
  { id: 'express', name: 'Express belts', desc: 'Every belt runs 75% faster and carries 350 items a minute.', cost: bag({ gear: 30, plate: 100 }), phase: 2 },
  { id: 'turbo', name: 'Heavy industry', desc: 'Drills and smelters work about 40% faster.', cost: bag({ circuit: 25, gear: 25 }), phase: 2 },
  { id: 'grid', name: 'Smart grid', desc: 'All machines draw 25% less power.', cost: bag({ circuit: 40, steel: 50 }), phase: 3 },
  { id: 'clock', name: 'Overclocking', desc: 'Every production machine works 30% faster.', cost: bag({ steel: 80, circuit: 50, gear: 50 }), phase: 3 },
];

const P = (name, brief, goal, unlocks, stage, grant = {}) => ({ name, brief, goal: bag(goal), unlocks, stage, grant: bag(grant) });
export const PHASES = [
  P('Groundwork', 'Mine iron, smelt it and deliver plates to the Launch Hub.', { plate: 25 },
    'Assembler, Generator, Splitter, coal', 'The launch mount is in place.', { plate: 60 }),
  P('Tooling up', 'Automate gears and circuits to raise the service tower.', { gear: 25, circuit: 20 },
    'Steel, hull frames, Depot, Solar, upgrades', 'The service tower is up.', { plate: 60 }),
  P('Heavy metal', 'Alloy steel and build hull frames for the booster.', { steel: 40, frame: 20 },
    'Oil, quartz, Refinery, Fabricator', 'The booster stands on the pad.', { plate: 60, circuit: 15 }),
  P('Heavy lift', 'Build engines and fill the tanks with rocket fuel.', { engine: 10, fuel: 60 },
    'Avionics. The garage is open!', 'Engines fitted and tanks filled.', { plate: 60 }),
  P('One careful owner', 'Finish the guidance system and hand-build a convertible worth launching.', { avionics: 10, frame: 20, circuit: 30, gear: 30 },
    'Launch clearance', 'The roadster is ready to fly.'),
];
export const ENCORE = P('Encore launch', 'Restock the pad and send another roadster upstairs.',
  { engine: 15, fuel: 100, avionics: 10, frame: 30 }, 'Another launch', 'A fresh rocket stands on the pad.');
export const phaseDef = (p) => PHASES[p] || ENCORE;

// ---------------------------------------------------------------- the site
export const SIZE = 48;
// Launch complex. Belts may feed any edge.
export const HUB = { x: 19, z: 11, w: 10, h: 10 };

// Deposits are fields of 2x2 drill slots, at most two slots deep so every
// drill has an open side. [ore, x, z, cols, rows]
const FIELDS = [
  ['iron', 8, 22, 3, 2], ['copper', 33, 22, 3, 2], ['coal', 21, 32, 3, 1],
  ['iron', 32, 35, 4, 2], ['coal', 9, 35, 3, 2], ['iron', 20, 41, 4, 1],
  ['copper', 36, 4, 3, 1], ['quartz', 38, 13, 3, 2], ['crude', 5, 6, 3, 2],
  ['coal', 42, 28, 1, 3], ['iron', 3, 14, 2, 2], ['copper', 4, 42, 3, 1],
];
const BASE_NODES = FIELDS.flatMap(([ore, x, z, w, h]) => {
  const out = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.push({ ore: I[ore], x: x + i * 2, z: z + j * 2 });
  return out;
});
// Rock outcrops [x, z, w, h] that belts must route around.
const BASE_ROCKS = [[14, 30, 3, 2], [29, 29, 2, 2], [14, 9, 2, 3], [42, 40, 3, 2], [26, 4, 3, 2]];

export const SITES = 2;
// Two mirrored variants of one hand-tuned valley.
export function site(seed) {
  const v = seed % SITES;
  const mx = (x, w) => (v ? SIZE - x - w : x);
  const mz = (z) => z;
  return {
    variant: v,
    hub: { x: mx(HUB.x, HUB.w), z: mz(HUB.z, HUB.h), w: HUB.w, h: HUB.h },
    nodes: BASE_NODES.map((n) => ({ ore: n.ore, x: mx(n.x, 2), z: mz(n.z, 2) })),
    rocks: BASE_ROCKS.map(([x, z, w, h]) => ({ x: mx(x, w), z: mz(z, h), w, h })),
  };
}
