// Stages whose light is baked. A bare stage id serves every variant; 'stage/variant' serves one.
// Options: box [x0,y0,z0,x1,y1,z1], cell (m), max (probes), up (m above the highest mark), pad, reach, rays,
// indoor, mix (gains, as in env.bake), scene ('chapter/scene' to capture in), nth, wait, sandbox, also (other keys sharing the file).
const city = { box: [-22, -1, -125, 22, 14, 195], max: 40000 };
const tavern = { box: [-11, 0, -8, 18, 5, 9], indoor: true };
const barn = { box: [-11, 0, -10, 11, 7, 12] };
const forest = { max: 32000, pad: 8 };
export const LIST = [
  // interiors
  'swamp-house/day', 'swamp-house/night',
  'arr-dining',
  'fiona-room/evening', 'fiona-room/night', 'fiona-room/morning',
  { key: 'tavern/night', nth: 2, ...tavern }, { key: 'tavern/day', ...tavern },
  { key: 'arr-royal', nth: 1, indoor: true }, 'arr-chamber',
  { key: 'palace-hall/day', max: 36000 }, { key: 'palace-hall/night', max: 36000, also: ['palace-hall/storm'] },
  'pot-chamber', 'pot-study', 'pot-reception',
  { key: 'pot-vault', box: [-7, 0, -7, 7, 8, 12] },
  { key: 'pot-factory', up: 8, max: 36000 }, { key: 'pot-factory/alarm', up: 8, max: 36000, also: ['pot-factory/wrecked'] },
  { key: 'pot-barn/morning', ...barn }, { key: 'pot-barn/storm', ...barn },
  'bal-tower', { key: 'bal-cell', box: [-8, 0, -7, 8, 8, 8] },
  // outdoors
  { key: 'city/day', ...city }, { key: 'city/night', ...city },
  { key: 'palace-front/quiet', also: ['palace-front/day'], up: 14 }, { key: 'palace-front/gala', also: ['palace-front/night'], up: 14 },
  { key: 'bal-court', up: 10 },
  'bal-bakery',
  'swamp', 'arr-glade',
  { key: 'forest/day', ...forest, also: ['forest/golden'] },
  'pot-garden', { key: 'pot-works', pad: 18, up: 14 }, 'pot-farm',
];
