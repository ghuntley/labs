// Hunters, falling hazards, food and feasts. Models face +z, feet on y = 0.
import * as THREE from 'three';
import { loft, sheet, tube, merge, sphG, rbox, boxG, cylG, lathe, tint, mat4, V, lumpy, scaleUV } from './geo.js';
import { tex, once, softDot } from './tex.js';
import { patch } from './atmos.js';
import { rng, clamp, ease, T } from './tuning.js';

const C = (c) => new THREE.Color(c);
const paint = (g, c) => tint(g, (x, y, z, a, b, d, col) => { col.set(c); });
const ell = (rx, ry, rz, x, y, z, c, seg = 14, rot) => {
  const g = sphG(1, seg, Math.max(6, (seg * 0.7) | 0)).scale(rx, ry, rz);
  if (rot) g.applyMatrix4(mat4(0, 0, 0, ...rot));
  g.translate(x, y, z); return c === undefined ? g : paint(g, c);
};
const limb = (pts, r0, r1, c, seg = 6, rs = 6) => paint(tube(pts, t => r0 + (r1 - r0) * t, seg, rs), c);
const std = (o = {}) => once('cs' + JSON.stringify(o), () => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, ...o })));
const skin = (o = {}) => once('ck' + JSON.stringify(o), () => { const t = tex('skin'); return patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: t.map, normalMap: t.normalMap, roughnessMap: t.ormMap, roughness: 1, ...o })); });
function part(parent, list, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(Array.isArray(list) ? merge(list) : list, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
const pivot = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const eyeMat = () => once('eyeMat', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.2 }));
const eye = (r, x, y, z, iris, s, slit) => [ell(r, r, r, x, y, z, iris, 12), ell(r * 0.62, slit ? r * 0.3 : r * 0.62, r * 0.62, x + s * r * 0.45, y + r * 0.05, z + r * 0.45, 0x050505, 10)];

// ------------------------------------------------------------------ hunters
function toad() {
  const g = new THREE.Group(), body = pivot(g, 0, 0, 0), M = skin({ roughness: 0.9 });
  const top = C(0xa08a50), belly = C(0xe0d0a8), dark = C(0x6a5434);
  const trunk = loft(20, 18, t => {
    const k = Math.sin(Math.PI * (0.04 + t * 0.94)) ** 0.55;
    return { z: -6 + t * 12.5, w: (5.2 - t * 1.6) * k + 0.1, h: (3.6 - t * 0.8) * k + 0.1, hb: 2.2 * k + 0.1, y: 3.2 + t * 1.6 };
  }, { color: (u, v, c) => { const up = -Math.cos(v * 6.2832); c.copy(belly).lerp(top, clamp(up * 2 + 0.6, 0, 1)); if (up > 0.9) c.lerp(belly, 0.3); } });
  scaleUV(trunk, 2, 2);
  const jaw = loft(10, 12, t => { const k = Math.sin(Math.PI * (0.3 + t * 0.7)) ** 0.6; return { z: t * 4.5, w: 3.3 * k, h: 0.5, hb: 1.1 * k, y: 0 }; }, { color: (u, v, c) => c.copy(belly) });
  part(body, [trunk, ell(1.1, 0.8, 1.8, 2.3, 6.6, 1.2, 0xb08a50), ell(1.1, 0.8, 1.8, -2.3, 6.6, 1.2, 0xb08a50), ell(1.3, 1.1, 1.3, 2.1, 6.9, 3.6, top), ell(1.3, 1.1, 1.3, -2.1, 6.9, 3.6, top)], M);
  const jawP = pivot(body, 0, 3.9, 2); part(jawP, jaw, M);
  const throat = part(body, ell(2.4, 1.4, 2.2, 0, 0, 0, 0xd8c8a0), M, 0, 3.2, 3);
  part(body, [...eye(1.05, 2.5, 7.2, 3.9, 0xd89a20, 1, true), ...eye(1.05, -2.5, 7.2, 3.9, 0xd89a20, -1, true)], eyeMat());
  const legs = [];
  for (const s of [-1, 1]) {
    const hind = pivot(body, s * 3.6, 3, -3.5);
    part(hind, [limb([[0, 0, 0], [s * 2.4, 0.8, 2.5], [s * 2.6, 0, 4.5]], 1.9, 1.3, top), limb([[s * 2.6, 0, 4.5], [s * 2.2, -1.5, 2], [s * 1.8, -2.6, -0.5]], 1.3, 0.8, top),
      ...[0, 1, 2, 3].map(i => limb([[s * 1.8, -2.6, -0.5], [s * (1.6 + i * 0.7), -2.8, 2.5], [s * (1.4 + i * 1.1), -2.9, 4.6 - Math.abs(i - 1.5) * 0.5]], 0.5, 0.25, dark, 4, 4))], M);
    const front = pivot(body, s * 3, 3.2, 2.6);
    part(front, [limb([[0, 0, 0], [s * 1.6, -1.2, 0.4], [s * 1.3, -3, 1.8]], 1.1, 0.7, top), ...[0, 1, 2].map(i => limb([[s * 1.3, -3, 1.8], [s * (0.6 + i * 0.8), -3.1, 3.2]], 0.35, 0.2, dark, 2, 4))], M);
    legs.push({ hind, front, s });
  }
  const tongue = part(body, paint(tube([[0, 0, 0], [0, 0, 1]], 0.5, 2, 6), 0xd86a78), std({ roughness: 0.3 }), 0, 4, 5.5); tongue.visible = false;
  let hop = 0;
  return { g, h: 9, update(dt, st) {
    hop += dt * st.speed * 0.35;
    const mv = clamp(st.speed / 8, 0, 1), ph = Math.max(0, Math.sin(hop));
    let y = ph * 2.2 * mv, sq = 0, pitch = -Math.cos(hop) * 0.12 * mv, ext = ph * mv;
    if (st.state === 'wind') { sq = st.k; pitch = 0.12 * st.k; }
    if (st.state === 'lunge') { y = Math.sin(st.k * Math.PI) * 4; ext = 1; pitch = -0.3 + st.k * 0.5; }
    if (st.state === 'notice') y = Math.abs(Math.sin(st.t * 10)) * 0.6;
    body.position.y = y - sq * 0.8; body.rotation.x = pitch;
    body.scale.set(1 + sq * 0.1, 1 - sq * 0.18, 1 + ext * 0.1);
    throat.scale.setScalar(1 + Math.sin(st.time * (st.state === 'patrol' ? 5 : 14)) * 0.18);
    for (const l of legs) { l.hind.rotation.x = ext * 0.9; l.hind.rotation.y = l.s * ext * 0.5; l.front.rotation.x = -ext * 0.6; }
    const open = st.state === 'lunge' ? 1 : st.state === 'wind' ? st.k * 0.3 : 0;
    jawP.rotation.x += (open * 0.6 - jawP.rotation.x) * ease(25, dt);
    tongue.visible = st.state === 'lunge'; tongue.scale.z = 2 + Math.sin(st.k * Math.PI) * 7;
  } };
}

function pigeon() {
  const g = new THREE.Group(), root = pivot(g, 0, 0, 0), body = pivot(root, 0, 7, 0), M = std({ roughness: 0.8 });
  root.scale.setScalar(0.72);
  const grey = C(0x9aa2b2), dk = C(0x5a6070), neck = C(0x4a8a78), purp = C(0x7a5a8a);
  const trunk = loft(20, 18, t => { const k = Math.sin(Math.PI * (0.1 + t * 0.9)) ** 0.6; return { z: -9 + t * 15.5, w: 4.4 * k * (0.55 + t * 0.7), h: 4.3 * k * (0.55 + t * 0.75), y: -1.2 + t * 3 }; },
    { color: (u, v, c) => c.copy(dk).lerp(grey, clamp(u * 1.6, 0, 1)) });
  const tail = [];
  for (let i = -3; i <= 3; i++) tail.push(tint(rbox(1.8, 0.4, 9, 0.15, 1).translate(0, 0, -4).rotateY(i * 0.13).translate(0, -1.6, -7), (x, y, z, a, b, c, col) => col.copy(z < -13.5 ? C(0x25282e) : dk)));
  part(body, [trunk, ...tail], M);
  const head = pivot(body, 0, 3, 4);
  part(head, [tint(tube([[0, -2.5, -1.5], [0, 1.5, 0.4], [0, 5.2, 1.3]], t => 3.9 - t * 2.1, 10, 14), (x, y, z, a, b, c, col) => col.copy(grey).lerp(y > 1.5 ? purp : neck, clamp(1 - Math.abs(y - 1.5) / 2.5, 0, 1))),
    ell(2.1, 2.1, 2.5, 0, 6, 1.6, 0x7a8292, 16), paint(new THREE.ConeGeometry(0.6, 2.6, 8).rotateX(Math.PI / 2 + 0.2).translate(0, 5.6, 4.8), 0x3a3434), ell(0.6, 0.45, 0.7, 0, 6.3, 3.9, 0xe8e4e0, 8)], M);
  part(head, [...eye(0.6, 1.75, 6.5, 2.4, 0xff7a10, 1), ...eye(0.6, -1.75, 6.5, 2.4, 0xff7a10, -1)], eyeMat());
  const wings = [-1, 1].map(s => {
    const w = pivot(body, s * 3.4, 2.2, 2.5), list = [tint(loft(12, 10, t => { const k = Math.sin(Math.PI * (0.05 + t * 0.93)) ** 0.7; return { z: -13 + t * 14, w: 1.1 * k + 0.05, h: 3.3 * k * (0.5 + t * 0.6) + 0.05, y: -3 + t * 1.8, x: s * (0.2 + t * 0.9) }; }),
      (x, y, z, a, b, c, col) => col.set(z < -9 ? 0x4a4e5a : (z > -6.5 && z < -5.3) || (z > -4 && z < -3) ? 0x2c2e36 : 0xa8b0c0))];
    part(w, list, M); return { w, s };
  });
  const legs = [-1, 1].map(s => {
    const l = pivot(root, s * 1.8, 4.5, 0);
    part(l, [ell(1.3, 1.6, 1.4, 0, 0, 0, grey, 8), limb([[0, 0, 0], [0, -4.2, 0.3]], 0.45, 0.38, 0xc8606a), ...[-0.5, 0, 0.5, 3.14].map(a => limb([[0, -4.2, 0.3], [Math.sin(a) * 2.6, -4.3, 0.3 + Math.cos(a) * 2.6]], 0.3, 0.18, 0xc8606a, 2, 4))], M);
    return { l, s };
  });
  let ph = 0, flap = 0;
  return { g, h: 13, update(dt, st) {
    ph += dt * st.speed * 0.7;
    const mv = clamp(st.speed / 6, 0, 1);
    let pitch = 0, y = 7 + Math.abs(Math.sin(ph)) * 0.4 * mv, hz = Math.sin(ph * 2) * 1.2 * mv, open = 0;
    if (st.state === 'patrol' && mv < 0.5) pitch = Math.max(0, Math.sin(st.time * 3)) * 0.5;
    if (st.state === 'notice') { y += 1; hz = -0.5; }
    if (st.state === 'wind') { pitch = -0.25 * st.k; hz = -2 * st.k; open = st.k * 0.8; y -= st.k; }
    if (st.state === 'lunge') { pitch = 0.75; hz = 3; open = 1; y -= 2; }
    if (st.state === 'flee') { open = 1; y += 5; }
    if (st.state === 'chase') { pitch = 0.2; open = 0.25; }
    flap += (open - flap) * ease(12, dt);
    body.position.y += (y - body.position.y) * ease(18, dt); body.rotation.x += (pitch - body.rotation.x) * ease(14, dt);
    head.position.z = 4 + hz; head.rotation.x = -body.rotation.x * 0.5;
    for (const { w, s } of wings) { w.rotation.order = 'ZYX'; w.rotation.set(0, -s * flap * 1.2, s * flap * (0.3 + Math.sin(st.time * 28) * 0.6)); w.children[0].rotation.z = s * flap * 1.3; }
    for (const { l, s } of legs) { l.rotation.x = Math.sin(ph + (s > 0 ? 0 : Math.PI)) * 0.6 * mv; l.position.y = Math.max(4.5, body.position.y - 2.5); }
  } };
}

function centipede() {
  const g = new THREE.Group(), M = std({ roughness: 0.3, metalness: 0.15 });
  const N = 14, segs = [];
  const segG = once('centSeg', () => merge([ell(2.3, 1.0, 1.5, 0, 0, 0, 0x8a3410, 12), ell(2.0, 0.5, 1.3, 0, -0.7, 0, 0xc89a50, 8), ell(2.36, 0.9, 0.3, 0, 0.12, -1.0, 0x3a1406, 8)]));
  const legG = once('centLeg', () => merge([limb([[0, 0, 0], [1.8, 0.9, 0], [3.4, -1.6, -0.6]], 0.28, 0.1, 0xd8a040, 5, 4)]));
  for (let i = 0; i < N; i++) {
    const s = pivot(g, 0, 1.8, -i * 2.1), k = i > N - 4 ? 1 - (i - (N - 4)) * 0.15 : 1;
    part(s, segG, M).scale.setScalar(k);
    const ls = [-1, 1].map(d => { const l = part(s, legG, M, d * 1.8 * k, -0.2, 0); l.scale.x = d; return l; });
    segs.push({ s, ls, p: V(0, 0, -i * 2.1) });
  }
  const head = segs[0].s;
  part(head, [ell(2.2, 1.1, 2, 0, 0.1, 1.6, 0x5a1a08), ...[-1, 1].flatMap(d => [limb([[d * 1.2, -0.5, 2.6], [d * 1.8, -0.6, 4], [d * 0.4, -0.4, 4.8]], 0.5, 0.1, 0x1a0a04), limb([[d * 0.8, 0.6, 3], [d * 3, 2.5, 6], [d * 5, 2, 9]], 0.18, 0.06, 0xc87a30, 8, 4)])], M);
  part(segs[N - 1].s, [-1, 1].map(d => limb([[d * 0.8, 0, -1], [d * 2.5, 0.5, -5], [d * 3.5, 0.2, -8]], 0.3, 0.1, 0xd8a040)), M);
  let ph = 0, init = false;
  const w = V(), inv = new THREE.Matrix4();
  return { g, h: 6, update(dt, st) {
    ph += dt * (4 + st.speed * 1.2);
    g.updateMatrixWorld(true); inv.copy(g.matrixWorld).invert();
    const rear = st.state === 'wind' ? st.k : st.state === 'notice' ? 0.6 : st.state === 'lunge' ? 0.3 : 0;
    segs.rear = (segs.rear || 0) + (rear - (segs.rear || 0)) * ease(10, dt);
    const hp = w.set(0, 0, 2).applyMatrix4(g.matrixWorld);
    if (!init || segs[0].p.distanceTo(hp) > 40) { segs.forEach((q, i) => q.p.set(0, 0, 2 - i * 2.1).applyMatrix4(g.matrixWorld)); init = true; }
    segs[0].p.copy(hp);
    for (let i = 1; i < N; i++) { const a = segs[i - 1].p, b = segs[i].p; w.subVectors(b, a); const d = w.length() || 1; b.copy(a).addScaledVector(w, 2.1 / d); }
    let prev = null;
    segs.forEach((q, i) => {
      q.s.position.copy(q.p).applyMatrix4(inv);
      if (prev) { const yaw = Math.atan2(prev.x - q.s.position.x, prev.z - q.s.position.z); q.s.rotation.y = yaw; if (i === 1) segs[0].s.rotation.y = yaw * 0.5; }
      prev = q.s.position;
      q.s.position.x += Math.sin(ph * 0.5 - i * 0.6) * 0.5;
      const lift = Math.max(0, 1 - i / 6);
      q.s.position.y = 1.8 + lift * lift * segs.rear * 7;
      q.s.rotation.x = -lift * segs.rear * 0.8;
      q.ls.forEach((l, j) => { l.rotation.y = Math.sin(ph * 1.5 - i * 0.8 + j * Math.PI) * 0.5; });
    });
  } };
}

function crab() {
  const g = new THREE.Group(), body = pivot(g, 0, 4, 0), M = skin({ roughness: 0.7 });
  const red = C(0xb8402a), pale = C(0xe8c8a0);
  const shell = tint(lumpy(sphG(1, 24, 14), 0.06, 3, 2).scale(6.5, 2.8, 4.8), (x, y, z, a, b, c, col) => col.copy(pale).lerp(red, clamp(y * 0.8 + 0.6, 0, 1)));
  const spikes = []; for (let i = -4; i <= 4; i++) { const a = i * 0.3; spikes.push(paint(new THREE.ConeGeometry(0.5, 1.4, 5).rotateX(Math.PI / 2).rotateY(a).translate(Math.sin(a) * 6.3, 0.3, Math.cos(a) * 4.7), red)); }
  part(body, [shell, ...spikes, limb([[1.3, 1.5, 3.8], [1.6, 3.4, 4.4]], 0.4, 0.35, red), limb([[-1.3, 1.5, 3.8], [-1.6, 3.4, 4.4]], 0.4, 0.35, red)], M);
  part(body, [ell(0.6, 0.7, 0.6, 1.6, 3.7, 4.5, 0x0a0a0a, 8), ell(0.6, 0.7, 0.6, -1.6, 3.7, 4.5, 0x0a0a0a, 8)], eyeMat());
  const legs = [], claws = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const l = pivot(body, s * 5, -0.5, 1.5 - i * 2.2); l.rotation.y = s * (i - 0.6) * 0.4;
      part(l, [limb([[0, 0, 0], [s * 3.5, 2, 0]], 0.8, 0.65, red, 3), limb([[s * 3.5, 2, 0], [s * 6, -0.5, 0], [s * 6.8, -3.5, 0]], 0.65, 0.1, 0xc8603a, 5)], M);
      legs.push({ l, s, i });
    }
    const c = pivot(body, s * 3.8, 0, 3.5);
    part(c, [limb([[0, 0, 0], [s * 3, 0.5, 2.5], [s * 2, 1, 4.5]], 0.9, 1.1, red), ell(1.7, 1.9, 2.8, s * 1.4, 1.2, 6.2, red), limb([[s * 1.2, 0.4, 8], [s * 0.6, 0.2, 10], [s * 0.1, 0.6, 11]], 0.8, 0.1, 0x3a1a14)], M);
    const pin = pivot(c, s * 1.3, 2, 8.2); part(pin, [limb([[0, 0, 0], [-s * 0.5, 0.3, 1.8], [-s * 1.1, -0.6, 2.8]], 0.7, 0.1, 0x3a1a14)], M);
    claws.push({ c, pin, s });
  }
  let ph = 0, up = 0;
  return { g, h: 10, update(dt, st) {
    ph += dt * (2 + st.speed);
    const mv = clamp(st.speed / 6, 0, 1);
    const want = st.state === 'wind' ? 1 : st.state === 'notice' || st.state === 'chase' ? 0.6 : 0;
    up += (want - up) * ease(10, dt);
    const lunge = st.state === 'lunge' ? Math.sin(st.k * Math.PI) : 0;
    body.position.y = 4 + Math.sin(ph * 2) * 0.2 * mv + up * 1; body.rotation.x = -up * 0.3 + lunge * 0.5;
    for (const { l, s, i } of legs) { const p = ph + i * 2 + (s > 0 ? 0 : 3); l.rotation.z = s * Math.max(0, Math.sin(p)) * 0.3 * mv; l.position.z = 1.5 - i * 2.2 + Math.cos(p) * 0.6 * mv; }
    for (const { c, pin, s } of claws) {
      c.rotation.x = -up * 0.9 + lunge * 0.9 + Math.sin(st.time * 3 + s) * 0.08; c.rotation.y = s * (up * 0.4 - lunge * 0.6);
      pin.rotation.x = -(0.2 + 0.4 * Math.abs(Math.sin(st.time * (4 + up * 10) + s))) * (1 - lunge);
    }
  } };
}
export const makeHunter = kind => ({ toad, pigeon, centipede, crab })[kind]();

// ------------------------------------------------------------------ slams
// Each returns { g, set(k, after) } where k: 0..1 through the warning, after: seconds since impact (<0 before).
const fallY = (k, after, H = 70) => {
  if (after < 0) { const d = clamp((k - 0.72) / 0.28, 0, 1); return H * (1 - d * d) + (1 - k) * 10; }
  const lift = clamp((after - T.slamHoldSec) / 0.6, 0, 1); return lift * lift * H * 1.3;
};
function trowel(r) {
  const g = new THREE.Group(), inner = pivot(g, 0, 0, 0);
  const blade = sheet(8, 8, (u, v, p) => { const w = Math.sin(Math.PI * Math.min(1, 0.25 + u * 0.75)) * r * 0.95 * (u < 0.1 ? 0.6 + u * 4 : 1), s = v * 2 - 1; p.set(s * w, s * s * 2.5 + 0.5, (u - 0.5) * r * 2.6); });
  const metal = std({ metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide });
  part(inner, [paint(blade, 0xb8bcc0), limb([[0, 1, -r * 1.2], [0, 2, -r * 1.6], [0, 7, -r * 1.8], [0, 9, -r * 2.1]], 0.9, 0.9, 0x888c90)], metal);
  part(inner, [paint(lathe([[0, 0], [1.8, 0], [2.4, 4], [2.2, 14], [2.6, 17], [0, 18]], 14).rotateX(-1.2).translate(0, 9, -r * 2.1), 0x9a6a3a)], std({ roughness: 0.6 }));
  return { g, set(k, a) { inner.position.y = fallY(k, a); inner.rotation.x = a < 0 ? 0.5 * (1 - k * k) + 0.05 : 0.05; } };
}
function shoe(r) {
  const g = new THREE.Group(), inner = pivot(g, 0, 0, 0);
  const geo = once('shoeG', () => {
    const L = 30, W = 6.2;
    const end = t => Math.sqrt(Math.max(0.02, 1 - Math.max(0, Math.abs(t - 0.5) * 2 - 0.72) ** 2 / 0.0784));
    const wid = t => W * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, t * 0.75 + 0.05))) * (1 - 0.12 * Math.exp(-(((t - 0.38) / 0.1) ** 2))) * end(t);
    const hgt = t => (t < 0.4 ? 9.5 : 9.5 - 6 * Math.min(1, (t - 0.4) / 0.45) ** 0.8) * (0.35 + 0.65 * end(t));
    const sole = loft(32, 20, t => ({ z: (t - 0.5) * L, w: wid(t) * 1.05, h: 1.3, hb: 1.3, y: 1.3 + Math.max(0, t - 0.8) * 6 }), { e: 5, color: (u, v, c) => c.set(Math.cos(v * 6.2832) > 0.3 ? 0x2a2624 : 0xb8b0a4) });
    const upper = loft(60, 24, t => ({ z: (t - 0.5) * L * 0.97, w: wid(t), h: hgt(t), hb: 0.4, y: 2.4 + Math.max(0, t - 0.8) * 6 }), { e: 2.4,
      color: (u, v, c) => c.set(u < 0.14 ? 0x4a1c1c : u > 0.8 ? 0x3a3f4a : 0x7a2a26) });
    const list = [sole, upper];
    // Side stripes that hug the upper.
    const on = (t, k, sx) => { const a = k * Math.PI / 2, ex = Math.cos(a) ** (2 / 2.4), ey = Math.sin(a) ** (2 / 2.4); return [sx * (wid(t) * ex + 0.05), 2.4 + hgt(t) * ey, (t - 0.5) * L * 0.97]; };
    for (const sx of [-1, 1]) for (const o of [0, 0.09]) list.push(paint(tube([0.08, 0.2, 0.35, 0.5, 0.62].map(k => on(0.56 + o - k * 0.28, k, sx)), 0.55, 10, 6), 0xc8c0b0));
    for (let i = 0; i < 5; i++) { const t = 0.46 + i * 0.06; list.push(paint(rbox(5.4, 0.7, 0.8, 0.3, 1).rotateX(0.5).translate(0, 2.5 + hgt(t), (t - 0.5) * L), 0xd8d4cc)); }
    list.push(paint(cylG(4.3, 4.2, 10, 16).translate(0, 14, -L * 0.27), 0x9a9a9a), paint(lathe([[5.6, 15], [6.2, 16], [6, 30], [7, 80], [9, 200]], 18).translate(0, 0, -L * 0.27), 0x27324a));
    return merge(list);
  });
  part(inner, geo, std({ roughness: 0.75 }));
  return { g, set(k, a) { inner.position.y = fallY(k, a, 80); inner.rotation.x = a < 0 ? -0.35 * (1 - k) : 0; } };
}
function boltGeo(seed, len, spread, n = 5) {
  const r = rng(seed), list = [];
  for (let b = 0; b < n; b++) {
    const pts = []; let x = 0, z = 0; const a = r() * 6.28, out = b ? spread * (0.4 + r() * 0.6) : 0;
    for (let i = 0; i <= 12; i++) { const t = i / 12; x += (r() - 0.5) * 5; z += (r() - 0.5) * 5; pts.push([x * (1 - Math.abs(t - 0.5) * 2) * 0.8 + Math.cos(a) * out * t, len * (1 - t), z * (1 - Math.abs(t - 0.5) * 2) * 0.8 + Math.sin(a) * out * t]); }
    list.push(tube(pts, b ? 0.25 : 0.55, 24, 4, { tension: 0 }));
  }
  return merge(list);
}
export const glowMat = (c, k = 4, o = {}) => new THREE.MeshBasicMaterial({ color: C(c).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...o });
function arc(r) {
  const g = new THREE.Group();
  const geos = once('bolts', () => [1, 2, 3].map(i => boltGeo(i, 90, 8)));
  const m = glowMat(0x80c0ff, 6), bolt = new THREE.Mesh(geos[0], m); g.add(bolt);
  const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: C(0x80b8ff).multiplyScalar(4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); g.add(orb);
  const pre = new THREE.Mesh(geos[1], glowMat(0x60a0ff, 2)); pre.scale.set(0.6, 0.12, 0.6); g.add(pre);
  return { g, dispose() { m.dispose(); orb.material.dispose(); pre.material.dispose(); }, set(k, a) {
    const f = Math.floor((k * 40 + a * 40));
    bolt.geometry = geos[Math.abs(f) % 3];
    if (a < 0) { bolt.visible = false; pre.visible = k > 0.3 && f % 3 !== 0; pre.rotation.y = f; orb.position.y = 60 - k * 20; orb.scale.setScalar(6 + k * 16); orb.material.opacity = k; }
    else { pre.visible = false; const o = clamp(1 - a / 0.45, 0, 1); bolt.visible = o > 0; m.opacity = o; bolt.rotation.y = f * 1.7; orb.position.y = 3; orb.scale.setScalar(r * 4 * (0.5 + o)); orb.material.opacity = o; }
  } };
}
function tentacle(r) {
  const g = new THREE.Group(), inner = pivot(g, 0, 0, 0);
  const geo = once('tentacle', () => {
    const pts = [[0, 3, r * 0.9], [2, 3.5, 0], [-1, 5, -r], [0, 14, -r * 2], [4, 34, -r * 2.6], [0, 70, -r * 3], [-6, 120, -r * 3]];
    const curve = new THREE.CatmullRomCurve3(pts.map(p => V(...p)));
    const R = t => 1.5 + t * 9;
    const list = [tube(curve, R, 40, 12, { color: (t, c) => c.setRGB(0.55 - t * 0.2, 0.16, 0.2 + t * 0.05) })];
    for (let i = 1; i < 26; i++) { const t = i / 40, p = curve.getPointAt(t), rr = R(t); for (const s of [-1, 1]) list.push(ell(rr * 0.3, rr * 0.3, rr * 0.3, p.x + s * rr * 0.55, p.y - rr * 0.7, p.z + rr * 0.3, 0xe8b8a8, 8)); }
    return scaleUV(merge(list), 3, 12);
  });
  part(inner, geo, once('tentM', () => skin({ roughness: 0.6 })));
  return { g, set(k, a) { inner.position.y = fallY(k, a, 70); inner.rotation.x = a < 0 ? -0.8 * (1 - k * k * k) : 0; inner.scale.setScalar(1); } };
}
export const makeSlam = (kind, r) => ({ trowel, shoe, arc, tentacle })[kind](r);

// ------------------------------------------------------------------ food
export function crumbGeo(kind) {
  return once('crumb' + kind, () => {
    switch (kind) {
      case 'seeds': return merge([0, 1, 2].map(i => loft(8, 10, t => { const k = Math.sin(Math.PI * t) ** 0.7; return { z: -0.8 + t * 1.6, w: 0.42 * k * (1.25 - t * 0.6) + 0.02, h: 0.26 * k + 0.02, y: 0 }; },
        { color: (u, v, c) => c.setRGB(0.75 - 0.25 * Math.sin(v * 31.4) ** 2, 0.5 - 0.18 * Math.sin(v * 31.4) ** 2, 0.22) }).applyMatrix4(mat4(Math.cos(i * 2.1) * 0.35, i * 0.12, Math.sin(i * 2.1) * 0.35, -0.9, i * 2.1, 0))));
      case 'fries': return merge([paint(rbox(0.7, 0.7, 2.8, 0.15, 1), 0xf0c050).rotateY(0.3), paint(rbox(0.65, 0.65, 2.2, 0.15, 1).rotateY(-0.6).translate(0.2, 0.5, 0), 0xe8a838)]);
      case 'sugar': return merge([paint(rbox(1.1, 1.1, 1.1, 0.15, 1).rotateY(0.4), 0xffffff), paint(rbox(0.8, 0.8, 0.8, 0.12, 1).rotateX(0.5).rotateY(1).translate(0.8, 0.3, 0.3), 0xfff0e0), paint(rbox(0.6, 0.6, 0.6, 0.1, 1).translate(-0.6, 0.5, -0.3), 0xffffff)]);
      default: return merge([0, 1, 2].map(i => paint(new THREE.CircleGeometry(0.9, 5).scale(1, 0.7, 1), [0xf08a50, 0xf0c060, 0xd86a48][i]).applyMatrix4(mat4(i * 0.5 - 0.5, i * 0.35, (i % 2) * 0.4, -1.2 + i * 0.5, i * 2, 0))));
    }
  });
}

export function feastModel(kind) {
  const g = new THREE.Group();
  const get = (k, f) => once('feast' + k, f);
  if (kind === 'fig') {
    const { a, b } = get(kind, () => ({
      a: tint(lathe([[0, 0], [2, 0.2], [3.4, 1.4], [3.7, 3], [3, 4.8], [1.6, 6.2], [0.7, 7.2], [0.5, 8], [0, 8]], 24), (x, y, z, nx, ny, nz, c) => { c.set(0x7a2e58).lerp(C(0x9aa04a), clamp((y - 4) / 3.2, 0, 1)); c.multiplyScalar(0.85 + 0.15 * Math.sin(Math.atan2(x, z) * 12)); }),
      b: limb([[0, 7.8, 0], [0.3, 9, 0], [0.9, 9.6, 0]], 0.4, 0.3, 0x6a5a30) }));
    const m = part(g, a, get('figM', () => std({ roughness: 0.55, emissive: 0x1a0810 }))); m.rotation.z = 0.25; part(m, b, get('figS', () => std()));
  } else if (kind === 'doughnut') {
    const { a, b } = get(kind, () => {
      const r = rng(4), sp = [];
      for (let i = 0; i < 40; i++) { const an = r() * 6.28, q = (r() - 0.5) * 1.8, R = 2.7 + Math.sin(q) * 1.5; sp.push(paint(boxG(0.18, 0.18, 0.7), [0xffffff, 0x40c0ff, 0xffe040, 0x60e080][i % 4]).applyMatrix4(mat4(Math.cos(an) * R, 1.4 + Math.cos(q) * 1.5, Math.sin(an) * R, 0, r() * 3, 0))); }
      return { a: paint(new THREE.TorusGeometry(2.7, 1.4, 14, 32).rotateX(Math.PI / 2).translate(0, 1.4, 0), 0xc88848),
        b: merge([paint(sheet(10, 48, (u, v, p) => { const an = v * 6.2832, wob = 1.25 + 0.25 * Math.sin(an * 9) + 0.1 * Math.sin(an * 23), q = (u * 2 - 1) * wob, R = 2.7 + Math.sin(q) * 1.47; p.set(Math.cos(an) * R, 1.4 + Math.cos(q) * 1.47, Math.sin(an) * R); }), 0xe88aa8), ...sp]) };
    });
    part(g, a, get('dM', () => std({ roughness: 0.8 }))); part(g, b, get('dI', () => std({ roughness: 0.3, side: THREE.DoubleSide })));
  } else if (kind === 'gummy') {
    const a = get(kind, () => merge([ell(2.4, 2.8, 1.9, 0, 3, 0, 0xffffff), ell(2.1, 1.9, 1.8, 0, 6.4, 0, 0xffffff), ell(0.9, 0.7, 0.8, 0, 6, 1.6, 0xffffff),
      ...[-1, 1].flatMap(s => [ell(0.8, 0.8, 0.6, s * 1.5, 8, 0, 0xffffff, 8), ell(0.9, 1.4, 0.9, s * 2.4, 4, 0.5, 0xffffff, 8, [0, 0, s * 0.6]), ell(1.1, 1.1, 1.4, s * 1.4, 1, 0.8, 0xffffff, 8)])]));
    part(g, a, get('gM', () => std({ color: 0xe8402a, roughness: 0.22, emissive: 0x901808, emissiveIntensity: 0.7 }))).scale.setScalar(0.8);
  } else {
    const a = get(kind, () => {
      const at = t => { const an = -0.6 + t * 4.4, R = 3.1 - t * 0.8; return V(Math.cos(an) * R, 0, Math.sin(an) * R); };
      const pts = []; for (let i = 0; i <= 12; i++) pts.push(at(i / 12));
      const body = tube(pts, t => (1.75 - t * 1.15) * (t < 0.06 ? 0.5 + t * 8 : 1) * (1 + 0.07 * Math.abs(Math.sin(t * 22))), 48, 14,
        { color: (t, c) => { const k = Math.abs(Math.sin(t * 22)); c.setRGB(0.85, 0.16 + 0.22 * (1 - k) ** 3, 0.06 + 0.14 * (1 - k) ** 3); } }).scale(1, 0.85, 1);
      const e = at(1), list = [body];
      for (const s of [-1, 0, 1]) list.push(ell(0.8, 0.18, 1.7, 0, 0, 1.4, 0xe8502e, 10).applyMatrix4(mat4(e.x, 0, e.z, 0, -3.8 + s * 0.55, 0)));
      return merge(list).translate(0, 1.5, 0);
    });
    part(g, a, get('pM', () => std({ roughness: 0.35, emissive: 0x200400 })));
  }
  return g;
}
