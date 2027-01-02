// The royal cog, assembled from the Blender hull and procedural rigging. Shared by the ship and cove sets.
import * as THREE from '../../../vendor/three.module.min.js';
import { model } from './scene.js';
import { P } from './props.js';
import { charge, blotch, speckle } from './paint.js';

const PI = Math.PI, TAU = PI * 2;
const sm = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
export const half = z => (z > 9 ? Math.max(0.05, 4.15 * (1 - ((z - 9) / 8.5) ** 2.6) ** 0.75) : z < -10 ? 4.15 - 0.9 * ((-10 - z) / 5.5) ** 2 : 4.15);
export const sheer = z => 1.05 + 0.55 * sm((z - 8) / 9) + 0.9 * sm((-z - 7) / 8);
const TRIM = '#94704c', DARK = '#5a4030';

export function hull(g, o = {}) {
  g.stamp(model('hull'));
  g.put(model('figurehead'), 0, 0.9, 18.6, 0, 1.5);
  if (o.far) return; // a wreck seen from the shore needs no fittings
  // carved panels inside and outside the bulwarks
  const knot = model('knot');
  for (const s of [1, -1]) {
    for (let z = -8; z <= 8; z += 2) { g.put(knot, s * (half(z) * 0.97 - 0.22), 0.55, z, -s * PI / 2, [1.25, 1, 1]); }
    if (g.lod >= 0.5) for (let z = -6; z <= 10; z += 2) g.put(knot, s * (half(z) * 0.985 + 0.04), sheer(z) - 0.62, z, s * PI / 2 + (z > 9 ? s * 0.35 : 0), [1.3, 1.1, 1]);
    // posts and lanterns
    for (const z of [-8.6, -4, 6, 11]) {
      const x = s * (half(z) * 0.97 - 0.1), y = sheer(z) - 1.05;
      g.put(model('newel'), x, y, z);
      if (z !== 6 || s > 0) { g.put(model('lantern'), x, y + 1.72, z, 0, 1.1); if ((z === -8.6 || z === 11 || (z === -4 && s < 0))) g.light(x - s * 0.4, y + 2.1, z, { color: '#ffb060', intensity: o.lamp ?? 9, range: 11, flicker: 'candle' }); }
    }
    g.put(model('bitt'), s * 3.45, 0, 9.2, -s * PI / 2);
    g.put(model('coil'), s * 3.2, 0, -2.6, s);
    g.put(model('coil'), s * 1.2, 0, 3.4, s * 2, 0.8);
  }
  for (const s of [1, -1]) { g.put(model('lantern'), s * 3.65, 7.13, -16.05, 0, 1.8); g.put(model('lantern'), s * 3.55, 4.68, -8.95, 0, 1.3); }
  g.light(0, 5.2, -12, { color: '#ffb060', intensity: 10, range: 14, flicker: 'candle' });
  // flat grating keeps the deck walkable
  g.put(model('hatch'), 0, -0.1, -1.6, 0, [1, 1, 0.9]);
  // cargo tucked in the corners
  g.at(-3.2, 0, 10.6, () => P.barrel(g)); g.at(-2.6, 0, 11.5, () => P.barrel(g, { h: 0.9 })); g.at(-3.3, 0, 11.7, () => P.crate(g, { s: 0.7 }));
  g.at(3.2, 0, -11.4, 0.2, () => P.crate(g, { s: 0.8 })); g.at(3.25, 0, -10.4, () => P.sack(g)); g.at(-3.2, 0, -11.3, () => P.barrel(g));
  g.at(1.5, 1.56, 13.6, () => P.barrel(g)); g.at(-1.4, 1.56, 13.4, 0.5, () => P.crate(g, { s: 0.8 }));
  // mast partners and rope turns, kept inside the mast's footprint
  g.use('wood', DARK).lathe([[0.4, 0], [0.56, 0], [0.54, 0.22], [0.42, 0.36]], 0, 0, 2, { seg: 12 });
  g.use('rope'); for (let i = 0; i < 6; i++) g.torus(0.42, 0.035, 0, 1.0 + i * 0.07, 2, { seg: 14, tube: 4 });
}

export function rig(g, o = {}) {
  const top = o.broken ? 7 : 22;
  g.use('wood', TRIM).lathe([[0.4, 0], [0.36, 6], [0.3, Math.min(top, 13)], ...(o.broken ? [[0.33, 7], [0.1, 7.8], [0, 7.3]] : [[0.24, 14], [0.16, 20], [0.08, 22], [0, 22.2]])], 0, 0, 2, { seg: 14 });
  g.use('iron'); for (let y = 1.5; y < top - 1; y += 2.2) g.cyl(0.4 - y * 0.012 + 0.02, 0.1, 0, y, 2, { open: true, seg: 14 });
  if (o.broken) {
    g.use('wood', TRIM).tube([[1, 0.4, 4], [4, 1.6, 8], [9, -1, 12]], t => 0.3 - t * 0.15, { seg: 10, cap: true });
    g.use('rope'); for (let i = 0; i < 5; i++) g.rope([0, 6.5 - i * 0.3, 2], [(i % 2 ? 4 : -4), 1.1, -1 + i * 1.5], 0.03, 0.8);
    return;
  }
  // crow's nest
  g.use('plank', '#80604a').lathe([[0.3, 14.2], [1.3, 14.8], [1.5, 15.9], [1.4, 15.9], [1.2, 15.0], [0.3, 15.0]], 0, 0, 2, { seg: 16 });
  g.use('wood', DARK).torus(1.47, 0.08, 0, 15.92, 2, { seg: 16, tube: 5 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.use('wood', DARK).beam([Math.sin(a) * 0.3, 13.4, 2 + Math.cos(a) * 0.3], [Math.sin(a) * 1.25, 14.8, 2 + Math.cos(a) * 1.25], 0.1, 0.1, { bev: 0 }); }
  // yards
  const yard = (y, w, z) => g.use('wood', TRIM).tube([[-w, y - 0.15, z], [0, y, z], [w, y - 0.15, z]], t => 0.1 + 0.14 * Math.sin(t * PI), { seg: 8, n: 8, cap: true });
  yard(13.6, 8.2, 2.6); yard(19.6, 4.6, 2.4);
  g.use('gold').ball(0.16, 0, 22.2, 2);
  // shrouds with wooden ratlines, as in the film
  for (const s of [1, -1]) {
    const feet = [-0.2, 1.2, 2.8, 4.2].map(z => [s * 4.25, 1.0, z]), head = [s * 0.5, 14.3, 2];
    g.use('wood', DARK).box(0.5, 0.14, 5.4, s * 4.3, 0.6, 2);
    for (const f of feet) { g.use('rope').tube([f, head], 0.035, { seg: 4 }); g.put(model('pulley'), f[0], 1.25, f[2], PI / 2, 1.1); }
    if (g.lod >= 0.4) for (let y = 2; y < 13.5; y += 0.55) { const t = (y - 1) / 13.3, at = f => [f[0] + (head[0] - f[0]) * t, y, f[2] + (head[2] - f[2]) * t]; g.use('light', '#a87a4a').beam(at(feet[1]), at(feet[2]), 0.05, 0.16, { bev: 0 }); g.use('rope').tube([at(feet[0]), at(feet[1])], 0.015, { seg: 3 }); g.tube([at(feet[2]), at(feet[3])], 0.015, { seg: 3 }); }
    // sheets and braces
    g.use('rope').rope([s * 7.6, 4.6, 3.2], [s * 4.1, 1.2, -3.5], 0.03, 0.3); g.rope([s * 8, 13.5, 2.6], [s * 3.6, 6.8, -13], 0.025, 0.6);
    g.rope([s * 4.5, 19.5, 2.4], [s * 1.3, 15.5, 2], 0.02, 0.1); g.rope([s * 8, 13.5, 2.6], [0, 17, 2], 0.02, 0.05);
    g.put(model('pulley'), s * 7.6, 4.5, 3.2); g.put(model('pulley'), s * 5.9, 3.0, -0.1, 0.5);
    g.put(model('pulley'), s * 1.0, 12.8, 2.6); g.use('rope').tube([[s * 1.0, 12.7, 2.6], [s * 0.4, 1.3, 2.2]], 0.02, { seg: 3 });
  }
  g.use('rope').rope([0, 14.5, 2.2], [0, 4.5, 23.6], 0.04, 0.3); g.rope([0, 21, 2.1], [0, 4.6, 23.8], 0.03, 0.4); g.rope([0, 21, 1.9], [0, 6.8, -16], 0.03, 0.5);
  for (const s of [1, -1]) g.rope([0, 14.5, 1.8], [s * 3.6, 6.8, -16], 0.03, 0.4);
  // pennant
  g.with({ mat: 'cloth', col: '#a8242c', wind: (x, y, z) => (z - 2) * 0.5 }, () => g.grid(10, 2, (u, v) => [Math.sin(u * 8) * 0.15 * u, 21.9 - v * 0.8 * (1 - u) - u * 0.4, 2 + u * 4]));
}

// Billowing square sail, its own mesh so it can breathe.
export function sailTexture(R) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const x = c.getContext('2d'); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.fillStyle = '#e9dcc0'; x.fillRect(0, 0, 1024, 640);
  for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(120,90,50,${r() * 0.07})`; x.fillRect(i * 64, 0, 64, 640); x.fillStyle = 'rgba(110,80,50,.35)'; x.fillRect(i * 64, 0, 2, 640); }
  for (const y of [90, 170]) { x.fillStyle = 'rgba(120,90,60,.18)'; x.fillRect(0, y, 1024, 14); for (let i = 0; i < 32; i++) { x.fillStyle = 'rgba(90,60,30,.6)'; x.fillRect(i * 32 + 14, y, 3, 22); } }
  x.globalAlpha = 0.75; charge(x, 'crown', 512, 360, 150, '#a8322a'); x.globalAlpha = 1;
  for (const [cx, cy] of [[90, 560], [934, 560], [90, 80], [934, 80]]) { x.globalAlpha = 0.5; charge(x, 'knot', cx, cy, 55, '#8a6a48'); } x.globalAlpha = 1;
  blotch(x, 1024, 640, r, 30, 0.14, '120,90,60'); speckle(x, 1024, 640, r, 1500, 0.08, '90,60,30', 3);
  x.strokeStyle = 'rgba(110,80,50,.7)'; x.lineWidth = 10; x.strokeRect(5, 5, 1014, 630);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function sail(S, tex, w0, w1, h, belly) {
  const nu = S.lod > 0.5 ? 20 : 8, nv = S.lod > 0.5 ? 14 : 6, geo = new THREE.PlaneGeometry(1, 1, nu, nv), pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) { const u = uv.getX(i), v = 1 - uv.getY(i), w = w0 + (w1 - w0) * v; pos.setXYZ(i, (u - 0.5) * w, -v * h + Math.sin(u * PI) * v * v * h * 0.06, Math.sin(u * PI) ** 0.8 * Math.sin(Math.min(1, v * 0.85 + 0.02) * PI) ** 0.7 * belly); }
  geo.computeVertexNormals();
  const mat = S.R.shade(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }), { kind: 'cloth', sss: 0.8, thin: 1, fill: 0.15, rim: 0.3 });
  const m = new THREE.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = true; m.userData.own = true; S.trash.push(mat); // keeps the deck in sunlight
  const ph = w0; S.tick(() => { m.scale.z = 1 + Math.sin(S.t * 1.3 + ph) * 0.06 + Math.sin(S.t * 3.1) * 0.015; });
  return m;
}
