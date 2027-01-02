// The gingerbread honeymoon cottage. Exterior: the cottage front is at z=-4, door at x=0, path running south.
// The interior is a separate room far to the east, centred at (60,0,0), x 55..65, z -4..4.
import { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { fbm, smooth } from '../../../core/math.js';
import { box, rectOut } from '../lib/geo.js';

export const IN = [60, 0, 0];
export function terrain(x, z) {
  if (x > 45) return 0;
  const o = rectOut(x, z, -12, -14, 12, 30);
  return o > 0 ? smooth(o / 25) * (2 + 10 * fbm(x / 35, z / 35, 3, 12)) : 0;
}
export default { id: 'arr-cottage',
  assets: ['assets/arrival/arr-cottage.glb', 'assets/arrival/props.glb'], view: () => import('./arr-cottage.view.js'),
  lighting: 'sunset', ambience: 'meadow', floor: 0, terrain, surface: 'grass', bounds: [-20, -5, -20, 70, 30, 36],
  surfaceAt: (x, z) => (x > 45 ? 'wood' : Math.abs(x) < 1.8 && z > -4 ? 'dirt' : 'grass'),
  solids: [box(-5, 0, -12, 5, 6, -4, { surface: 'food' }), post(-4, 12, 0.2, 3, { cam: false }), post(8, -3, 1.8, 3.5, { tag: 'parked' }),
    box(-16, 0, -16, 16, 8, -15, { hidden: true }), box(-16, 0, -16, -15, 8, 34, { hidden: true }), box(15, 0, -16, 16, 8, 34, { hidden: true }),
    ...walls(55, -4, 65, 4, 3.6, { surface: 'food' }),
    block(63.6, -3.4, 1.6, 0.95, 0.8, { surface: 'wood', cam: false }), block(57, -2.6, 2.4, 0.6, 2.4, { surface: 'fabric', cam: false })],
  marks: { start: [0, 0, 14, N], path: [0, 0, 6, N], door: [0, 0, -3, N], porch: [0, 0, -2.6, S], far: [0, 0, 28, N], sign: [-3, 0, 12, W], knob: [1.6, 0, -3.2, N],
    in: [60, 0, 1.5, N], in_a: [59.2, 0, 0, E], in_b: [60.8, 0, 0, W], mirror: [63.6, 0, -2.4, N] },
  props: { door: { kind: 'door', pos: [0, 0, -3.95], size: [1.7, 2.6, 0.15] } },
  emitters: [{ fx: 'chimney', pos: [3, 7.5, -9] }, { fx: 'fireflies', pos: [0, 2, 6], size: [20, 4, 20] }],
  env: { sun: { dir: [-0.7, 0.3, 0.5] }, reverb: 'outdoor', outside: 'dusk' },
  variants: { dusk: {}, morning: { lighting: 'morning', env: { outside: 'morning', fog: { density: 0.003 } }, emitters: [{ fx: 'chimney', pos: [3, 7.5, -9] }, { fx: 'pollen', pos: [0, 2, 6], size: [20, 4, 20] }] } } };
