// Hotel Lafayette stairwell. Flights wind around an open well (x -1.8..1.8, z -3..3).
// Landings: y 0 south, y 2 north (the cat's doorway), y 4 south (eighth floor), y 6 north.
import { plan, N, S, E, W } from './plan.js';

const P = plan();
P.room('well', -4, -5.6, 4, 5.6, 30, { y: -16, wall: 'hotel_wall', floor: 'checker', ceil: 'skylight', style: 'stairwell', t: 0.3,
  gaps: [{ side: 'n', at: 0, w: 1.6, h: 20.6, sill: 18, kind: 'door', raw: 1 }, { side: 's', at: 1.5, w: 1.6, h: 22.6, sill: 20, kind: 'door' }, { side: 's', at: -1.5, w: 1.6, h: 18.6, sill: 16, kind: 'closed' }] });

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
P.room('catroom', -2.6, -8.3, 2.6, -5.9, 3.4, { y: 2, wall: 'hotel_wall', floor: 'hcarpet', ceil: 'plaster_dirty', skip: 's', style: 'catroom' });
P.clip(-1, 2, -6.1, 1, 4.5, -6.0);
P.clip(-1.55, 2, -5.55, -0.95, 2.5, -5.05); P.clip(0.85, 2, -5.55, 1.45, 4.2, -4.75);
P.base = 2;
P.item('scaffold', 2.2, -5.3, [1.0, 2.2, 0.5], S, { mat: 'metal' });
P.light([-1.6, 4.2, -7.5], '#e8e4c4', 10, 7, { target: [0.4, 2, -6.5], angle: 0.75, penumbra: 0.7, shadow: true, volumetric: 0.2, zone: 'cat' });
P.light([0.2, 3.6, -6.9], '#e8dcc4', 3.5, 4, { target: [0.1, 2, -6.7], angle: 0.5, penumbra: 0.9, volumetric: 0, fxShare: 0, zone: 'cat' });   // a pool on the carpet, so the legs read
P.light([0.3, 2.7, -7.6], '#d8dcc0', 3, 4, { volumetric: 0, zone: 'cat' });   // lifts the wall behind the cat
P.light([-0.3, 4.0, -6.2], '#d8dcc0', 3.5, 5, { target: [0, 2, -4.9], angle: 0.6, penumbra: 0.8, volumetric: 0, fxShare: 0, zone: 'cat' });   // spills out over the tiles

// Eighth-floor vestibule.
P.room('vest8', 0, 5.9, 3, 9, 3.2, { y: 4, wall: 'panel_old', floor: 'carpet_dirty', ceil: 'plaster_dirty', skip: 'n', style: 'grand' });
P.base = 0;
// The renderer's light grid is flat, so only the lamps near the camera's storey burn (view/set.js).
// Daylight spills off the well onto each landing from above, so the corners stay dark.
const LS = { volumetric: 0.15, fxShare: 0.15 };
const spill = (pos, target, k, range = 7) => P.light(pos, '#dcdcc0', k, range, { ...LS, target, angle: 0.85, penumbra: 0.9, radius: 0.5 });
P.light([1.5, 6.6, 7.5], '#c8d8b8', 3, 5, LS);
P.light([0, 13, 0], '#eef0d4', 140, 30, { target: [0, -10, 0], angle: 0.4, shadow: true, volumetric: 0.25, fxShare: 0, zone: 'sky' });
spill([0, 3.4, 3.2], [0, 0, 4.8], 12);
spill([0.4, 5.4, -3.2], [-0.4, 2, -4.8], 14);
P.light([1.5, 4.6, -4.0], '#d4d4b4', 4, 6, LS);
spill([0, 7.4, 3.2], [0, 4, 4.8], 12);
spill([-2.2, 4.4, 0], [-3.4, 1, 0], 9);
spill([2.2, 6.4, 0], [3.4, 3, 0], 9);
P.light([2.6, 5.0, -1.5], '#d4d4b4', 4, 6, LS); P.light([-2.6, 3.0, 0], '#d4d4b4', 3, 6, LS); P.light([0, 2.8, 4.3], '#d4d4b4', 3, 6, LS); P.light([0, 6.8, 4.3], '#d4d4b4', 3, 6, LS);
P.light([0, -3, 0], '#c8d0b8', 14, 12, { ...LS, zone: 'deep' });
P.light([0, 9, -4.3], '#e8dcc0', 7, 7, LS);

export default P.done({
  id: 'btr-stairs', look: 'matrix-interior', ambience: 'hotel', floor: null, floorMat: 'stone', killY: -20,
  bounds: [-6, -18, -12, 6, 16, 11],
  env: { finish: { weather: 1.3, wear: 1.2 }, interior: true, reverb: 'hall', fog: { color: '#343c2c', density: 0.005 }, vol: { density: 0.007 }, key: 0.05, exposure: -0.2, ev: [-1.5, 2], ambient: { intensity: 0.25, fill: 0.1 }, gi: 0.6, fill: { key: 0.08, rim: 0.35 }, charLimit: 1.3, fxShare: 0.5, vignette: 0.55, grade: { contrast: 1.22, teal: 1, sat: 1.1, balance: [0.95, 1.04, 0.86] }, giBox: [-4.5, -13, -11, 4.5, 14, 9.5] },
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
  emitters: [{ fx: 'dust_motes', pos: [0, 4, 0], size: [6, 8, 8] }, { fx: 'dust_motes', pos: [0, 3.2, -7], size: [3, 2.4, 2], intensity: 0.6 }],
  variants: { dark: { look: 'matrix-noir', env: { dim: 0.6, key: 0.055, exposure: 0, grade: { contrast: 1.2, teal: 0.9 }, ev: [-1.5, 1.5], vol: { density: 0.012 }, fill: { key: 0.15, rim: 0.6 }, charLimit: 1.6, fxShare: 0.2 } } },
});
