import { PI, along, at, at3, clamp, corridor, fbm, ghostPath, mix, set, slab, span } from '../../swamp/kit/build.js';
import gen from '../gen/crater.js';

// The volcano. A switchback climbs from the south to the crater lip; a rope bridge runs north over the lava to the keep.
const C = [0, -62], RIM = 84, LAVA = -26;
const trail = [[10, -26, 150], [14, -21, 128], [2, -16, 110], [-12, -11, 96], [-12, -6, 76], [-2, -2, 58], [0, 0, 44], [0, 0, 30]];
const B = { z0: 24, z1: -26, sag: 3.2, w: 2.6 };
const SPAN = { from: [0, 0, B.z0], to: [0, 0, B.z1], sag: B.sag, width: B.w }, deck = span(SPAN).at;
const L = { C, RIM, LAVA, trail, bridge: B, gate: [0, 0, -44], vents: [[18, 138], [2, 122], [-10, 110], [-18, 86], [-13, 66], [8, 62]], bones: [-9, 36] };
const T2 = trail.map(([x, , z]) => [x, z]);
const sm = t => { t = clamp(t); return t * t * (3 - 2 * t); };

const terrain = {
  size: [520, 520], center: [0, -20], cell: 2, surface: 'stone',
  shapes: [{ path: trail, width: 5, edge: 3, surface: 'dirt' }],
  fn: (x, z, h) => {
    const dx = x - C[0], dz = z - C[1], r = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
    const south = sm(1 - Math.abs(a) / 0.75);                       // 1 along the approach
    const n = fbm(x / 30, z / 30, 5, 4), jag = Math.abs(fbm(Math.cos(a) * 3, Math.sin(a) * 3, 9, 3)) * 60;
    const rim = RIM + fbm(Math.cos(a) * 2, Math.sin(a) * 2, 2, 2) * 14 * (1 - south);
    const crest = mix(26 + jag, 0, south);
    let y;
    if (r < rim) y = mix(LAVA - 8, crest, sm((r - (rim - 12)) / 12));
    else { const o = r - rim; y = crest - Math.max(0, o - 14) * 0.3 - Math.max(0, o - 10) * 0.25 * (1 - south) + n * 10 * sm(o / 30); }
    y = Math.max(y, -60 + n * 8);
    // the approach is a gully between crags
    const d = Math.abs(x);
    if (z > 20) {
      const ty = -Math.max(0, z - 44) * 0.245;
      const gully = ty + n * 2 + Math.max(0, d - 22) * 0.9 * sm((z - 30) / 20);
      y = mix(y, gully, sm((z - 20) / 8) * sm(1 - (d - 50) / 40));
    }
    // keep the walking line exact
    let best = 1e9, by = 0;
    for (let i = 1; i < trail.length; i++) {
      const p = trail[i - 1], q = trail[i], ex = q[0] - p[0], ez = q[2] - p[2], t = clamp(((x - p[0]) * ex + (z - p[2]) * ez) / (ex * ex + ez * ez)), dd = Math.hypot(x - p[0] - ex * t, z - p[2] - ez * t);
      if (dd < best) { best = dd; by = mix(p[1], q[1], t); }
    }
    // a ridge across the gully hides the keep until the last bend
    y += 16 * sm(1 - Math.hypot((x - 16) / 20, (z - 86) / 12)) + 12 * sm(1 - Math.hypot((x + 22) / 18, (z - 128) / 14));
    y = mix(y, by, sm(1 - (best - 4) / 9));
    const lip = Math.hypot(x * 0.8, z - 32);
    if (z > 22) y = mix(y, 0, sm(1 - (lip - 11) / 8) * sm((z - 22) / 4));
    return y;
  },
};

const bridge = span({ ...SPAN, width: B.w + 0.4 }).colliders({ id: 'bridge' });
const edge = (s => [[s * 1.6, -26], [s * 1.6, 27], [s * 10, 29], [s * 12, 38], [s * 9, 47]]);
const colliders = [
  ...bridge, slab(0, 0, 27, 8, 6.4), slab(0, 0, -36, 16, 22, { t: 4 }),
  ...ghostPath(edge(1)), ...ghostPath(edge(-1)),
  ...ghostPath([[-1.5, -26], [-6, -28], [-6, -43], [6, -43], [6, -28], [1.5, -26]]),
  ...corridor([[9, 160], ...T2.slice(0, 6), [0, 46]], 8).slice(0, -1),
];

export default set('wilds-crater', {
  light: 'lava', amb: 'lava', bounds: [-90, -40, -150, 90, 120, 170], killY: -60, terrain, gen, layout: L, colliders,
  water: [{ kind: 'lava', y: LAVA, disc: [C[0], C[1], RIM + 6], flow: [0.4, 0.2] }],
  nature: { biome: 'volcanic', density: 0.8, center: [0, 36], clear: 14, clearings: [{ path: T2, width: 12 }, [0, 34, 14]],
    plants: [
      { kind: 'dead_tree', points: [[20, 144], [-4, 124], [4, 100], [-20, 80], [8, 56], [-16, 58]], scale: [1, 1.5], barkTint: '#605858' },
      { kind: 'spire', points: [[14, 84], [22, 90], [6, 80], [-20, 126], [-28, 132], [-10, 132]], scale: [1.4, 2.2] },
      { kind: 'spire', ring: [C[0], C[1], RIM + 4, RIM + 40], count: 40, scale: [2, 4], slope: 2, anywhere: true, where: (x, z) => z < 10 || Math.abs(x) > 40 },
      { kind: 'boulder', path: T2, every: 9, sides: 'both', offset: 9, scale: [0.8, 1.6], mat: 'basalt', moss: 0 },
    ] },
  marks: {
    start: at(10, 148, 14, 128), ...along('t', T2), lip: at3(0, 0, 30, PI), lipSide: at3(2.2, 0, 31, PI),
    b0: at3(0, 0, 25, PI), b1: [...deck(0.25), PI], b2: [...deck(0.5), PI], b3: [...deck(0.75), PI], b4: at3(0, 0, -28, PI),
    landing: at3(0, 0, -33, PI), gate: at3(0, 0, -40, PI), bones: at(-6, 36, -9, 36), secret1: [-16, 90], secret2: [4.5, 0, -38],
  },
  emitters: [{ fx: 'embers', pos: [0, -8, 0], size: [50, 30, 50] }, { fx: 'lava_smoke', pos: [30, -24, -10], scale: 3 }, { fx: 'lava_spatter', pos: [-18, -26, 5], scale: 2 }],
  env: { under: { color: '#ff5a18', intensity: 0.7, height: 30, y: LAVA }, sun: { intensity: 1.8 }, ambient: 1.15, key: 0.16, floor: LAVA, mist: { density: 0.008, height: 10 }, fog: { density: 0.0035 }, wind: [1, 0.4], shadow: { range: 20, far: 120 } },
  look: {
    glb: ['assets/wilds/crater.glb'],
    bridge: { ...SPAN, rail: 1.25, rope: 0.035, ropeColor: '#8a7a68', gaps: [[0.488, 0.512]], missing: 0.04, maxSway: 0.5, dip: 0.3, stand: ['span0', 'span1'] },
  },
});
