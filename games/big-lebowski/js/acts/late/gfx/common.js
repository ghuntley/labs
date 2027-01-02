// Runtime graphics shared by the late chapters.
import * as THREE from '../../../gfx/three.js';

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

// Collects what a module makes so that one call frees it.
export function bag(S) {
  const items = [], undo = [];
  return {
    add(o) { S.add(o); items.push(o); return o; },
    own(o) { items.push(o); return o; },
    undo(f) { undo.push(f); },
    free() {
      for (const f of undo.reverse()) f();
      for (const o of items) {
        if (o.isObject3D) { o.traverse(c => { if (c.isInstancedMesh) c.dispose(); if (c.userData.m || c.userData.keep) return; c.geometry?.dispose(); for (const m of [].concat(c.material || [])) { if (m.map?.isCanvasTexture && !m.map.userData.shared) m.map.dispose(); m.dispose(); } }); o.removeFromParent(); }
        else o.dispose?.();
      }
      items.length = undo.length = 0;
    },
  };
}

// A soft additive glow sprite.
let glowTex = null;
export function softTex() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c); glowTex.userData.shared = true; return glowTex;
}
export function glow(color, size, k = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(size); return s;
}

// Instanced copies of a packed prop.
export function instances(S, name, n, { shadow = false } = {}) {
  const src = S.kit.propMesh(name), grp = new THREE.Group(), list = [];
  for (const c of src.children) { const m = new THREE.InstancedMesh(c.geometry, c.material, n); m.userData.m = c.userData.m; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; grp.add(m); list.push(m); }
  grp.userData.set = (i, M) => { for (const m of list) m.setMatrixAt(i, M); };
  grp.userData.flush = count => { for (const m of list) { m.instanceMatrix.needsUpdate = true; if (count !== undefined) m.count = count; } };
  return grp;
}

// A pool of small rigid bits: glass, trim, sparks of debris.
export class Debris {
  constructor(S, n = 120, color = '#bcd4e8', size = 0.04, o = {}) {
    const geo = o.geo || new THREE.TetrahedronGeometry(size);
    const mat = o.mat || S.kit.lit(color, { roughness: 0.1, metalness: 0.6, emissive: new THREE.Color(color).multiplyScalar(0.25) });
    this.mesh = new THREE.InstancedMesh(geo, mat, n); this.mesh.frustumCulled = false; this.mesh.count = 0; this.n = n; this.list = []; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.P = V3(); this.Sc = V3();
  }
  burst(p, n, { speed = 3, up = 2, dir = [0, 0, 0], floor = 0, life = 6, size = 1 } = {}) {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.n) this.list.shift();
      this.list.push({ x: p[0] + rnd(0.15), y: p[1] + rnd(0.1), z: p[2] + rnd(0.15), vx: rnd(speed) + dir[0], vy: Math.random() * up + dir[1], vz: rnd(speed) + dir[2], a: rnd(3), b: rnd(3), w: rnd(12), s: size * (0.5 + Math.random()), floor, t: life, rest: false });
    }
  }
  update(dt) {
    let k = 0;
    for (const q of this.list) {
      q.t -= dt; if (q.t <= 0) continue;
      if (!q.rest) {
        q.vy -= 9.8 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.a += q.w * dt; q.b += q.w * 0.7 * dt;
        if (q.y < q.floor + 0.01) { q.y = q.floor + 0.01; q.vy *= -0.3; q.vx *= 0.5; q.vz *= 0.5; q.w *= 0.5; if (Math.abs(q.vy) < 0.5) q.rest = true; }
      }
      this.list[k] = q; const s = q.s * Math.min(1, q.t * 2);
      this.mesh.setMatrixAt(k++, this.M.compose(this.P.set(q.x, q.y, q.z), this.Q.setFromEuler(this.E.set(q.a, q.b, 0)), this.Sc.set(s, s * 0.4, s)));
    }
    this.list.length = k; this.mesh.count = k; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// Dents the bodywork of a car. Works on any packed vehicle: vertices near each blow are pushed in.
export class Dents {
  constructor(obj) {
    this.obj = obj; this.parts = []; this.done = 0; this.box = new THREE.Box3();
    const body = obj.children[0]?.userData?.car ? obj.children[0] : obj; this.car = body.userData.car;
    body.children[0]?.traverse(c => {
      if (!c.isMesh) return;
      c.geometry = c.geometry.clone(); c.userData.keep = false; const m = c.userData.m; c.userData.m0 = m; delete c.userData.m; c.userData.keep = true;
      const pos = c.geometry.attributes.position; this.parts.push({ c, m, pos, nor: c.geometry.attributes.normal, p0: pos.array.slice(), n0: c.geometry.attributes.normal.array.slice() });
      c.geometry.computeBoundingBox(); this.box.union(c.geometry.boundingBox);
    });
  }
  get ok() { return this.parts.length > 0; }
  // at: [x, y, z] in the car's frame as fractions of its half extents (x -1..1, y 0..1, z -1..1)
  local([fx, fy, fz]) { const b = this.box; return [fx * b.max.x, b.min.y + (b.max.y - b.min.y) * fy, fz * b.max.z]; }
  hit(d) {
    const [x, y, z] = this.local(d.at), R = d.r || 0.6, depth = d.k || 0.12;
    // push toward the car's core
    let dx = -x * 0.6, dy = -(y - 0.3), dz = -z * 0.25; if (d.at[1] > 0.6) { dx *= 0.3; dz *= 0.3; dy = -1; }
    const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    for (const P of this.parts) {
      const a = P.pos.array, n = P.nor.array;
      for (let i = 0; i < a.length; i += 3) {
        const ex = a[i] - x, ey = a[i + 1] - y, ez = a[i + 2] - z, q = (ex * ex + ey * ey + ez * ez) / (R * R); if (q >= 1) continue;
        const f = (1 - q) * (1 - q), cr = Math.sin(a[i] * 23 + a[i + 2] * 17) * Math.sin(a[i + 1] * 31 + a[i + 2] * 11), k = depth * f * (1 + cr * 0.45);
        a[i] += dx * k; a[i + 1] += dy * k; a[i + 2] += dz * k;
        let nx = n[i] + ex / R * f * 1.6 + cr * 0.5 * f, ny = n[i + 1] + ey / R * f * 1.6, nz = n[i + 2] + ez / R * f * 1.6 - cr * 0.4 * f; const nl = Math.hypot(nx, ny, nz) || 1;
        n[i] = nx / nl; n[i + 1] = ny / nl; n[i + 2] = nz / nl;
      }
      P.pos.needsUpdate = P.nor.needsUpdate = true;
    }
  }
  sync(list = []) { while (this.done < list.length) this.hit(list[this.done++]); }
  dispose() { for (const P of this.parts) P.c.geometry.dispose(); }
}

// Spidered glass laid over a window.
export function crackTex(S) {
  return S.kit.canvasTex(256, 256, (c, w, h) => {
    c.strokeStyle = 'rgba(235,245,255,.85)'; c.lineCap = 'round';
    const rays = 13, pts = [];
    for (let i = 0; i < rays; i++) { const a = i / rays * 6.283 + rnd(0.2); let r = 0, x = 128, y = 128; const P = [[x, y]]; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); while (r < 120) { r += 14 + Math.random() * 16; x = 128 + Math.cos(a + rnd(0.08)) * r; y = 128 + Math.sin(a + rnd(0.08)) * r; c.lineTo(x, y); P.push([x, y]); } c.stroke(); pts.push(P); }
    c.lineWidth = 1.2; for (let k = 1; k < 5; k++) for (let i = 0; i < rays; i++) { const a = pts[i][k], b = pts[(i + 1) % rays][k]; if (a && b && Math.random() < 0.8) { c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); } }
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 40); g.addColorStop(0, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
}

// A spring for wobbling bodies and cars.
export const spring = (k = 120, d = 9) => ({ x: 0, v: 0, kick(v) { this.v += v; }, step(dt) { const n = Math.ceil(dt / 0.01) || 1, h = dt / n; for (let i = 0; i < n; i++) { this.v += (-k * this.x - d * this.v) * h; this.x += this.v * h; } return this.x; } });

// Directional puffs through the engine's particle pools.
export function puff(S, p, v, o = {}) {
  const fx = S.v.fx, pool = o.add ? fx.add_ : fx.alpha; if (!pool?.spawn) return;
  const a = o.amb ?? Math.max(0.25, fx.amb ?? 0.6), c = (o.c || [0.6, 0.6, 0.6]).map(q => (o.add ? q : q * a));
  pool.spawn({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], s: o.s || 0.3, s2: o.s2 ?? 1.5, c, a: o.a ?? 0.4, life: o.life || 2.5, drag: o.drag ?? 1, g: o.g || 0, spin: o.spin ?? rnd(1), fin: o.fin });
}

// Moves the key light made by lib.key() beside the live camera.
export function keyLight(S, g) {
  const K = g.vars.key, L = g.fx.key; if (!K || !L) return;
  const dx = S.pos.x - S.at.x, dz = S.pos.z - S.at.z, n = Math.hypot(dx, dz) || 1, ux = dx / n, uz = dz / n, d = Math.min(K.dist, Math.max(0.8, n));
  L.p = [S.at.x + ux * d - uz * K.side, S.at.y + K.up, S.at.z + uz * d + ux * K.side]; L.i = K.i;
  const o = S.fx.key?.l; if (o) { o.p = L.p; o.i = K.i; }
  if (S.fill) S.fill.off = true;
}

// Shifts a figure so that its head sits on a given point, whatever the clip does with the body.
const _h = V3();
export function pinHead(S, id, p) {
  const F = S.figs[id]; if (!F) return;
  F.f.root.updateMatrixWorld(true); F.f.bonePos('head', _h);
  F.f.root.position.x += p[0] - _h.x; F.f.root.position.y += p[1] - _h.y; F.f.root.position.z += p[2] - _h.z;
  F.f.root.updateMatrixWorld(true); F.head.set(p[0], p[1] + 0.08, p[2]);
}
// Adds a hand-set pose unless the cast already has one of that name.
export function addPoses(S, defs) { for (const k in defs) if (!S.kit.POSES[k]) S.kit.POSES[k] = defs[k]; }

// Switches a car's lamps off (or back on). Cars are built lit whenever the look has its lamps on.
export function carLamps(S, id, on = false) {
  const o = S.obj(id); if (!o || o.userData.lampsOn === on) return;
  const body = o.userData.car ? o.children[0] : o.children[0]?.children[0]; if (!body?.children.length) return;
  o.userData.lampsOn = on;
  for (const c of body.children) {
    if ((c.userData.m || c.userData.m0) !== 'headlamp') continue;
    if (!c.userData.lit) { c.userData.lit = c.material; c.userData.dark = S.kit.propMesh(body.name).children.find(q => q.userData.m === 'headlamp')?.material || c.material; }
    c.material = on ? c.userData.lit : c.userData.dark;
  }
}

// Keeps the people named in g.vars.unseen out of the shot. Call from after().
export function unseen(S, g) { for (const id of g.vars.unseen || []) { const f = S.fig(id); if (f) f.root.visible = false; } }
