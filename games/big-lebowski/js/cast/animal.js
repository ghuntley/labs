// The dog and the ferret.
import * as THREE from '../gfx/three.js';
import { bytes } from '../gfx/assets.js';
import { actorQuality } from './shared.js';
import { unpack } from './fig/pack.js';
import { castMaterial } from './fig/shaders.js';
import { meterUniforms, roomUniforms, meter, syncHost, cameraOf } from './fig/host.js';
import { BeastAnim, BEAST, chan as C, legAt } from './anim/beast.js';
import { clamp, damp, wrap } from './anim/math.js';

let pack = null, count = 0;
const built = new Map();

const attr = (a, k, n = false) => new THREE.BufferAttribute(a, k, n);
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function read(pk, r) {
  const n = r.n, v = k => (r[k] ? pk.view(r[k]) : null);
  const v3 = a => { const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = a[i * 4 + k] / 127; return o; };
  return { n, pos: pk.f32(r.pos, pk.meta.qs), nrm: v3(v('nrm')), tan: r.tan && v3(v('tan')), col: v('col'), fur: v('fur'), mat: v('mat'), j: v('j'), w: v('w'), uv: r.uv && pk.f32(r.uv, 1 / 65535), idx: v('idx') };
}

/** Joins pieces into one skinned geometry. Each piece: { m, layers, kind, share }. */
function join(pieces) {
  let nv = 0, ni = 0;
  const plan = pieces.map(p => {
    const L = p.layers || 1, cnt = p.share ? Math.floor(p.m.idx.length / 3 / p.per * p.share) * p.per * 3 : p.m.idx.length;
    const verts = p.share ? cnt / 3 / p.per * (p.per + 2) : p.m.n;
    nv += verts * L; ni += cnt * L; return { ...p, L, cnt, verts };
  });
  const furry = !!plan[0].m.fur;
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), J = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4), UV = new Float32Array(nv * 2), I = new Uint16Array(ni);
  const Col = furry ? new Uint8Array(nv * 4) : new Float32Array(nv * 4), F = furry ? new Uint8Array(nv * 4) : new Float32Array(nv * 4), T = furry ? new Float32Array(nv * 3) : null;
  let o = 0, q = 0;
  for (const { m, L, cnt, verts, kind } of plan) for (let l = 0; l < L; l++) {
    const cut = (a, k) => a.subarray(0, verts * k);
    P.set(cut(m.pos, 3), o * 3); N.set(cut(m.nrm, 3), o * 3); J.set(cut(m.j, 4), o * 4); W.set(cut(m.w, 4), o * 4);
    if (m.uv) UV.set(cut(m.uv, 2), o * 2);
    if (furry) {
      Col.set(cut(m.col, 4), o * 4); F.set(cut(m.fur, 4), o * 4); T.set(cut(m.tan, 3), o * 3);
      if (kind) for (let i = 0; i < verts; i++) { F[(o + i) * 4] = Math.round(255 * (l + 1) / L); F[(o + i) * 4 + 3] = 128; }
    } else for (let i = 0; i < verts * 4; i++) { Col[o * 4 + i] = i % 4 === 3 ? 0 : lin(m.col[i] / 255); F[o * 4 + i] = m.mat[i] / 255; }
    for (let i = 0; i < cnt; i++) I[q + i] = m.idx[i] + o;
    o += verts; q += cnt;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', attr(P, 3)); g.setAttribute('normal', attr(N, 3)); g.setAttribute('uv', attr(UV, 2));
  g.setAttribute('skinIndex', attr(J, 4)); g.setAttribute('skinWeight', attr(W, 4, true));
  if (furry) { g.setAttribute('aCol', attr(Col, 4, true)); g.setAttribute('aFur', attr(F, 4, true)); g.setAttribute('aTan', attr(T, 3)); }
  else { g.setAttribute('aCol', attr(Col, 4)); g.setAttribute('aMat', attr(F, 4)); }
  g.setIndex(attr(I, 1));
  return g;
}

/** Loads an animal. C is the cast's shared context. */
export async function loadAnimal(id, C) {
  pack ||= bytes('cast/animals.bin').then(unpack).catch(e => { pack = null; throw e; });
  const pk = await pack;
  C.tex.get('fx/fur.webp'); C.tex.get('fx/tuft.webp');
  await C.tex.ready();
  let A = built.get(id);
  if (!A) {
    const d = pk.meta.animals[id], det = C.detail, R = k => read(pk, d[k]);
    const body = R(det === 0 ? 'low' : 'body'), shell = R('shell'), cards = R('cards'), hard = R('hard');
    const layers = [0, 5, 8, 12, 14][det] ?? 12, share = det === 0 ? 0.5 : det === 1 ? 0.7 : 1;
    const near = [{ m: body }, { m: cards, share, per: d.per }];
    if (layers) near.splice(1, 0, { m: shell, layers, kind: 1 });
    const bi = Object.fromEntries(d.bones.map((n, i) => [n, i]));
    A = { id, d, C, bi, gone: false, near: join(near), far: join([{ m: R('low') }, { m: cards, share: 0.4, per: d.per }]), hard: join([{ m: hard }]), fringe: det >= 2 ? join([{ m: cards }]) : null, swell: layers ? 0 : 0.5 * d.shellK };
    built.set(id, A);
  }
  return A;
}

const V3 = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = Q(), _q2 = Q(), _a = V3(), _b = V3(), _c = V3(), _d = V3(), _k = V3(), _p = V3(), _t = V3(), _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0);
const LEGS = [['armL', 'foreL', 'pawL'], ['armR', 'foreR', 'pawR'], ['thighL', 'shinL', 'footL'], ['thighR', 'shinR', 'footR']];

function basis(m, dir, side) {
  _c.crossVectors(side, dir).normalize(); _d.crossVectors(dir, _c);
  return m.makeBasis(_d, dir, _c);
}

export class Animal {
  constructor(A, id) {
    this.id = id; this.asset = A; this.animal = true;
    const d = A.d, C0 = A.C;
    this.root = new THREE.Group(); this.root.name = 'animal:' + id; this.body = this.root;
    this.rest = d.joints.map(j => new THREE.Vector3(...j));
    this.list = d.bones.map((n, i) => { const b = new THREE.Bone(); b.name = n; b.position.copy(this.rest[i]); return b; });
    this.bones = {};
    d.bones.forEach((n, i) => { const p = d.par[i], b = this.list[i]; this.bones[n] = b; if (p < 0) this.root.add(b); else { b.position.sub(this.rest[p]); this.list[p].add(b); } });
    this.skel = new THREE.Skeleton(this.list, this.rest.map(r => new THREE.Matrix4().makeTranslation(-r.x, -r.y, -r.z)));
    this.wp = this.rest.map(r => r.clone()); this.wq = this.rest.map(() => Q());
    this.hip = this.rest[0].y;
    this.legs = LEGS.map((L, i) => {
      const [a, b, c] = L.map(n => A.bi[n]), u = this.rest[b].clone().sub(this.rest[a]), l = this.rest[c].clone().sub(this.rest[b]);
      const inv = (v) => new THREE.Quaternion().setFromRotationMatrix(basis(_m1, v.clone().normalize(), X)).invert();
      return { a, b, c, l1: u.length(), l2: l.length(), i1: inv(u), i2: inv(l), par: d.par[a], s: i % 2 ? -1 : 1, front: i < 2 };
    });

    // what the light meter needs
    this.S = { skel: this.skel }; this.roomU = roomUniforms();
    this.lightU = meterUniforms(this.rest[A.bi.head], A.bi.head, new THREE.Color(0.4, 0.3, 0.22));
    this.furU = { value: new THREE.Vector4(d.tile, d.sheen, A.swell, d.shellK) }; this.swayU = { value: new THREE.Vector4() };
    const U = { ...this.lightU, tFur: C0.tex.get('fx/fur.webp'), tTuft: C0.tex.get('fx/tuft.webp'), uFur: this.furU, uSway: this.swayU };
    const coat = (defines, params = {}) => castMaterial('fur', { fx: this.roomU, physical: false, uniforms: U, defines, params: { side: THREE.DoubleSide, ...params } });
    const hard = castMaterial('plain', { fx: this.roomU, physical: C0.detail > 0, params: { side: THREE.DoubleSide } });
    const parts = [[A.near, coat(A.fringe ? { C_SOFT: 1 } : {}), 'coat'], [A.hard, hard, 'features']];
    // the soft edges of the tufts, blended over the solid coat
    if (A.fringe) parts.push([A.fringe, coat({ C_SOFT: 1, C_HAIRPASS2: 1 }, { transparent: true, depthWrite: false, forceSinglePass: true }), 'fringe']);
    this.mats = parts.map(p => p[1]);
    this.meshes = parts.map(([g, m, n]) => {
      const me = new THREE.SkinnedMesh(g, m); me.name = n; me.bind(this.skel, new THREE.Matrix4());
      me.castShadow = actorQuality.shadows && n === 'coat'; me.receiveShadow = actorQuality.shadows;
      me.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.hip, 0), 0.6);
      me.onBeforeRender = (r, scene, cam) => { const fr = r.info.render.frame; if (fr !== this.metered && !scene.overrideMaterial) { this.metered = fr; if (syncHost(this.root, cam)) meter(this, cam); } };
      if (n === 'fringe') { me.renderOrder = 1; me.userData.fx = true; }
      this.root.add(me); return me;
    });

    this.an = new BeastAnim(A.id, this.hip, ++count);
    this.speed = 0; this.gait = 'walk'; this.rate = 1; this.lean = 0; this.look = null; this.eyesShut = false; this.params = {};
    this.talking = false; this.lips = null; this.jaw = 1; this.anim = null; this.seen = null; this.props = {};
    this.lookYaw = 0; this.lookPitch = 0; this.far = false;
    this.sway = V3(); this.swayV = V3(); this.last = null; this.vel = V3();
  }

  get cur() { return this.an.cur; }
  get t() { return this.an.t; } set t(v) { this.an.t = v; }
  get done() { return false; }
  get name() { return this.an.cur.name; }
  play(name, fade = BEAST.blendSec, o = {}) { this.an.play(name, fade, o.restart); }
  move() {}
  setOverlay(name) { this.over = name || null; }
  setMood() {}
  settleFace() {}
  hold(slot, obj, bone = 'head', off = [0, 0, 0], rot = [0, 0, 0]) {
    if (this.props[slot]) { this.props[slot].removeFromParent(); delete this.props[slot]; }
    if (!obj) return null;
    obj.position.set(...off); obj.rotation.set(...rot); (this.bones[bone] || this.bones.head).add(obj); this.props[slot] = obj; return obj;
  }
  bone(name) { return this.bones[name]; }
  bonePos(name, out = V3()) { return (this.bones[name] || this.bones.head).getWorldPosition(out); }
  dispose() { this.root.removeFromParent(); for (const m of this.mats) m.dispose(); this.skel.dispose(); }

  rot(n, x, y = 0, z = 0) { this.bones[n].quaternion.setFromEuler(_e.set(x, y, z, 'YXZ')); }
  fk(i) {
    const b = this.list[i], p = this.asset.d.par[i];
    if (p < 0) { this.wp[i].copy(b.position); this.wq[i].copy(b.quaternion); return; }
    this.wp[i].copy(b.position).applyQuaternion(this.wq[p]).add(this.wp[p]); this.wq[i].multiplyQuaternions(this.wq[p], b.quaternion);
  }
  setWorld(i, q) { this.list[i].quaternion.copy(this.wq[this.asset.d.par[i]]).invert().multiply(q); this.fk(i); }

  update(dt) {
    dt = Math.max(0, Math.min(dt || 0, 0.2));
    // the stage names an animal's move in `anim`
    const want = this.over || this.anim;
    if (want && want !== this.seen) { this.an.play(want, this.seen === null ? 0 : BEAST.blendSec); this.seen = want; }
    const run = this.gait === 'run' || this.gait === 'jog' ? 1 : null;
    const a = this.an.update(dt, this.speed || 0, this.rate ?? 1, run).a, H = this.hip, g = k => a[C[k]];

    // gaze
    let ly = 0, lp = 0;
    if (this.look && g('look') > 0) {
      this.root.updateWorldMatrix(true, false); this.root.worldToLocal(_a.copy(this.look));
      const h = this.rest[this.asset.bi.head]; _a.sub(h);
      const y = wrap(Math.atan2(_a.x, _a.z));
      if (Math.abs(y) < 2.2) { ly = clamp(y, -1.1, 1.1) * g('look'); lp = clamp(-Math.atan2(_a.y, Math.hypot(_a.x, _a.z)), -0.6, 0.5) * g('look'); }
    }
    this.lookYaw = damp(this.lookYaw, ly, BEAST.lookPerSec, dt); this.lookPitch = damp(this.lookPitch, lp, BEAST.lookPerSec, dt);

    const arch = g('arch'), bend = g('bend');
    this.list[0].position.set(this.rest[0].x + g('x') * H, this.rest[0].y + g('y') * H, this.rest[0].z + g('z') * H);
    this.rot('hips', g('pitch') - arch * 0.5, g('yaw') - bend * 0.5, g('roll') - g('twist') * 0.5);
    this.rot('spine', arch * 0.5, bend * 0.5, g('twist') * 0.5);
    this.rot('chest', arch * 0.5, bend * 0.5, g('twist') * 0.5);
    this.rot('neck', g('np') + this.lookPitch * 0.5, g('ny') + this.lookYaw * 0.55);
    this.rot('head', g('hp') + this.lookPitch * 0.5, g('hy') + this.lookYaw * 0.45, g('hr'));
    this.rot('jaw', clamp(g('jaw') + (this.talking ? 0.2 + 0.2 * Math.sin(this.an.time * 20) : 0), 0, 0.7));
    const ear = g('ear'), eo = g('earOut');
    this.rot('earL', -ear * 0.8, 0, -eo * 0.6 - ear * 0.2); this.rot('earR', -ear * 0.8, 0, eo * 0.6 + ear * 0.2);
    const wag = g('wag'), ph = this.an.wagPh;
    for (let i = 0; i < 4; i++) {
      const w = Math.sin(ph - i * 0.7) * wag * (i ? 0.5 : 0.8);
      // swing about the vertical whatever way the tail points
      this.bones['tail' + (i + 1)].quaternion.setFromEuler(_e.set(i ? g('curl') : g('tp') + arch * 0.5, (i ? 0.5 : 1) * g('ty') + w + (i ? 0 : bend * 0.5), this.asset.id === 'dog' ? w * 0.8 : 0, 'YXZ'));
    }
    for (let i = 0; i < this.list.length; i++) this.fk(i);

    this.legs.forEach((L, i) => {
      const o = legAt(i), free = a[o + 4], r = this.rest[L.c];
      _t.set(r.x + a[o] * H * L.s, r.y + a[o + 1] * H, r.z + a[o + 2] * H);
      if (free > 0) { _b.copy(_t).sub(this.rest[L.par]).applyQuaternion(this.wq[L.par]).add(this.wp[L.par]); _t.lerp(_b, free); }
      const S = this.wp[L.a], max = (L.l1 + L.l2) * 0.995;
      _a.subVectors(_t, S); let dist = _a.length(); _a.divideScalar(dist || 1);
      dist = clamp(dist, Math.abs(L.l1 - L.l2) + 0.2 * max, max);
      // elbows point back, knees forward
      _p.set(L.s * (0.1 + g('splay')), 0, L.front ? -1 : 1).applyQuaternion(this.wq[L.par]);
      _p.addScaledVector(_a, -_p.dot(_a)).normalize();
      const along = (L.l1 * L.l1 - L.l2 * L.l2 + dist * dist) / (2 * dist), out = Math.sqrt(Math.max(0, L.l1 * L.l1 - along * along));
      _k.copy(S).addScaledVector(_a, along).addScaledVector(_p, out);
      _t.copy(S).addScaledVector(_a, dist);
      const side = _b.crossVectors(_a, _p).multiplyScalar(L.front ? 1 : -1).normalize();
      const aim = (bone, from, to, inv) => { const dir = V3().subVectors(to, from).normalize(); _q.setFromRotationMatrix(basis(_m2, dir, side)).multiply(inv); this.setWorld(bone, _q); };
      aim(L.a, S, _k, L.i1); aim(L.b, _k, _t, L.i2);
      _q.setFromAxisAngle(X, a[o + 3]);
      if (free > 0) _q.premultiply(_q2.identity().slerp(this.wq[L.par], free));
      this.setWorld(L.c, _q);
    });

    this.coat(dt);
  }

  /** The tips of the coat lag behind the body; far off, a plainer coat. */
  coat(dt) {
    const p = this.params || {};
    this.root.updateWorldMatrix(true, false);
    _a.copy(this.wp[0]).applyMatrix4(this.root.matrixWorld);
    if (!this.last || this.last.distanceTo(_a) > 1) { this.last = _a.clone(); this.vel.set(0, 0, 0); }
    if (dt > 1e-4) {
      _b.subVectors(_a, this.last).divideScalar(dt); this.last.copy(_a);
      _c.subVectors(_b, this.vel); this.vel.lerp(_b, 1 - Math.exp(-20 * dt));
      this.swayV.addScaledVector(_c, -BEAST.furLag * 10);
      const n = Math.ceil(dt / 0.01), h = dt / n;
      for (let i = 0; i < n; i++) { this.swayV.addScaledVector(this.sway, -BEAST.furStiff * h).multiplyScalar(Math.exp(-BEAST.furDamp * h)); this.sway.addScaledVector(this.swayV, h); }
      this.sway.clampLength(0, BEAST.furMaxM);
    }
    // into the frame of the body
    this.root.getWorldQuaternion(_q).multiply(this.wq[0]).invert();
    _b.copy(this.sway).applyQuaternion(_q);
    this.swayU.value.set(_b.x, _b.y, _b.z, clamp(+p.wet || 0, 0, 1));
    const cam = cameraOf(this.root);
    if (cam) {
      const dist = cam.position.distanceTo(_a) * Math.min(1.6, Math.max(0.3, Math.tan((cam.fov * Math.PI) / 360) / 0.466)), lim = this.asset.C.detail <= 1 ? 5 : 9;
      const far = this.far ? dist > lim * 0.9 : dist > lim;
      if (far !== this.far) { this.far = far; this.meshes[0].geometry = far ? this.asset.far : this.asset.near; this.furU.value.z = far ? 0.5 * this.asset.d.shellK : this.asset.swell; if (this.meshes[2]) this.meshes[2].visible = !far; }
    }
  }
}
