// Per-figure status effects (BODY_FX): shader channels plus small attachments built on demand.
import * as THREE from '../../vendor/three.module.min.js';
import { C } from './pose.js';

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
let shared;
function kit() {
  if (shared) return shared;
  const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.45 : 1, a = i / 10 * Math.PI * 2 + Math.PI / 2; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const puff = (() => { const n = 64, d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i / n - 0.5) * 2, y = (j / n - 0.5) * 2, r = Math.hypot(x, y), a = Math.max(0, 1 - r); const o = (j * n + i) * 4; d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = 255 * a * a * (0.75 + 0.25 * Math.sin(x * 9 + y * 7)); } const t = new THREE.DataTexture(d, n, n); t.needsUpdate = true; t.magFilter = t.minFilter = THREE.LinearFilter; return t; })();
  shared = {
    star: new THREE.ExtrudeGeometry(star, { depth: 0.3, bevelEnabled: false }).center(),
    starM: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.8, 0.4) }),
    drop: new THREE.SphereGeometry(1, 8, 6).scale(1, 1.5, 1), dropM: new THREE.MeshStandardMaterial({ color: '#bfe6ff', roughness: 0.05, metalness: 0.2, emissive: '#3060a0', emissiveIntensity: 0.6 }),
    link: new THREE.TorusGeometry(1, 0.32, 5, 10), linkM: new THREE.MeshStandardMaterial({ color: '#6a6c72', roughness: 0.45, metalness: 1 }),
    fly: new THREE.SphereGeometry(1, 5, 4), flyM: new THREE.MeshBasicMaterial({ color: '#111' }),
    puff,
  };
  return shared;
}

export class BodyFx {
  constructor(fig) { this.f = fig; this.v = {}; this.att = {}; this.t = 0; }
  val(k, F, dt, rate = 8) { const v = this.v[k] = damp(this.v[k] || 0, +F[k] || 0, rate, dt); return v < 0.002 ? (this.v[k] = 0) : v; }
  update(dt, a, F, fresh, ctx) {
    const f = this.f, U = f.U, d = fresh ? 10 : dt, info = f.info; this.t += dt;
    const flashK = f.sys.R?.settings?.flash ?? 1;
    const base = info.fx || {};
    const g = (k, r) => Math.max(this.val(k, F, d, r), base[k] || 0);
    const flash = g('flash', 40) * flashK, glow = Math.max(g('glow'), (f.P[C.glow] || 0) * 0.35), magic = g('magic', 6), wet = g('wet', 4);
    U.uFx0.value.set(flash, glow, magic, wet);
    U.uFx1.value.set(g('mud', 5), g('soot', 6), g('ghost', 5), Math.max(g('blush', 4), a.face === 'love' || a.face === 'sheepish' ? 0.35 : 0));
    const stink = g('stink', 3);
    U.uFx2.value.set(g('gloweyes', 8), f.face?.pupil || 0, stink, info.height);
    const frizz = g('frizz', 10);
    U.uFx3.value.set(frizz * (info.frizzK ?? 0.02) * info.height, info.height, this.t, f.seed % 10);
    // poof: vanish in a puff
    const poof = +F.poof || 0; this.v.poof = damp(this.v.poof || 0, poof, 14, d);
    const pv = this.v.poof; f.mesh.visible = pv < 0.6;
    if (Math.abs(poof - (this.lastPoof ?? poof)) > 0.3) this.puffT = 0.6; this.lastPoof = poof;
    if (pv > 0.01) { const s = Math.max(0.01, 1 - pv); f.inner.scale.multiplyScalar(s * (1 + Math.sin(pv * Math.PI) * 0.6)); }
    this.puffs(dt, pv);
    // nose, claws
    const nose = g('nose', 6); if (info.noseGrows) { const i = f.S.i('nose'); if (i >= 0) f.S.scale(i, 1, 1, 1 + nose * info.noseGrows); }
    const claws = g('claws', 20); for (const n of ['clawL', 'clawR']) { const i = f.S.i(n); if (i >= 0) f.S.scale(i, Math.max(0.01, claws)); }
    this.stars(g('dizzy', 6)); this.sweat(g('sweat', 4)); this.stink(stink); this.chains(+F.chained || 0);
  }
  headPos(out) { const f = this.f, s = f.sockets.head; if (s) { f.inner.updateMatrixWorld(true); s.getWorldPosition(out); return f.root.worldToLocal(out); } return out.set(0, f.height, 0); }
  group(k, make) { let g = this.att[k]; if (!g) { g = this.att[k] = make(); this.f.root.add(g); } g.visible = true; return g; }
  hide(k) { if (this.att[k]) this.att[k].visible = false; }
  stars(v) {
    if (!v) return this.hide('stars'); const K = kit(), r = (this.f.info.headR || this.f.height * 0.1);
    const g = this.group('stars', () => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) g.add(new THREE.Mesh(K.star, K.starM)); return g; });
    this.headPos(g.position); g.children.forEach((s, i) => { const a = this.t * 4 + i * 1.571; s.position.set(Math.cos(a) * r * 1.3, r * 0.4 + Math.sin(a * 2) * r * 0.15, Math.sin(a) * r * 1.3); s.scale.setScalar(r * 0.28 * v); s.rotation.set(0, -a, this.t * 3); });
  }
  sweat(v) {
    if (!v) return this.hide('sweat'); const K = kit(), r = (this.f.info.headR || this.f.height * 0.1);
    const g = this.group('sweat', () => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) g.add(new THREE.Mesh(K.drop, K.dropM)); return g; });
    this.headPos(g.position); g.children.forEach((s, i) => { const u = (this.t * 1.3 + i * 0.37) % 1, a = i * 2.4; const sp = r * (1 + u * 0.9); s.position.set(Math.cos(a) * sp, -r * 0.3 + r * (0.8 * u - 2.2 * u * u), Math.sin(a) * sp); s.scale.setScalar(r * 0.09 * v * (1 - u * 0.6)); });
  }
  sprites(k, n, color, opacity) { const K = kit(); return this.group(k, () => { const g = new THREE.Group(); g.userData.m = new THREE.SpriteMaterial({ map: K.puff, color, transparent: true, opacity, depthWrite: false }); for (let i = 0; i < n; i++) g.add(new THREE.Sprite(g.userData.m)); return g; }); }
  stink(v) {
    if (!v) { this.hide('stink'); return this.hide('flies'); } const H = this.f.height, K = kit();
    const g = this.sprites('stink', 7, '#9ab040', 0.3); g.userData.m.opacity = 0.32 * v;
    g.children.forEach((s, i) => { const u = (this.t * 0.45 + i / 7) % 1, a = i * 2.4 + u * 2; s.position.set(Math.cos(a) * H * 0.22, H * (0.3 + u * 0.9), Math.sin(a) * H * 0.22); s.scale.setScalar(H * 0.3 * Math.sin(u * Math.PI) + 0.001); });
    const fl = this.group('flies', () => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(K.fly, K.flyM); m.scale.setScalar(Math.max(0.008, H * 0.008)); g.add(m); } return g; });
    fl.children.forEach((m, i) => { const t = this.t * (3 + i * 0.7) + i * 9; m.position.set(Math.sin(t) * H * 0.25, H * (0.8 + 0.2 * Math.sin(t * 1.7 + i)), Math.cos(t * 1.3) * H * 0.25); });
  }
  puffs(dt, pv) {
    const hold = pv > 0.02 && pv < 0.98 ? 1 : 0; this.puffT = Math.max(0, (this.puffT || 0) - dt);
    if (!this.puffT && !hold) return this.hide('poof');
    const H = Math.max(this.f.height, 0.4), u = this.puffT ? 1 - this.puffT / 0.6 : pv;
    const g = this.sprites('poof', 10, '#e8e0f0', 0.8); g.userData.m.opacity = 0.85 * (1 - u * u);
    g.children.forEach((s, i) => { const a = i * 2.4, y = (i / 10); const r = H * (0.15 + 0.35 * u); s.position.set(Math.cos(a) * r, H * (0.15 + y * 0.75) + u * H * 0.1, Math.sin(a) * r); s.scale.setScalar(H * (0.35 + 0.3 * u)); });
  }
  chains(v) {
    if (v <= 0 || this.f.info.fx?.noChains) return this.hide('chains'); const K = kit(), f = this.f, I = f.info;
    const g = this.att.chains || (() => {
      const n = 44, m = new THREE.InstancedMesh(K.link, K.linkM, n), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
      const quad = f.rig.kind !== 'biped', r = (I.girth || f.height * 0.12) * 1.25, rz = Math.max(I.depth || r, r * 0.8) * 1.12, L = Math.max(0.012, f.height * 0.022);
      const bone = f.bones.spine || f.bones.chest || f.inner, bi = f.S.i(bone === f.bones.spine ? 'spine' : 'chest'), o = bi >= 0 ? f.S.rest[bi] : new THREE.Vector3();
      for (let i = 0; i < n; i++) { const u = i / n, a = u * Math.PI * 4; if (quad) { const c = I.girthC || [0, f.height * 0.55, 0]; p.set(Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + (u - 0.5) * r); e.set(i % 2 ? 0 : Math.PI / 2, 0, a + Math.PI / 2, 'ZXY'); }
        else { p.set(Math.sin(a) * (r + (I.shX || 0) * 0.35), (I.hipY + (I.shY - I.hipY) * (0.25 + u * 0.55)), Math.cos(a) * rz + 0.02); e.set(i % 2 ? Math.PI / 2 : 0, a, 0, 'YXZ'); }
        p.sub(o); M4.compose(p, q.setFromEuler(e), s.set(L * 1.5, L, L)); m.setMatrixAt(i, M4); }
      m.frustumCulled = false; m.castShadow = true; bone.add(m); this.att.chains = m; return m; })();
    g.visible = f.mesh.visible;
  }
  dispose() { for (const g of Object.values(this.att)) { g.removeFromParent(); g.userData.m?.dispose(); if (g.isInstancedMesh) g.dispose(); } this.att = {}; }
}
