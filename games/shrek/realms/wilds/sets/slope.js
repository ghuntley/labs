import { along, at, clamp, corridor, fbm, mix, set, solid } from '../../swamp/kit/build.js';
import gen from '../gen/slope.js';

// The ash slope below the volcano. A scree chute drops from the north into a basin that opens south onto the plains.
const chute = [[0, 30, -80], [4, 22, -62], [-3, 13, -44], [2, 6, -28], [0, 0, -12]];
const road = [[0, 0, 0], [3, 0, 16], [-2, -1, 34], [-6, -2.5, 52], [0, -4, 70], [4, -5, 88]];
const T2 = road.map(([x, , z]) => [x, z]), C2 = chute.map(([x, , z]) => [x, z]);
const sm = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const line = (pts, z) => { for (let i = 1; i < pts.length; i++) if (z <= pts[i][2]) { const a = pts[i - 1], b = pts[i], t = clamp((z - a[2]) / (b[2] - a[2])); return [mix(a[0], b[0], t), mix(a[1], b[1], t)]; } return pts.at(-1); };
const all = [...chute, ...road];
const terrain = {
  size: [320, 320], center: [0, 0], surface: 'dirt',
  shapes: [{ path: all, width: 5, edge: 3, surface: 'dirt' }],
  fn: (x, z) => {
    const [cx, cy] = line(all, z), d = Math.abs(x - cx), n = fbm(x / 25, z / 25, 4, 4);
    const half = z < -12 ? 7 : mix(7, 16, sm((z + 12) / 12)) + Math.max(0, z - 10) * 0.8;
    const wall = Math.max(0, d - half) * (z < 10 ? 1.3 : mix(1.3, 0.1, sm((z - 10) / 40)));
    let y = cy + Math.min(wall, z < -12 ? 16 : 22) * (0.8 + n * 0.6) + n * 3 * sm((d - 4) / 10);
    if (z < -80) y += (-80 - z) * 0.3;
    if (z > 88) y -= (z - 88) * 0.08;
    return y;
  },
};
const spires = solid('spire', [[-17, -4, 1.6], [18, 2, 1.3], [-15, -14, 1.8], [16, -12, 1.5], [-20, 14, 1.1], [21, 18, 1.0]], 2, { mat: 'cliff', rockTint: '#8a8480' });
const rocks = solid('boulder', [[9, -6, 1.2], [-10, 6, 1.0], [11, 30, 1.3], [-14, 44, 1.2]], 1.4, { mat: 'cliff', rockTint: '#a09890', moss: 0 });
export default set('wilds-slope', {
  light: 'meadow_day', amb: 'wind', bounds: [-60, -20, -100, 60, 80, 110], terrain, gen, layout: { chute, road },
  nature: { biome: 'waste', center: [0, 0], clear: 18, backdrop: { kind: 'dunes', height: 30 }, ground: { palette: 'ash', base: { mat: 'sand', tint: '#d8d0c8' }, alt: { mat: 'gravel', tint: [1.5, 1.45, 1.4] }, path: { mat: 'path', tint: [1.3, 1.25, 1.2] } }, fx: false,
    clearings: [[0, 0, 16], { path: C2, width: 14 }, { path: T2, width: 18 }], plants: [spires.plant, rocks.plant,
      { kind: 'spire', path: C2, every: 7, sides: 'both', offset: 13, scatter: 4, scale: [1.5, 2.6], mat: 'cliff', rockTint: '#8a8480', anywhere: true }] },
  colliders: [...corridor([[0, -84], ...C2, [0, -6], ...T2.slice(1), [5, 98]], 13), ...spires.colliders, ...rocks.colliders],
  marks: {
    start: at(0, 0, 0, 10), top: at(0, -78, 4, -62), land: at(0, -6, 0, 10), ...along('r', T2),
    fiona: at(-1.5, 1, 1.5, 0), shrek: at(1.5, 0, -1.5, 1), donkey: at(3, 2.5, -1, 0.5), sulk: at(-7, 8, -12, 14), secret: [10, -9],
  },
  env: { sun: { elevation: 42, azimuth: 60 }, wind: [1.2, 0.5], sat: 0.95 },
  look: { glb: ['assets/wilds/slope.glb'] },
});
