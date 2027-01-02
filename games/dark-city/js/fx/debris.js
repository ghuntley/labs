// Loose rigid pieces and the breaking of objects.
import * as THREE from '../vendor/three.js';
import { World } from './physics.js';
import { paint } from './surface.js';
import { Soup, prism, strip, chamferBox, glassPattern, stonePattern, brickPattern, woodPattern, centroid, area } from './fracture.js';
import { boxHull, voronoi3, seedsIn, hullSoup, cutMesh, capTris, brickClumps, clumpSoup, extremes } from './cells.js';
import { piece } from './pieces.js';
import { MATTER } from './tuning.js';
import { vec, dirOf, norm, num, clamp, makeRng, objOf, NONE } from './util.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();

// Guess what a thing is made of from its names and material.
const KIND_ALIAS = { ceramic: 'stone', porcelain: 'stone', plaster: 'stone', concrete: 'stone', rock: 'stone', cloth: 'wood', paper: 'wood', iron: 'metal', steel: 'metal', mirror: 'glass' };
export const kindOf = k => (MATTER[k] ? k : KIND_ALIAS[k] || null);
// Meshes that are no part of the body: contact shadows, decals, other effects.
const skip = c => { const u = c.userData, m = [].concat(c.material)[0]; return u.fx === true || u.contact || m?.userData?.decal || /contact|^decal/.test(c.name) || !m || m.visible === false; };
const isWater = c => c.name === 'prop_w' || /glass_w$|^water/i.test([].concat(c.material)[0]?.name || '') || c.parent?.name === 'water';

export function guessKind(o) {
  let kind = null, score = 0, told = null;
  o.traverse(c => { if (!told && typeof c.userData.kind === 'string') told = kindOf(c.userData.kind); });
  if (told) return told;
  o.traverse(c => {
    if (!c.isMesh || skip(c)) return;
    const m = [].concat(c.material)[0] || {};
    const s = `${c.userData.kind || ''} ${c.userData.mat || ''} ${c.userData.material || ''} ${m.userData?.gfx || ''} ${m.userData?.id || ''} ${m.userData?.lib || ''} ${m.userData?.kind || ''} ${m.name || ''} ${c.name || ''} ${o.name || ''} ${o.userData.id || ''} ${o.userData.kind || ''}`.toLowerCase();
    let k = null;
    if (/glass|mirror|window|bottle|vial|fishbowl|bulb|crystal/.test(s) || m.transmission > 0.3 || (m.transparent && m.opacity < 0.7)) k = 'glass';
    else if (/brick/.test(s)) k = 'brick';
    else if (/wood|plank|board|parquet|panel|crate|door|bark|chair|table|fence/.test(s)) k = 'wood';
    else if (/iron|steel|metal|brass|copper|chrome|rust|corrugated|pipe/.test(s) || m.metalness > 0.6) k = 'metal';
    else if (/stone|concrete|plaster|marble|rock|tile|porcelain|terrazzo|asphalt/.test(s)) k = 'stone';
    if (!k) return;
    const w = (c.geometry?.attributes.position?.count || 1) * (k === 'glass' ? 3 : 1);
    if (w > score) { score = w; kind = k; }
  });
  return kind || 'stone';
}

export class Debris {
  constructor(fx) {
    this.fx = fx; const { R, T, surf } = fx; this.T = T; this.surf = surf;
    const budget = Math.max(4, Math.round(num(R.q?.debris, 48)));
    this.budget = budget;
    // light fragments (glass, splinters) get an allowance of their own on top of the heavy pieces
    this.world = new World(Math.round(budget * 1.5) + 8, T);
    this.world.ground = (x, y, z) => fx.groundAt(x, y, z);
    this.world.onHit = (b, v) => this.hit(b, v);
    this.world.onSplash = (b, w, v) => fx.splashAt(b.x, w.y, b.z, clamp(b.rad * 4 + v * 0.05, 0.2, 1.5));
    this.world.water = (x, z) => fx.waterAt(x, z);
    this.world.onEvict = b => this.evict(b);
    this.group = new THREE.Group(); this.group.name = 'fxDebris';
    this.breaks = []; this.kinds = {}; this.frames = []; this.batches = []; this.chunks = []; this.hitBudget = 0;
    this.level = fx.level;
  }

  // ------------------------------------------------------------ instanced stock shapes
  stock(name) {
    const M = MATTER[name] || MATTER.stone;
    if (name === 'glass') return this.glassMat();
    if (name === 'facade') return this.surf.lib('concrete', { color: 0xb8b2a8, wear: 1.2, grime: 1, pom: false });
    // a single brick shows fired clay, not a wall of courses
    if (name === 'brick' && this.surf.full) return this.surf.lib('concrete', { color: 0x9a5440, wear: 1.5, grime: 0.8, pom: false });
    return this.surf.lib(M.mat, { wear: 1.4, grime: 1, pom: false });
  }
  // The shapes of one kind. `v` picks among several variants.
  kind(name, v = 0) {
    let K = this.kinds[name];
    if (K) { if (K.stale) { const m = this.stock(name); for (const q of K.all) q.mesh.material = m; K.stale = false; } return K.all[v % K.all.length]; }
    const r = makeRng(name.length * 977 + name.charCodeAt(0));
    const det = this.level === 0 ? 0 : this.level >= 3 ? 2 : 1, count = [1, 2, 3, 4, 4][this.level] ?? 2;
    const mat = this.stock(name), all = [];
    for (let i = 0; i < count; i++) {
      const P = piece(name, i, r, det), S = P.soup;
      const g = this.surf.geometry(S, { inner: INNER[name] });
      if (P.col) g.attributes.color.array.set(P.col);
      const geo = this.surf.libEdges && name !== 'glass' ? this.surf.R.geo.prepare(g, { uv: 'keep', edges: false }) || g : g;
      if (name === 'glass') geo.setAttribute('fxEdge', new THREE.Float32BufferAttribute(S.e.map(v => 0.3 + v * 0.7), 1));
      const mesh = new THREE.InstancedMesh(geo, mat, this.world.max);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, _c.setRGB(1, 1, 1)); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.name = 'fxDebris:' + name; mesh.userData.fx = true;
      this.surf.shadows(mesh, name !== 'glass');
      if (name === 'glass') mesh.renderOrder = 5;
      this.group.add(mesh);
      all.push({ mesh, half: P.half, pts: P.pts, name, all });
    }
    return (this.kinds[name] = all[0]);
  }

  glassMat() {
    if (this._glass) return this._glass;
    let m;
    if (this.level === 0) { m = new THREE.MeshBasicMaterial({ color: 0x9fb8c0, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }); this.surf.own.add(m); }
    else {
      const E = this.fx.env.u;
      m = this.surf.custom({ color: 0x808080, roughness: 0.05, metalness: 0, transparent: true, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }, 'glass', sh => {
        Object.assign(sh.uniforms, { fxAmb: E.fxAmb, fxGlow: E.fxGlow });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fxEdge; varying float vFxEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFxEdge = fxEdge;');
        sh.fragmentShader = '#define G_FOG_ADD\n' + sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFxEdge; uniform vec3 fxAmb; uniform float fxGlow;')
          .replace('#include <opaque_fragment>', `
{ float fr = pow(1.0 - saturate(dot(normal, geometryViewDir)), 4.0);
  vec3 irr = totalDiffuse / max(diffuseColor.rgb, vec3(0.004));
  vec3 sp = min(totalSpecular, vec3(20.0)) * 2.0;
  // broken edges carry the green of thick glass and pipe light along the shard
  vec3 edgeC = vec3(0.42, 0.72, 0.66) * (min(irr, vec3(2.0)) * 0.5 + fxAmb * 1.2 + 0.04 * fxGlow);
  vec3 faceC = vec3(0.5, 0.6, 0.6) * (min(irr, vec3(2.0)) * 0.03 + 0.008 * fxGlow);
  float a = clamp(mix(0.06 + fr * 0.6, 0.45, vFxEdge), 0.0, 1.0);
  gl_FragColor = vec4(sp * (1.0 + fr) + mix(faceC, edgeC, vFxEdge), a); }`);
      });
    }
    return (this._glass = m);
  }

  body(kind, hx, hy, hz) {
    const M = MATTER[kind] || MATTER.stone, b = this.world.take();
    this.world.shape(b, hx, hy, hz, M.density);
    b.bounce = M.bounce; b.friction = M.friction; b.drag = M.drag; b.float = kind === 'wood' ? 1.3 : 0.15; b.kind = kind;
    b.rest = this.T.debrisRestS * this.fx.rand.range(0.8, 1.2); b.fade = 0; b.owner = null; b.held = false; b.lift = false; b.trail = false;
    return b;
  }

  // fx.debris({ pos, count, kind, size, vel, spread })
  spawn(o = {}, asked = false) {
    const { rand } = this.fx, kind = kindOf(o.kind) || 'stone', M = MATTER[kind];
    const p = vec(o.pos, [0, 0, 0], [0, 0, 0]);
    if (asked && this.fx.scene?.take('debris', { ...o, pos: p, kind })) return 0;
    const want = num(o.count, 10);
    const count = clamp(Math.round(want * Math.min(1, 0.35 + this.budget / 90)), want > 0 ? 1 : 0, Math.ceil(this.budget * 0.75));
    const size = Math.max(0.01, Array.isArray(o.size) ? Math.max(...o.size) : num(o.size, M.size));
    const spread = Math.max(num(o.spread, 0.3 + size), size > 0.5 ? size * 2 : 0);
    let v, sp, drop = false;
    if (typeof o.vel === 'number') { v = [0, o.vel * 0.6, 0]; sp = o.vel * 0.6; }
    else if (o.vel) { v = vec(o.vel, [0, 0, 0], [0, 0, 0]); sp = Math.max(1, Math.hypot(...v) * 0.35); }
    else {
      const k = clamp(Math.sqrt(size / 0.25), 0.7, 2.5);
      v = [0, this.T.debrisSpeedMs * 0.5 * k, 0]; sp = this.T.debrisSpeedMs * 0.6 * k;
      if (asked) {
        const out = this.fx.unbury?.(p, this.fx.camPos, 1);
        if (out) { p[0] = out.p[0]; p[2] = out.p[2]; v[0] = out.n[0] * 3; v[2] = out.n[2] * 3; }
        else if (size >= 0.4 && p[1] - this.fx.groundAt(p[0], p[2], p[1]) > 5) { v[1] = 0; sp *= 0.6; drop = true; } // let fall from overhead
        this.fx.debrisFx?.(p, kind, size, count, spread);
      }
    }
    const out = [];
    // pieces the size of rooms are torn sections of building
    const shape = o.shape || ((kind === 'stone' || kind === 'brick') && size >= this.T.facadeFromM && this.level > 0 ? 'facade' : kind);
    const tintc = o.color !== undefined ? _c.set(o.color).toArray() : [1, 1, 1];
    for (let i = 0; i < count; i++) {
      const K = this.kind(shape, rand.int(12)), base = Math.max(...K.half) * 2;
      const s = (size / base) * (i === 0 ? 1 : size > 0.4 ? 0.3 + rand() ** 1.5 * 0.9 : 0.45 + rand() * 0.75);
      const sx = s * rand.range(0.7, 1.2), sy = s * rand.range(0.8, 1.2), sz = s * rand.range(0.8, 1.2);
      const b = this.body(kind, K.half[0] * sx, K.half[1] * sy, K.half[2] * sz);
      if (this.level > 0 && kind !== 'glass' && shape !== 'facade') this.world.hull(b, K.pts, sx, sy, sz);
      _q.setFromEuler(_e.set(rand() * 6.28, rand() * 6.28, rand() * 6.28));
      b.qx = _q.x; b.qy = _q.y; b.qz = _q.z; b.qw = _q.w;
      const d = rand.ball();
      const r = spread * (drop ? 1 : 0.5) * Math.cbrt(rand());
      if (drop) b.delay = rand() * 0.7;
      this.world.place(b, p[0] + d[0] * r, Math.max(p[1] + d[1] * r, asked ? Math.min(p[1], this.fx.groundAt(p[0], p[2], p[1])) + b.rad : p[1] + Math.abs(d[1]) * r + b.rad), p[2] + d[2] * r);
      const k = rand.range(0.5, 1.2);
      b.vx = v[0] * k + d[0] * sp; b.vy = v[1] * k + (d[1] * 0.6 + 0.4) * sp; b.vz = v[2] * k + d[2] * sp;
      const w = 10 * M.spin * clamp(0.2 / size, 0.4, 2); b.wx = rand.s(w); b.wy = rand.s(w); b.wz = rand.s(w);
      if (o.gravity !== undefined) b.gscale = o.gravity;
      if (o.life) b.rest = o.life;
      if (o.delay) b.delay = rand() * o.delay;
      if (o.ghost) b.ghost = true;
      const t = rand.range(0.7, 1.1);
      b.user = { K, sx, sy, sz, c: [tintc[0] * t, tintc[1] * t, tintc[2] * t] };
      out.push(b);
    }
    return out.length;
  }

  // One piece held up by will. Its holder steers it through its velocity until letGo.
  lift(kind, p, size, color) {
    const { rand } = this.fx, M = MATTER[kind];
    if (this.world.count > this.world.max * 0.8) return null;
    const K = this.kind(kind, rand.int(12));
    const s = size / (Math.max(...K.half) * 2), sx = s * rand.range(0.7, 1.3), sy = s * rand.range(0.6, 1.2), sz = s * rand.range(0.7, 1.3);
    const b = this.body(kind, K.half[0] * sx, K.half[1] * sy, K.half[2] * sz);
    if (this.level > 0) this.world.hull(b, K.pts, sx, sy, sz);
    _q.setFromEuler(_e.set(rand() * 6.28, rand() * 6.28, rand() * 6.28));
    b.qx = _q.x; b.qy = _q.y; b.qz = _q.z; b.qw = _q.w;
    this.world.place(b, p[0], p[1], p[2]);
    b.lift = true; b.keep = true; b.ghost = true; b.gscale = 0; b.drag = 0.5; b.adrag = 0.05; b.drag0 = M.drag;
    b.wx = rand.s(1.5); b.wy = rand.s(1.5); b.wz = rand.s(1.5);
    const t = rand.range(0.7, 1.1), c = color !== undefined ? _c.set(color).toArray().map(v => v * 3) : [1, 1, 1];
    b.user = { K, sx, sy, sz, c: [c[0] * t, c[1] * t, c[2] * t] };
    return b;
  }
  letGo(b) {
    b.lift = false; b.keep = false; b.ghost = false; b.gscale = 1; b.drag = b.drag0 ?? 0.05; b.adrag = 0.3; b.age = 0.1; b.free = false;
    b.rest = this.T.debrisRestS * this.fx.rand.range(0.4, 0.7);
  }

  // One loose piece placed exactly. Returns its body.
  one(kind, p, size, v = [0, 0, 0], o = {}) {
    const { rand } = this.fx, shape = o.shape || kind, K = this.kind(shape, rand.int(12)), s = size / (Math.max(...K.half) * 2);
    const b = this.body(kind, K.half[0] * s, K.half[1] * s, K.half[2] * s);
    if (this.level > 0 && kind !== 'glass' && shape !== 'facade') this.world.hull(b, K.pts, s, s, s);
    _q.setFromEuler(_e.set(rand() * 6.28, rand() * 6.28, rand() * 6.28));
    b.qx = _q.x; b.qy = _q.y; b.qz = _q.z; b.qw = _q.w;
    this.world.place(b, p[0], p[1], p[2]);
    b.vx = v[0]; b.vy = v[1]; b.vz = v[2];
    const w = o.spin ?? 6; b.wx = rand.s(w); b.wy = rand.s(w); b.wz = rand.s(w);
    if (o.gravity !== undefined) b.gscale = o.gravity;
    if (o.life) b.rest = o.life;
    if (o.delay) b.delay = o.delay;
    const t = rand.range(0.7, 1.1), c = o.c || [1, 1, 1];
    b.user = { K, sx: s, sy: s, sz: s, c: [c[0] * t, c[1] * t, c[2] * t] };
    return b;
  }

  hit(b, v) {
    // heavy masonry that lands hard breaks again
    if (this.level > 0 && v > this.T.breakSpeedMs && b.rad > 0.12 && b.hits === 1 && (b.kind === 'stone' || b.kind === 'brick') && !b.keep && this.breaks.length < 4 && this.fx.rand() < this.T.breakChance) this.breaks.push({ b, u: b.user, v });
    if (this.hitBudget <= 0) return;
    this.hitBudget--;
    this.fx.debrisHit?.(b, v);
  }
  split({ b, u, v }) {
    if (!b.on || b.user !== u || !u || u.obj || u.raw) return;
    const { rand } = this.fx, size = Math.max(b.hx, b.hy, b.hz) * 2, n = size > 1 ? 4 : 3;
    if (this.world.count + n > this.world.max) return;
    const at = [b.x, b.y, b.z], kind = b.kind, vx = b.vx, vz = b.vz, rest = Math.max(2, b.rest - b.age), c = u.c;
    this.evict(b); b.on = false; b.owner = null;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + rand(), sp = Math.min(4, v * 0.25) * rand.range(0.5, 1.2), s = size * rand.range(0.45, 0.65);
      this.one(kind, [at[0] + Math.cos(a) * size * 0.2, at[1] + s * 0.3, at[2] + Math.sin(a) * size * 0.2], s, [vx * 0.5 + Math.cos(a) * sp, v * 0.15 * rand.range(0.5, 1.3), vz * 0.5 + Math.sin(a) * sp], { life: rest, c, spin: 8 });
    }
    this.fx.debrisSplit?.(at, kind, size);
  }
  evict(b) {
    const u = b.user; b.owner = null; if (!u) return;
    if (u.soup) u.dead = true;
    if (u.batch) { u.dead = true; u.batch.left--; u.batch.dirty = true; }
    if (u.obj) { u.obj.removeFromParent(); this.chunks.splice(this.chunks.indexOf(u), 1); }
    b.user = null;
  }

  // ------------------------------------------------------------ shatter
  shatter(target, o = {}) {
    const obj = objOf(target); if (!obj) return NONE;
    const { rand } = this.fx;
    obj.updateWorldMatrix(true, true);
    const kind = kindOf(o.kind) || (o.kind === 'glassDust' || o.kind === 'dust' ? 'glass' : guessKind(obj));
    // frame of the object: its own rotation, measured in metres
    obj.matrixWorld.decompose(_p, _q, _s);
    const rot = _q.clone(), inv = new THREE.Matrix4().makeRotationFromQuaternion(rot.clone().invert());
    const box = new THREE.Box3(), meshes = [];
    let tris = 0, spill = false;
    obj.traverseVisible(c => {
      if (!c.isMesh || !c.geometry?.attributes.position || skip(c)) return;
      if (isWater(c)) { spill = true; return; }
      if (c.isInstancedMesh || c.isBatchedMesh) { if (!c.boundingBox) c.computeBoundingBox?.(); if (c.boundingBox) box.union(c.boundingBox.clone().applyMatrix4(_m.multiplyMatrices(inv, c.matrixWorld))); return; }
      const g = c.geometry; if (!g.boundingBox) g.computeBoundingBox();
      _m.multiplyMatrices(inv, c.matrixWorld);
      const bb = g.boundingBox.clone().applyMatrix4(_m); box.union(bb);
      const n = (g.index ? g.index.count : g.attributes.position.count) / 3; tris += n;
      meshes.push({ c, bb, m: _m.clone(), n, mat: [].concat(c.material)[0] });
    });
    const handle = { obj: null, alive: true, kind, pieces: 0, set() { return handle; }, stop: () => this.drop(handle), remove: () => this.drop(handle) };
    obj.removeFromParent();
    if (box.isEmpty()) { handle.alive = false; return handle; }
    if (!meshes.length) { // nothing that can be cut: stand in with loose pieces
      const c = box.getCenter(new THREE.Vector3()).applyQuaternion(rot), s = box.getSize(new THREE.Vector3());
      handle.pieces = this.spawn({ pos: c.toArray(), kind, count: 16, size: clamp(Math.max(s.x, s.y, s.z) * 0.15, 0.05, 1.5), spread: Math.max(s.x, s.z) });
      handle.alive = false; return handle;
    }
    handle.bodies = [];
    const size = box.getSize(new THREE.Vector3()), cl = box.getCenter(new THREE.Vector3());
    const centre = cl.clone().applyQuaternion(rot);
    const C = [centre.x, centre.y, centre.z];
    const P = vec(o.point, [0, 0, 0], C);
    const ext = [size.x, size.y, size.z];
    const order = [0, 1, 2].sort((a, b) => ext[a] - ext[b]); // thin, mid, long
    const thin = order[0];
    const axisW = i => { const v = new THREE.Vector3().setComponent(i, 1).applyQuaternion(rot); return [v.x, v.y, v.z]; };
    let nrm = axisW(thin);
    let dir = o.dir ? dirOf(o.dir, nrm) : null;
    if (!dir) {
      const cam = this.fx.camPos; const toC = [C[0] - cam[0], C[1] - cam[1], C[2] - cam[2]];
      dir = nrm[0] * toC[0] + nrm[1] * toC[1] + nrm[2] * toC[2] < 0 ? nrm.map(v => -v) : nrm.slice();
      if (ext[thin] > ext[order[1]] * 0.5) dir = norm([toC[0], 0.2, toC[2]]);
    }
    if (nrm[0] * dir[0] + nrm[1] * dir[1] + nrm[2] * dir[2] < 0) nrm = nrm.map(v => -v);
    // force: about 1 is a firm blow; each further point adds less. Small things move less, large ones more.
    const force = Math.max(0, num(o.force, 1)), bulk = clamp(Math.sqrt(Math.max(size.x, size.y, size.z) / 1.5), 0.45, 2);
    const speed = num(o.speed, this.T.shatterSpeedMs * (force <= 1 ? force : 1 + Math.log(force) * 0.8) * bulk);

    const maxDim = ext[order[2]], flat = ext[thin] < Math.max(0.35, ext[order[1]] * 0.3) || (kind === 'brick' && ext[thin] < 0.8);
    const areaM = ext[order[1]] * ext[order[2]];
    const share = clamp(this.budget * (kind === 'glass' ? 0.9 : 0.7), 6, 100);
    const perM = { glass: 40, brick: 60, wood: 14, stone: 16, metal: 8 }[kind];
    const n = Math.round(clamp(o.count ?? areaM * perM + 6, 5, o.count ? this.budget : share));
    const ctx = { kind, P, C, dir, nrm, speed, n, handle, o, R: Math.max(0.2, maxDim * 0.6), gscale: num(o.gravity, 1), spill: spill && kind === 'glass' };

    // pieces cut ahead of time: children named frag_* or marked userData.frag
    const pre = [];
    obj.traverse(c => { if (c !== obj && (c.userData.frag || /^frag[_.:]/i.test(c.name)) && !pre.some(q => q.getObjectById(c.id))) pre.push(c); });
    if (pre.length > 1) { this.precut(pre, ctx); this.after(ctx, ext, nrm); return handle; }

    if (kind === 'glass' && (o.dust || o.kind === 'glassDust' || o.kind === 'dust')) {
      this.fx.glassCurtain(C, axisW(order[2]), axisW(order[1]), ext[order[2]], ext[order[1]], dir);
      handle.alive = false; return handle;
    }

    const main = meshes.slice().sort((a, b) => vol(b.bb) - vol(a.bb))[0];
    let mat = main.mat, frame = false;
    const custom = !this.surf.libId(mat) && Object.keys(main.c.geometry.attributes).some(k => !PLAIN.has(k));
    if (kind === 'glass') {
      const gl = meshes.find(isGlass);
      mat = this.glassMat();
      // a window or glazed door: only the pane breaks
      if (gl && meshes.length > 1 && o.pane !== false && meshes.some(m => m.mat && !isGlass(m))) {
        const gb = new THREE.Box3(); for (const m of meshes) if (isGlass(m)) gb.union(m.bb);
        const gs = gb.getSize(new THREE.Vector3()).toArray().sort((a, b) => a - b);
        if (gs[0] < gs[1] * 0.3 || o.pane) { box.copy(gb); frame = true; }
        else if (tris < 30000) { // a vessel: only its glass flies, whatever it held is gone
          this.cut(meshes.filter(isGlass), ctx, rot, mat); this.after(ctx, ext, nrm); return handle;
        }
      }
      if (gl && frame) {
        // the frame stays standing, emptied
        for (const m of meshes) if (isGlass(m)) m.c.visible = false;
        this.group.add(obj); obj.matrix.copy(obj.matrixWorld); obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
        handle.obj = obj; this.frames.push(handle);
      }
    } else if (mat?.map && !this.surf.libId(mat) && meshes.length === 1 && main.n <= 12 && ext[thin] < 0.02 && kind !== 'brick') {
      // a painted sheet: torn into ragged pieces that keep their picture, falling toward the viewer
      ctx.paper = true; ctx.speed = Math.min(speed, 1.5); ctx.dir = dir.map(v => -v);
      this.cut(meshes, ctx, rot); this.after(ctx, ext, nrm); return handle;
    } else if ((custom || mat?.map || mat?.vertexColors || Array.isArray(main.c.material)) && !this.surf.libId(mat) && kind !== 'brick' && (custom || !isBoxy(main)) && tris < 60000 && !main.c.isSkinnedMesh) {
      // atlas-mapped props keep their own surface: cut the mesh itself
      this.cut(meshes, ctx, rot); this.after(ctx, ext, nrm); return handle;
    } else { ctx.src = mat; mat = this.surf.fragment(mat, MATTER[kind].mat); }

    const sz = box.getSize(new THREE.Vector3()), e2 = [sz.x, sz.y, sz.z], c2 = box.getCenter(new THREE.Vector3());
    const ord = [0, 1, 2].sort((a, b) => e2[a] - e2[b]);
    const solid = this.level > 0 && (kind === 'stone' || kind === 'metal') && !o.radius && !main.c.isSkinnedMesh;
    if (solid && !isBoxy(main) && tris >= 12 && tris < 12000 && meshes.length < 12 && (kind === 'stone' || !flat)) {
      // follow the real surface and close every piece with a broken interior
      this.cut(meshes, ctx, rot, null, mat);
    } else if (solid && kind === 'stone' && isBoxy(main) && meshes.length < 4 && (!flat || e2[ord[0]] > 0.12)) {
      this.block(ctx, e2, c2, rot, mat);
    } else if (flat || kind === 'glass' && e2[ord[0]] < e2[ord[1]] * 0.3) {
      // plane axes: u horizontal where possible
      let ia = ord[2], ib = ord[1]; const ic = ord[0];
      if (ia === 1) [ia, ib] = [ib, ia];
      this.slab(ctx, { w: e2[ia], h: e2[ib], th: Math.max(e2[ic], kind === 'glass' ? 0.006 : 0.02), ia, ib, ic, c: c2, rot, mat });
    } else if (meshes.length >= 4 && kind !== 'glass' && kind !== 'brick' && !(kind === 'wood' && vol(main.bb) > 0.5 * meshes.reduce((s, m) => s + vol(m.bb), 0) && maxDim > 3)) {
      this.parts(meshes, ctx);
    } else if (kind === 'glass' || (tris > 200 && tris < 30000 && kind !== 'brick' && !main.c.isSkinnedMesh && meshes.length < 12 && vol(main.bb) > 0 && !isBoxy(main))) {
      if (tris >= 12 && tris < 30000) this.cut(meshes, ctx, rot, kind === 'glass' ? mat : null);
      else this.block(ctx, e2, c2, rot, mat);
    } else this.block(ctx, e2, c2, rot, mat);
    this.after(ctx, ext, nrm);
    return handle;
  }

  after(ctx, ext, nrm) {
    ctx.handle.pieces = ctx.handle.bodies.length;
    this.fx.shatterFx?.(ctx, Math.cbrt(Math.max(1e-4, ext[0] * ext[1] * Math.max(ext[2], 0.05))) , Math.max(...ext), nrm);
  }

  launch(b, ctx, delayK = 1) {
    const { rand } = this.fx, { P, dir, speed, R } = ctx, M = MATTER[ctx.kind];
    let dx = b.x - P[0], dy = b.y - P[1], dz = b.z - P[2]; const d = Math.hypot(dx, dy, dz) || 1e-3; dx /= d; dy /= d; dz /= d;
    const f = Math.exp(-d / (R * 0.8)), k = speed * (0.25 + 0.95 * f) * rand.range(0.6, 1.25);
    const out = speed * 0.35 * (0.3 + f);
    b.vx = dir[0] * k + dx * out + rand.s(0.4); b.vy = dir[1] * k + dy * out + rand.s(0.4) + speed * 0.12 * f; b.vz = dir[2] * k + dz * out + rand.s(0.4);
    const w = (2 + 9 * f) * M.spin * clamp(speed / 5, 0.3, 2);
    b.wx = rand.s(w); b.wy = rand.s(w); b.wz = rand.s(w);
    // pieces far from the blow let go a moment later
    b.delay = ctx.kind === 'glass' ? Math.min(0.2, d * 0.03 * delayK) : Math.min(0.6, Math.max(0, d - R * 0.3) * 0.12 * delayK * rand.range(0.6, 1.4));
    if (speed < 0.5) b.delay = rand() * 0.3 + Math.max(0, 1 - (b.y - P[1] + R) / (2 * R)) * 0.2;
    b.gscale = ctx.gscale;
    if (ctx.o.life) b.rest = ctx.o.life;
    ctx.handle.bodies.push(b); b.owner = ctx.handle;
  }

  // Collects unique pieces into one mesh whose vertices follow their bodies.
  batch(mat, pieces, kind) {
    pieces = pieces.filter(p => !p.dead);
    let total = 0; for (const p of pieces) total += p.soup.count;
    if (!total) return;
    const g = this.surf.geometry(null, { dynamic: true, cap: total });
    const lp = new Float32Array(total * 3), ln = new Float32Array(total * 3), uv = g.attributes.uv.array, edge = new Float32Array(total);
    const B = { g, lp, ln, pieces, left: pieces.length, dirty: true, mesh: null };
    let o = 0;
    for (const p of pieces) {
      p.start = o; p.n = p.soup.count; lp.set(p.soup.p, o * 3); ln.set(p.soup.n, o * 3); uv.set(p.soup.uv, o * 2); edge.set(p.soup.e, o);
      if (INNER[kind] && !p.raw) paint(g.attributes.color.array, o, p.soup, INNER[kind], 0.85 + this.fx.rand() * 0.25);
      o += p.n; p.soup = null; p.batch = B;
    }
    if (kind === 'glass') g.setAttribute('fxEdge', new THREE.BufferAttribute(edge, 1));
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.name = 'fxShards'; mesh.userData.fx = true;
    this.surf.shadows(mesh, kind !== 'glass');
    if (kind === 'glass') mesh.renderOrder = 5;
    B.mesh = mesh; this.group.add(mesh); this.batches.push(B);
    this.skin(B, 1);
    return B;
  }

  slab(ctx, { w, h, th, ia, ib, ic, c, rot, mat }) {
    const { rand } = this.fx, { kind, n } = ctx;
    // basis mapping (u,v,n) -> object local
    const U = new THREE.Vector3().setComponent(ia, 1), V = new THREE.Vector3().setComponent(ib, 1), N = new THREE.Vector3().crossVectors(U, V);
    const basisM = new THREE.Matrix4().makeBasis(U, V, N), q = rot.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(basisM));
    const cw = c.clone().applyQuaternion(rot);
    const lpnt = new THREE.Vector3(...ctx.P).sub(cw).applyQuaternion(q.clone().invert());
    const pieces = [], uvo = [rand() * 4, rand() * 4];
    const add = (soup, cu, cv, hu, hv, ht, cn = 0) => {
      const b = this.body(kind, hu, hv, ht);
      b.qx = q.x; b.qy = q.y; b.qz = q.z; b.qw = q.w;
      _p.set(cu, cv, cn).applyQuaternion(q).add(cw);
      this.world.place(b, _p.x, _p.y, _p.z);
      b.user = { soup, body: b }; pieces.push(b.user);
      this.launch(b, ctx);
      return b;
    };
    const half = (poly, cc) => { let a = 0, b = 0; for (const p of poly) { a = Math.max(a, Math.abs(p[0] - cc[0])); b = Math.max(b, Math.abs(p[1] - cc[1])); } return [a * 0.8, b * 0.8]; };
    const radius = ctx.o.radius;
    const keep = (cu, cv) => radius && Math.hypot(cu - lpnt.x, cv - lpnt.y) > radius * rand.range(0.8, 1.2);
    const hold = b => { b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.sleep = true; b.delay = 0; b.ghost = true; b.keep = true; b.rest = Infinity; b.held = true; };

    if (kind === 'brick' && this.level > 0) {
      // clumps that part along the joints, and single bricks near the blow
      const layers = th > 0.3 && n > 30 ? 2 : 1, lt = Math.min(th / layers, 0.6);
      for (let L = 0; L < layers; L++) for (const cells of brickClumps(w, h, lpnt.x, lpnt.y, Math.floor(n / layers), rand)) {
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (const q of cells) { x0 = Math.min(x0, q.u - q.w / 2); x1 = Math.max(x1, q.u + q.w / 2); y0 = Math.min(y0, q.v - q.h / 2); y1 = Math.max(y1, q.v + q.h / 2); }
        const cu = (x0 + x1) / 2, cv = (y0 + y1) / 2, S = clumpSoup(new Soup(), cells, [cu, cv], lt, rand, { uvo, rough: Math.min(0.012, cells[0].h * 0.12) });
        const b = add(S, cu, cv, (x1 - x0) * 0.42, (y1 - y0) * 0.42, lt / 2, layers === 2 ? (L - 0.5) * lt : 0);
        if (keep(cu, cv)) hold(b);
      }
    } else if (kind === 'brick') {
      const layers = th > 0.3 && n > 30 ? 2 : 1, lt = Math.min(th / layers, 0.6);
      for (let L = 0; L < layers; L++) for (const cell of brickPattern(w, h, Math.floor(n / layers), rand)) {
        const S = new Soup();
        chamferBox(S, cell.w / 2 * 0.985, cell.h / 2 * 0.97, lt / 2, 0, { uvo: [uvo[0] + cell.u, uvo[1] + cell.v] });
        const b = add(S, cell.u, cell.v, cell.w / 2, cell.h / 2, lt / 2, layers === 2 ? (L - 0.5) * lt : 0);
        if (keep(cell.u, cell.v)) hold(b);
      }
    } else if (kind === 'wood') {
      for (const pc of woodPattern(w, h, lpnt.x, lpnt.y, n, rand)) {
        const cc = centroid(pc.poly), S = new Soup(), t = Math.min(th, 0.12);
        strip(S, pc.left, pc.right, t, cc, uvo);
        const [hu, hv] = half(pc.poly, cc);
        const b = add(S, cc[0], cc[1], hu, hv, t / 2);
        if (keep(cc[0], cc[1])) hold(b);
      }
    } else {
      let polys = kind === 'glass' ? glassPattern(w, h, lpnt.x, lpnt.y, this.level ? Math.round(n * 0.7) : n, rand) : stonePattern(w, h, lpnt.x, lpnt.y, n, rand);
      // most shards of glass are long splinters
      if (kind === 'glass' && this.level) polys = polys.flatMap(q => (q.length === 4 && rand() < 0.6 && Math.abs(area(q)) > w * h * 0.004 ? (rand() < 0.5 ? [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] : [[q[0], q[1], q[3]], [q[1], q[2], q[3]]]) : [q]));
      const t = kind === 'glass' ? clamp(th, 0.004, 0.02) : kind === 'metal' ? Math.min(th, 0.05) : th;
      for (const poly of polys) {
        const cc = centroid(poly), S = new Soup();
        prism(S, poly, t, cc, kind === 'stone' && this.level ? { rough: 0.12, rand, uvo, inset: 0.04 } : { uvo });
        const [hu, hv] = half(poly, cc);
        const b = add(S, cc[0], cc[1], hu, hv, t / 2);
        if (keep(cc[0], cc[1])) hold(b);
      }
    }
    this.batch(mat, pieces, kind);
  }

  // A solid mass broken into interlocking cells, smallest about the blow.
  block(ctx, e, c, rot, mat) {
    const { rand } = this.fx, { kind, n } = ctx;
    const cw = c.clone().applyQuaternion(rot), pieces = [];
    if (kind === 'wood') {
      const layers = clamp(Math.round(Math.cbrt(n) * (e[1] / Math.cbrt(e[0] * e[1] * e[2] + 1e-9))), 1, 6);
      const per = Math.max(2, Math.round(n / layers)), lh = e[1] / layers;
      const q = rot.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)); // prism z -> up
      for (let L = 0; L < layers; L++) for (const pc of woodPattern(e[0], e[2], 0, 0, per, rand)) {
        const cc = centroid(pc.poly), S = new Soup(), t = Math.min(lh, 0.05); strip(S, pc.left, pc.right, t, cc);
        this.chunk(pieces, ctx, S, q, _p.set(cc[0], -e[1] / 2 + (L + 0.5) * lh, -cc[1]).applyQuaternion(rot).add(cw), pc.poly, cc, t);
      }
      this.batch(mat, pieces, kind); return;
    }
    const he = e.map(v => Math.max(0.01, v / 2));
    const focus = new THREE.Vector3(...ctx.P).sub(cw).applyQuaternion(rot.clone().invert()).toArray().map((v, i) => clamp(v, -he[i], he[i]));
    const count = Math.min(n, 60), size = Math.cbrt((8 * he[0] * he[1] * he[2]) / count);
    const cells = voronoi3(boxHull(...he), seedsIn(he, count, rand, focus), kind === 'brick' ? [1.8, 0.8, 1.4] : [1, 1, 1]);
    const look = this.level && kind !== 'glass' ? { amp: size * (kind === 'metal' ? 0.05 : 0.16), freq: 2.2 / size, rings: this.level >= 3 ? 2 : 1 } : {};
    for (const h of cells) {
      if (!h) continue;
      const m = hullSoup(h, look); if (m.vol < size ** 3 * 0.02) continue;
      const b = this.body(kind, m.he[0] * 0.75, m.he[1] * 0.75, m.he[2] * 0.75);
      b.qx = rot.x; b.qy = rot.y; b.qz = rot.z; b.qw = rot.w;
      _p.set(m.c[0], m.c[1], m.c[2]).applyQuaternion(rot).add(cw);
      this.world.place(b, _p.x, _p.y, _p.z);
      if (this.level) this.world.hull(b, m.pts);
      b.user = { soup: m.soup, body: b }; pieces.push(b.user); this.launch(b, ctx);
    }
    this.batch(mat, pieces, kind);
  }
  chunk(pieces, ctx, S, q, at, poly, cc, t) {
    let a = 0.01, b = 0.01; for (const p of poly) { a = Math.max(a, Math.abs(p[0] - cc[0])); b = Math.max(b, Math.abs(p[1] - cc[1])); }
    const x = at.x, y = at.y, z = at.z;
    const body = this.body(ctx.kind, a * 0.75, b * 0.75, t / 2);
    body.qx = q.x; body.qy = q.y; body.qz = q.z; body.qw = q.w;
    this.world.place(body, x, y, z); body.user = { soup: S, body }; pieces.push(body.user); this.launch(body, ctx);
  }

  // Cut the real surface into patches, each keeping its own texture and vertex data.
  // `skin` replaces the surface with a library material and gives the breaks a raw interior.
  cut(meshes, ctx, rot, override, skin = null) {
    const { rand } = this.fx;
    const byMat = new Map();
    for (const m of meshes) { if (m.c.isInstancedMesh || m.c.isSkinnedMesh) continue; const k = override || skin || m.mat; if (!byMat.has(k)) byMat.set(k, []); byMat.get(k).push(m); }
    const totalA = meshes.reduce((s, m) => s + vol(m.bb), 0) || 1;
    const groups = [...byMat.entries()].map(([mat, ms]) => ({ mat, ms, w: ms.reduce((s, m) => s + vol(m.bb), 0) / totalA })).sort((a, b) => b.w - a.w).slice(0, 6);
    for (const G of groups) {
      // extra attributes (colour and whatever a custom material reads) ride along per vertex
      const extra = override || skin ? [] : Object.keys(G.ms[0].c.geometry.attributes).filter(k => !['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k) && G.ms.every(m => m.c.geometry.attributes[k]?.itemSize === G.ms[0].c.geometry.attributes[k].itemSize));
      const sizes = extra.map(k => G.ms[0].c.geometry.attributes[k].itemSize), W = 8 + sizes.reduce((a, b) => a + b, 0);
      let T = [];
      const nm = new THREE.Matrix3(), v = new THREE.Vector3();
      for (const m of G.ms) {
        const g = m.c.geometry, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv, idx = g.index, xa = extra.map(k => g.attributes[k]);
        nm.getNormalMatrix(m.c.matrixWorld);
        const cnt = idx ? idx.count : pa.count;
        for (let i = 0; i + 2 < cnt; i += 3) {
          const t = [];
          for (let q = 0; q < 3; q++) {
            const j = idx ? idx.getX(i + q) : i + q, o = new Float32Array(W);
            v.fromBufferAttribute(pa, j).applyMatrix4(m.c.matrixWorld); o[0] = v.x; o[1] = v.y; o[2] = v.z;
            if (na) { v.fromBufferAttribute(na, j).applyMatrix3(nm).normalize(); o[3] = v.x; o[4] = v.y; o[5] = v.z; } else o[4] = 1;
            if (ua) { o[6] = ua.getX(j); o[7] = ua.getY(j); }
            let at = 8; for (let e = 0; e < xa.length; e++) for (let c = 0; c < sizes[e]; c++) o[at++] = xa[e].getComponent(j, c);
            t.push(o);
          }
          T.push(t);
        }
      }
      const cap = this.level >= 2 ? 6000 : 2500;
      const k0 = clamp(Math.round(ctx.n * G.w * (override ? 1.5 : 1)), 2, 80);
      const cen = t => [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3];
      const pieces = [];
      if (this.level > 0 && !ctx.paper && T.length > 3 && T.length <= cap * 2) {
        this.cells(T, k0, ctx, W, pieces, !!override, !!skin);
      } else {
        if (T.length > cap * 2) { const st = Math.ceil(T.length / (cap * 2)); T = T.filter((_, i) => i % st === 0); }
        T = subdivide(T, Math.max(0.02, ctx.R / Math.sqrt(ctx.n) * (ctx.paper ? 0.5 : 0.9)), cap);
        const nt = T.length; if (!nt) continue;
        const k = clamp(k0, 2, Math.max(2, nt));
        const seeds = Array.from({ length: k }, () => cen(T[rand.int(nt)]));
        const cells = seeds.map(() => ({ s: new Soup(), x: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }));
        const stretch = ctx.kind === 'wood' && !ctx.paper ? [1.4, 0.4, 1.4] : [1, 1, 1];
        for (const t of T) {
          const c = cen(t); let best = 0, bd = 1e18;
          for (let s = 0; s < k; s++) { const d = ((c[0] - seeds[s][0]) * stretch[0]) ** 2 + ((c[1] - seeds[s][1]) * stretch[1]) ** 2 + ((c[2] - seeds[s][2]) * stretch[2]) ** 2; if (d < bd) { bd = d; best = s; } }
          const C = cells[best];
          for (const o of t) {
            for (let a = 0; a < 3; a++) { const val = o[a]; C.s.p.push(val); C.s.n.push(o[3 + a]); if (val < C.lo[a]) C.lo[a] = val; if (val > C.hi[a]) C.hi[a] = val; }
            C.s.uv.push(o[6], o[7]); C.s.e.push(0);
            if (W > 8) C.x.push(o);
          }
        }
        for (const C of cells) {
          if (!C.s.count) continue;
          const c = [0, 1, 2].map(a => (C.lo[a] + C.hi[a]) / 2), h = [0, 1, 2].map(a => Math.max(0.006, (C.hi[a] - C.lo[a]) / 2));
          const S = C.s; for (let i = 0; i < S.p.length; i++) S.p[i] -= c[i % 3];
          if (override) for (let i = 0; i < S.e.length; i++) S.e[i] = 0.06;
          else if (!ctx.paper) {
            const src = thicken(S, clamp(Math.min(...h) * 0.5 + 0.01, 0.008, 0.05 * Math.max(1, ctx.R)));
            if (W > 8 && src) for (const i of src) C.x.push(C.x[i]);
          }
          const b = this.body(ctx.kind, h[0] * 0.8, h[1] * 0.8, h[2] * 0.8);
          this.world.place(b, c[0], c[1], c[2]); b.user = { soup: S, body: b, raw: true, x: W > 8 ? C.x : null }; pieces.push(b.user); this.launch(b, ctx);
          if (ctx.paper) { b.drag = 2.2; b.adrag = 1.5; b.delay = rand() * 0.35; b.wx *= 0.4; b.wy *= 0.4; b.wz *= 0.4; }
        }
      }
      if (skin) for (const q of pieces) q.raw = false;
      const B = this.batch(override || (G.mat?.isShaderMaterial || !G.mat ? this.surf.lib(MATTER[ctx.kind].mat) : G.mat), pieces, override ? 'glass' : ctx.kind === 'glass' ? 'stone' : ctx.kind);
      if (B && W > 8) {
        let at = 8;
        extra.forEach((name, e) => {
          const n = sizes[e], arr = new Float32Array(B.g.attributes.position.count * n); let o = 0;
          for (const p of B.pieces) for (const x of p.x) for (let c = 0; c < n; c++) arr[o++] = x[at + c];
          B.g.setAttribute(name, new THREE.BufferAttribute(arr, n)); at += n;
        });
      }
      for (const p of pieces) p.x = null;
    }
  }

  // Split a surface exactly along the walls of Voronoi cells and close each piece.
  cells(T, k, ctx, W, pieces, glass, skin) {
    const { rand } = this.fx, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    // seeds drawn by area, so that finely modelled corners do not take them all
    const acc = new Float64Array(T.length); let sum = 0;
    T.forEach((t, i) => {
      for (const v of t) for (let a = 0; a < 3; a++) { if (v[a] < lo[a]) lo[a] = v[a]; if (v[a] > hi[a]) hi[a] = v[a]; }
      const [a, b, c] = t, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      sum += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; acc[i] = sum;
    });
    if (sum <= 0) return;
    const mid = lo.map((v, a) => (v + hi[a]) / 2), he = lo.map((v, a) => Math.max(0.01, (hi[a] - v) / 2) + 0.02);
    const pick = () => {
      const r = rand() * sum; let i = 0, j = T.length - 1;
      while (i < j) { const m = (i + j) >> 1; if (acc[m] < r) i = m + 1; else j = m; }
      let u = rand(), v = rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const [a, b, c] = T[i]; return [0, 1, 2].map(q => a[q] + (b[q] - a[q]) * u + (c[q] - a[q]) * v);
    };
    const solid = !glass && ctx.kind !== 'wood' && ctx.kind !== 'metal';
    const seeds = [], gap = Math.sqrt(sum / k) * 0.35;
    for (let i = 0, tries = 0; seeds.length < k && tries < k * 6; tries++, i++) {
      let s = pick();
      // prefer the neighbourhood of the blow
      if (i % 2 && Math.hypot(s[0] - ctx.P[0], s[1] - ctx.P[1], s[2] - ctx.P[2]) > ctx.R * (0.3 + rand())) continue;
      if (solid) { const f = rand() * 0.5; s = s.map((v, a) => v + (mid[a] - v) * f); }
      if (seeds.some(q => Math.hypot(q[0] - s[0], q[1] - s[1], q[2] - s[2]) < gap)) continue;
      seeds.push(s);
    }
    if (!seeds.length) seeds.push(mid);
    const cut = cutMesh(T, voronoi3(boxHull(he[0], he[1], he[2], mid), seeds), seeds);
    const tri2 = (c, h) => THREE.ShapeUtils.triangulateShape(c.map(p => new THREE.Vector2(p[0], p[1])), h.map(l => l.map(p => new THREE.Vector2(p[0], p[1]))));
    for (const C of cut) {
      if (!C.tris.length) continue;
      const l = [1e9, 1e9, 1e9], u = [-1e9, -1e9, -1e9];
      for (const t of C.tris) for (const v of t) for (let a = 0; a < 3; a++) { if (v[a] < l[a]) l[a] = v[a]; if (v[a] > u[a]) u[a] = v[a]; }
      const c = [0, 1, 2].map(a => (l[a] + u[a]) / 2), h = [0, 1, 2].map(a => Math.max(0.006, (u[a] - l[a]) / 2));
      if (Math.max(...h) < 0.008) continue;
      const S = new Soup(), X = W > 8 ? [] : null;
      for (const t of C.tris) for (const o of t) {
        S.p.push(o[0] - c[0], o[1] - c[1], o[2] - c[2]); S.n.push(o[3], o[4], o[5]); S.uv.push(o[6], o[7]); S.e.push(glass ? 0.06 : 0);
        if (X) X.push(o);
      }
      if (!glass) {
        let capped = 0;
        if (solid) for (const cap of C.caps) {
          const { tris, n } = capTris(cap, tri2), src = cap.loops[0][0];
          for (const [a, b, d, ua, ub, ud] of tris) {
            for (const [o, uv] of [[a, ua], [b, ub], [d, ud]]) { S.p.push(o[0] - c[0], o[1] - c[1], o[2] - c[2]); S.n.push(n[0], n[1], n[2]); if (skin) S.uv.push(uv[0], uv[1]); else S.uv.push(src[6], src[7]); S.e.push(1); if (X) X.push(src); }
            capped++;
          }
        }
        if (!capped) {
          const src = thicken(S, clamp(Math.min(...h) * 0.5 + 0.01, 0.008, 0.05 * Math.max(1, ctx.R)));
          if (X && src) for (const i of src) X.push(X[i]);
        }
      }
      const b = this.body(ctx.kind, h[0] * 0.8, h[1] * 0.8, h[2] * 0.8);
      this.world.place(b, c[0], c[1], c[2]);
      if (solid) { const pts = []; for (let i = 0; i < S.p.length; i += 3) pts.push([S.p[i], S.p[i + 1], S.p[i + 2]]); this.world.hull(b, extremes(pts)); }
      b.user = { soup: S, body: b, raw: true, x: X }; pieces.push(b.user); this.launch(b, ctx);
    }
  }

  // Pieces modelled ahead of time, each with its own interior.
  precut(list, ctx) {
    const box = new THREE.Box3(), ctr = new THREE.Vector3(), hs = new THREE.Vector3();
    for (const c of list.slice(0, Math.max(8, this.budget))) {
      box.setFromObject(c); if (box.isEmpty()) continue;
      box.getCenter(ctr); box.getSize(hs).multiplyScalar(0.5);
      const holder = new THREE.Group(); holder.userData.fx = true; holder.position.copy(ctr); holder.updateMatrixWorld(true);
      holder.attach(c);
      const b = this.body(kindOf(c.userData.kind) || ctx.kind, hs.x * 0.85, hs.y * 0.85, hs.z * 0.85);
      this.world.place(b, ctr.x, ctr.y, ctr.z);
      b.user = { obj: holder, body: b }; this.chunks.push(b.user); this.group.add(holder);
      this.launch(b, ctx);
    }
  }

  // An assembly comes apart into the parts it was built from.
  parts(meshes, ctx) {
    const list = meshes.filter(m => !m.c.isSkinnedMesh && !m.c.isInstancedMesh).sort((a, b) => vol(b.bb) - vol(a.bb));
    const keepN = Math.min(list.length, Math.max(4, Math.floor(this.budget * 0.5)));
    list.slice(0, keepN).forEach(m => {
      const c = m.c, g = c.geometry, bb = g.boundingBox;
      c.matrixWorld.decompose(_p, _q, _s);
      const ctr = bb.getCenter(new THREE.Vector3()).applyMatrix4(c.matrixWorld), hs = bb.getSize(new THREE.Vector3()).multiply(_s).multiplyScalar(0.5);
      const holder = new THREE.Group(), copy = new THREE.Mesh(g, c.material);
      copy.castShadow = c.castShadow; copy.receiveShadow = c.receiveShadow;
      copy.matrixAutoUpdate = false;
      // holder sits at the centre with the part's rotation
      const inv = new THREE.Matrix4().compose(ctr, _q, new THREE.Vector3(1, 1, 1)).invert();
      copy.matrix.multiplyMatrices(inv, c.matrixWorld);
      holder.add(copy); holder.userData.fx = true;
      const b = this.body(ctx.kind, Math.abs(hs.x) * 0.9, Math.abs(hs.y) * 0.9, Math.abs(hs.z) * 0.9);
      b.qx = _q.x; b.qy = _q.y; b.qz = _q.z; b.qw = _q.w;
      this.world.place(b, ctr.x, ctr.y, ctr.z);
      b.user = { obj: holder, body: b }; this.chunks.push(b.user); this.group.add(holder);
      holder.position.copy(ctr); holder.quaternion.copy(_q);
      this.launch(b, ctx);
    });
  }

  drop(h) {
    if (h.obj) { h.obj.removeFromParent(); h.obj = null; const i = this.frames.indexOf(h); if (i >= 0) this.frames.splice(i, 1); }
    if (!h.alive) return; h.alive = false;
    for (const b of h.bodies || []) if (b.on && b.owner === h) { this.evict(b); b.on = false; b.owner = null; }
    h.bodies = [];
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    this.hitBudget = 6;
    this.world.piling = this.T.on.piling && this.level > 0;
    if (dt > 0) this.world.update(dt);
    if (this.breaks.length) { for (const q of this.breaks.splice(0)) this.split(q); }
    const a = this.world.alpha, fadeS = this.T.debrisFadeS;
    for (const k in this.kinds) for (const q of this.kinds[k].all) q.mesh.count = 0;
    for (const b of this.world.bodies) {
      if (!b.on || !b.user) continue;
      if (!b.lift && (b.age > b.rest || (b.gscale < 0.5 && b.age > Math.max(8, b.ghost ? b.rest : 8)))) {
        b.fade += dt / fadeS;
        if (b.fade >= 1) { this.evict(b); b.on = false; b.owner = null; continue; }
      }
      const u = b.user;
      if (dt > 0 && b.rad > 0.18 && !b.lift && !b.sleep && !b.touch && !b.ghost && b.delay <= 0 && b.age < 4 && this.level > 0 && (b.kind === 'stone' || b.kind === 'brick') && this.fx.rand() < dt * this.T.debrisTrailPerS * this.fx.pk) this.fx.debrisTrail?.(b);
      if (u.batch) { if (!b.sleep || b.fade > 0 || !u.drawn) u.batch.dirty = true; continue; }
      _p.set(b.px + (b.x - b.px) * a, b.py + (b.y - b.py) * a, b.pz + (b.z - b.pz) * a);
      _q.set(b.pqx, b.pqy, b.pqz, b.pqw); _q2.set(b.qx, b.qy, b.qz, b.qw); _q.slerp(_q2, a);
      const f = 1 - b.fade * b.fade;
      if (u.obj) { u.obj.position.copy(_p); u.obj.position.y -= b.fade * b.hy * 2; u.obj.quaternion.copy(_q); u.obj.scale.setScalar(Math.max(0.01, f)); continue; }
      const mesh = u.K.mesh, i = mesh.count++;
      _m.compose(_p, _q, _s.set(u.sx * f, u.sy * f, u.sz * f));
      mesh.setMatrixAt(i, _m); mesh.instanceColor.setXYZ(i, u.c[0], u.c[1], u.c[2]);
    }
    for (const k in this.kinds) for (const q of this.kinds[k].all) {
      const mesh = q.mesh; mesh.visible = mesh.count > 0;
      if (mesh.count) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    }
    for (let i = this.batches.length - 1; i >= 0; i--) {
      const B = this.batches[i];
      if (B.left <= 0) { this.freeBatch(B); this.batches.splice(i, 1); continue; }
      if (B.dirty) this.skin(B, a);
    }
  }
  skin(B, a) {
    const P = B.g.attributes.position.array, N = B.g.attributes.normal.array, lp = B.lp, ln = B.ln;
    for (const p of B.pieces) {
      const s = p.start * 3, e = s + p.n * 3;
      if (p.dead) { if (!p.gone) { P.fill(0, s, e); p.gone = true; } continue; }
      const b = p.body;
      if (b.sleep && p.drawn === 2 && !b.fade) continue;
      p.drawn = b.sleep ? 2 : 1;
      _q.set(b.pqx, b.pqy, b.pqz, b.pqw); _q2.set(b.qx, b.qy, b.qz, b.qw); _q.slerp(_q2, a);
      const f = 1 - b.fade * b.fade;
      _m.makeRotationFromQuaternion(_q); const m = _m.elements;
      const x = b.px + (b.x - b.px) * a, y = b.py + (b.y - b.py) * a, z = b.pz + (b.z - b.pz) * a;
      for (let i = s; i < e; i += 3) {
        const vx = lp[i] * f, vy = lp[i + 1] * f, vz = lp[i + 2] * f;
        P[i] = m[0] * vx + m[4] * vy + m[8] * vz + x; P[i + 1] = m[1] * vx + m[5] * vy + m[9] * vz + y; P[i + 2] = m[2] * vx + m[6] * vy + m[10] * vz + z;
        const nx = ln[i], ny = ln[i + 1], nz = ln[i + 2];
        N[i] = m[0] * nx + m[4] * ny + m[8] * nz; N[i + 1] = m[1] * nx + m[5] * ny + m[9] * nz; N[i + 2] = m[2] * nx + m[6] * ny + m[10] * nz;
      }
    }
    B.g.attributes.position.needsUpdate = true; B.g.attributes.normal.needsUpdate = true; B.dirty = false;
  }
  freeBatch(B) { B.mesh.removeFromParent(); B.g.dispose(); }
  clear() {
    for (const B of this.batches) this.freeBatch(B);
    for (const u of this.chunks) u.obj.removeFromParent();
    for (const b of this.world.bodies) { if (b.owner) { b.owner.alive = false; b.owner = null; } }
    for (const h of this.frames) { h.obj?.removeFromParent(); h.obj = null; }
    this.frames.length = 0; this.batches.length = 0; this.chunks.length = 0; this.world.clear();
    this.breaks.length = 0; this.world.field = null;
    for (const k in this.kinds) { for (const q of this.kinds[k].all) { q.mesh.count = 0; q.mesh.visible = false; } this.kinds[k].stale = true; }
  }
  dispose() { this.clear(); for (const k in this.kinds) for (const q of this.kinds[k].all) { q.mesh.geometry.dispose(); q.mesh.dispose(); } this.group.removeFromParent(); }
}

// Freshly broken faces: paler stone, raw wood.
const INNER = { brick: [1.25, 1.1, 1.0], stone: [1.2, 1.18, 1.15], wood: [1.7, 1.5, 1.2], metal: [1.3, 1.3, 1.3] };
const vol = bb => { const x = bb.max.x - bb.min.x, y = bb.max.y - bb.min.y, z = bb.max.z - bb.min.z; return x * y + y * z + x * z + 1e-6; };
const isGlass = m => !!m.mat && !m.mat.userData?.decal && ((m.mat.transparent && !m.mat.map) || m.mat.transmission > 0.3 || /glass|prop_mirror/i.test(`${m.mat.name} ${m.c.name} ${m.mat.userData?.gfx || ''}`));
const isBoxy = m => m.n <= 12 || /Box/.test(m.c.geometry.type) || m.c.userData.box || (m.c.geometry.userData?.cached && m.n <= 400);

function swapYZ(T, S) { // prism plane xy -> xz, keeping the winding
  for (let i = 0; i < T.p.length; i += 3) { S.p.push(T.p[i], T.p[i + 2], -T.p[i + 1]); S.n.push(T.n[i], T.n[i + 2], -T.n[i + 1]); }
  S.uv.push(...T.uv); S.e.push(...T.e);
}

const PLAIN = new Set(['position', 'normal', 'uv', 'uv1', 'uv2', 'color', 'tangent', 'skinIndex', 'skinWeight', 'edge', 'surf']);

// Split long triangles so that patches have something to be cut from.
function subdivide(tris, maxLen, cap) {
  const out = [], L = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let total = tris.length;
  while (tris.length) {
    const t = tris.pop();
    const l = [L(t[0], t[1]), L(t[1], t[2]), L(t[2], t[0])], i = l[0] > l[1] ? (l[0] > l[2] ? 0 : 2) : (l[1] > l[2] ? 1 : 2);
    if (l[i] > maxLen && total < cap) {
      const a = t[i], b = t[(i + 1) % 3], c = t[(i + 2) % 3], m = new Float32Array(a.length);
      for (let k = 0; k < a.length; k++) m[k] = (a[k] + b[k]) / 2;
      tris.push([a, m, c], [m, b, c]); total++;
    } else out.push(t);
  }
  return out;
}

// Give an open patch a back and a rim so that it reads as solid. Returns the source vertex of each added one.
function thicken(S, t) {
  const n = S.p.length, key = i => `${Math.round(S.p[i] * 500)},${Math.round(S.p[i + 1] * 500)},${Math.round(S.p[i + 2] * 500)}`;
  const edges = new Map();
  for (let i = 0; i < n; i += 9) for (let k = 0; k < 3; k++) {
    const a = i + k * 3, b = i + ((k + 1) % 3) * 3, ka = key(a), kb = key(b);
    if (edges.has(kb + '|' + ka)) edges.delete(kb + '|' + ka); else edges.set(ka + '|' + kb, [a, b]);
  }
  if (!edges.size) return null;
  const back = i => [S.p[i] - S.n[i] * t, S.p[i + 1] - S.n[i + 1] * t, S.p[i + 2] - S.n[i + 2] * t];
  const fr = i => [S.p[i], S.p[i + 1], S.p[i + 2]], uv = i => [S.uv[(i / 3) * 2], S.uv[(i / 3) * 2 + 1]];
  const rim = [...edges.values()].map(([a, b]) => [fr(a), back(a), back(b), fr(b), uv(a), uv(b), a / 3, b / 3]);
  const src = [];
  for (let i = 0; i < n; i += 9) for (const k of [0, 2, 1]) { const j = i + k * 3; S.p.push(...back(j)); S.n.push(-S.n[j], -S.n[j + 1], -S.n[j + 2]); S.uv.push(...uv(j)); S.e.push(1); src.push(j / 3); }
  for (const [a, b, c, d, ua, ub, ia, ib] of rim) {
    let m = S.count; S.tri(a, b, c, ua, ua, ub, 1); if (S.count > m) src.push(ia, ia, ib);
    m = S.count; S.tri(a, c, d, ua, ub, ub, 1); if (S.count > m) src.push(ia, ib, ib);
  }
  return src;
}
