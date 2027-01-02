// The Oracle's apartment. Waiting room around the origin, entry hall to the north-west,
// kitchen to the north-east. Daylight enters from the east (+X).
import { plan, N, S, E, W, face } from './plan.js';

const P = plan();
// Entry hall. Front door on the west end.
P.room('entry', -8.5, -5.6, -1.9, -3.2, 2.8, { wall: 'hwall', floor: 'wood_floor', ceil: 'hceil', style: 'entry', trim: 'hwood', skip: 's',
  gaps: [{ side: 'w', at: -4.4, w: 1.0, h: 2.15, kind: 'closed', green: 1 }] });
// Waiting room.
P.room('waiting', -4, -3, 4, 3, 2.9, { wall: 'home_damask', floor: 'parquet', ceil: 'coffer', style: 'waiting', trim: 'htrim2',
  gaps: [{ side: 'n', at: -2.8, w: 1.2, h: 2.2, kind: 'door' }, { side: 'n', at: 2.8, w: 1.2, h: 2.2, kind: 'door' },
    { side: 'e', at: -1.3, w: 1.5, h: 2.5, sill: 0.8, kind: 'window', curtain: 'olive' }, { side: 'e', at: 1.3, w: 1.5, h: 2.5, sill: 0.8, kind: 'window', curtain: 'olive' }] });
P.slab('cream', -8.7, 0, -3.2, -4.2, 2.8, -3.0, { solid: false });
// Short passage to the kitchen.
P.room('passage', 2.1, -4.6, 3.5, -3.2, 2.6, { wall: 'home_damask', floor: 'parquet', ceil: 'hceil', skip: 'ns' });
// Kitchen. Stove wall north, sink east, bead doorway south.
P.room('kitchen', 1.0, -9.6, 6.2, -4.8, 2.75, { wall: 'hwall', floor: 'home_lino', ceil: 'hceil', style: 'kitchen', trim: 'htrim',
  gaps: [{ side: 's', at: 2.8, w: 1.3, h: 2.15, kind: 'door', beads: 1 }, { side: 'e', at: -7.6, w: 1.7, h: 2.3, sill: 1.1, kind: 'window', curtain: 'mustard' }] });

// ---- entry
P.item('bench', -5.6, -5.3, [1.5, 0.45, 0.45], S);
P.item('sunclock', -6.9, -5.58, [0.7, 0.7, 0.05], S, { y: 1.5 });
P.item('frame', -4.3, -5.58, [0.5, 0.65, 0.04], S, { y: 1.4, art: 1 });
P.item('frame', -7.8, -5.58, [0.4, 0.5, 0.04], S, { y: 1.5, art: 2 });
P.item('hanging', -1.93, -4.4, [0.7, 1.0, 0.05], W, { y: 1.1 });
P.item('frame', -6.2, -3.22, [0.8, 0.6, 0.04], N, { y: 1.4, art: 3 });
P.item('plant', -8.1, -5.2, [0.5, 1.3, 0.5]);
P.item('sidetable', -7.4, -3.5, [0.8, 0.8, 0.4], N, { top: 'bowl' });

// ---- waiting room
P.item('sofa', 0, -2.5, [2.3, 0.85, 0.9], S, { mat: 'fabric' });
P.item('relief', 0, -2.97, [1.7, 0.75, 0.06], S, { y: 1.35 });
P.item('sconce', -1.3, -2.95, [0.2, 0.35, 0.15], S, { y: 1.6 });
P.item('sconce', 1.3, -2.95, [0.2, 0.35, 0.15], S, { y: 1.6 });
P.item('rug', 0.2, 0.2, [4.6, 0.012, 3.8], 0, { solid: false });
P.item('chesstable', -3.45, -1.3, [0.7, 0.72, 0.7], 0.3);
P.item('chair', -3.5, -2.0, [0.45, 0.9, 0.45], S, { solid: false });
P.item('vitrine', -3.72, 0.1, [1.3, 2.2, 0.5], E);
P.item('fluted', -3.97, 2.5, [1.0, 2.4, 0.05], E, { solid: false });
P.item('legcabinet', -3.72, 1.3, [1.0, 1.9, 0.5], E);
P.item('frame', -2.9, 2.98, [0.7, 0.9, 0.04], N, { y: 1.1, art: 4 });
P.item('console_tv', 1.4, 2.65, [1.3, 1.15, 0.6], N);
P.item('ottoman', 0.2, 2.4, [0.6, 0.42, 0.6], 0, { mat: 'fabric' });
P.item('ottoman', 2.6, 2.4, [0.6, 0.42, 0.6], 0, { mat: 'fabric' });
P.item('armchair', 3.3, 1.2, [0.85, 0.85, 0.85], -2.2, { mat: 'fabric' });
P.item('floorlamp', 3.6, 2.6, [0.45, 1.6, 0.45], 0);
P.item('lowtable', 3.6, -1.4, [0.9, 0.5, 0.5], W, { top: 'books' });
P.item('frame', -0.75, 2.98, [0.8, 0.64, 0.04], N, { y: 1.45, art: 3 });
P.item('bookcase', -0.75, 2.8, [1.1, 0.92, 0.36], N);
P.item('plant', -3.6, -2.65, [0.5, 1.4, 0.5], 0, { solid: false });
P.item('plant', 3.55, 0.1, [0.5, 1.5, 0.5], 0, { solid: false });
P.item('plant', -3.5, -5.3, [0.5, 1.0, 0.5], 0, { solid: false });
P.item('knots', -2.35, 1.35, [0.5, 0.03, 0.4], 0.4, { solid: false });
P.item('toys', -0.6, -0.6, [1.0, 0.1, 0.8], 0.2, { solid: false });

// ---- kitchen
// North wall, west to east: counter, wall oven and hob, counter.
P.item('counter', 1.6, -9.3, [1.2, 0.92, 0.6], S, { top: 'crock' });
P.item('cooker', 2.95, -9.3, [1.5, 1.32, 0.62], S, { mat: 'metal', cam: false });
P.item('counter', 4.65, -9.3, [1.9, 0.92, 0.6], S, { top: 'canisters' });
P.item('counter', 5.9, -9.3, [0.6, 0.92, 0.6], S, { top: 'corner' });
P.item('uppercab', 3.6, -9.42, [5.2, 0.65, 0.36], S, { y: 1.55 });
P.item('backsplash', 3.6, -9.59, [5.2, 0.65, 0.02], S, { y: 0.9 });
// East wall: sink under the window.
P.item('counter', 5.9, -7.7, [2.6, 0.92, 0.6], W, { top: 'sink' });
P.item('backsplash', 6.19, -7.7, [2.6, 0.18, 0.02], W, { y: 0.92 });
// West return.
P.item('counter', 1.3, -8.4, [1.2, 0.92, 0.6], E, { top: 'pots' });
P.item('uppercab', 1.18, -8.95, [0.5, 0.65, 0.36], E, { y: 1.55, glass: 1 });
P.item('backsplash', 1.01, -8.4, [1.2, 0.63, 0.02], E, { y: 0.92 });
// Her chair at the end of that counter, so the kitchen runs away behind her.
P.item('dinette', 1.5, -7.3, [0.45, 0.9, 0.45], face(1.5, -7.3, 2.6, -5.7), { solid: false });
P.item('roundtable', 1.48, -6.45, [0.8, 0.75, 0.8], 0);
// South wall: fridge east of the door, vase stand west of it.
P.item('fridge', 4.0, -5.18, [0.8, 1.75, 0.72], N, { mat: 'metal' });
P.item('vasestand', 1.75, -5.15, [0.5, 0.85, 0.4], N);
P.item('plaque', 2.8, -4.83, [0.95, 0.24, 0.04], N, { y: 2.3 });
P.item('dresser', 5.3, -5.05, [1.1, 0.85, 0.45], N);
P.item('plant', 5.85, -5.75, [0.5, 1.0, 0.5]);
P.item('stool', 2.28, -8.5, [0.38, 0.5, 0.38], 2.6, { solid: false });

// Daylight from the east windows carries both rooms and falls off toward their far walls.
P.light([-5, 2.5, -4.4], '#f4e8d4', 4, 6, { fxShare: 0.3, zone: 'hall' });
P.light([3.8, 2.3, -0.9], '#f6ecd8', 30, 10, { target: [-0.8, 1.0, -2.0], angle: 0.62, penumbra: 0.85, radius: 0.6, shadow: true, volumetric: 0.2, fxShare: 0.2, zone: 'wait' });
// The second window throws a softer pool into the spoon boy's corner.
P.light([3.8, 2.3, 1.6], '#f2ecdc', 9, 10, { target: [-3.2, 0.7, 2.0], angle: 0.3, penumbra: 0.9, radius: 0.6, volumetric: 0, fxShare: 0.1, zone: 'wait' });
P.light([-1.8, 2.4, 0.5], '#dfe4dc', 0.8, 6, { volumetric: 0, zone: 'wait' });
P.light([1.4, 0.8, 2.0], '#50b0e8', 2.5, 3.5, { flicker: 'tv', zone: 'wait' });
P.light([3.4, 1.3, 2.3], '#ffd8a8', 1.6, 3, { zone: 'wait' });
P.light([5.9, 2.3, -6.8], '#f8eedc', 26, 9, { target: [2.4, 0.9, -8.8], angle: 0.68, penumbra: 0.8, radius: 0.6, shadow: true, volumetric: 0.2, fxShare: 0.2, zone: 'kitchen' });
P.light([3.3, 2.3, -6.3], '#e8e6d8', 1.8, 6, { volumetric: 0, zone: 'kitchen' });
P.light([2.54, 0.92, -8.7], '#ff9a40', 0.25, 1.4, { zone: 'kitchen' });

export default P.done({
  id: 'btr-oracle', look: 'oracle', ambience: 'apartment', floorMat: 'wood',
  bounds: [-10, -2, -11, 10, 6, 5],
  env: { finish: { weather: 0.6, wear: 0.7, imperfect: 0.8 }, interior: true, sun: { dir: [1, 0.45, -0.25], color: '#fff0dc', intensity: 2.6, soft: 2 }, ambient: { sky: '#c8ccc4', ground: '#4e4a40', intensity: 0.2, fill: 0.08 }, fog: { density: 0.002 }, vol: { density: 0.004, lights: 0.5 }, key: 0.065, exposure: -0.25, ev: [-1, 1.8], bounce: 0.8, gi: 0.55, fill: { key: 0.06, rim: 0.2 }, charLimit: 1.8, fxShare: 0.5, vignette: 0.4, bloom: 0.06, reverb: 'room', grade: { sat: 0.85, contrast: 1.14, strength: 0.35, balance: [0.95, 1.03, 0.98] }, probes: [{ pos: [0, 1.5, 0], box: [-4, 0, -3, 4, 2.9, 3] }, { pos: [3.5, 1.5, -7], box: [1, 0, -9.6, 6.2, 2.75, -4.8] }, { pos: [-5, 1.5, -4.4], box: [-8.5, 0, -5.6, -1.9, 2.8, -3.2] }] },
  anchors: {
    start: [-7.7, 0, -4.3, E], start2: [-8.0, 0, -3.9, E],
    greet: [-6.3, 0, -4.4, W], bench: [-5.6, 0, -5.25, S], bench_at: [-5.3, 0, -4.1, N],
    hall_end: [-2.8, 0, -4.0, S],
    w_door: [-2.8, 0, -2.2, S], w_door2: [-2.1, 0, -1.6, face(-2.1, -1.6, -2.8, -2.2)], w_mid: [-0.8, 0, -0.4, 2.4],
    sofa_a: [-0.6, 0, -2.45, S], sofa_b: [0.55, 0, -2.45, S], sofa_at: [0.4, 0, -1.3, N],
    armchair: [3.3, 0, 1.2, -2.2],
    girl_seat: [1.75, 0, 1.6, face(1.75, 1.6, 1.0, 0.2)], girl_at: [1.0, 0, 0.2, face(1.0, 0.2, 1.75, 1.6)],
    tv_at: [2.5, 0, 1.0, -0.6],
    meditate: [-0.9, 0, 0.9, 2.6],
    chess_at: [-2.6, 0, -1.2, W],
    boy: [-2.75, 0, 1.75, face(-2.75, 1.75, -1.9, 1.0)], boy_at: [-1.9, 0, 1.0, face(-1.9, 1.0, -2.75, 1.75)], boy_kneel: [-2.11, 0, 1.19, face(-2.11, 1.19, -2.75, 1.75)],
    k_door: [2.8, 0, -2.3, N], passage: [2.8, 0, -3.9, N],
    k_in: [2.75, 0, -5.9, N], k_mid: [3.0, 0, -6.8, N],
    stool: [2.28, 0, -8.5, 2.6], o_range: [3.3, 0, -8.45, S], o_sink: [5.15, 0, -7.7, E], o_sink2: [5.0, 0, -7.6, -1.9],
    o_near: [3.1, 0, -7.9, S], o_seat: [1.5, 0, -7.3, face(1.5, -7.3, 2.6, -5.7)], k_seat_at: [2.6, 0, -5.7, face(2.6, -5.7, 1.5, -7.3)],
    vase_at: [2.3, 0, -5.6, face(2.3, -5.6, 1.75, -5.15)],
  },
  props: {
    blocks: { kind: 'blocks', pos: [1.97, 0, 1.22], yaw: face(1.75, 1.6, 1.0, 0.2), size: [0.6, 1.2, 0.6], state: 1 },
    spoon: { kind: 'spoon', pos: [-2.3, 0.75, 1.35], size: [0.05, 0.2, 0.02], visible: false, state: 0 },
    beads: { kind: 'beads', pos: [2.8, 0, -4.7], size: [1.3, 2.15, 0.05] },
    vase: { kind: 'vase', pos: [1.75, 0.85, -5.15], size: [0.2, 0.45, 0.2], mat: 'glass', breakable: true },
    shards: { kind: 'shards', pos: [2.0, 0, -5.6], size: [0.8, 0.05, 0.8], visible: false },
    cookies: { kind: 'cookies', pos: [1.56, 0.75, -6.5], size: [0.3, 0.06, 0.3] },
    tvscreen: { kind: 'tvscreen', pos: [1.4, 0.42, 2.35], yaw: N, size: [0.72, 0.54, 0.01], state: 1 },
  },
  emitters: [{ fx: 'steam', pos: [3.48, 1.1, -9.38], scale: 0.2, opacity: 0.18, speed: 1.2, life: 1.6, perSec: 8 }],
  variants: { dim: { look: 'matrix-interior', env: { dim: 0.6, key: 0.06, ev: [-1.5, 1.2], grade: { sat: 0.85, strength: 0.5, balance: [0.95, 1.02, 0.97] } } } },
});
