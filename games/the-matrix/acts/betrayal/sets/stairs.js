// Hotel Lafayette stairwell. Flights wind around an open well (x -1.8..1.8, z -3..3).
// Landings: y 0 south, y 2 north (the cat's doorway), y 4 south (eighth floor), y 6 north.
import { plan, N, S, E, W } from './plan.js';

const P = plan();
P.room('well', -4, -5.6, 4, 5.6, 30, { y: -16, wall: 'peeling', floor: 'checker', ceil: 'skylight', style: 'stairwell', t: 0.3,
  gaps: [{ side: 'n', at: 0, w: 1.6, h: 20.6, sill: 18, kind: 'door' }, { side: 's', at: 1.5, w: 1.6, h: 22.6, sill: 20, kind: 'door' }, { side: 's', at: -1.5, w: 1.6, h: 18.6, sill: 16, kind: 'closed' }] });

// Landings and flights for the playable storeys; lower and upper storeys are scenery.
const storey = (y, play) => {
  const o = { solid: play, mat: 'stone' };
  P.slab('landing', -4, y - 0.3, 3, 4, y, 5.6, o);
  P.slab('landing', -4, y + 1.7, -5.6, 4, y + 2, -3, o);
  if (play) {
    P.stairs('marble', -2.9, y, 0, 2.2, 2, 6, N, { rail: 'e' });
    P.stairs('marble', 2.9, y + 2, 0, 2.2, 2, 6, S, { rail: 'e' });
    P.clip(-1.85, y - 0.5, -3, -1.75, y + 6, 3);
    P.clip(1.75, y - 0.5, -3, 1.85, y + 6, 3);
    P.clip(-1.8, y, 2.95, 1.8, y + 1.3, 3.05);
    P.clip(-1.8, y + 2, -3.05, 1.8, y + 3.3, -2.95);
  } else {
    P.L.stairs.push({ k: 'marble', p: [-2.9, y, 0], s: [2.2, 2, 6], r: 3.142, rail: 'e', lod: 1 });
    P.L.stairs.push({ k: 'marble', p: [2.9, y + 2, 0], s: [2.2, 2, 6], r: 0, rail: 'e', lod: 1 });
  }
};
for (const y of [-12, -8, -4]) storey(y, false);
storey(0, true); storey(4, true);
P.slab('landing', -4, 7.7, 3, 4, 8, 5.6, { mat: 'stone' });
P.clip(-1.8, 8, 2.95, 1.8, 9.3, 3.05);
P.clip(-4, 8, 2.95, -1.8, 10, 3.05);
P.clip(1.8, 0, 2.95, 4, 2, 3.05);

// The room the cat crosses.
P.room('catroom', -2.6, -8.3, 2.6, -5.9, 3.4, { y: 2, wall: 'plaster_dirty', floor: 'carpet_pat', ceil: 'plaster_dirty', skip: 's', style: 'catroom' });
P.clip(-1, 2, -6.1, 1, 4.5, -6.0);
P.clip(-1.55, 2, -5.55, -0.95, 2.5, -5.05); P.clip(0.9, 2, -5.45, 1.25, 4.5, -5.2);
P.base = 2;
P.item('cables', 1.2, -5.0, [0.9, 0.25, 0.8], 0.3, { solid: false });
P.item('scaffold', 1.9, -5.3, [1.0, 2.2, 0.5], S, { mat: 'metal' });
P.light([-1.6, 4.6, -7.6], '#f0e4c8', 11, 7, { target: [0.4, 2, -6.6], angle: 0.9, penumbra: 0.7, volumetric: 0.2, zone: 'cat' });
P.light([0.2, 3.0, -7.6], '#e0e4d0', 3.5, 4, { volumetric: 0, zone: 'cat' });   // lifts the wall behind the cat

// Eighth-floor vestibule.
P.room('vest8', 0, 5.9, 3, 9, 3.2, { y: 4, wall: 'panel_old', floor: 'carpet_dirty', ceil: 'plaster_dirty', skip: 'n', style: 'grand' });
P.base = 0;
// The renderer's light grid is flat, so only the lamps near the camera's storey burn (view/set.js).
const LS = { volumetric: 0.2, fxShare: 0.15 };
P.light([1.5, 6.6, 7.5], '#c8d8b8', 3, 5, LS);
P.light([0, 13, 0], '#f4f0d8', 140, 30, { target: [0, -10, 0], angle: 0.4, shadow: true, volumetric: 0.25, fxShare: 0, zone: 'sky' });
P.light([0, 3.0, 4.3], '#e8dcc0', 8, 6.5, LS);
P.light([0, 5.0, -4.3], '#e8dcc0', 9, 6.5, LS);
P.light([0, 7.0, 4.3], '#e8dcc0', 8, 6.5, LS);
P.light([-2.9, 3.2, 0], '#e8dcc0', 5, 6, LS);
P.light([2.9, 5.2, 0], '#e8dcc0', 5, 6, LS);
P.light([0, -3, 0], '#c8d0b8', 14, 12, { ...LS, zone: 'deep' });
P.light([0, 9, -4.3], '#e8dcc0', 7, 7, LS);

export default P.done({
  id: 'btr-stairs', look: 'matrix-interior', ambience: 'hotel', floor: null, floorMat: 'stone', killY: -20,
  bounds: [-6, -18, -12, 6, 16, 11],
  env: { finish: { weather: 1.3, wear: 1.2 }, interior: true, reverb: 'hall', fog: { color: '#3a4034', density: 0.004 }, vol: { density: 0.005 }, key: 0.06, ev: [-1.5, 1.5], ambient: { intensity: 0.3, fill: 0.15 }, gi: 0.7, fill: { key: 0.12, rim: 0.4 }, charLimit: 1.3, fxShare: 0.5, vignette: 0.5, grade: { contrast: 1.2, teal: 0.9 }, giBox: [-4.5, -13, -11, 4.5, 14, 9.5] },
  anchors: {
    start: [-1.5, 0, 4.8, N],
    s0: [-2.9, 0, 3.6, N], s1: [-2.4, 0, 4.3, N], s2: [-3.3, 0, 4.6, N], s3: [0, 0, 4.4, W], s4: [1, 0, 4.6, W],
    foot: [-2.9, 0, 2.8, N], top: [-2.9, 2, -3.4, N],
    cat_watch: [-1.2, 2, -3.7, 2.8],
    cat_a: [1.5, 2, -6.6, W], cat_b: [-1.5, 2, -6.6, W],
    c_neo: [-0.6, 2, -3.7, 1.9], c_trin: [0.9, 2, -4.1, -1.8], c_morph: [1.9, 2, -3.5, -1.7], c_cyph: [-2.6, 1.8, -2.4, 2.6],
    c_apoc: [2.5, 2.2, -2.4, -2.6], c_switch: [3.3, 2.4, -1.8, -2.6],
    up_foot: [2.9, 2, -3.3, S], up_top: [2.9, 4, 3.4, S],
    l4: [0, 4, 3.45, N], l4b: [-0.9, 4, 3.5, N], l4c: [0.9, 4, 3.5, N], l4d: [2.4, 4, 4.4, W], l4e: [-1.8, 4, 4.6, E], l4f: [3.2, 4, 4.8, W],
    exit8: [1.5, 4, 7.2, S], exit8b: [1.0, 4, 8.2, S],
    l6: [0, 6, -4.3, S],
  },
  props: {
    cat: { kind: 'cat', pos: [1.5, 2, -6.6], yaw: W, size: [0.15, 0.3, 0.6], visible: false, state: 0 },
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 4, 0], size: [6, 8, 8] }],
  variants: { dark: { look: 'matrix-noir', env: { dim: 0.6, key: 0.055, ev: [-1.5, 1.5], vol: { density: 0.012 }, fill: { key: 0.15, rim: 0.6 }, charLimit: 1.6, fxShare: 0.2 } } },
});
