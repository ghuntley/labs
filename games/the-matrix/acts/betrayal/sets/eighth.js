// Hotel Lafayette, eighth floor. A corridor runs north along x = 0 with rooms either side.
// Room A (south-west) is the refuge; the bathroom with the wet wall is at the north-west end.
import { plan, N, S, E, W, face } from './plan.js';

const P = plan();
const H = 3.6;
const grand = { wall: 'panel_old', floor: 'carpet_dirty', ceil: 'plaster_dirty', style: 'grand' };
// Corridor.
P.room('corr', -1.4, -16, 1.4, 12, H, { ...grand, gaps: [
  { side: 'w', at: 8, w: 1.6, h: 2.6, kind: 'door', open: 1 }, { side: 'e', at: 4, w: 1.6, h: 2.6, kind: 'door', open: 1 },
  { side: 'w', at: -2, w: 1.6, h: 2.6, kind: 'door', open: 1 }, { side: 'e', at: -8, w: 1.6, h: 2.6, kind: 'door', open: 1 },
  { side: 'w', at: -12, w: 1.8, h: 2.6, kind: 'door', open: 1 }, { side: 'n', at: 0, w: 1.6, h: 2.6, kind: 'open' }] });
P.room('corr_end', -1.4, -22, 1.4, -16.2, H, { ...grand, skip: 's' });
// Rooms.
P.room('roomA', -9.6, 4, -1.6, 12, H, { ...grand, skip: 'e', gaps: [{ side: 'w', at: 8, w: 2.4, h: 3.0, sill: 0.6, kind: 'window', bricked: 1 }, { side: 'n', at: -6, w: 1.4, h: 2.5, kind: 'door' }] });
P.room('roomB', -9.6, -7, -1.6, 3.8, H, { ...grand, skip: 'es', gaps: [{ side: 'w', at: -2, w: 2.4, h: 3.0, sill: 0.6, kind: 'window', bricked: 1, drape: 1 }, { side: 'n', at: -7.5, w: 1.4, h: 2.5, kind: 'door' }] });
P.room('roomC', -9.6, -16, -1.6, -7.2, H, { ...grand, skip: 'es', gaps: [{ side: 'w', at: -12, w: 1.6, h: 2.6, kind: 'door', open: 1 }] });
P.room('bath', -14, -14.5, -9.8, -9.5, 3.2, { wall: 'tile_dirty', floor: 'checker_dim', ceil: 'plaster_dirty', skip: 'e', style: 'bath' });
P.room('roomD', 1.6, 0, 9, 9, H, { ...grand, skip: 'w', gaps: [{ side: 'n', at: 6, w: 1.4, h: 2.5, kind: 'door' }, { side: 'e', at: 4.5, w: 2.4, h: 3.0, sill: 0.6, kind: 'window', bricked: 1, drape: 1 }] });
P.room('roomE', 1.6, -12, 9, -0.2, H, { ...grand, skip: 'ws', gaps: [{ side: 'e', at: -6, w: 2.4, h: 3.0, sill: 0.6, kind: 'window', bricked: 1, drape: 1 }] });
// Fill the corridor's outer stretches.
P.slab('panel_old', 1.6, 0, -16.2, 1.8, H, -12.2, { solid: false });

const cover = (k, x, z, s, r = 0, o = {}) => P.item(k, x, z, s, r, { tag: 'cover', cam: false, ...o });
// A
cover('sheeted', -4, 10.8, [2.0, 1.0, 1.0], N);
cover('sheeted', -4.3, 6.3, [1.1, 1.1, 1.1], 0.6);
P.item('toppled', -3.2, 5.2, [1.2, 0.6, 1.0], 0.8, { solid: false });
P.item('rubble', -9.0, 11.4, [1.0, 0.3, 1.0], 0.2, { solid: false });
// B: tall cover to hide behind
cover('wardrobe', -5.2, 1.2, [1.8, 2.3, 0.8], 0.15);
cover('sheeted', -7.6, -3.6, [2.2, 1.9, 1.2], 1.3);
cover('crates', -3.6, -5.2, [1.6, 1.8, 1.2], 0.2);
cover('bed', -8.3, 1.6, [1.8, 0.7, 2.2], E);
P.item('toppled', -5.5, -2.5, [1.0, 0.5, 0.8], 2, { solid: false });
// C
cover('pallet', -3.4, -14.6, [1.4, 1.3, 0.5], N + 0.2);
cover('sheeted', -6, -9.0, [2.0, 1.0, 1.0], 0.1);
cover('worktable', -8.6, -14.8, [1.8, 0.9, 0.8], 0.1);
P.item('rubble', -5, -15, [1.2, 0.3, 1.0], 1, { solid: false });
// D, E
cover('wardrobe', 5.0, 6.5, [1.8, 2.3, 0.8], -0.3);
cover('sheeted', 7.2, 2.5, [2.0, 1.9, 1.2], 1.2);
cover('crates', 4.2, -3.5, [1.8, 1.9, 1.2], 0.4);
cover('sheeted', 6.8, -9.5, [2.2, 1.2, 1.2], 0.3);
cover('piano', 3.2, -10.8, [1.6, 1.3, 0.7], 0.1);
P.item('toppled', 6.5, -5.5, [1.2, 0.6, 1.0], 1, { solid: false });
// Corridor cover
cover('crates', 0.85, 9.5, [0.9, 1.6, 1.2], 0.05);
cover('crates', -0.85, -6.5, [0.9, 1.6, 1.2], -0.05);
// Wall clutter.
P.item('sheeted', -8.4, 4.7, [1.6, 1.3, 0.9], S, { cam: false });
P.item('pallet', -3.6, 4.4, [1.4, 1.5, 0.4], 0, { cam: false });
P.item('scaffold', -2.3, 5.6, [1.4, 2.6, 0.6], E, { cam: false });
P.item('sheeted', -9.0, 6.4, [0.9, 1.6, 0.8], E, { cam: false });
P.item('crates', -3.0, 3.2, [0.9, 0.9, 0.9], 0, { cam: false });
P.item('pallet', -4.5, -6.6, [1.4, 1.6, 0.4], 0, { cam: false });
P.item('sheeted', -9.0, 3.2, [0.9, 1.1, 0.8], 0, { cam: false });
P.item('toppled', -4.2, -3.6, [1, 0.5, 1], 1, { solid: false });
P.item('scaffold', -5.5, -15.5, [1.6, 2.8, 0.6], 0, { cam: false });
P.item('sheeted', -4.2, -7.9, [1.5, 1.4, 0.9], N, { cam: false });
P.item('crates', -2.4, -15.3, [0.9, 1.6, 0.9], 0, { cam: false });
P.item('toppled', -6.5, -10.6, [1, 0.5, 1], 2, { solid: false });
P.item('sheeted', 8.2, 8, [1.2, 1.8, 1.2], 0, { cam: false });
P.item('crates', 2.5, 1, [1, 1, 1], 0, { cam: false });
P.item('pallet', 8.5, -10.8, [1.4, 1.6, 0.4], W, { cam: false });
P.item('bed', 7.6, -4, [1.6, 0.7, 2.1], W, { cam: false });
// Bath
P.item('pedsink', -13.7, -10.4, [0.65, 0.95, 0.5], E, { mat: 'tile' });
P.item('tub', -12, -14.05, [1.8, 0.6, 0.8], S, { mat: 'tile' });
P.item('rubble', -13.5, -12, [0.6, 0.15, 1.0], 0, { solid: false });
for (const z of [10, 1, -5, -14]) { P.item('sconce', -1.36, z, [0.2, 0.35, 0.15], E, { y: 2.1, dim: 1 }); }
P.item('litter', 0, -2, [2.4, 0.02, 26], 0, { n: 30 });
P.item('litter', -5.6, -2, [7, 0.02, 26], 0, { n: 40 });

// One pool of light per room, kept inside it, so the floor falls away into the dark between them.
// Unshadowed lamps reach through walls, where their highlights would sparkle along the mouldings next door.
const L8 = { radius: 0.4, volumetric: 0.2, fxShare: 0, specular: 0.2 };
P.light([-5.4, 3.0, 9.6], '#e0d4b0', 18, 9, { ...L8, target: [-9.2, 1.2, 8], angle: 0.75, penumbra: 0.8 });   // rakes across the bricked-up window
P.light([-4.2, 2.6, 7.2], '#d8d8b8', 6, 7, { ...L8, volumetric: 0 });
P.light([-5.0, 3.1, 9.6], '#e0d0b0', 14, 7, { ...L8, target: [-7.8, 1.4, 12], angle: 0.7, penumbra: 0.8, volumetric: 0, chars: 0.3 });   // rakes the panelling behind the gathered crew
P.light([-5.6, 2.9, -1.5], '#c0ccb0', 12, 8, L8);
P.light([-5.6, 2.9, -11.5], '#d0ccb0', 11, 8, L8);
P.light([-12.4, 2.8, -11.2], '#d8e0c8', 6, 6, L8);
P.light([5.3, 2.9, 4.5], '#c0ccb0', 8, 7, L8);
P.light([5.3, 2.9, -6], '#c0ccb0', 8, 7, L8);
for (const z of [6, -4, -14]) P.light([0, 3.1, z], '#c8ccb0', 7, 7.5, { ...L8, specular: 0, ...(z === -4 ? { flicker: 'fluorescent' } : {}) });
P.light([-7, 3.4, 6], '#e8e0c0', 12, 6, { target: [-7.2, 0, 6.4], angle: 0.4, penumbra: 0.9, volumetric: 0, fxShare: 0 });
P.light([-7.5, 3.4, -14], '#e8e0c0', 18, 6, { target: [-7.2, 0, -13.2], angle: 0.4, penumbra: 0.9, volumetric: 0, fxShare: 0 });

// Tall cover lets the follow camera through but must not swallow a scripted one.
const TALL = P.L.items.filter(i => i.s[1] > 1.2 && i.p[1] === 0 && i.k !== 'scaffold').map(i => ({ x: i.p[0], z: i.p[2], h: i.s[1], w: i.s[0] / 2 + 0.12, d: i.s[2] / 2 + 0.12, c: Math.cos(i.r), s: Math.sin(i.r) }));

export default P.done({
  camBlock: ([x, y, z]) => TALL.some(b => { const dx = x - b.x, dz = z - b.z; return y < b.h + 0.1 && Math.abs(dx * b.c - dz * b.s) < b.w && Math.abs(dx * b.s + dz * b.c) < b.d; }),
  id: 'btr-eighth', look: 'matrix-noir', ambience: 'hotel', floorMat: 'carpet',
  bounds: [-16, -2, -24, 11, 6, 14],
  env: { finish: { weather: 1.4, wear: 1.3 }, interior: true, reverb: 'hall', fog: { color: '#1c221c', density: 0.004 }, vol: { density: 0.006, lights: 0.5 }, grade: { teal: 0.9, contrast: 1.22 }, key: 0.06, ev: [-1, 2], ambient: { sky: '#8a9a80', ground: '#3a3428', intensity: 0.28, fill: 0.15 }, gi: 0.7, fill: { key: 0.15, rim: 0.5 }, charLimit: 1.2, fxShare: 0, vignette: 0.55 },
  anchors: {
    start: [-2.6, 0, 8.4, W],
    a_in: [-2.6, 0, 7.6, W], a_win: [-8.6, 0, 8, W],
    a1: [-6.8, 0, 7.0, face(-6.8, 7, -8.6, 8)], a2: [-6.6, 0, 8.6, face(-6.6, 8.6, -8.6, 8)], a3: [-5.6, 0, 7.8, W], a4: [-5.4, 0, 9.3, -1.9], a5: [-5.8, 0, 6.2, -1.2],
    a_out: [-6, 0, 4.8, N],
    b1: [-6.4, 0, 1.4, N], b2: [-8.6, 0, -5.6, N], b3: [-7.5, 0, -6.2, N],
    c1: [-7.5, 0, -8.2, N], c2: [-8.8, 0, -12, W],
    bath_in: [-10.8, 0, -12, W], wall_at: [-12.9, 0, -12, W],
    w1: [-11.6, 0, -11.0, W], w2: [-11.4, 0, -12.9, W], w3: [-10.6, 0, -11.2, W], w4: [-10.5, 0, -12.8, W], w5: [-12.4, 0, -10.9, W],
    corr_n: [0, 0, -20, S], corr_s: [0, 0, 11, N], corr_m: [0, 0, -2, N], corr_c: [0, 0, -12, W],
    p1a: [0.3, 0, -14, S], p1b: [0.3, 0, 2, N],
    p2a: [-3.0, 0, -1.0, W], p2b: [-6.5, 0, -1.2, E],
    p3a: [3, 0, -8, E], p3b: [7.5, 0, -7, W],
    coats_at: [-7.2, 0, -13.2, 0.5],
    agent1: [-5.5, 0, -12.2, -1.9], agent2: [-4.6, 0, -11.2, -1.9],
  },
  props: {
    drape: { kind: 'drape', pos: [-9.45, 0, 8], yaw: E, size: [3.0, 3.3, 0.15], state: 0 },
    hole: { kind: 'wallhole', pos: [-13.98, 0, -12], yaw: E, size: [1.1, 1.3, 0.1], state: 0 },
    coats: { kind: 'coats', pos: [-7.2, 0, -13.2], yaw: 0.5, size: [1.4, 0.3, 1.0], visible: false },
  },
  emitters: [{ fx: 'dust_motes', pos: [-5, 1.8, -2], size: [8, 3, 24], intensity: 0.35 }],
});
