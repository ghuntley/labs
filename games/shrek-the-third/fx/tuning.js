// Tuning and tables for effects. Pure data.
export const TUNE = {
  maxParticles: 6000, maxDecals: 160, maxDebris: 320, maxRibbonVerts: 8000,
  hitStopParticleRate: 0.6,     // particles keep moving through hit stop
  hitSec: 0.28, heavyHitSec: 0.45, slashSec: 0.26, dizzySec: 2.6, emoteSec: 1.4,
  debrisLifeSec: 6, debrisFadeSec: 0.6, decalLifeSec: 10,
  flashGapSec: 0.34,            // no more than three bright flashes a second
  emitterCullM: 90, prewarmSec: 3,
  breathSec: 1.4, breathRangeM: 8, roarSec: 1.1, roarRangeM: 7, boltSpeedMps: 26, fireballSpeedMps: 16,
  clothCullM: 60, visionFormSec: 1.6,
  // Combat effects must leave the floor and the fighters readable.
  waveSec: 0.55, waveAlpha: 0.9, waveGain: 1.5,         // the thin front of a shockwave
  gustSec: 0.9, gustAlpha: 0.6,                         // dust swept along the ground behind it
  waveDustAlpha: 0.45, waveDustMaxM: 1.3, waveDustPerM: 3.6,
  dustGain: 0.9,                                        // keeps dust from glowing against the ground
  bigRingM: 1.5, bigRingGain: 1.6, bigRingAlpha: 0.8,   // limits on glowing rings wider than bigRingM
  hitCrowdSec: 0.12, hitCrowdM: 4,                      // hits landing together share their brightness
  hitAlpha: 0.95, hitGlow: 0.28,
  roarAlpha: 0.85,
};

// Where on a character an effect starts when it is given an actor and no explicit point.
export const ANCHOR = {
  ground: 'dust land_dust footstep skid shockwave ground_crack crumble splash ripple mud_splat teleport',
  head: 'ko_stars bonk sweat anger idea zzz hearts alert',
  mouth: 'roar fire_breath burp music_notes tears high_note',
  hand: 'magic_bolt zap fizzle spell_cast fireball',
  back: 'fart',
};
export const anchorOf = {};
for (const k in ANCHOR) for (const n of ANCHOR[k].split(' ')) anchorOf[n] = k;

// How each surface looks when struck, walked on or broken.
// dust: puff colour, chip: fragment colour, shape: debris mesh, bounce, n: fragments per cubic metre-ish.
export const SURF = {
  stone: { dust: '#d8ccb8', chip: '#8f877c', shape: 'rock', bounce: 0.25, n: 14, rough: 0.9 },
  wood: { dust: '#cbb090', chip: '#9a6a3e', shape: 'plank', bounce: 0.3, n: 12, rough: 0.8 },
  grass: { dust: '#cfc4a4', chip: '#6a9a3a', shape: 'flake', bounce: 0.1, n: 10, rough: 0.8, bits: 'leaf' },
  dirt: { dust: '#b89a78', chip: '#6e5238', shape: 'rock', bounce: 0.1, n: 12, rough: 1 },
  mud: { dust: '#6a5440', chip: '#4e3a28', shape: 'blob', bounce: 0.02, n: 12, rough: 0.4, wet: true },
  sand: { dust: '#d8c49a', chip: '#c8b088', shape: 'rock', bounce: 0.05, n: 10, rough: 1 },
  water: { dust: '#d8ecff', chip: '#a8d0f0', shape: 'blob', bounce: 0, n: 0, rough: 0.1, wet: true },
  metal: { dust: '#a8a8a8', chip: '#8a8e96', shape: 'plate', bounce: 0.4, n: 8, rough: 0.4, metal: 0.8, spark: true },
  carpet: { dust: '#c8b8a8', chip: '#a83a40', shape: 'flake', bounce: 0.05, n: 14, rough: 1 },
  glass: { dust: '#d8f0ff', chip: '#bfe4ff', shape: 'shard', bounce: 0.3, n: 22, rough: 0.1, glass: true },
  leaves: { dust: '#a8b080', chip: '#5e8a34', shape: 'flake', bounce: 0.05, n: 14, rough: 0.8, bits: 'leaf' },
  flesh: { dust: '#e8dcc8', chip: '#e8c8a8', shape: 'blob', bounce: 0.3, n: 0, rough: 0.6 },
  // extra surfaces for props
  ceramic: { dust: '#d8ccb8', chip: '#c8784a', shape: 'shard', bounce: 0.25, n: 16, rough: 0.35 },
  hay: { dust: '#d8c088', chip: '#d8b860', shape: 'flake', bounce: 0.05, n: 8, rough: 1, bits: 'straw' },
  food: { dust: '#f0e0d0', chip: '#e8b878', shape: 'blob', bounce: 0.1, n: 12, rough: 0.6 },
  cloth: { dust: '#d8d0c0', chip: '#b8a080', shape: 'flake', bounce: 0.05, n: 10, rough: 1 },
  paper: { dust: '#e8e0d0', chip: '#e8dcc0', shape: 'flake', bounce: 0.05, n: 14, rough: 1 },
  rubber: { dust: '#f0f0f0', chip: '#e04050', shape: 'flake', bounce: 0.2, n: 12, rough: 0.4 },
};
const SURF_ALIAS = [[/ceramic|terracotta|pottery|porcelain|vase|urn|plates/, 'ceramic'], [/glass|mirror|window|crystal|ice/, 'glass'], [/iron|steel|gold|brass|copper|metal|chain/, 'metal'],
  [/hay|thatch|straw/, 'hay'], [/gingerbread|icing|food|cake|wax/, 'food'], [/paper|parchment|books/, 'paper'], [/carpet/, 'carpet'], [/linen|velvet|brocade|tapestry|canvas|sail|cloth|fabric|leather|rope|gingham/, 'cloth'],
  [/leaves|leaf|moss|foliage|bush/, 'leaves'], [/grass|meadow/, 'grass'], [/mud/, 'mud'], [/sand/, 'sand'], [/dirt|soil|forest|gravel|ash/, 'dirt'], [/water/, 'water'], [/snow/, 'sand'],
  [/stone|rock|brick|cobble|marble|plaster|stucco|cliff|tile|slate|concrete/, 'stone'], [/wood|timber|plank|bark|deck|parquet|wicker|shingle/, 'wood']];
export function surfaceOf(s, dflt = 'stone') {
  if (!s || typeof s !== 'string') return dflt;
  if (SURF[s]) return s;
  for (const [r, k] of SURF_ALIAS) if (r.test(s)) return k;
  return dflt;
}
// Props default to mat 'wood' in the engine, so known kinds say what they are really made of.
export const KIND_SURF = {};
for (const [s, l] of Object.entries({ ceramic: 'vase urn plates fruit_bowl', glass: 'bottles lantern', stone: 'boulder rocks statue pillar well fountain fireplace', metal: 'anvil cauldron brazier cannon suit_of_armour candelabra chandelier anchor bars gate lamppost shield_wall',
  hay: 'haybale target dummy', food: 'cake_tier feast pumpkin', cloth: 'sack tent rug banner flag bunting tapestry_hang sofa armchair bed bed_royal', paper: 'books gift_pile', rubber: 'balloons', leaves: 'bush hedge topiary fern flowers reeds onion_patch' })) for (const k of l.split(' ')) if (k) KIND_SURF[k] = s;

export const DECALS = {
  scorch: { cell: 'scorch', color: '#1a1410', a: 0.85, size: 1.6 }, mud: { cell: 'mud', color: '#4a3624', a: 0.9, size: 0.9 }, splat: { cell: 'splat', color: '#c8302a', a: 0.92, size: 0.7 },
  crack: { cell: 'crack', color: '#1c1612', a: 0.85, size: 2 }, footprint: { cell: 'print', color: '#3a2c20', a: 0.45, size: 0.16 }, goo: { cell: 'splat', color: '#7ac030', a: 0.9, size: 0.8 },
  wet: { cell: 'mud', color: '#202830', a: 0.4, size: 0.8 }, soot: { cell: 'scorch', color: '#201c1a', a: 0.6, size: 1 }, dust: { cell: 'cloud', color: '#c8b8a0', a: 0.4, size: 1.2 },
  foam: { cell: 'foam', color: '#ffffff', a: 0.6, size: 1 }, rune: { cell: 'rune', color: '#a080ff', a: 0.9, size: 2, glow: true }, paint: { cell: 'splat', color: '#3a70c8', a: 0.92, size: 0.8 },
  cream: { cell: 'splat', color: '#fff4e0', a: 0.95, size: 0.6 }, burn: { cell: 'scorch', color: '#1a1410', a: 0.85, size: 1.6 },
};

export const PAL = {
  fire: '#ff7a1e', fireDeep: '#c83a10', magic: '#8a78ff', magic2: '#ffb070', witch: '#c060ff', gold: '#ffc840', smoke: '#8a8680', soot: '#3a3634', white: '#ffffff',
  water: '#bfe0ff', mud: '#5a4028', goo: '#86c83a', stink: '#9aa84a', hit: '#ffc020',
  confetti: ['#ff4a5a', '#ffc83a', '#4ac0ff', '#7ad85a', '#c070ff', '#ff8ac0'],
  petals: ['#d8203a', '#f04a6a', '#ff8aa8', '#c01830'], blossom: ['#ffb0c8', '#ffd0dc', '#fff0f4'],
  leaves: ['#5e8a2e', '#7aa83a', '#4a7a2a'], autumn: ['#d8501e', '#e8902a', '#e8c040', '#a83a1e'],
  fireworks: ['#ff4060', '#ffc040', '#50c0ff', '#70ff80', '#c070ff', '#ff8040'],
  notes: ['#ffe080', '#a0d8ff', '#ffb0d8', '#c0ffa0'], birds: ['#4a8ae0', '#6aa8f0', '#e8c040', '#e06050', '#3a70c8'],
  butterflies: ['#ffb030', '#ffffff', '#70b0ff', '#ff80b0', '#ffe060'],
};

// Count of particles for a nominal count at a tier's density, never zero.
export const scaled = (n, k) => (n <= 0 ? 0 : Math.max(1, Math.round(n * k)));

// Lightning path by midpoint displacement. Returns flat xyz.
export function boltPath(a, b, rand, jag = 0.12, levels = 5) {
  let pts = [a, b]; const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); let amp = L * jag;
  for (let l = 0; l < levels; l++) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i]; out.push([(p[0] + q[0]) / 2 + (rand() - 0.5) * 2 * amp, (p[1] + q[1]) / 2 + (rand() - 0.5) * 2 * amp, (p[2] + q[2]) / 2 + (rand() - 0.5) * 2 * amp], q); }
    pts = out; amp *= 0.55;
  }
  return pts.flat();
}
