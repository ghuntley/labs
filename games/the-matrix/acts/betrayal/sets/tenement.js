// The Oracle's tenement: street lobby (y = 0) and the long upper corridor (y = 12).
// Each floor has its own elevator car at the origin, doors facing +Z.
import { plan, N, S, E, W } from './plan.js';

const P = plan();
export const UP = 12;
const car = (id, y) => P.room(id, -1.1, -1.8, 1.1, 1.0, 2.6, { y, wall: 'slats', floor: 'lino_dark', ceil: 'liftceil', style: 'lift', gaps: [{ side: 's', at: 0, w: 1.1, h: 2.15, kind: 'lift' }] });

// ---- ground floor
car('lift0', 0);
P.room('lobby', -3.2, 1.2, 3.2, 5.6, 3.0, { wall: 'paint_green', floor: 'concrete_worn', ceil: 'plaster_dirty', style: 'lobby', walls: { s: 'mosaic' },
  gaps: [{ side: 'n', at: 0, w: 1.1, h: 2.15, kind: 'lift' }, { side: 'w', at: 3.4, w: 2.4, h: 2.6, kind: 'open' }, { side: 'e', at: 3.6, w: 1.0, h: 2.1, kind: 'closed' }] });
P.room('vestibule', -11, 2.2, -3.4, 4.6, 2.8, { wall: 'paint_green', floor: 'concrete_worn', ceil: 'plaster_dirty', style: 'lobby', skip: 'e',
  gaps: [{ side: 'w', at: 3.4, w: 2.0, h: 2.4, kind: 'window', glassdoor: 1 }] });
P.item('shellseats', 0.3, 5.15, [2.3, 0.8, 0.6], N, { mat: 'metal' });
P.item('cartbin', 1.95, 5.1, [0.55, 0.95, 0.55], N + 0.3);
P.item('bags', -1.4, 5.2, [0.8, 0.45, 0.5], 0.5, { solid: false, paper: 1 });
P.item('mailboxes', -7, 2.25, [2.4, 1.1, 0.1], S, { y: 0.9 });
P.item('radiator', 3.05, 2.2, [1.0, 0.7, 0.22], W, { mat: 'metal' });
P.item('litter', -5, 3.4, [10, 0.02, 2], 0, { n: 14 });
P.item('outside', -12, 3.4, [14, 8, 1], E, { solid: false });
P.light([0, 2.7, 3.4], '#e4f0dc', 9, 9, { shadow: 'down' });
P.light([-7, 2.5, 3.4], '#e4f0dc', 6, 8);
P.light([-10.6, 2.0, 3.4], '#f4f8ee', 30, 16, { target: [-2, 0.5, 3.4], angle: 0.6, volumetric: 0.3 });
P.light([0, 2.3, -0.3], '#f0ecd8', 4, 4);

// ---- upper floor
P.base = UP;
car('lift1', UP);
P.room('hall', -1.1, 1.2, 1.1, 27, 2.7, { y: UP, wall: 'cinder', floor: 'concrete_gloss', ceil: 'concrete', style: 'hall',
  gaps: [{ side: 'n', at: 0, w: 1.1, h: 2.15, kind: 'lift' }, { side: 's', at: 0, w: 2.2, h: 2.7, kind: 'open' },
    ...[5, 10, 15, 20].flatMap((z, i) => [{ side: 'e', at: z, w: 0.95, h: 2.1, kind: 'closed', num: 1201 + i * 2 }, { side: 'w', at: z + 2.2, w: 0.95, h: 2.1, kind: 'closed', num: 1202 + i * 2 }])] });
P.room('alcove', -3.0, 27.2, 3.0, 30, 2.7, { y: UP, wall: 'cinder_tag', floor: 'concrete_gloss', ceil: 'concrete', style: 'hall',
  gaps: [{ side: 'n', at: 0, w: 2.2, h: 2.7, kind: 'open' }, { side: 's', at: -0.5, w: 1.0, h: 2.15, kind: 'door', green: 1 }] });
P.room('beyond', -1.6, 30.2, 0.6, 33, 2.6, { y: UP, wall: 'cream', floor: 'wood_floor', ceil: 'cream', skip: 'n', style: 'entry' });
P.clip(-1.1, UP, 30.6, 0.1, UP + 2.5, 30.7);
P.item('extinguisher', 1.02, 12.5, [0.3, 0.6, 0.15], W, { y: UP + 0.9 });
for (let z = 4; z < 27; z += 4.5) P.light([0, UP + 2.4, z], '#eef2dc', 4.5, 7, z === 13 ? { flicker: 'fluorescent' } : {});
P.light([-0.3, UP + 2.45, 28.6], '#f2f0d8', 6, 7, { shadow: 'down' });
P.light([-0.5, UP + 2.2, 31.5], '#ffd9a8', 5, 6);
P.light([0, UP + 2.3, -0.3], '#f0ecd8', 3, 4);

export default P.done({
  id: 'btr-tenement', look: 'matrix-interior', ambience: 'hum', floorMat: 'concrete',
  bounds: [-14, -2, -4, 6, 18, 36],
  env: { finish: { weather: 1.2, wear: 1.2 }, interior: true, reverb: 'hall', giBox: [-12, -0.5, -2.5, 4, 15.5, 34], key: 0.08, ev: [-1, 2], fill: { key: 0.12, rim: 0.35 }, charLimit: 1.2, gi: 0.75, fxShare: 0.3, vignette: 0.45, grade: { sat: 0.8, contrast: 1.18 }, reflectors: [{ pos: [0, UP, 15], size: [4, 30], strength: 0.7 }, { pos: [-3, 0, 3.4], size: [14, 5], strength: 0.35 }], probes: [{ pos: [0, 1.6, 3.4], box: [-3.2, 0, 1.2, 3.2, 3, 5.6] }, { pos: [0, UP + 1.6, 14], box: [-1.1, UP, 1.2, 1.1, UP + 2.7, 27] }, { pos: [0, UP + 1.5, -0.4], box: [-1.1, UP, -1.8, 1.1, UP + 2.6, 1] }] },
  anchors: {
    start: [-10, 0, 3.2, E], start2: [-9, 0, 3.8, E],
    lobby: [-1.6, 0, 3.2, 2.6], lobby2: [-2.2, 0, 2.4, E],
    blind: [0.3, 0, 5.12, N], blind_at: [0.2, 0, 3.9, S],
    lift_out: [0, 0, 2.0, N], lift_out2: [0.7, 0, 2.3, N],
    lift_a: [-0.45, 0, -0.5, S], lift_b: [0.45, 0, -0.45, S],
    up_a: [-0.45, UP, -0.5, S], up_b: [0.45, UP, -0.45, S],
    up_out: [-0.3, UP, 3.0, S], up_out2: [0.3, UP, 2.0, S],
    hall_mid: [0, UP, 14, S], hall_end: [0, UP, 26, S],
    tag_at: [0.3, UP, 17.5, E],
    door_m: [0.45, UP, 29.0, -1.9], door_n: [-0.75, UP, 28.9, S], door_at: [-0.5, UP, 29.2, S],
    inside: [-0.5, UP, 30.9, N],
  },
  props: {
    lift0: { kind: 'liftdoors', pos: [0, 0, 1.1], size: [1.1, 2.15, 0.05], state: 0 },
    lift1: { kind: 'liftdoors', pos: [0, UP, 1.1], size: [1.1, 2.15, 0.05], state: 0 },
    greendoor: { kind: 'door', pos: [-1.0, UP, 30.1], yaw: 0, size: [1.0, 2.15, 0.05], state: 0, swing: -1.5, style: 'green' },
    cane: { kind: 'cane', pos: [0.3, 0, 4.72], yaw: 0, size: [0.03, 0.9, 0.03] },
    knob: { kind: 'marker', pos: [-0.1, UP + 1.0, 30.02], hidden3d: true },
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 1.5, 3.4], size: [5, 2.5, 4] }],
});
