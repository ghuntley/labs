// Inside the Lafayette's main wet wall. The shaft (x -0.7..0.7, z -2..2) drops from y = 26
// into the basement (floor y = 0). Its +X face is lath and plaster backing onto bathroom 608 at y = 14.
// The -Z end of the shaft can be hidden for the cutaway cross-section shot.
import { plan, N, S, E, W, face } from './plan.js';

const P = plan();
export const SHAFT = { x0: -0.7, x1: 0.7, z0: -2, z1: 2, top: 27, bottom: 4.5, wallX: 0.7 };
export const BATH_Y = 14;
// Cross pipes to dodge on the way down.
export const BARS = [{ y: 11.2, z: 1 }, { y: 8.6, z: -1 }, { y: 6.2, z: 1 }];

// Shaft shell.
P.slab('shaftbrick', -1.0, 4.5, -2.3, -0.7, 27, 2.3, { mat: 'brick' });
P.slab('shaftend', -1.0, 4.5, 2.0, 1.0, 27, 2.3, { mat: 'wood' });
P.slab('shaftcap', -1.0, 27, -2.3, 1.0, 27.3, 2.3);
P.slab('lath', 0.7, 4.5, -2.3, 0.85, BATH_Y, 2.3, { mat: 'plaster' });
P.slab('lath', 0.7, BATH_Y + 3.6, -2.3, 0.85, 27, 2.3, { mat: 'plaster' });
// The plaster facing the bathroom is a prop; keep a collider for the fight.
P.col({ min: [0.7, BATH_Y, -2], max: [0.85, BATH_Y + 3.6, 2], mat: 'plaster', id: 'plaster', cam: false });
P.item('pipes', -0.5, 0, [4, 22.5, 0.4], E, { y: 4.5, solid: false });
for (const b of BARS) P.item('crosspipe', 0, b.z, [1.4, 0.2, 1.6], 0, { y: b.y, solid: false });

// Bathroom 608, widened for the duel.
P.base = BATH_Y;
P.room('bath', 0.85, -3.8, 8.4, 3.8, 3.6, { y: BATH_Y, wall: 'cavity_tile', floor: 'cavity_floor', ceil: 'hotel_wall', style: 'bath608', trim: 'cwood',
  gaps: [{ side: 'w', at: 0, w: 4.0, h: 3.6, kind: 'open', raw: 1 }, { side: 'e', at: 0, w: 1.6, h: 2.7, kind: 'door', open: 1 }, { side: 'n', at: 4.6, w: 1.6, h: 3.1, sill: 1.4, kind: 'window', frosted: 1 }] });
P.room('bathhall', 8.6, -1.6, 14, 1.6, 3.4, { y: BATH_Y, wall: 'panel_old', floor: 'carpet_dirty', ceil: 'plaster_dirty', skip: 'w', style: 'grand' });
P.clip(9.6, BATH_Y, -1.6, 9.7, BATH_Y + 3, 1.6, { id: 'bathgate' });
P.slab('brickpier', 3.0, BATH_Y, 3.2, 4.0, BATH_Y + 3.6, 3.8, { mat: 'brick' });
P.slab('brickpier', 6.0, BATH_Y, 3.2, 7.0, BATH_Y + 3.6, 3.8, { mat: 'brick' });
P.slab('brickpier', 2.0, BATH_Y, -3.8, 3.0, BATH_Y + 3.6, -3.2, { mat: 'brick' });
P.item('tub', 7.4, -3.3, [1.8, 0.6, 0.8], S, { mat: 'tile' });
P.item('stall', 7.7, 3.1, [1.2, 2.0, 1.3], N, { mat: 'wood' });
P.item('rubble', 1.5, 2.9, [1.0, 0.25, 0.9], 0.4, { solid: false });
P.item('debrisfield', 4.5, 0, [7, 0.05, 7], 0, { solid: false, n: 60 });
// Lights are grouped by `zone`; only the part of the set the camera is in stays lit (view/set.js).
const ZB = { zone: 'bath', fxShare: 0.2 }, ZS = { zone: 'shaft', fxShare: 0, only: 'world' }, ZD = { zone: 'base', fxShare: 0.2 };
P.light([4.8, BATH_Y + 2.9, -3.4], '#f4f2dc', 40, 11, { ...ZB, target: [4.2, BATH_Y + 0.4, 1.5], angle: 0.75, penumbra: 0.5, shadow: true, volumetric: 0.15, fxShare: 0 });
P.light([5, BATH_Y + 3.0, 0.6], '#e8e0c4', 7, 8, { ...ZB, volumetric: 0 });
P.light([2.2, BATH_Y + 2.5, 3.3], '#ffd8a0', 3, 4.5, { ...ZB, volumetric: 0, chars: 0.5 });   // the caged lamp over the closet
P.light([12, BATH_Y + 3, 0], '#a8b8a8', 6, 7, { ...ZB, volumetric: 0 });
for (const [y, z, c] of [[16, -1.2, '#d8c8a0'], [19.5, 1.0, '#c8d8c0'], [23, -0.8, '#c8d8c0'], [12, 0.8, '#c8d8c0'], [8, -0.6, '#c8d8c0']]) P.light([0.3, y, z], c, 3, 5, { ...ZS, volumetric: 0, radius: 0.4, specular: 0.6 });

// Basement.
P.base = 0;
P.room('basement', -9, -8, 11, 8, 4.5, { wall: 'brick_dark', floor: 'concrete_wet', ceil: 'vault', style: 'basement',
  gaps: [{ side: 'e', at: -4, w: 2.2, h: 2.8, kind: 'arch' }, { side: 'e', at: 4.5, w: 2.2, h: 2.8, kind: 'arch' }], x: { hole: [-0.7, -2, 0.7, 2] } });
P.room('tunnel1', 11.2, -5.1, 16, -2.9, 2.8, { wall: 'brick_dark', floor: 'concrete_wet', ceil: 'brick_dark', skip: 'w' });
P.room('tunnel2', 11.2, 3.4, 16, 5.6, 2.8, { wall: 'brick_dark', floor: 'concrete_wet', ceil: 'brick_dark', skip: 'w' });
for (const [x, z] of [[4, -3], [4, 3], [-4, -4.5], [-4, 4.5], [8, 0]]) P.slab('brickpier', x - 0.5, 0, z - 0.5, x + 0.5, 4.5, z + 0.5, { mat: 'brick', tag: 'cover' });
P.item('boiler', -6.8, 0, [3.0, 3.4, 3.0], E, { mat: 'metal', tag: 'cover' });
P.item('boiler', 1.5, -6.4, [2.6, 3.2, 2.6], S, { mat: 'metal', tag: 'cover' });
P.item('boiler', 6.5, 6.5, [2.4, 3.0, 2.4], N, { mat: 'metal', tag: 'cover' });
P.item('crates', 3.0, 0.6, [1.4, 1.1, 1.0], 0.3, { tag: 'cover' });
P.item('crates', 6.2, -1.6, [1.4, 1.1, 1.0], -0.2, { tag: 'cover' });
P.item('drum', 1.6, 3.6, [0.6, 0.9, 0.6], 0, { mat: 'metal' });
P.item('drum', 2.3, 3.9, [0.6, 0.9, 0.6], 1, { mat: 'metal' });
P.item('puddles', 1, 0, [18, 0.01, 14], 0, { n: 10 });
P.light([0, 3.8, 0], '#b8d0c8', 40, 12, { ...ZD, volumetric: 0 });
P.light([6, 3.6, 0], '#e0c8a0', 45, 12, { ...ZD, volumetric: 0.2 });
P.light([-5, 3.6, 5], '#b0d0c8', 36, 11, { ...ZD, volumetric: 0.2 });
P.light([-3, 3.6, -5], '#b0d0c8', 32, 11, { ...ZD, volumetric: 0.2 });
P.light([15, 2.3, -4], '#d8ecf0', 22, 14, { ...ZD, target: [6, 0.5, -3], angle: 0.5, volumetric: 0.3 });
P.light([15, 2.3, 4.5], '#d8ecf0', 22, 14, { ...ZD, target: [6, 0.5, 3.5], angle: 0.5, volumetric: 0.3 });

const B = BATH_Y;
export default P.done({
  id: 'btr-walls', look: 'matrix-interior', ambience: 'sewer', floor: 0, floorMat: 'concrete',
  bounds: [-12, -2, -10, 18, 30, 10],
  env: { finish: { weather: 0.8, wear: 1.2, damp: 0.5 }, interior: true, reverb: 'tunnel', wet: 0.4, fog: { color: '#262a22', density: 0.004 }, vol: { density: 0.005, lights: 0.6 }, key: 0.07, ev: [-1, 2], ambient: { intensity: 0.3, fill: 0.15 }, gi: 0.7, fill: { key: 0.12, rim: 0.4 }, charLimit: 1.4, vignette: 0.5, grade: { contrast: 1.2, teal: 0.8 }, reflectors: [{ pos: [4.6, B, 0], size: [8, 8], strength: 0.5 }, { pos: [1, 0, 0], size: [20, 16], strength: 0.8 }], giBox: [-9.5, -0.5, -8.5, 16.5, 27.5, 8.5], probes: [{ pos: [4.5, B + 1.6, 0], box: [0.85, B, -3.8, 8.4, B + 3.6, 3.8] }, { pos: [1, 1.8, 0], box: [-9, 0, -8, 11, 4.5, 8] }, { pos: [0.1, 20, 0], box: [-0.7, 4.5, -2, 0.7, 27, 2] }] },
  // Keep scripted cameras on the same side of the plaster as their subject, and out of the pipe bank.
  camBlock: ([x, y, z]) => y > 4.6 && x < 0.95 && (x > 0.62 || x < -0.3 || Math.abs(z) > 1.9),
  anchors: {
    start: [0, 22, 0, W],
    sh_mid: [0.1, B + 0.1, 0, E],
    sh_a: [-0.05, B - 0.4, -1.3, W], sh_b: [-0.05, B - 2.2, 0.9, W], sh_c: [-0.05, B + 0.3, 1.3, W], sh_d: [-0.05, B + 2.6, -0.9, W], sh_e: [-0.05, B + 4.6, 0.6, W],
    // bathroom
    b_hole: [1.6, B, 0, E], b_morph: [3.2, B, 0.3, E], b_smith: [5.6, B, -0.3, W], b_mid: [4.5, B, 0, E],
    b_door: [7.8, B, 0, W], b_out: [11, B, 0, W], b_out2: [12, B, 0.8, W], b_out3: [12.2, B, -0.8, W], b_out4: [13, B, 0.2, W],
    b_cop: [2.0, B, 0.6, W], b_cop2: [3.4, B, -1.4, W], b_cop3: [3.6, B, 1.6, W], b_cop4: [5.5, B, 1.0, W],
    b_slam: [3.5, B, 2.7, N],
    // basement
    land: [0.2, 0, 0, E], land1: [-1.2, 0, -1.4, E], land2: [-1.0, 0, 1.6, E], land3: [1.2, 0, -1.6, E], land4: [-2.2, 0, 0.2, E],
    f1: [13, 0, -4, W], f2: [13, 0, 4.5, W], f3: [10, 0, -4, W], f4: [10, 0, 4.5, W], f5: [9.5, 0, 0, W], f6: [9, 0, -6.5, W],
    drain_at: [-5.6, 0, 4.6, face(-5.6, 4.6, -6.5, 5.5)], drain_at2: [-7.4, 0, 4.7, face(-7.4, 4.7, -6.5, 5.5)],
    lost: [3, 0, 5.5, W],
  },
  props: {
    cutaway: { kind: 'cutaway', pos: [0, 4.5, -2.15], size: [2, 22.5, 0.3] },
    plaster: { kind: 'plasterwall', pos: [0.78, B, 0], yaw: E, size: [4.0, 3.6, 0.15], mat: 'plaster', state: 0 },
    sink1: { kind: 'pedsink', pos: [5.0, B, 3.5], yaw: N, size: [0.65, 0.95, 0.5], mat: 'tile', breakable: true, solid: true, hp: 40 },
    sink2: { kind: 'pedsink', pos: [1.4, B, -3.5], yaw: S, size: [0.65, 0.95, 0.5], mat: 'tile', breakable: true, solid: true, hp: 40 },
    mirror1: { kind: 'bathmirror', pos: [5.0, B + 1.3, 3.77], yaw: N, size: [0.7, 0.9, 0.04], mat: 'glass', breakable: true, hp: 10 },
    tiles1: { kind: 'tilepanel', pos: [3.5, B + 0.6, 3.18], yaw: N, size: [1.0, 1.6, 0.04], mat: 'tile', breakable: true, hp: 30 },
    tiles2: { kind: 'tilepanel', pos: [2.5, B + 0.6, -3.18], yaw: S, size: [1.0, 1.6, 0.04], mat: 'tile', breakable: true, hp: 30 },
    grate: { kind: 'grate', pos: [-6.5, 0, 5.5], size: [1.4, 0.06, 1.4], mat: 'metal', state: 0 },
  },
  emitters: [{ fx: 'drip', pos: [0, 20, 0], size: [1.2, 10, 3.6], floorY: 0 }, { fx: 'dust_motes', pos: [4.5, B + 1.8, 0], size: [7, 3, 7], intensity: 0.4 }, { fx: 'steam', pos: [-6.8, 3.2, 0], scale: 0.7 }],
});
