// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { box } from '../lib/geo.js';

// The boulevard of Far Far Away runs north along Z (road x -7..7, pavements x 7..12). City gate at z=120, palace approach at z=-120.
// Shops line both sides at |x|>12. A cross street runs east-west at z=20 (z 10..30).
// Everything walkable is flat at y=0. The carriageway |x|<7 is free of obstacles from z=200 to z=-140.
// South of the gate a country approach runs to z=200 between x -20..20.
// North of z=-60 the shops give way to walled estates.

// Kerbside palms and lamps: [x, z]. Kept clear of every mark.
export const PALMS = [];
for (let z = 108; z > -116; z -= 16) for (const s of [-1, 1]) {
  const zz = z + (s > 0 ? 0 : 6);
  if (Math.abs(zz - 20) < 13 || Math.abs(zz) < 4 || Math.abs(zz + 30) < 5 || Math.abs(zz - 50) < 4) continue;
  PALMS.push([s * 8, zz]);
}
export const GATE_Z = 124;

export default { id: 'city',
  assets: ['assets/arrival/city.glb', 'assets/arrival/kingdom.glb'], view: () => import('./city.view.js'),
  lighting: 'city', ambience: 'city', floor: 0, surface: 'stone', bounds: [-60, -5, -140, 60, 80, 200],
  surfaceAt: (x, z) => (z > 128 && Math.abs(x) > 7 ? 'grass' : 'stone'),
  solids: [block(-22, -55, 20, 14, 130), block(22, -55, 20, 14, 130), block(-22, 75, 20, 14, 90), block(22, 75, 20, 14, 90),
    // close the cross street beyond the original blocks
    box(32, 0, -120, 62, 14, 10), box(-62, 0, -120, -32, 14, 10), box(32, 0, 30, 62, 14, 120), box(-62, 0, 30, -32, 14, 120),
    box(58, 0, 10, 62, 14, 30), box(-62, 0, 10, -58, 14, 30),
    // gatehouse
    box(8, 0, 120, 62, 12, 128, { tag: 'gate' }), box(-62, 0, 120, -8, 12, 128, { tag: 'gate' }), box(-8, 9, 121, 8, 14, 127, { tag: 'gate' }),
    box(22, 0, 128, 24, 8, 200, { hidden: true }), box(-24, 0, 128, -22, 8, 200, { hidden: true }),
    box(-40, 0, -142, 40, 10, -139, { hidden: true }), box(40, 0, -142, 42, 10, -120, { hidden: true }), box(-42, 0, -142, -40, 10, -120, { hidden: true }),
    ...PALMS.map(([x, z]) => post(x, z, 0.3, 10, { surface: 'wood', tag: 'palm', cam: false }))],
  marks: { start: [0, 0, 115, N], gate: [0, 0, 120, N], mid: [0, 0, 40, N], crossing: [0, 0, 20, N], side_e: [40, 0, 20, W], side_w: [-40, 0, 20, E], upper: [0, 0, -50, N], end: [0, 0, -115, N],
    walk_e: [9.5, 0, 0, W], walk_w: [-9.5, 0, 0, E], cafe: [10, 0, -30, W], shop: [-10, 0, 50, E], a: [-4, 0, -10, S], b: [4, 0, -10, S],
    approach: [0, 0, 185, N], welcome: [0, 0, 150, N], lower: [0, 0, 85, N], estates: [0, 0, -85, N], halt: [0, 0, 33, N], traffic: [6, 0, 27, W] },
  env: { sun: { dir: [0.5, 0.62, 0.55] }, wind: [0.5, 0, -0.2], reverb: 'street', shadowRange: 60, age: 0.5 },
  variants: { day: {}, evening: { lighting: 'sunset' }, night: { lighting: 'city_night', ambience: 'city_night', env: { fog: { density: 0.0018, max: 0.8 }, sky: { moonDir: [-0.35, 0.4, -0.85], moonSize: 6 } } } } };
