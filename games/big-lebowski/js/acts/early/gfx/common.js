// Shared runtime graphics for the early chapters: a key light that follows the subject, a glass that fills,
// and a small kit for building one-off objects.
import * as THREE from '../../../gfx/three.js';
import { lit, mesh, pbr, canvasTex, dispose, propMesh, loadProps } from '../../../app/kit.js';
import { glow, rng } from './util.js';
import { loadPoses, grips } from './poses.js';

export { THREE, lit, mesh, pbr, canvasTex, dispose, propMesh, loadProps, glow, rng };

// Collects what a module makes so that it can all be freed at once.
export function bag(S) {
  const list = [], mats = new Map();
  const B = {
    add(o) { list.push(o); return S.add(o); },
    keep(o) { list.push(o); return o; },
    mat(c, o) { const k = c + JSON.stringify(o || {}); if (!mats.has(k)) mats.set(k, lit(c, o)); return mats.get(k); },
    box(w, h, d, c, x = 0, y = 0, z = 0, o) { return mesh(new THREE.BoxGeometry(w, h, d), c.isMaterial ? c : B.mat(c, o), x, y, z); },
    cyl(r0, r1, h, c, x = 0, y = 0, z = 0, o, seg = 16) { return mesh(new THREE.CylinderGeometry(r1, r0, h, seg), c.isMaterial ? c : B.mat(c, o), x, y, z); },
    ball(r, c, x = 0, y = 0, z = 0, o, seg = 14) { return mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1)), c.isMaterial ? c : B.mat(c, o), x, y, z); },
    group(...kids) { const G = new THREE.Group(); if (kids.length) G.add(...kids); return G; },
    async pbr(geo, name, tint, x = 0, y = 0, z = 0) { const m = await pbr(geo, name, tint); m.position.set(x, y, z); m.userData.shared = true; return m; },
    free() { for (const o of list) { o.traverse(c => { if (c.userData.shared) { c.geometry.dispose(); c.userData.keep = true; } }); dispose(o, true); } for (const m of mats.values()) m.dispose(); list.length = 0; },
  };
  return B;
}

// Nobody stands across the face a scripted close shot is about.
function unclutter(S, g) {
  const sub = g.cam?.subject; if (!sub || S.cine) return;
  const p = S.pos, a = S.at, fx = a.x - p.x, fz = a.z - p.z, L = Math.hypot(fx, fz) || 1;
  for (const id in S.figs) {
    const F = S.figs[id]; if (F.a === sub || F.a.hidden || F.f.animal) continue;
    const px = F.head.x - p.x, pz = F.head.z - p.z, t = (px * fx + pz * fz) / L, off = Math.abs(px * fz - pz * fx) / L;
    if (t > -0.3 && t < L - 0.3 && off < 0.3 + t * 0.22) F.f.root.visible = false;
  }
}

// g.vars.key = { i, c, side, up, dist, r }
export function keyLight(S, g) {
  const K = g.vars.key;
  if (!K) { if (S._ek) S._ek.off = true; return; }
  if (!S._ek || !S.v.extraLights.includes(S._ek)) S._ek = S.v.addLight([0, 0, 0], K.c || '#ffd8b0', 0, K.r || 7, 'fill');
  const L = S._ek, at = S.shot?.who ? S.headOf(S.shot.who) : S.at, p = S.pos;
  let dx = p.x - at.x, dz = p.z - at.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const d = Math.min(K.dist || 2, l), s = K.side ?? 0.9;
  L.off = false; L.i = K.i; L.c = K.c || '#ffd8b0'; L.r = K.r || 7;
  L.p = [at.x + dx * d - dz * s, at.y + (K.up ?? 0.6), at.z + dz * d + dx * s];
}

// A tumbler whose contents follow p.data.fill (0..1) and p.data.mix (0 clear .. 1 creamy).
export function tumbler(B) {
  const G = new THREE.Group();
  const glass = mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.11, 18, 1, true), new THREE.MeshStandardMaterial({ color: '#cfe0e8', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.3, side: THREE.DoubleSide, depthWrite: false }), 0, 0.055, 0);
  glass.castShadow = false; glass.renderOrder = 3;
  const base = B.cyl(0.036, 0.037, 0.012, '#b8c8d0', 0, 0.006, 0, { roughness: 0.1, transparent: true, opacity: 0.5 });
  const liq = mesh(new THREE.CylinderGeometry(0.039, 0.034, 0.09, 18), lit('#ffffff', { roughness: 0.2 }), 0, 0.05, 0); liq.castShadow = false;
  const ice = B.group(...[[0.012, 0, 0.01], [-0.014, 0.012, -0.006], [0.004, 0.02, -0.014]].map(([x, y, z], i) => { const c = B.box(0.026, 0.026, 0.026, '#dfeef5', x, y, z, { roughness: 0.15 }); c.rotation.set(i, i * 2, 0.4); return c; }));
  const stream = mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.2, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }), 0, 0.18, 0);
  G.add(base, liq, ice, glass, stream);
  // the bottle in hand, tipped over the rim
  const hand = new THREE.Group(); hand.position.set(0, 0.2, -0.02); G.add(hand);
  const bottle = (c, lab) => { const o = B.group(B.cyl(0.03, 0.03, 0.14, c, 0, -0.15, 0, { roughness: 0.15 }), B.cyl(0.03, 0.012, 0.05, c, 0, -0.055, 0, { roughness: 0.15 }), B.cyl(0.012, 0.012, 0.03, c, 0, -0.015, 0), B.cyl(0.031, 0.031, 0.07, lab, 0, -0.15, 0)); return o; };
  const src = [bottle('#c8d8e0', '#b02020'), bottle('#2a1408', '#e0b040'), B.group(B.box(0.06, 0.14, 0.06, '#f0eee6', 0, -0.08, 0), B.box(0.062, 0.05, 0.062, '#2a5ab0', 0, -0.08, 0))];
  hand.add(...src);
  const c = new THREE.Color();
  G.userData.update = (dt, p) => {
    const f = p.data.fill || 0; liq.visible = f > 0.01; liq.scale.y = Math.max(0.01, f); liq.position.y = 0.012 + 0.045 * f;
    liq.material.color.copy(c.set(p.data.color || '#c8a888'));
    ice.position.y = 0.03 + 0.07 * f; ice.visible = p.data.ice !== false;
    const D = p.data; src.forEach((o, i) => (o.visible = D.from === i)); hand.rotation.x = 1.0 + (D.tilt || 0) * 1.0; hand.position.set(0, 0.27 - (D.tilt || 0) * 0.05, -0.12 + (D.tilt || 0) * 0.1);
    stream.visible = !!p.data.pour; if (p.data.pour) stream.material.color.set(p.data.pour);
  };
  return G;
}

// Wraps a chapter's module with the shared pieces.
export function chapter(make = () => ({})) {
  return (S, g) => {
    const B = bag(S), m = make(S, g, B) || {};
    return {
      ...m,
      update(dt, S, g) { grips(S, g); m.update?.call(this, dt, S, g); },
      async load(S, g) { await loadPoses(); await m.load?.call(this, S, g); },
      build: { tumbler: () => B.keep(tumbler(B)), ...m.build },
      after(dt, S, g) { unclutter(S, g); keyLight(S, g); m.after?.(dt, S, g); },
      dispose(S, g) { m.dispose?.(S, g); if (S._ek) { S.v.removeLight(S._ek); S._ek = null; } B.free(); },
    };
  };
}
export default chapter();
