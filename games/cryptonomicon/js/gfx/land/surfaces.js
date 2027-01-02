// Extra scanned surfaces for the outdoors. They join the shared surface tables under a
// path that leads from assets/mat/ to assets/ext/land/, so they get the same relief,
// weathering and wear as every other surface and load only when a set uses them.
import { MATS } from '../manifest.js';
import { SURF, GROUND_RELIEF } from '../relief.js';
import { SCALE } from '../build.js';
import { GROUND } from '../materials.js';
import { ALBEDO } from './albedo.js';

// kind, relief depth, metres per repeat, extras
const DEF = {
  ashlar: ['stone', 0.01, 2.6], render: ['plaster', 0.005, 3.5, { wear: 0.8 }], lime: ['plaster', 0.01, 3, { wear: 0.8 }], stock: ['stone', 0.012, 2.2],
  tilewall: ['stone', 0.004, 2.4, { age: 0.6 }], greytile: ['roof', 0.025, 3], setts: ['stone', 0.012, 2.4, { ground: [0.17, 0.16, 0.145], g: 0.5 }], paving: ['stone', 0.005, 3],
  siding: ['wood', 0.012, 2.5], louvre: ['wood', 0.012, 1.2], roller: ['metal', 0.01, 2, { metal: 0.4 }], boards: ['wood', 0.01, 2.2],
  peel: ['wood', 0.008, 2.4], greywood: ['wood', 0.01, 2.4], weave: ['wood', 0.012, 1.6], tread: ['metal', 0.006, 1.2, { metal: 0.5 }], corrugated: ['metal', 0.02, 2.4, { metal: 0.4 }],
  debris: ['earth', 0.03, 3, { ground: [0.16, 0.15, 0.14], g: 0.7 }], scarred: ['plaster', 0.01, 3], cracked: ['stone', 0.008, 4, { ground: [0.16, 0.15, 0.14], g: 0.6 }], smashbrick: ['stone', 0.02, 2.6],
  hullplate: ['metal', 0.004, 4.5, { metal: 0.15, wear: 0.8, age: 0.5 }], rustplate: ['metal', 0.004, 4.5, { metal: 0.15, wear: 0.6, age: 0.8 }], steeldeck: ['metal', 0.003, 5, { metal: 0.1, age: 0.6 }],
  teak: ['wood', 0.004, 1.8, { age: 0.4, wear: 0.3 }], holystone: ['wood', 0.003, 2.0, { age: 0.6, wear: 0.3 }], rope: ['cloth', 0.02, 0.25, { wear: 0.1, age: 0.3 }],
  canvas: ['cloth', 0.01, 2, { sss: 0.4, wear: 0.2, age: 0.5 }], culm: ['wood', 0.01, 1.2, { age: 0.5 }], gelcoat: ['polish', 0.001, 3, { age: 0.4, wear: 0.3 }],
};
const key = n => `../ext/land/s_${n}`;
let ready = false;
export function registerSurfaces() {
  if (ready) return; ready = true;
  for (const [n, [kind, depth, scale, o = {}]] of Object.entries(DEF)) {
    const k = key(n); MATS[k] = ALBEDO[n]; SCALE[k] = scale;
    SURF[k] = { kind, depth, wear: o.wear ?? 0.6, age: o.age ?? 1, seam: o.seam ?? 0, sss: o.sss ?? 0 };
    if (o.ground) { GROUND[k] = o.ground; GROUND_RELIEF[k] = o.g ?? 0.7; }
  }
}
export const has = n => n in DEF;
// A material spec for Batch: sf('ashlar', { alb: 0.3 }). Unknown names pass through.
export function sf(n, o = {}) {
  if (!(n in DEF)) return Object.keys(o).length ? [n, o] : n;
  registerSurfaces();
  const x = DEF[n][3] || {};
  return [key(n), x.metal ? { metal: x.metal, seam: 0, relief: DEF[n][1], age: x.age ?? 1, wear: x.wear ?? 0.6, ...o } : o];
}
export const sfName = n => { registerSurfaces(); return n in DEF ? key(n) : n; };

// One shared material per surface; the wanted colour and brightness ride in the vertex colours.
// Returns [spec, [r,g,b]].
import * as THREE from '../three.js';
const REF = 0.5, _c = new THREE.Color();
export function tinted(n, color = 0xffffff, alb = 0.3, o = {}) {
  const d = o.desat ?? 0.6;
  _c.set(color);
  // keep the hue of the tint but let `alb` set the brightness
  const cl = _c.r * 0.3 + _c.g * 0.59 + _c.b * 0.11, g = alb / REF / cl;
  return [sf(n, { alb: REF, desat: d, ...o.x }), [_c.r * g, _c.g * g, _c.b * g]];
}
