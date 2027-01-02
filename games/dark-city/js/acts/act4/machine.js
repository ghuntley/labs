// The Strangers' engine: nested gimbals, toothed rings and a braided spindle. Built about the origin, rising along y.
import { part, THREE, TAU, PI, H, glow, mesh } from './build.js';
import * as A from './arch.js';
import { beamMat } from './shaders.js';

export function engine(m, c, R = 8, Ht = 40, o = {}) {
  const metal = ['alienMetal', { color: 0x4a4e50 }], brass = ['brass', { color: 0x8a7048 }], lit = glow(o.color || 0x70b8ff, o.k || 2.5);
  const root = new THREE.Group(); c.root.add(root);
  const spin = [];
  const add = (fn, y, axis, s, tilt = 0) => { const g = part(m, fn, 0, y, 0, root); g.rotation.order = 'YXZ'; g.rotation.x = tilt; spin.push({ g, axis, s }); return g; };
  // spindle and plinth
  part(m, p => {
    p.lathe(metal, [[0, 0], [R * 1.1, 0], [R * 1.1, Ht * 0.03], [R * 0.8, Ht * 0.06], [R * 0.7, Ht * 0.1], [R * 0.3, Ht * 0.14], [R * 0.16, Ht * 0.5], [R * 0.1, Ht * 0.9], [0, Ht]], 0, 0, 0, { seg: 24 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; p.beam(metal, [Math.cos(a) * R, Ht * 0.03, Math.sin(a) * R], [Math.cos(a) * R * 0.25, Ht * 0.3, Math.sin(a) * R * 0.25], R * 0.08, R * 0.12, { bevel: 0 }); }
    p.noShadow(() => { for (let i = 0; i < 6; i++) p.cyl(lit, R * (0.24 - i * 0.02), Ht * 0.012, 0, Ht * (0.2 + i * 0.12), 0, { seg: 16 }); });
  }, 0, 0, 0, root);
  const n = m.lo ? 5 : 8;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), r = R * (1 - u * 0.6);
    add(p => {
      if (i % 2 === 0) A.gear(p, brass, r, 0, 0, 0, { rx: H, teeth: 24, t: R * 0.07, spokes: 6 });
      else { p.ring(metal, r, R * 0.05, 0, 0, 0, { flat: true, seg: 48 }); for (let j = 0; j < 12; j++) { const a = j / 12 * TAU; p.box(j % 3 ? metal : lit, R * 0.08, R * 0.22, R * 0.1, Math.cos(a) * r, 0, Math.sin(a) * r, { ry: -a, bevel: 0 }); } for (let j = 0; j < 4; j++) p.box(metal, r * 2, R * 0.03, R * 0.05, 0, 0, 0, { ry: j * PI / 4, bevel: 0 }); }
    }, Ht * (0.18 + u * 0.68), 'y', (i % 2 ? -1 : 1) * (0.25 + i * 0.06));
  }
  // gimbals about the heart
  for (let i = 0; i < 3; i++) add(p => { p.ring(i % 2 ? brass : metal, R * (0.55 - i * 0.1), R * 0.035, 0, 0, 0, { seg: 48 }); p.noShadow(() => p.ball(lit, R * 0.06, R * (0.55 - i * 0.1), 0, 0, { seg: 8 })); }, Ht * 0.45, i % 2 ? 'x' : 'y', 0.6 + i * 0.3, i * 0.8);
  // braid
  add(p => { for (let k = 0; k < 3; k++) { const pts = []; for (let i = 0; i <= 80; i++) { const u = i / 80, a = u * 14 + k * 2.09, r = R * (0.45 - u * 0.3); pts.push([Math.cos(a) * r, Ht * (0.1 + u * 0.85), Math.sin(a) * r]); } p.tube(k ? metal : lit, pts, R * 0.025, { seg: 6, cuts: 120 }); } }, 0, 'y', -0.15);
  part(m, p => p.noShadow(() => p.ball(glow(o.color || 0x70b8ff, 5), R * 0.16, 0, Ht * 0.45, 0, { seg: 16 })), 0, 0, 0, root);
  let beam = null;
  if (o.beam) {
    beam = beamMat(c, o.color || 0x70b8ff, o.beamK ?? 0.6, { speed: '0.4', out: '0.2' });
    const g = new THREE.CylinderGeometry(R * 0.5, R * 0.3, o.beam, 24, 1, true).translate(0, o.beam / 2, 0);
    const me = mesh(c, g, beam, 0, Ht * 0.4, 0, root); me.castShadow = me.receiveShadow = false;
  }
  let sp = o.speed ?? 1;
  return { root, beam, update(dt, t, want = 1) { sp += (want - sp) * Math.min(1, dt * 2); for (const s of spin) s.g.rotation[s.axis] += s.s * sp * dt; if (beam) { beam.uniforms.uT.value = t; beam.uniforms.uK.value = (o.beamK ?? 0.6) * Math.min(1.5, sp); } } };
}
