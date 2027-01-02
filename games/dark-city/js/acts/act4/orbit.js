// The city adrift in space. The vista itself belongs to the city; here it is framed and lit,
// given a sky, and joined by the heart of the machine where John works his will on it.
import { rng, lerp } from '../../core/util.js';
import { model, Model, THREE, G, TAU, glow, dimmer, light, mesh, card, image, basic, own, many, emit } from './build.js';
import * as A from './arch.js';
import { engine } from './machine.js';
import { S } from './kit.js';

export const R0 = 250, SUN = -2.75; // radius of the disc and the bearing of the star
export const HEART = [0, -1400, 0];  // where John hangs, out of sight of every outer view
export const polar = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];

export default function orbit(k, o) {
  k.vary({ look: 'space', lookOpts: { exposure: 1.15, bloom: 0.24, fill: [0.06, 0.08, 0.1], rim: [0.1, 0.16, 0.24] }, env: { bake: false, reflect: false } });
  k.world.ground = null;
  k.vista('orbit', { at: [0, 0, 0], fit: R0, sunBearing: SUN, autoShore: false, init: { breach: o.breach ? 1 : 0, tilt: 0, ocean: 0, shore: 0, dawn: 0 } });
  model(k, (m, c) => sky(m, c, o), { seed: 5 });
  if (o.breach) model(k, spill, { seed: 6 });
  else model(k, heart, { seed: 8 });

  k.bounds = [-500, -500, -500, 500, 500, 500];
  k.mark('drift', -0.8, 258, 0.1, 19); k.mark('drift2', 1.6, 255, -0.6, 19.6); k.mark('heart', HEART[0], HEART[2], S, HEART[1]);
  k.shot('main', polar(0.6, 900, 330), [0, -20, 0], { to: polar(0.9, 860, 300), dur: 20, fov: 45, ap: 0 });
  k.shot('reveal', [3, 22, 268], [0, 21, 258], { to: polar(0.5, 640, 150), at2: [0, -40, 0], dur: 12, fov: 50, ap: 0 });
  k.shot('drift', [1.5, 21.5, 262], [-0.8, 21, 256], { fov: 45 });
  k.shot('low', polar(0.8, 760, 90), [0, 0, 0], { to: polar(0.55, 740, 120), dur: 20, fov: 45, ap: 0 });
  k.shot('under', [220, -230, 330], [0, -90, 0], { to: [130, -210, 370], dur: 10, fov: 55, ap: 0 });
}

const state = c => c.game.vista;

async function sky(m, c, o) {
  const r = rng(3), grp = new THREE.Group(); c.root.add(grp);
  const n = m.n_(3500, 0.5), P = new Float32Array(n * 3), C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u), d = 2200; P.set([Math.cos(a) * s * d, u * d, Math.sin(a) * s * d], i * 3);
    const b = 0.25 + r() ** 5 * 3, w = r(); C.set([b * (0.8 + w * 0.3), b * 0.95, b * (1.2 - w * 0.35)], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const sm = own(c, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const pts = new THREE.Points(g, sm); pts.userData.own = true; pts.frustumCulled = false; pts.renderOrder = -10; grp.add(pts);
  const tex = await image(c, 'nebula', { fallback: 'stars', aspect: 16 / 9 });
  const nm = basic(c, { map: tex, color: new THREE.Color(0.5, 0.65, 0.9), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
  // clouds of blue light: one behind the drifters, others behind the disc
  for (const [a, e, w, roll] of o.breach ? [[0.15, 0.05, 1500, 0.4], [3.6, 0.1, 2200, -0.5], [4.6, -0.2, 1800, 1.2]] : [[4.9, 0.1, 2000, -0.4], [2.2, -0.1, 1800, 0.8]]) {
    const me = mesh(c, card(w, w * 0.5625), nm, Math.sin(a) * Math.cos(e) * 2000, Math.sin(e) * 2000, Math.cos(a) * Math.cos(e) * 2000, grp);
    me.lookAt(0, 0, 0); me.rotateZ(roll); me.castShadow = me.receiveShadow = false; me.renderOrder = -9; me.frustumCulled = false;
  }
  const cp = new THREE.Vector3();
  return { update() {
    c.R.camera.getWorldPosition(cp); grp.position.copy(cp); grp.visible = cp.y > HEART[1] + 100;
    const d = 1 - (state(c).dawn || 0) * 0.7, q = d * (o.breach ? 0.7 : 0.4); sm.opacity = d; nm.color.setRGB(0.5 * q, 0.65 * q, 0.9 * q);
  } };
}

// Bricks tumbling out after the two who fell, and light to see them by.
function spill(m, c) {
  const r = rng(9), n = m.n_(70, 0.4), im = many(c, G.box(0.3, 0.14, 0.18, { bevel: 0 }), ['brick', 0x6a5048], n, { shadow: false });
  const B = Array.from({ length: n }, () => ({ d: [r.range(-0.5, 0.5), r.range(-0.4, 0.5), 1], s: r.range(0.8, 3), o: r() * 20, w: r.range(0.5, 2.5), k: r.range(0.4, 1.1) }));
  const key = light(c, { pos: [0, 25, 270], color: 0x90b8ff, intensity: 30, range: 25, cast: false, haze: 0, priority: 3 });
  const warm = light(c, { pos: [0, 21, 252], color: 0xffb070, intensity: 25, range: 25, cast: false, haze: 0, priority: 2 });
  let t0 = null;
  return { update(dt, t) {
    t0 ??= t; const T = t - t0;
    B.forEach((b, i) => { const q = (b.o + T * b.s) % 45; im.put(i, b.d[0] * q + (i % 5 - 2), 20 + b.d[1] * q, 251 + q, T * b.w + i, T * b.w * 0.7, i, b.k); }); im.done();
    const a = c.game.actors.get('bumstead'); if (a) { key.set({ pos: [a.p[0] + 3, a.p[1] + 4, a.p[2] + 4] }); warm.set({ pos: [a.p[0] - 2, a.p[1] + 1, a.p[2] - 5] }); }
  } };
}

// The heart of the machine: a dark well ringed with turning works, where John hangs.
function heart(m, c) {
  const grp = new THREE.Group(); grp.position.set(...HEART); c.root.add(grp);
  const shellM = basic(c, { color: 0x020405, side: THREE.BackSide });
  const shell = mesh(c, new THREE.SphereGeometry(40, 16, 8), shellM, 0, 0, 0, grp); shell.castShadow = shell.receiveShadow = false;
  const metal = ['alienMetal', { color: 0x3c4448 }], lit = dimmer(c, 0x60b0ff, 3);
  const works = new THREE.Group(); grp.add(works);
  const sub = { ...c, root: works };
  const E = engine(m, sub, 7, 30, { color: 0x60b0ff, k: 1.2, beam: 30, beamK: 0.12 }); E.root.position.set(-6, -14, -18);
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(); works.add(g); rings.push(g);
    const s = new Model(c, { seed: i + 1 }), R = 9 + i * 4;
    s.ring(metal, R, 0.35 + i * 0.1, 0, 0, 0, { flat: true, seg: 64 });
    for (let j = 0; j < 24; j++) { const a = j / 24 * TAU; s.box(j % 4 ? metal : lit, 0.5, 1.2 + (j % 2), 0.5, Math.cos(a) * R, 0, Math.sin(a) * R, { ry: -a, bevel: 0 }); }
    s.build(g); g.position.y = -3 + i * 4; g.rotation.x = (i - 1) * 0.25;
  }
  const s2 = new Model(c, { seed: 4 });
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.3; s2.b(metal, 2, 60, 2, Math.cos(a) * 24, -30, Math.sin(a) * 24, { ry: -a }); if (i % 2) A.gear(s2, ['brass', { color: 0x7a6440 }], 4, Math.cos(a) * 21, 6 - (i % 4) * 4, Math.sin(a) * 21, { ry: -a + Math.PI / 2, teeth: 20 }); }
  s2.build(works);

  const P = (x, y, z) => [HEART[0] + x, HEART[1] + y, HEART[2] + z];
  const key = light(c, { pos: P(2.2, 3.0, 1.4), color: 0x80b8ff, intensity: 0, range: 10, cast: false, haze: 0, priority: 4 });
  const rim = light(c, { pos: P(-1.5, 3, -2), color: 0x60a0ff, intensity: 0, range: 10, cast: false, haze: 0, priority: 4 });
  const fill = light(c, { pos: P(0, 6, -8), color: 0x4080c0, intensity: 0, range: 30, cast: false, haze: 0, priority: 3 });
  const motes = emit(c, 'motes', { pos: P(0, 2, 0), size: [8, 6, 8], rate: 0.6, color: 0x80b0ff });
  const cold = new THREE.Color(0xa8c8e8), hot = new THREE.Color(0xffa860), col = new THREE.Color(), cp = new THREE.Vector3();
  grp.visible = false; let was = false;
  const outer = c.kit.def.lookOpts, inner = { ...outer, sunI: 0, envI: 0.03, amb: [0.015, 0.025, 0.035], gnd: [0.01, 0.012, 0.015], fill: [0.02, 0.025, 0.03], rim: [0.04, 0.07, 0.1] };
  return { update(dt, t) {
    c.R.camera.getWorldPosition(cp); const on = cp.y < HEART[1] + 100; grp.visible = on;
    if (on !== was) { was = on; c.R.setLook('space', on ? inner : outer, 0); }
    const d = state(c).dawn || 0; col.copy(cold).lerp(hot, d);
    key.set({ intensity: on ? 5 + d * 2 : 0, color: col.getHex() }); rim.set({ intensity: on ? 8 : 0 }); fill.set({ intensity: on ? 60 - d * 30 : 0 });
    motes.set?.({ on });
    if (!on) return;
    E.update(dt, t, 1.5 + (c.game.tuner?.strain || 0)); rings.forEach((g, i) => { g.rotation.y += dt * (i % 2 ? -0.2 : 0.15); });
    lit.dim(lerp(1, 0.4, d));
  } };
}
