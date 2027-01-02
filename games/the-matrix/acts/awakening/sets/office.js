import { room, block, N, S, E, W } from '../../../core/kit.js';

// Metacortex, one floor 120 m up. x -20..20, z -12..12, ceiling 3.
// Boss's office north-west. Corner office north-east with an opening window on the east face.
// Cubicles are 3 x 3 cells in back-to-back pairs. `open` is the side without a partition.
export const PART_H = 1.45;
export const CELLS = [];
// Two double rows. Row pairs centred on z = -5 and z = 3. Columns of cells with cross aisles.
const XS = [-9.5, -6.5, -1.5, 1.5, 6.5, 9.5];
for (const zc of [-5, 3]) for (const x of XS) { CELLS.push({ x, z: zc - 1.5, open: 'n' }); CELLS.push({ x, z: zc + 1.5, open: 's' }); }
// Neo's cubicle opens south onto the main aisle (z -2..0). The empty one faces it.
export const NEO_CELL = CELLS.findIndex(c => c.x === 1.5 && c.z === -3.5);
export const HIDE_CELL = CELLS.findIndex(c => c.x === 1.5 && c.z === 1.5);
export const HIDE2_CELL = CELLS.findIndex(c => c.x === 9.5 && c.z === -6.5);
export const cellSpot = i => { const c = CELLS[i]; return [c.x, 0, c.z + (c.open === 'n' ? -0.4 : 0.4), c.open === 'n' ? S : N]; };

const walls = [];
const P = (x0, z0, x1, z1) => walls.push({ min: [x0, 0, z0], max: [x1, PART_H, z1], mat: 'fabric', tag: 'cover', cam: false });
for (const zc of [-5, 3]) for (let k = 0; k < XS.length; k += 2) {
  const x0 = XS[k] - 1.5, x1 = XS[k + 1] + 1.5, xm = (x0 + x1) / 2, t = 0.04;
  P(x0, zc - t, x1, zc + t);
  for (const x of [x0, xm, x1]) P(x - t, zc - 3, x + t, zc + 3);
}
// Desks along the back of each cell.
for (const c of CELLS) { const d = c.open === 'n' ? 1 : -1; walls.push(block(c.x, c.z + d * 1.1, 2.8, 0.75, 0.7, { mat: 'wood', cam: false, shot: false })); }

export const LEDGE = { x: 20.75, z0: -9, z1: 1, y: 0.55 };
export const DROP = -120;

// Where a window washer's hand is at time t: [x, y, z, blade angle].
export const wipe = (p, t, i) => { const a = t * 2.0 + i * 2.3; return [p[0] + Math.sin(a) * 0.32, 1.62 + Math.sin(a * 2) * 0.14, -12.42, Math.cos(a) * 0.7]; };

export default {
  id: 'awk-office', look: 'office', ambience: 'office', floor: null, killY: -200, bounds: [-40, -200, -40, 40, 40, 40],
  colliders: [
    { min: [-20.2, -1, -12.2], max: [20.2, 0, 12.2], mat: 'carpet', tag: 'floor' },
    ...room(-20, -12, 20, 12, 3, { gaps: [{ side: 'e', at: -9, w: 1.2, sill: 0.7, h: 2.4 }] }),
    { min: [20, 0.7, -9.6], max: [20.2, 2.4, -8.4], clip: true },
    // boss office
    ...room(-20, -12, -12, -4, 3, { skip: 'nw', ceiling: false, gaps: [{ side: 'e', at: -9.5, w: 1.4 }] }),
    block(-16, -9.2, 2.4, 0.76, 1.1, { mat: 'wood', cam: false }),
    // corner office
    ...room(14.5, -12, 20, -6, 3, { skip: 'ne', ceiling: false, gaps: [{ side: 'w', at: -9.5, w: 1.4 }] }),
    block(17, -7.2, 1.8, 0.76, 0.9, { mat: 'wood', cam: false }),
    // lift core and south offices
    { min: [-20, 0, 9], max: [-6, 3, 12], mat: 'wood' }, { min: [6, 0, 9], max: [20, 3, 12], mat: 'wood' },
    block(16.5, 2, 1, 1.2, 2, { mat: 'metal', tag: 'cover', cam: false }),
    ...walls,
    { min: [0, 0, -2.04], max: [1.15, PART_H, -1.96], mat: 'fabric', tag: 'cover', cam: false },
  ],
  anchors: {
    start: [-16, 0, -7.4, N], boss: [-16, 0, -10.2, S], boss_door: [-11, 0, -9.5, E],
    desk: [1.6, 0, -3.85, N], courier: [1.94, 0, -2.8, N], hide1: cellSpot(HIDE_CELL), hide2: cellSpot(HIDE2_CELL),
    lift: [0, 0, 11, N], lift2: [-1.2, 0, 11.2, N], lift3: [1.2, 0, 11.2, N], lift4: [2.4, 0, 10.6, N], lift5: [-2.4, 0, 10.6, N], greeter: [3.5, 0, 9.6, W],
    aisle_w: [-13, 0, -1, E], aisle_e: [13, 0, -1, W], cross_w: [-4, 0, -1, S], cross_e: [4, 0, -1, N], north_w: [-9, 0, -10, E], north_e: [12.5, 0, -10, W],
    south_w: [-9, 0, 7.5, E], south_e: [12.5, 0, 7.5, W], east: [13, 0, 4, N],
    office_door: [13.4, 0, -9.5, E], office: [16.5, 0, -9.5, E], window: [19.3, 0, -9, E],
    ledge: [LEDGE.x, LEDGE.y, LEDGE.z0, W], washer1: [-17.3, 0.2, -12.85, S], washer2: [-14.7, 0.2, -12.85, S],
  },
  props: {
    chair: { kind: 'chair', pos: [1.6, 0, -3.85], yaw: N, size: [0.6, 1, 0.6] },
    bosschair: { kind: 'chair', pos: [-16, 0, -10.2], yaw: S, size: [0.7, 1.3, 0.7], data: { exec: true } },
    envelope: { kind: 'envelope', pos: [1.15, 0.75, -4.45], yaw: 0.2, size: [0.25, 0.03, 0.32], visible: false },
    cell: { kind: 'cell', pos: [1.25, 0.75, -4.42], yaw: 0.5, size: [0.05, 0.03, 0.14], visible: false },
    window: { kind: 'window', pos: [20.1, 0.7, -9], yaw: W, size: [1.2, 1.7, 0.06], mat: 'glass' },
    officedoor: { kind: 'door', pos: [14.4, 0, -9.5], yaw: E, size: [1.4, 2.3, 0.06], state: 1 },
    gondola: { kind: 'gondola', pos: [-16, 0.2, -12.95], size: [4, 1.1, 0.9], mat: 'metal' },
    scaffold: { kind: 'scaffold', pos: [21.9, 0.2, 4.5], yaw: E, size: [4, 3, 1.4], mat: 'metal' },
  },
  env: { interior: true, sky: 'overcast', reverb: 'office', finish: { imperfect: 0.8, weather: 0.4, wear: 0.5, damp: 0, dust: 0.3 }, hdri: { id: 'office', mix: 0.3 }, contact: 1.1, grounding: 1.2, giBox: [-20.5, -0.5, -12.5, 20.5, 3.5, 12.5], autoLight: { force: true, intensity: 0.9, color: '#d8f4ee' }, grade: { strength: 0.6, teal: 0.9, contrast: 1.12 }, key: 0.085, vignette: 0.4, probes: [{ pos: [0, 1.8, -1], box: [-20, 0, -12, 20, 3, 12] }, { pos: [-16, 1.6, -8], box: [-20, 0, -12, -12, 3, -4] }] },
  layout: { cells: CELLS, partH: PART_H, ledge: LEDGE, drop: DROP, neo: NEO_CELL, empty: [NEO_CELL, HIDE_CELL, HIDE2_CELL] },
};
