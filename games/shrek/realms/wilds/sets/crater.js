import { PI, along, along3, at, at3, clamp, fbm, fenceLine, flat2, mix, rails, scatter, slab, sm, smoothPath, span, ss, wild } from '../land.js';
import gen from '../gen/crater.js';

// The volcano. A narrow ash gully climbs between black crags to the crater rim; a long rope bridge runs north
// over the lava to the causeway of the keep.
const C = [0, -108], RIM = 136, LAVA = -42;
const trail = [[30, -21, 128], [27, -18, 112], [20, -14.5, 98], [12, -11, 86], [10, -8, 74], [15, -5, 63], [17, -2.2, 53], [12, -0.6, 45], [4, 0, 39], [0, 0, 33]];
const path = smoothPath(trail, 3), A = along3(path);
const B = { z0: 24, z1: -58, sag: 5.5, w: 1.9 };
const SPAN = { from: [0, 0, B.z0], to: [0, 0, B.z1], sag: B.sag, width: B.w }, deck = span(SPAN).at;
const GATE = -92;
// Where they peer over the rim: the crest runs along X, the hollow lies south of it.
const peek = { x: -40, y: 8, z: 24, h: 1.2 };
const vista = { x: 150, y: -30, z: 120 };
const vents = [14, 31, 47, 66].map((s, i) => { const p = A.at(s, i % 2 ? 3.3 : -3.3); return [p[0], p[2]]; });
// Light for the two places outside the crater.
const moods = {
  vista: ['overcast', { sun: { elevation: 30, azimuth: 120, intensity: 3.0, color: '#fff0e0' }, ambient: { sky: '#98a8d0', ground: '#5a5450', intensity: 0.9 }, under: false, ember: 0, mist: false,
    fog: { color: '#98a8c4', density: 0.0005 }, sky: { zenith: '#3c6cc0', horizon: '#a8c4e4', glow: '#d0dcec', clouds: 0.12, cloudType: 'fair', cirrus: 0 }, key: 0.15, ev: [-0.3, 0.3] }],
  gully: ['volcano', { sun: { elevation: 42, azimuth: 160, intensity: 2.6, color: '#dcdcea' }, ambient: { sky: '#8a90b0', ground: '#4a4650', intensity: 1.0 }, under: false, ember: 0, mist: false,
    fog: { color: '#55566e', density: 0.004 }, key: 0.13, sky: { zenith: '#363a56', horizon: '#70728e', glow: '#8888a8', cloudColor: '#82849e', cloudShade: '#30324a' } }],
};
const L = { moods, C, RIM, LAVA, trail, path, bridge: B, gate: [0, 0, GATE], vents, bones: [-7.5, 33], peek, vista, window: [6, 112, GATE - 38] };
const T2 = flat2(trail);

// Half width of the gully floor.
const half = s => 3.4 + 1.2 * ss(20, 0, s) + 0.8 * Math.sin(s * 0.21);

const rimAt = a => RIM + fbm(Math.cos(a) * 2, Math.sin(a) * 2, 2, 2) * 16 * ss(0.15, 0.6, Math.abs(a));
const terrain = {
  size: [400, 440], center: [0, -50], cell: 1.25, surface: 'stone',
  shapes: [{ path: trail, width: 4, edge: 2, surface: 'dirt', paint: false }],
  fn: (x, z) => {
    const dx = x - C[0], dz = z - C[1], r = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
    const n = fbm(x / 30, z / 30, 5, 4), south = 1 - ss(0.2, 0.7, Math.abs(a));
    const rim = rimAt(a), crest = mix(-4 + Math.abs(fbm(Math.cos(a) * 3, Math.sin(a) * 3, 9, 3)) * 40, 4, south);
    let y;
    if (r < rim) y = mix(LAVA - 10, crest, ss(rim - 10, rim, r));
    else { const o = r - rim; y = Math.max(-70, crest - Math.max(0, o - 8) * 0.45) + n * 10 * sm(o / 30); }
    if (z > 20 && x > -60 && x < 110) {
      const q = A(x, z), hw = half(q.s);
      // walls of the gully, then the flank of the mountain
      const wall = Math.max(0, q.d - hw - 0.5);
      const flank = q.y + Math.min(Math.max(0, wall - 1.5) * 1.6, 7 + n * 8 + 5 * ss(10, 40, q.s)) - Math.max(0, wall - 22) * 0.7 + n * 3 * ss(4, 12, q.d);
      const floor = q.y + fbm(x / 5, z / 5, 3, 2) * 0.25 * ss(1.5, 4, q.d) + Math.max(0, q.d - hw + 1) * 0.25;
      const g = mix(floor, flank, ss(hw, hw + 3, q.d));
      y = mix(y, g, ss(26, 34, z) * (1 - ss(30, 60, q.d)));
    }
    // the ledge at the head of the bridge
    const lip = Math.hypot(x * 0.85, (z - 33) * 1.15);
    if (z > 20) y = mix(y, z < 40 ? -0.25 : 0, (1 - ss(10, 14, lip)) * ss(29, 32, z));
    if (z < 31 && Math.abs(x) < 14) y = Math.min(y, mix(LAVA - 10, -0.25, ss(27, 31, z)));
    // the knoll they peer over: a lone crest on the rim with open sky behind it
    const ox = x - peek.x, oz = z - peek.z, pk = Math.hypot(ox, oz);
    if (pk < 45) {
      const k = oz < -1.5 ? LAVA - 10 : peek.y - Math.max(0, oz - 2.5) * 0.7 - Math.max(0, Math.abs(ox) - 5) * 0.8;
      y = mix(y, Math.max(k, oz < -1.5 ? k : Math.min(y, peek.y - 14)), 1 - ss(14, 40, pk));
    }
    // a far knoll for the opening view
    const vk = Math.hypot(x - vista.x, z - vista.z);
    if (vk < 90) y = mix(y, vista.y - ss(6, 30, z - vista.z) * 22 - ss(10, 40, Math.abs(x - vista.x)) * 8 + fbm(x / 9, z / 9, 4, 2) * 0.6 * ss(4, 10, vk), 1 - ss(50, 90, vk));
    return y;
  },
};

const edge = s => [[s * 1.5, B.z1], [s * 1.5, 25.5], [s * 4, 27], [s * 8, 29.5], [s * 10.5, 33], [s * 10.5, 35]];
const causeway = s => [[s * 1.5, B.z1], [s * 4.2, B.z1 - 1], [s * 4.2, B.z1 - 7], [s * 3, B.z1 - 9], [s * 3, GATE + 6], [s * 4.5, GATE + 4.5], [s * 4.5, GATE + 3]];
const colliders = [
  ...span({ ...SPAN, width: B.w + 0.5 }).colliders({ id: 'bridge' }),
  slab(0, 0, 32, 22, 16.4), slab(0, 0, (B.z1 + GATE) / 2, 12, B.z1 - GATE + 1, { t: 4 }),
  ...fenceLine(edge(1)), ...fenceLine([...edge(-1), [-9, 41], [0, 43.5], [8, 46.5]]), ...fenceLine([[10.5, 35], [14, 40], [19, 47]]),
  ...fenceLine([...causeway(1), ...causeway(-1).reverse()]),
  ...rails([[trail[0][0] + 0.6, trail[0][1], trail[0][2] + 4], ...path.slice(0, 22)], s => half(Math.max(0, s - 4)) + 0.6),
  ...fenceLine([[trail[0][0] + 7, trail[0][1], trail[0][2] + 4], [trail[0][0] - 6, trail[0][1], trail[0][2] + 4]]),
];

const beside = (seed, n, s0, s1, o0, o1, k0, k1) => scatter(seed, n, r => { const s = r.range(s0, s1), p = A.at(s, (r() < 0.5 ? -1 : 1) * (half(s) + r.range(o0, o1))); return [p[0], p[2], r() * 6.28, r.range(k0, k1)]; }).map(([x, z, yaw, scale]) => ({ at: [x, z], yaw, scale }));

export default wild('wilds-crater', {
  light: 'lava', amb: 'lava', bounds: [-60, -50, -150, 70, 130, 140], killY: -70, terrain, gen, layout: L, colliders,
  water: [{ kind: 'lava', y: LAVA, disc: [C[0], C[1], RIM + 10], flow: [0.5, 0.25], crust: 0.25, scale: 1.5, glow: 0.8 }],
  nature: {
    biome: 'volcanic', trees: false, cover: 0.5, center: [10, 70], clear: 10, fx: ['ash'], clutter: false,
    ground: { palette: 'volcanic', base: { mat: 'scorched', tint: [1.3, 1.3, 1.5] }, alt: { mat: 'basalt', tint: [1.5, 1.5, 1.8] }, path: { mat: 'gravel', tint: [1.5, 1.5, 1.6] }, rock: { mat: 'basalt', tint: [1.5, 1.5, 1.8] }, grey: 0.8, slope: 0.2 },
    paint: [
      { mat: 'path', tint: [1.5, 1.5, 1.55], path: flat2(path.slice(0, 23)), width: 11, edge: 2.5, rough: 1.5 },
      { mat: 'gravel', tint: [1.8, 1.8, 1.85], path: flat2(path.slice(0, 23)), width: 2.5, edge: 3, rough: 3, k: 0.4 },
      { mat: 'path', tint: [1.5, 1.5, 1.55], disc: [vista.x, vista.z + 10, 60], edge: 6, k: 0.8 },
    ],
    clearings: [{ path: T2, width: 10 }, [0, 34, 14]], avoid: [[0, -20, 60]],
    backdrop: { kind: 'volcanic', height: 40, far: 120, flat: [[vista.x, 600, 600, 300]] },
    plants: [
      { kind: 'pebbles', path: flat2(path), width: 9, count: 120, mat: 'basalt', moss: 0, anywhere: true, scale: [1.2, 2.2] },
      { kind: 'rocks', points: beside(3, 22, 0, 95, -0.6, 0.8, 0.6, 1.3), mat: 'basalt', moss: 0 },
      { kind: 'spire', ring: [C[0], C[1], RIM + 2, RIM + 30], count: 24, scale: [1.2, 2.4], slope: 3, anywhere: true, where: (x, z) => z < 0 || Math.abs(x) > 70 },
    ],
  },
  marks: {
    start: at(trail[0][0], trail[0][2], trail[1][0], trail[1][2]), ...along('t', T2), lip: at3(0, 0, 30, PI), lipSide: at3(2, 0, 30.5, PI),
    peek: at3(peek.x - 0.6, peek.y, peek.z + 0.9, PI), peekSide: at3(peek.x + 0.9, peek.y, peek.z + 1.1, PI),
    vista: at3(vista.x, vista.y, vista.z - 4, 0),
    b0: at3(0, 0, 25.5, PI), b1: [...deck(0.25), PI], b2: [...deck(0.5), PI], b3: [...deck(0.75), PI], b4: at3(0, 0, B.z1 - 2, PI),
    landing: at3(0, 0, B.z1 - 4, PI), gate: at3(0, 0, GATE + 5, PI), bones: at3(-5, 0, 33, -PI / 2),
    secret1: flat2([A.at(40, 2.5)])[0], secret2: [3.2, 0, B.z1 - 5],
  },
  emitters: [
    { fx: 'embers', pos: [0, -6, -15], size: [50, 30, 80] },
    { fx: 'lava_spatter', pos: [-16, LAVA, 8], scale: 3, rate: 2 }, { fx: 'lava_spatter', pos: [14, LAVA, -20], scale: 3, rate: 2 }, { fx: 'lava_spatter', pos: [-12, LAVA, -40], scale: 3 },
    { fx: 'lava_smoke', pos: [40, LAVA, -30], scale: 4 }, { fx: 'lava_smoke', pos: [-45, LAVA, -70], scale: 4 },
  ],
  env: {
    under: { color: '#ff5a18', intensity: 1.0, height: 40, y: LAVA }, floor: LAVA, adapt: false, sun: { elevation: 36, azimuth: 50, intensity: 1.3 }, ambient: 0.85,
    mist: { color: '#7a3424', density: 0.008, height: 12 }, fog: { color: '#3c3448', density: 0.0022 },
    sky: { zenith: '#26243e', horizon: '#4c4058', glow: '#6a3a48', cloudColor: '#5e5878', cloudShade: '#24203a', clouds: 0.7, cloudType: 'storm' },
    wind: [1, 0.4], shadow: { range: 20, far: 140 },
  },
  look: {
    glb: ['assets/wilds/crater.glb'],
    bridge: { ...SPAN, rail: 1.15, rope: 0.03, ropeColor: '#6a5a50', flimsy: 1, gaps: [[0.494, 0.506]], missing: 0.03, maxSway: 0.6, dip: 0.35, posts: false },
  },
  wild: {
    wash: [{ on: ['castle', 'gate', 'causeway'], lights: [
      { dir: [-0.8, -0.3, 0.5], color: '#ff3c14', k: 0.7, y0: 20, y1: 110, wrap: 0, noise: 0.6 },
      { dir: [0.7, 0.5, 0.5], color: '#7080c0', k: 0.12, wrap: 0, noise: 0.2 },
      { dir: [0.6, -0.6, 0.5], color: '#ff5a1c', k: 0.5, y0: -20, y1: 25, wrap: 0.3 },
    ] }],
    glows: [{ at: [L.window[0], L.window[1], L.window[2] + 1], r: 6, color: '#ffa040', k: 0.35 }],
    veils: [
      { at: [-12, 18, GATE - 4], w: 100, h: 12, color: '#8a5058', a: 0.55 }, { at: [16, 44, GATE - 12], w: 90, h: 10, color: '#6a5470', a: 0.45 },
      { at: [-18, 70, GATE - 20], w: 80, h: 9, color: '#5a5078', a: 0.35 }, { at: [0, -16, GATE + 22], w: 130, h: 22, color: '#a04a28', a: 0.5 },
      { at: [-55, -26, -30], w: 90, h: 18, color: '#b05a30', a: 0.35 }, { at: [60, -24, -50], w: 90, h: 18, color: '#b05a30', a: 0.35 },
      { at: [34, 6, GATE + 4], w: 70, h: 10, color: '#98584e', a: 0.45 }, { at: [-40, 30, GATE - 30], w: 80, h: 12, color: '#7a5068', a: 0.4 },
    ],
    vortex: { at: [vista.x - 80, 215, vista.z + 620], r: 520 },
    vista: { at: [vista.x, vista.y, vista.z], r: 80 },
  },
});
