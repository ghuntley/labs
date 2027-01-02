// How each sound behaves in the mix, how loops respond to `power`, and what each ambience is made of.

import { BANK } from './bank.js';

export const own = (table, k) => (typeof k === 'string' && Object.prototype.hasOwnProperty.call(table, k) ? table[k] : undefined);

// ---------------------------------------------------------------- one-shots
// range/ref in metres, floor = least gain at any distance, flat = ignore position, wet = reverb send,
// jit = pitch jitter, duck = dip the music, cap = caption. Distances allow for a camera 3 to 8 m behind the player.
const STEP = { range: 30, ref: 7, floor: 0.1, wet: 0.22, jit: 0.06, max: 4, pri: 0, gain: 2.4 };
const NEAR = { range: 60, ref: 8, wet: 0.3 };
const SMALL = { range: 40, ref: 6, wet: 0.15, jit: 0.04 };
const BIG = { range: 400, ref: 40, floor: 0.5, wet: 0.35, jit: 0.06, max: 3, gap: 0.25, pri: 2, duck: 0.6, width: 0.8, gain: 0.65 };
const TUNE = { range: 200, ref: 30, floor: 0.6, width: 0.6, wet: 0.35, tonal: true, fixed: true, max: 2, pri: 3, gain: 0.8 };
const HIT = { range: 120, ref: 10, floor: 0.4, wet: 0.3, max: 3, pri: 2 };
const LOUD = { range: 250, ref: 15, floor: 0.45, wet: 0.45, max: 3, pri: 3, duck: 0.7, gain: 0.85 };
const UI = { ui: true, flat: true, fixed: true, max: 2, gap: 0.03, gain: 1.3 };
const CUE = { flat: true, fixed: true, tonal: true, wet: 0.1, max: 1, gap: 0.3, pri: 3 };

export const SFXDEF = {
  step: STEP, stepWood: STEP, stepTile: STEP, stepMetal: STEP, stepWater: STEP, stepGravel: STEP, stepSoft: STEP,
  land: { ...STEP, pri: 1, gain: 1.3 }, cloth: SMALL,
  door: { ...NEAR, cap: 'Door opens' }, doorClose: { ...NEAR, cap: 'Door closes' }, doorSlam: { ...HIT, range: 80, duck: 0.4, cap: 'Door slams' },
  doorLocked: { ...NEAR, cap: 'Locked door rattles' }, knock: { ...NEAR, range: 50, cap: 'Knocking' }, creak: { ...NEAR, cap: 'Creaking' },
  elevator: { ...NEAR, range: 50, fixed: true, cap: 'Elevator bell' },
  phoneRing: { ...NEAR, range: 60, fixed: true, max: 1, gap: 1, pri: 3, cap: 'Telephone rings' }, phonePick: SMALL, phoneHang: SMALL, phoneDial: { ...SMALL, cap: 'Dialling' },
  clockTick: { ...SMALL, fixed: true, max: 2 }, clockTickBig: { ...BIG, gain: 0.8, fixed: true, max: 3, wet: 0.4, cap: 'A great clock ticks' }, clockChime: { ...BIG, fixed: true, max: 4, gap: 0.4, wet: 0.5, arrest: true, cap: 'Clock chimes' },
  clockStop: { ...BIG, flat: true, fixed: true, max: 1, duck: 1, stops: ['clockChime', 'bellToll', 'horn', 'clockTick', 'clockTickBig'], cap: 'The clocks stop' }, clockStart: { ...BIG, fixed: true, max: 1, duck: 0.5, cap: 'The clocks start again' }, switchThrow: { ...HIT, gain: 0.75, range: 120, ref: 10, duck: 0.6, cap: 'Heavy switch thrown' },
  machineStart: { ...BIG, fixed: true, max: 1, cap: 'Machinery starts up' }, machineStop: { ...BIG, fixed: true, max: 1, cap: 'Machinery winds down' },
  rumble: { ...BIG, cap: 'Rumbling' }, grind: { ...BIG, duck: 0.3, cap: 'Stone grinding' }, groan: { ...BIG, duck: 0.3, cap: 'Metal groaning' },
  rise: { ...BIG, cap: 'A building rises' }, sink: { ...BIG, cap: 'A building sinks' }, fuse: { ...BIG, duck: 1, cap: 'Buildings grind together' },
  settle: { ...BIG, gain: 0.5, duck: 0.2 }, crash: { ...BIG, ref: 15, duck: 0.8, cap: 'Crash' }, collapse: { ...BIG, gain: 0.75, ref: 40, range: 500, duck: 1, max: 2, cap: 'Building collapses' },
  debris: { ...HIT, max: 3, gap: 0.1, gain: 1.3 },
  tuneStart: TUNE, tuneCharge: { ...TUNE, max: 2, cap: 'Force gathering' }, tuneRelease: { ...TUNE, duck: 0.5 }, tunePush: { ...TUNE, gain: 0.7, fixed: false, jit: 0.04, duck: 0.6, max: 3 },
  tuneFail: { ...TUNE, max: 1, gap: 0.25 }, tuneDoor: { ...TUNE, gain: 0.65, max: 1, cap: 'A doorway opens in the wall' }, tuneLift: TUNE, tuneShield: TUNE,
  clash: { ...TUNE, gain: 0.7, range: 250, ref: 40, duck: 0.8, fixed: false, jit: 0.03, cap: 'Two wills collide' }, ripple: { ...TUNE, fixed: false, jit: 0.05, max: 3 },
  tuneHover: { ...TUNE, max: 1, gap: 0.4, pri: 1 },
  glassBreak: { ...HIT, range: 80, duck: 0.5, cap: 'Glass shatters' }, glassDust: { ...HIT, wet: 0.4, cap: 'Glass falls like dust' },
  woodBreak: { ...HIT, cap: 'Wood splinters' }, brickHit: { ...HIT, ref: 20 }, crowbar: { ...HIT, cap: 'Crowbar strikes' },
  splash: { ...NEAR, ref: 10, cap: 'Splash' }, oar: { ...NEAR, ref: 10, jit: 0.06, gain: 3 }, splashBig: { ...HIT, cap: 'Heavy splash' }, slosh: NEAR, drip: { ...SMALL, jit: 0.1, wet: 0.5 }, pour: SMALL,
  waterRush: { ...BIG, ref: 20, cap: 'Water rushing' }, wave: { ...BIG, gain: 0.9, duck: 0, pri: 1 },
  gunshot: { ...LOUD, cap: 'Gunshot' }, punch: HIT, stab: HIT, knife: { ...SMALL, cap: 'Knife drawn' }, whoosh: { ...NEAR, range: 120, ref: 20, floor: 0.5, jit: 0.1, wet: 0.1 },
  thud: HIT, bodyFall: { ...HIT, cap: 'Body falls' }, gasp: { ...NEAR, jit: 0.03, max: 1, cap: 'Gasp' }, breath: { ...SMALL, max: 1 },
  click: SMALL, hiss: { ...NEAR, cap: 'Hissing' },
  alienSqueal: { ...HIT, range: 90, duck: 0.7, max: 2, cap: 'Inhuman squeal' }, alienClick: { ...NEAR, ref: 12, floor: 0.6, jit: 0.08, max: 2, gap: 0.15, pri: 3, cap: 'Clicking' },
  inject: { ...SMALL, fixed: true, cap: 'Injection' },
  paper: SMALL, page: SMALL, keys: SMALL, coins: SMALL, latch: SMALL, unlock: { ...SMALL, cap: 'Lock turns' },
  carStart: { ...HIT, cap: 'Engine starts' }, carDoor: { ...NEAR, range: 50 }, brakes: { ...LOUD, ref: 10, range: 120, cap: 'Brakes screech' },
  horn: { ...LOUD, duck: 0, ref: 10, range: 150, cap: 'Car horn' }, trainPass: { ...BIG, ref: 15, cap: 'Train rushes past' },
  trainStop: { ...BIG, ref: 12, fixed: true, cap: 'Train brakes' }, trainDoor: { ...NEAR, cap: 'Train doors' }, trainHorn: { ...LOUD, cap: 'Train horn' },
  projector: { ...SMALL, fixed: true }, slide: { ...SMALL, cap: 'Slide changes' }, radioOn: { ...NEAR, cap: 'Radio static' }, buzzer: { ...NEAR, fixed: true, range: 50, cap: 'Buzzer' },
  thunder: { ...BIG, ref: 60, range: 800, cap: 'Thunder' }, wind: { ...BIG, duck: 0, pri: 1, wet: 0.1 },
  uiMove: UI, uiOk: UI, uiBack: UI,
  clue: { ...CUE, duck: 0.4 }, found: { ...CUE, duck: 0.6 }, heartbeat: { gain: 0.75, flat: true, fixed: true, wet: 0, max: 1, gap: 0.5, pri: 2 },
  beat: { ...CUE, gap: 0.05, max: 4, gain: 1.6, scale: [0, 2, 7, 5, 7, 12, 9, 7, 12] }, beatAcc: { ...CUE, gap: 0.05, max: 3, gain: 1.4, scale: [0, 0, 5, 0, 12, 5, 0, 0, 12] },
  sting: { ...CUE, gain: 0.75, duck: 1, gap: 1 }, whooshMemory: { ...CUE, duck: 0.6 }, fireIgnite: { ...HIT, gain: 0.5, range: 80, cap: 'Fire catches' },
  shopBell: { ...NEAR, cap: 'Shop bell' }, cellDoor: { ...HIT, cap: 'Cell door slams' }, drawer: SMALL, suitcase: SMALL, cup: SMALL, scribble: SMALL,
  squeak: { ...SMALL, cap: 'Squeaking' }, whistle: { ...LOUD, duck: 0.3, cap: 'Whistle' }, match: SMALL, tear: SMALL, beads: SMALL,
  bucket: { ...HIT, cap: 'Metal clatters' }, deskBell: { ...NEAR, fixed: true, cap: 'Desk bell' },
  transform: { ...TUNE, fixed: false, jit: 0.03, max: 2, gap: 0.5, duck: 0.4, cap: 'The room shifts' },
  applause: { ...HIT, ref: 10, fixed: true, cap: 'Applause' }, cameraFlash: NEAR, _clink: { ...SMALL, gain: 1.4 }, _typing: { ...NEAR, gain: 1.4, cap: 'Typewriter' },
  bellToll: { ...BIG, fixed: true, arrest: true, ref: 50, range: 600, wet: 0.5, cap: 'Bell tolls' }, impact: { ...CUE, tonal: false, duck: 1 }, riser: { ...CUE },
};
const DEF = { ...NEAR };
export const soundDef = id => SFXDEF[id] || DEF;

// Other names scenes are likely to reach for.
export const ALIASES = {
  footstep: 'step', stepStone: 'step', stepConcrete: 'step', stepCarpet: 'stepSoft', jump: 'cloth', open: 'door', doorOpen: 'door', close: 'doorClose',
  locked: 'doorLocked', phone: 'phoneRing', ring: 'phoneRing', tick: 'clockTick', chime: 'clockChime', bell: 'bellToll', lever: 'switchThrow',
  shot: 'gunshot', shoot: 'gunshot', gun: 'gunshot', hit: 'punch', explode: 'crash', explosion: 'crash', shatter: 'glassBreak', glass: 'glassBreak',
  ui: 'uiMove', uiHover: 'uiMove', hover: 'uiMove', select: 'uiOk', confirm: 'uiOk', back: 'uiBack', cancel: 'uiBack', pickup: 'clue', success: 'found',
  tune: 'tuneStart', memory: 'whooshMemory', stinger: 'sting', boom: 'impact', dial: 'phoneDial', hangUp: 'phoneHang', clink: '_clink', typewriter: '_typing', clatter: 'bucket', morph: 'transform', siren: '_siren', gull: '_gull', dog: '_dog',
  // names from FX in core/vocab.js
  shockwave: 'tunePush', rubble: 'debris', splinters: 'woodBreak', glassShatter: 'glassBreak', steamPuff: 'hiss',
  memoryFlash: 'whooshMemory', imprint: 'inject', alienGlimpsed: 'alienClick', alienDeath: 'alienSqueal', crumble: 'debris',
  tuneHit: 'tunePush', tuneShieldHit: 'tuneShield',
};
export const resolve = id => (own(BANK.sfx, id) ? id : own(ALIASES, id) || null);

const SURF = [
  [/wood|floor|parquet|panel|bark/, 'stepWood'], [/tile|marble|checker|terrazzo|porcelain|lino|glass|mirror/, 'stepTile'],
  [/iron|steel|metal|brass|copper|chrome|rust|corrugat|grate/, 'stepMetal'], [/water|puddle|wet/, 'stepWater'],
  [/gravel|dirt|sand|roof|rock|soil|ash|rubble|debris/, 'stepGravel'], [/carpet|rug|fabric|velvet|curtain|grass|foliage|soft/, 'stepSoft'],
];
export function surface(m) {
  const s = String(m || '').toLowerCase();
  for (const [re, id] of SURF) if (re.test(s)) return id;
  return 'step';
}

// ---------------------------------------------------------------- loops
// power 0..1 moves between the pairs given for vol, pitch and hz (low-pass), and fades layers in and out.
const lb = { range: 300, ref: 25, wet: 0.3 };
export const LOOPS = {
  tuneHum: { layers: [{ f: 'tuneHum' }, { f: 'tuneHigh', in: [0.15, 1] }], gain: 1.2, vol: [0.55, 1.15], pitch: [1, 1.06], hz: [900, 16000], power: 0.4, tonal: true, sync: true, range: 80, ref: 8, wet: 0.35, fadeIn: 0.15, fadeOut: 0.5 },
  machine: { vol: [0.5, 1.1], pitch: [0.8, 1.1], hz: [1200, 14000], power: 0.7, range: 150, ref: 12, fadeIn: 0.8, fadeOut: 1.2 },
  engine: { gain: 1.3, vol: [0.6, 1.2], pitch: [0.85, 1.7], hz: [1500, 9000], power: 0.4, range: 90, ref: 6 },
  train: { vol: [0.4, 1.1], pitch: [0.7, 1.15], hz: [1500, 14000], power: 0.7, range: 200, ref: 15, fadeIn: 0.6, fadeOut: 0.8 },
  rain: { vol: [0.3, 1.2], hz: [3000, 16000], power: 0.7, range: 60, ref: 10, wet: 0.05, fadeIn: 1, fadeOut: 1.2 },
  fire: { vol: [0.4, 1.3], pitch: [1.1, 0.9], power: 0.6, range: 50, ref: 5, fadeIn: 0.5, fadeOut: 0.8 },
  clock: { range: 25, ref: 3, wet: 0.3, sync: true, fadeIn: 0.02 },
  water: { gain: 1.4, vol: [0.5, 1.3], power: 0.5, range: 50, ref: 6, fadeIn: 0.6, fadeOut: 0.8 },
  // additions
  clockBig: { ...lb, sync: true, fadeIn: 0.02, wet: 0.4 },
  grind: { ...lb, vol: [0.35, 1.1], pitch: [0.85, 1.1], hz: [700, 12000], fadeIn: 0.3, fadeOut: 0.7 },
  strain: { ...lb, vol: [0.35, 1.1], pitch: [0.85, 1.15], hz: [900, 12000], fadeIn: 0.4, fadeOut: 0.8 },
  rumble: { ...lb, vol: [0.3, 1.2], hz: [200, 4000], fadeIn: 0.6, fadeOut: 1 },
  city: { ...lb, layers: [{ f: 'city' }, { f: 'machine', in: [0.1, 0.8], g: 0.5 }, { f: 'rumble', in: [0.3, 1], g: 0.5 }], vol: [0.4, 1.1], hz: [600, 12000], fadeIn: 1.5, fadeOut: 2 },
  clash: { vol: [0.5, 1.2], pitch: [0.9, 1.15], hz: [1500, 14000], range: 200, ref: 15, tonal: true, fadeIn: 0.1 },
  wind: { vol: [0.3, 1.3], pitch: [0.85, 1.15], wet: 0, range: 100, ref: 20, fadeIn: 1, fadeOut: 1 },
  steam: { vol: [0.4, 1.2], range: 40, ref: 4 },
  surf: { layers: [{ f: 'b_surf' }], gain: 1.5, vol: [0.5, 1.3], range: 80, ref: 8, wet: 0.15, fadeIn: 1, fadeOut: 1.2 },
};

// ---------------------------------------------------------------- ambiences
// beds: [loop, gain, { hz, hp, rate, wide }]    events: [sound(s), min gap s, max gap s, gain, { hz, rate, wet, wide }]
export const SCENES = {
  street: { space: 'street', beds: [['b_city', 1]], events: [['_carPass', 7, 16, 0.8], ['_horn', 14, 30, 0.5], ['_siren', 40, 80, 0.45], ['_dog', 30, 60, 0.4], ['_trainFar', 35, 70, 0.5]] },
  rain: { space: 'street', beds: [['rain', 0.7], ['b_city', 0.45, { hz: 1200 }]], events: [['_thunderFar', 18, 40, 1], ['_carPass', 12, 25, 0.5, { hz: 1500 }], ['drip', 1.5, 5, 0.35]] },
  alley: { space: 'alley', beds: [['b_alley', 1], ['b_far', 0.6]], events: [['drip', 0.8, 3.5, 0.6, { wet: 0.6 }], ['_steam', 15, 30, 0.4], ['_dog', 25, 50, 0.45], ['_rattle', 20, 45, 0.3], ['_siren', 45, 90, 0.35]] },
  room: { space: 'room', beds: [['b_room', 1], ['b_far', 0.35, { hz: 350 }]], events: [['_creak', 12, 30, 0.5], ['_radiator', 25, 50, 0.4], ['_carPass', 25, 50, 0.35, { hz: 500 }]] },
  hotel: { space: 'corridor', beds: [['b_room', 1], ['b_murmur', 0.3, { hz: 700 }]], events: [['_doorFar', 10, 25, 0.7], ['_creak', 9, 20, 0.6], ['_phoneFar', 35, 70, 0.4], ['_radiator', 20, 40, 0.4]] },
  club: { space: 'club', beds: [['b_bar', 0.8]], events: [['_clink', 2.5, 7, 0.6]] },
  office: { space: 'office', beds: [['b_room', 0.8], ['b_murmur', 0.55]], events: [['_typing', 4, 10, 0.7], ['_phoneFar', 14, 30, 0.6], ['_doorFar', 15, 30, 0.5]] },
  bath: { space: 'bath', beds: [['b_bath', 1]], events: [['drip', 0.7, 3, 0.7, { wet: 0.9 }], ['_lap', 4, 9, 0.6, { wet: 0.7 }]] },
  lab: { space: 'lab', beds: [['b_lab', 1]], events: [['_bottles', 6, 14, 0.6], ['_bubble', 3, 8, 0.7], ['_clankFar', 18, 35, 0.35], ['_steam', 16, 30, 0.3]] },
  underworld: { space: 'underworld', beds: [['b_under', 1]], events: [['_clankFar', 6, 14, 0.8], ['_groanFar', 10, 22, 0.8], ['_tickFar', 8, 16, 0.6], ['_whisper', 20, 40, 0.5], ['_steam', 18, 35, 0.35]] },
  subway: { space: 'subway', beds: [['b_station', 1]], events: [['_trainFar', 14, 28, 1], ['drip', 3, 8, 0.4, { wet: 0.8 }], ['_gust', 15, 30, 0.5]] },
  train: { space: 'car', beds: [['train', 0.42, { hz: 5000, wide: 0 }]], events: [['_rattle', 6, 14, 0.35, { hz: 2500 }]] },
  aquarium: { space: 'hall', beds: [['b_tank', 1]], events: [['_bubble', 2, 6, 0.7], ['drip', 3, 8, 0.4, { wet: 0.7 }], ['_creak', 20, 40, 0.4]] },
  river: { space: 'open', beds: [['b_river', 1], ['b_far', 0.4]], events: [['_lap', 3, 7, 0.7], ['_ferry', 30, 60, 0.8], ['_creak', 15, 30, 0.35]] },
  canal: { space: 'tunnel', beds: [['b_canal', 1]], events: [['drip', 0.8, 3, 0.7, { wet: 0.9 }], ['_lap', 3, 8, 0.6, { wet: 0.6 }], ['_groanFar', 25, 50, 0.3]] },
  rooftop: { space: 'open', beds: [['wind', 0.7], ['b_far', 0.8]], events: [['_gust', 6, 14, 0.8], ['_siren', 35, 70, 0.4], ['_horn', 15, 35, 0.35], ['_rattle', 20, 40, 0.25]] },
  car: { space: 'car', beds: [['b_car', 1, { wide: 0.3 }]], events: [['_carPass', 8, 18, 0.5, { hz: 900 }]] },
  frozen: { space: 'frozen', beds: [['b_frozen', 0.7, { wide: 0 }]], events: [] },
  space: { space: 'void', beds: [['b_space', 1]], events: [['_shimmer', 10, 20, 0.4]] },
  beach: { space: 'open', beds: [['b_surf', 0.85]], events: [['_gull', 6, 15, 0.7]] },
  sea: { space: 'open', beds: [['b_sea', 0.8], ['wind', 0.3]], events: [['_gull', 14, 30, 0.45], ['_gust', 10, 20, 0.5]] },
  // a wireless playing in a quiet room
  radio: { space: 'room', beds: [['b_room', 1]], radio: ['club2', 0.45], events: [] },
  memory: { space: 'memory', beds: [['b_memory', 1]], events: [['_bird', 4, 10, 0.6], ['_gull', 12, 25, 0.35, { hz: 3000 }], ['_shimmer', 8, 16, 0.5]] },
};

// ---------------------------------------------------------------- reading the moment
// The game speaks through a small vocabulary. These rules let one id mean the right thing where it is heard.

// A sound to play in place of `id`, given where we are and how it was asked for.
export function inContext(id, o, { amb, music, rowing }) {
  if (id === 'clockTick' && amb === 'underworld') return 'clockTickBig';
  if (id === 'splash' && rowing && (o.vol ?? 1) <= 0.45) return 'oar';
  if (id === 'uiMove' && o.rate > 1.03 && Math.abs((o.rate - 1) / 0.06 - Math.round((o.rate - 1) / 0.06)) < 0.02) {
    if (music === 'accordion') return 'beatAcc';
    if (music) return 'beat';
  }
  return id;
}

// The stage repeats the set's reverb after every ambience change. A broad choice gives way where the
// ambience itself says more about the space.
const YIELD = { hall: ['underworld', 'space', 'frozen', 'sea', 'beach', 'memory'], tunnel: ['subway', 'frozen'] };
export function yields(kind, amb) {
  const y = own(YIELD, kind); return !!amb && !!y && (y === '*' || y.includes(amb));
}
