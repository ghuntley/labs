import { PI, at3, ghostPath, ramp, set, slab, toward } from '../../swamp/kit/build.js';
import gen from '../gen/keep.js';

// Inside the dragon's keep: a vast roofless hall over a glowing chasm. Gate south, stairs west, broken bridge east, Dragon's perch north.
const f = (x, z, tx, tz) => at3(x, 0, z, toward(x, z, tx, tz));
const L = { hall: [-22, -22, 22, 22], entry: [-6, 22, 6, 46], stub: [22, -8, 40, -3], perch: [-16, -56, 16, -32], chasm: -14,
  stair: { x: -18, z0: 8, z1: -4, y: 6 }, cols: [[-11, 14], [11, 14], [-11, 0], [11, 0], [-11, -14], [11, -14]] };
const S = ([x0, z0, x1, z1], y = 0) => slab((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, z1 - z0, { t: 3 });
const outline = [[-5.5, 45], [-5.5, 21.5], [-21.5, 21.5], [-21.5, -21.5], [21.5, -21.5], [21.5, -7.6], [39.5, -7.6], [39.5, -3.4], [21.5, -3.4], [21.5, 21.5], [5.5, 21.5], [5.5, 45], [-5.5, 45]];

export default set('wilds-keep', {
  light: 'keep_dark', amb: 'keep', bounds: [-50, -20, -80, 60, 70, 60], floor: null, killY: -30, surface: 'stone', gen, layout: L,
  water: [{ kind: 'lava', y: L.chasm, area: [-70, -90, 70, 70] }],
  colliders: [S(L.hall), S(L.entry), S(L.stub), S(L.perch), ...ghostPath(outline),
    ramp(-18, 0, 8, -18, 6, -4, 5), slab(-18.5, 6, -8, 7, 8, { t: 6 }), ...ghostPath([[-15.2, 4], [-15.2, -11.8], [-21.5, -11.8]], { y: 1.5 })],
  nature: { theme: 'lair', clutter: 0.8, zones: [{ area: [-20, -20, 20, 20], theme: 'lair', y: 0, density: 0.5 }], avoid: [[0, 0, 6], [0, 16, 5]] },
  marks: {
    start: at3(0, 0, 40, PI), gate: at3(0, 0, 42, PI), entry: at3(0, 0, 28, PI), hall: at3(0, 0, 16, PI), mid: at3(0, 0, 0, PI),
    knight: f(3.5, 30, 5, 29), look: at3(-4, 0, -12, PI), north: at3(0, 0, -18, PI),
    s0: f(16, 14, 20, 16), s1: f(17.5, -14, 19, -18), s2: f(-9, -18, -12, -20), s3: f(-15, 16, -19, 19), stairFoot: at3(-18, 0, 10, PI), stairTop: at3(-18.5, 6, -8, PI / 2),
    lairDoor: f(18, 8, 22, 8), dragon: at3(0, 0, -36, 0), dragonIn: at3(0, 0, -12, 0),
    stub0: at3(23, 0, -5.5, PI / 2), stubEnd: at3(37.5, 0, -5.5, -PI / 2), dragonStub: at3(26, 0, -5.5, PI / 2),
    pin: at3(0, 0, 24, PI), f1: at3(-6, 0, -6), f2: at3(6, 0, 8), f3: at3(16, 0, -5),
    secret1: at3(-19, 6, -10), secret2: at3(15, 0, -20),
  },
  emitters: [{ fx: 'embers', pos: [0, 4, -26], size: [40, 20, 10] }, { fx: 'dust_motes', pos: [0, 6, 0], size: [30, 10, 30] }],
  env: { interior: true, reverb: 'cave', under: { color: '#ff3a14', intensity: 1.0, height: 18, y: L.chasm }, floor: 0, fog: { density: 0.006, color: '#1a1424' }, ambient: { sky: '#6070b0', ground: '#802018', intensity: 0.8 }, sun: { elevation: 60, azimuth: 150, intensity: 1.8 }, contrast: 1.15 },
  look: { glb: ['assets/wilds/keep.glb'], shafts: [{ from: [-8, 40, 14], to: [0, 0, 4], r: 4, intensity: 0.8 }, { from: [-2, 40, 40], to: [2, 0, 30], r: 2.5, intensity: 0.7 }] },
});
