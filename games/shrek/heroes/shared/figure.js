// The shared Figure: loads cast models, builds skeletons and skinned meshes, and runs face, motion and effects.
import * as THREE from '../../vendor/three.module.min.js';
import { readGlb } from './glb.js';
import { bodyMaterial, CLASS_NAMES, figureUniforms, loadDetail, loadCards, sharedUniforms } from './material.js';
import { eyeMaterial, driveEyes } from './eye.js';
import { skinMaterial, bodySkin, loadSkin, driveWrinkles } from './skin.js';
import { hairMaterial, hairHull, loadHair } from './hair.js';
import { FaceDriver, Morpher } from './face.js';
import { Secondary } from './motion.js';
import { BodyFx } from './effects.js';
import { TUNE, SWITCH } from './tune.js';
import { SOCKETS } from '../../engine/rig.js';
import { castInfo } from '../../engine/vocab.js';
import { hash, clamp, follow } from '../../engine/math.js';

// ------------------------------------------------------------------ model cache
const models = new Map(); let epoch = 0;

function geometry(part) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(part.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(part.nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
  g.setAttribute('cCol', new THREE.BufferAttribute(part.col, 4, true));
  g.setAttribute('cSurf', new THREE.BufferAttribute(part.surf, 4, false));
  if (part.uv1) g.setAttribute('uv1', new THREE.BufferAttribute(part.uv1, 2, true));
  if (part.joints) { g.setAttribute('skinIndex', new THREE.BufferAttribute(part.joints, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(part.weights, 4, true)); }
  g.setIndex(new THREE.BufferAttribute(part.index, 1));
  g.setDrawRange(part.lods[0][0], part.lods[0][1]);
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
// A view of shared buffers with its own draw range (and own positions when morphed).
function instanceGeometry(base, part, morph) {
  const g = new THREE.BufferGeometry();
  for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
  if (morph) {
    g.setAttribute('position', new THREE.BufferAttribute(part.pos.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(part.nrm.slice(), 3).setUsage(THREE.DynamicDrawUsage));
  }
  g.setIndex(base.index); g.boundingSphere = base.boundingSphere; g.boundingBox = base.boundingBox;
  g.setDrawRange(part.lods[0][0], part.lods[0][1]);
  return g;
}
function lodGeometry(part, n) {
  const L = part.lods, i = Math.min(n, L.length - 1); part.lv ||= [part.geo];
  if (!part.lv[i]) { const g = part.lv[i] = instanceGeometry(part.geo, part, false); g.setDrawRange(L[i][0], L[i][1]); }
  return part.lv[i];
}
function dropGeometry(g, base) {
  // release only what this instance owns
  for (const k in g.attributes) if (g.attributes[k] === base.attributes[k]) g.deleteAttribute(k);
  g.setIndex(null); g.dispose();
}

// Puts a shared head on a body: its parts, the bones only it has, and its metadata.
function graft(m, h) {
  const map = h.bones.map(b => {
    if (m.index[b.name] !== undefined) return m.index[b.name];
    const par = m.index[h.bones[b.parent].name], pw = m.bones[par].world, i = m.bones.length;
    m.bones.push({ name: b.name, parent: par, pos: b.world.map((v, c) => v - pw[c]), world: b.world }); return (m.index[b.name] = i);
  });
  const skip = new Set(m.meta.graftSkip || []);
  for (const p of h.parts) {
    if (skip.has(p.name) || skip.has(p.tag)) continue;
    if (p.joints) { p.joints = p.joints.slice(); for (let i = 0; i < p.joints.length; i++) p.joints[i] = map[p.joints[i]]; }
    m.parts.push(p);
  }
  const H = h.meta, M = m.meta;
  for (const k of ['eye', 'eyeR', 'skin', 'hair', 'faceR', 'faceAt', 'ears', 'spots', 'faces', 'rest', 'mouthGain', 'eyeMax']) if (H[k] !== undefined && M[k] === undefined) M[k] = H[k];
  if (H.springs) M.springs = [...(M.springs || []), ...H.springs];
  if (H.jiggle) M.jiggle = [...(M.jiggle || []), ...H.jiggle];
  if (skip.has('ears')) delete M.ears;
  for (const k in H.sockets || {}) if (!M.sockets?.[k]) (M.sockets ||= {})[k] = H.sockets[k];
}

export function loadModel(R, path) {
  let e = models.get(path);
  if (!e) {
    e = { path, model: null, used: epoch, refs: 0 };
    e.ready = Promise.resolve().then(() => R.assets.bytes(path)).then(readGlb).then(async m => {
      if (m.meta.graft) graft(m, await readGlb(await R.assets.bytes(m.meta.graft)));
      for (const p of m.parts) p.geo = geometry(p);
      if (m.meta.atlas && R.assets.texture && typeof document !== 'undefined' && (R.q?.level ?? 3) > 0) {
        try { const [map, normal] = await Promise.all([R.assets.texture(m.meta.atlas[0], { srgb: true, flipY: false }), R.assets.texture(m.meta.atlas[1], { srgb: false, flipY: false })]); m.atlas = { map, normal }; } catch (err) { console.warn('cast atlas', err); }
      }
      if (m.meta.skin) m.skin = await loadSkin(R, m.meta.skin.maps);
      if (m.parts.some(p => p.kind === 'cards' || p.kind === 'soft')) await loadCards(R);
      if (m.parts.some(p => p.kind === 'hair')) await loadHair(R);
      e.model = m; return m;
    });
    e.ready.catch(err => { console.error('cast model', path, err); models.delete(path); });
    models.set(path, e);
  }
  e.used = epoch; return e;
}
// Joins several unmorphed parts of one model into a single cached part, so optional pieces cost one draw call.
function mergedPart(m, parts) {
  const key = parts.map(p => p.name).join('|'); m.merged ||= new Map();
  if (m.merged.has(key)) return m.merged.get(key);
  const nv = parts.reduce((a, p) => a + p.nv, 0), nl = Math.max(...parts.map(p => p.lods.length));
  const out = { name: 'merged', kind: 'body', nv, double: parts[0].double, lods: [], shapes: {},
    pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), col: new Uint8Array(nv * 4), surf: new Uint8Array(nv * 4),
    joints: parts[0].joints ? new Uint8Array(nv * 4) : null, weights: parts[0].joints ? new Uint8Array(nv * 4) : null };
  const ranges = []; let total = 0;
  for (let l = 0; l < nl; l++) { let c = 0; for (const p of parts) c += p.lods[Math.min(l, p.lods.length - 1)][1]; ranges.push([total, c]); total += c; }
  out.index = nv > 65535 ? new Uint32Array(total) : new Uint16Array(total); out.lods = ranges;
  const fill = ranges.map(r => r[0]); let o = 0;
  for (const p of parts) {
    out.pos.set(p.pos, o * 3); out.nrm.set(p.nrm, o * 3); out.uv.set(p.uv, o * 2); out.col.set(p.col, o * 4); out.surf.set(p.surf, o * 4);
    if (out.joints) { out.joints.set(p.joints, o * 4); out.weights.set(p.weights, o * 4); }
    for (let l = 0; l < nl; l++) { const [s0, c] = p.lods[Math.min(l, p.lods.length - 1)]; for (let i = 0; i < c; i++) out.index[fill[l]++] = p.index[s0 + i] + o; }
    o += p.nv;
  }
  out.geo = geometry(out); m.merged.set(key, out); return out;
}
function dropPart(p) { (p.lv || []).slice(1).forEach(g => g && dropGeometry(g, p.geo)); p.geo.dispose(); }

export function trimModels(prefix = '') {
  epoch++;
  for (const [k, e] of models) if (k.startsWith(prefix) && !e.refs && e.model && epoch - e.used > 1) {
    for (const p of e.model.parts) dropPart(p);
    if (e.model.merged) for (const p of e.model.merged.values()) dropPart(p);
    e.model.atlas?.map.dispose(); e.model.atlas?.normal.dispose();
    for (const k of ['c', 'n', 'm', 'w']) e.model.skin?.[k]?.dispose();
    models.delete(k);
  }
}
export const pending = () => Promise.all([...models.values()].map(e => e.ready.catch(() => null)));

// ------------------------------------------------------------------ figure
const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), Z = new THREE.Vector3(), Y = new THREE.Vector3(), X = new THREE.Vector3(), M4 = new THREE.Matrix4();

export function socketFrame(o, fwd, up) {
  Z.fromArray(fwd).normalize(); Y.fromArray(up); Y.addScaledVector(Z, -Y.dot(Z)).normalize(); X.crossVectors(Y, Z);
  o.quaternion.setFromRotationMatrix(M4.makeBasis(X, Y, Z)); return o;
}

export class Figure {
  // def: { model: path, ...overrides } ; o: { seed, hero }
  constructor(R, id, def, o = {}) {
    const c = this.info = castInfo(id) || castInfo('villager');
    Object.assign(this, { R, def, id: c.id, costume: c.costume, seed: o.seed ?? 1, hero: !!o.hero });
    this.root = new THREE.Group(); this.root.name = `${c.id}:${c.costume}`;
    this.inner = new THREE.Group(); this.root.add(this.inner);
    this.bones = {}; this.rest = {}; this.J = {}; this.height = c.h; this.scale = c.h / 1.8; this.hipHeight = 0.96 * this.scale;
    this.girth = def.girth; this.style = def.style; this.body = def.body;
    this.sockets = {}; this.meshes = []; this.morphers = []; this.mats = []; this.detail = 0; this.forceDetail = null;
    this.fresh = true; this.loaded = false; this.dead = false; this.queue = { fx: {} }; this.animate = null; this.time = 0;
    this.U = figureUniforms({ height: c.h, seed: (hash(String(this.seed)) % 100) / 7, ...def.look });
    this.fx = new BodyFx(this, this.U, R);
    const e = this.entry = loadModel(R, def.model); e.refs++;
    if (e.model) this.build(e.model);
    else this.ready = e.ready.then(m => { if (!this.dead) this.build(m); }, () => {});
  }

  build(m) {
    const M = this.meta = m.meta, def = this.def, R = this.R; this.model = m;
    // look
    const look = { ...M.look, ...def.look };
    if (M.pal || def.pal) look.tints = palette({ ...M.pal, ...def.pal }, look.tints);
    const U2 = figureUniforms({ height: M.height || this.height, seed: this.U.uBody.value.w, ...look });
    for (const k of ['uTint', 'uScatter', 'uAccent', 'uBlush', 'uBody']) this.U[k].value = U2[k].value;
    if (M.height) { this.height = M.height; this.scale = M.height / 1.8; }
    this.girth = def.girth ?? M.girth; this.style = def.style ?? M.style; this.body = def.body ?? M.body; this.headR = this.body?.head ?? M.headR ?? this.info.head / 2;

    const list = m.bones.map(b => { const bn = new THREE.Bone(); bn.name = b.name; bn.position.fromArray(b.pos); this.bones[b.name] = bn; this.rest[b.name] = bn.position.clone(); this.J[b.name] = new THREE.Vector3(...b.world); return bn; });
    m.bones.forEach((b, i) => (b.parent < 0 ? this.inner : list[b.parent]).add(list[i]));
    if (this.J.hips) this.hipHeight = this.J.hips.y;
    this.inner.updateMatrixWorld(true);
    const inv = m.bones.map(b => new THREE.Matrix4().makeTranslation(-b.world[0], -b.world[1], -b.world[2]));
    this.skeleton = new THREE.Skeleton(list, inv);

    const shapes = new Set(), lvl = R.q?.level ?? 3;
    const hide = new Set(def.hide || []), pick = def.show || M.show, show = pick ? new Set(pick) : null;
    const bskin = M.skin && M.graft ? bodySkin({ ...M.skin, ...def.skin }) : null;
    const body = bodyMaterial(R, this.U, { classes: { ...M.classes, ...def.classes }, skin: bskin }); this.mats.push(body); this.material = body;
    let two = null, atl = null; const cardMats = {};
    let parts = m.parts.filter(p => !(p.tag && (hide.has(p.tag) || (p.opt && !show?.has(p.tag)))) && !(p.min !== undefined && lvl < p.min) && !(lvl === 0 && (p.kind === 'cards' || p.kind === 'soft')) && !(lvl < 2 && p.kind === 'hull'));
    if (M.merge) {
      const plain = p => p.kind === 'body' && !p.nmov && !p.double && !p.atlas && !p.uv1 && !p.near && !p.keep && !p.noshadow && !def.materials?.[p.kind];
      const group = parts.filter(plain);
      if (group.length > 1) parts = [...parts.filter(p => !plain(p)), mergedPart(m, group)];
    }
    for (const p of parts) {
      const morph = !!p.nmov;
      const g = morph ? instanceGeometry(p.geo, p, true) : p.geo;
      let mat = body;
      if (p.kind === 'eye') { mat = this.eyeMat ||= eyeMaterial(R, this.U, { ...M.eye, ...def.eye, map: m.skin?.eye }); if (!this.mats.includes(mat)) this.mats.push(mat); }
      else if (p.kind === 'skin' && p.double) { mat = skinMaterial(R, this.U, null, { ...M.skin, ...def.skin, double: true }); this.mats.push(mat); }
      else if (p.kind === 'skin') { mat = this.skinMat ||= skinMaterial(R, this.U, m.skin, { ...M.skin, ...def.skin }); if (!this.mats.includes(mat)) this.mats.push(mat); }
      else if (p.kind === 'hull') { mat = this.hullMat ||= hairHull(); if (!this.mats.includes(mat)) this.mats.push(mat); }
      else if (p.kind === 'hair' && p.fine) { mat = this.fringeMat ||= hairMaterial(R, this.U, { ...M.hair, ...def.hair }, true); if (!this.mats.includes(mat)) this.mats.push(mat); }
      else if (p.kind === 'hair') { mat = this.hairMat ||= hairMaterial(R, this.U, { ...M.hair, ...def.hair }); if (!this.mats.includes(mat)) this.mats.push(mat); }
      else if (p.kind === 'custom' || def.materials?.[p.kind] || customKinds[p.kind]) { mat = (def.materials?.[p.kind] || customKinds[p.kind])(R, this.U, p, this); this.mats.push(mat); }
      else if (p.kind === 'cards' || p.kind === 'soft') { mat = cardMats[p.kind] ||= bodyMaterial(R, this.U, { classes: { ...M.classes, ...def.classes }, cards: p.kind }); if (!this.mats.includes(mat)) this.mats.push(mat); }
      else if (p.kind === 'sheer') { mat = cardMats.sheer ||= bodyMaterial(R, this.U, { classes: { ...M.classes, ...def.classes }, sheer: true }); if (!this.mats.includes(mat)) this.mats.push(mat); }
      else if ((p.atlas || p.uv1) && m.atlas) { mat = atl ||= bodyMaterial(R, this.U, { classes: { ...M.classes, ...def.classes }, atlas: m.atlas, skin: bskin, side: p.double ? THREE.DoubleSide : THREE.FrontSide }); if (!this.mats.includes(mat)) this.mats.push(mat); }
      else if (p.double) { mat = two ||= bodyMaterial(R, this.U, { classes: { ...M.classes, ...def.classes }, side: THREE.DoubleSide }); if (!this.mats.includes(mat)) this.mats.push(mat); }
      const mesh = p.joints ? new THREE.SkinnedMesh(g, mat) : new THREE.Mesh(g, mat);
      mesh.name = p.name; mesh.userData.part = p;
      mesh.castShadow = p.kind !== 'eye' && p.kind !== 'soft' && p.kind !== 'cards' && p.kind !== 'sheer' && !p.noshadow && lvl > 0; mesh.receiveShadow = lvl > 1 && !p.noreceive;
      if (p.kind === 'hull') { mesh.renderOrder = 3; mesh.receiveShadow = false; }
      if (p.kind === 'hair' && p.fine && mat.transparent) mesh.renderOrder = 1;
      this.inner.add(mesh);
      if (p.joints) {
        mesh.bind(this.skeleton, new THREE.Matrix4());
        const s = p.geo.boundingSphere.clone(); s.radius *= M.bounds || 1.5; mesh.boundingSphere = s;
      }
      if (morph) { mesh.userData.own = true; this.morphers.push(new Morpher(p, g)); for (const k in p.shapes) shapes.add(k); }
      this.meshes.push(mesh);
    }
    if (M.fur && lvl >= 2) this.addFur(M.fur, lvl, { classes: { ...M.classes, ...def.classes }, atlas: m.atlas });
    const eyes = ['eyeL', 'eyeR'].map(n => this.bones[n]).filter(Boolean);
    this.eyeSpots = eyes.map(b => ({ p: b.position.clone(), r: M.eyeR || this.headR * 0.12 }));
    this.face = new FaceDriver({ shapes, eyes, head: this.bones.head, seed: hash(this.id + this.seed), over: M.faces ? { ...def.faces, ...M.faces } : def.faces, visemes: def.visemes, gain: def.faceGain ?? M.faceGain, rest: def.rest || M.rest, eyeMax: M.eyeMax, mouthGain: def.mouthGain ?? M.mouthGain, lips: def.lips, converge: !!M.skin, act: def.act ?? (M.skin ? 1 : 0.6) });
    this.motion2 = new Secondary(M, this.bones, this.J);
    this.ears = (M.ears || []).filter(e => this.bones[e.bone]).map(e => ({ ...e, b: this.bones[e.bone], chain: this.motion2.byName[e.bone], v: 0, tw: 0, next: 2 + Math.random() * 6 }));
    for (const [n, s] of Object.entries(this.sockets)) this.place(n, s);
    this.loaded = true;
    def.setup?.(this);
    this.hooks = this.hooks || [];
    const Qd = this.queue; if (Qd.face) this.face.setFace(Qd.face); if (Qd.mouth) this.face.setMouth(...Qd.mouth); if (Qd.gaze) this.face.setGaze(Qd.gaze);
    this.applyDetail(this.pickDetail(0));
  }

  // Short fur as stacked shells over the furred triangles of the skin. Fewer shells on lower tiers.
  addFur(fur, lvl, o) {
    const n = lvl >= 4 ? 12 : lvl === 3 ? 8 : 4, furClass = CLASS_NAMES.indexOf('fur');
    const mats = Array.from({ length: n }, (_, i) => { const mat = bodyMaterial(this.R, this.U, { ...o, shell: fur }); mat.userData.shell.x = (i + 1) / n; this.mats.push(mat); return mat; });
    this.shells = [];
    for (const mesh of this.meshes) {
      const p = mesh.userData.part; if (!fur.parts.includes(p.name)) continue;
      const g = new THREE.BufferGeometry();
      for (const k in mesh.geometry.attributes) g.setAttribute(k, mesh.geometry.attributes[k]);
      if (!p.furIndex) {
        const [s0, c0] = p.lods[Math.min(fur.lod ?? 1, p.lods.length - 1)], I = p.index, S = p.surf, keep = [];
        const on = i => (S[i * 4] & 63) === furClass && S[i * 4 + 1] > 10;
        for (let i = s0; i < s0 + c0; i += 3) if (on(I[i]) || on(I[i + 1]) || on(I[i + 2])) keep.push(I[i], I[i + 1], I[i + 2]);
        p.furIndex = new THREE.BufferAttribute(new I.constructor(keep), 1);
      }
      g.setIndex(p.furIndex); g.boundingSphere = p.geo.boundingSphere; g.boundingBox = p.geo.boundingBox;
      for (let i = 1; i <= n; i++) {
        const sh = new THREE.SkinnedMesh(g, mats[i - 1]);
        sh.bind(this.skeleton, new THREE.Matrix4()); sh.boundingSphere = mesh.boundingSphere; sh.castShadow = false; sh.receiveShadow = mesh.receiveShadow; sh.renderOrder = i;
        this.inner.add(sh); this.shells.push(sh);
      }
    }
  }

  // ---- sockets
  hasSocket(n) { return !!(this.meta?.sockets?.[n] || this.def.sockets?.includes?.(n)); }
  socket(n) {
    if (!this.sockets[n]) { const s = this.sockets[n] = new THREE.Object3D(); s.name = 'socket_' + n; this.inner.add(s); if (this.loaded) this.place(n, s); else s.position.set(0, this.height * 0.6, 0); }
    return this.sockets[n];
  }
  place(n, s) {
    const own = this.meta.sockets || {};
    let d = own[n] || (n === 'seat2' && own.seat) || (this.info.rig !== 'biped' && /^hand/.test(n) && own.mouth) || null;
    if (!d && this.info.rig === 'biped') { const r = SOCKETS[n] || SOCKETS.handR; d = { bone: r.bone, at: r.at.map(v => v * this.scale), fwd: r.fwd, up: r.up }; }
    if (!d) d = own.back || own.seat || own.head;
    if (!d) { s.position.set(0, this.height * 0.6, 0); return; }
    const b = this.bones[d.bone] || this.inner; b.add(s); s.position.fromArray(d.at); s.quaternion.identity();
    const std = SOCKETS[n];
    if (d.fwd || std?.fwd) socketFrame(s, d.fwd || std.fwd, d.up || std.up);
  }
  attach(n, obj) { const k = this.def.reroute?.(n, obj) || n; this.socket(k).add(obj); obj.userData?.hold?.(this, k); return obj; }

  // ---- face and effects
  setFace(w) { if (this.face) this.face.setFace(w); else this.queue.face = { ...w }; }
  setMouth(o, v, lips) { if (this.face) this.face.setMouth(o, v, lips); else this.queue.mouth = [o, v, lips]; }
  setGaze(p) { if (this.face) this.face.setGaze(p); else this.queue.gaze = p; }
  setFx(n, v) { this.fx.set(n, v); }
  setDetail(n) { this.forceDetail = n == null || n < 0 ? null : n; if (this.loaded) this.applyDetail(this.pickDetail(this.dist || 0)); }
  teleport() { this.motion2?.reset(); if (this.face) this.face.fresh = true; this.onTeleport?.(); }

  pickDetail(dist) {
    if (this.forceDetail != null) return this.forceDetail;
    const lvl = this.R.q?.level ?? 3; if (lvl === 0) return 2;
    const floor = lvl === 1 ? 1 : 0; if (!SWITCH.lod) return floor;
    const k = dist / Math.max(0.5, this.height * (this.root.scale.y || 1)) * (lvl === 2 ? 1.4 : 1) * (this.hero ? 0.7 : 1);
    const hy = this.detail >= 1 ? 0.9 : 1.1;
    return Math.max(floor, k > TUNE.lod2Heights * hy ? 2 : k > TUNE.lod1Heights * hy ? 1 : 0);
  }
  applyDetail(n) {
    this.detail = n;
    for (const m of this.meshes) {
      const p = m.userData.part, L = p.lods, r = L[Math.min(n, L.length - 1)];
      if (m.userData.own) m.geometry.setDrawRange(r[0], r[1]); else m.geometry = lodGeometry(p, n);
      if (p.near || p.kind === 'hull') m.visible = n === 0 && !(p.kind === 'hull' && this.U.uFx2.value.w > 0.01);
    }
    if (this.shells) for (const s of this.shells) s.visible = n === 0;
  }

  update(dt, ctx = {}) {
    if (!this.loaded) return;
    dt = Math.min(Math.max(dt || 0, 0), 0.25); this.time += dt; sharedUniforms.uTime.value = this.R.time || this.time;
    const dist = this.dist = ctx.dist ?? 3, k = dist / Math.max(0.5, this.height);
    const want = this.pickDetail(dist); if (want !== this.detail) this.applyDetail(want);
    for (const h of this.hooks) h(dt, ctx);
    const F = this.face, near = k < TUNE.faceMaxHeights || this.fresh;
    if (this.fresh || (near && (this.R.q?.level ?? 3) > 0)) {
      if (F.has.has('inflate')) F.extra.inflate = this.fx.get('inflate');
      if (F.has.has('nose')) F.extra.nose = this.fx.get('nose');
      const W = F.update(dt, ctx.actor);
      for (const m of this.morphers) m.apply(W);
      if (this.meta.jaw) this.bones.jaw.rotation.x = (W.jawOpen || 0) * this.meta.jaw;
      if (this.skinMat) driveWrinkles(this.skinMat, W);
      if (this.eyeMat?.userData.eye.uTurn) driveEyes(this.eyeMat, this.bones.eyeL, W);
      if (this.eyeMat) { const u = this.eyeMat.userData.eye; u.uEye.value.x = (this.pupil0 ??= u.uEye.value.x) * (1 + 0.35 * clamp(F.ch.pupil, -1, 1)); u.uLid.value.set(Math.max(W.blinkL || 0, W.blinkR || 0) * 0.8, F.pitch); }
    }
    this.fx.update(dt, F.ch);
    if (this.hullMat) for (const m of this.meshes) if (m.userData.part.kind === 'hull') m.visible = this.detail === 0 && this.U.uFx2.value.w < 0.01;
    this.moveEars(dt);
    if (this.meta.visor) {
      // actor.data.visor: 0 shut .. 1 raised
      const v = this.meta.visor, want = clamp(+(ctx.actor?.data?.visor ?? this.visor ?? 0) || 0);
      this.visorW = this.fresh || this.visorW === undefined ? want : follow(this.visorW, want, TUNE.visorRate, dt);
      if (this.bones[v.bone]) this.bones[v.bone].rotation.x = v.open * this.visorW;
    }
    if (this.meta.flap) {
      const fl = this.meta.flap, busy = (this.motion?.speed || 0) > 0.1 || this.motion?.air || ctx.actor?.mode === 'fly' || ctx.actor?.mode === 'fixed';
      this.flapW = follow(this.flapW ?? 0.4, busy ? 1 : 0.35, 4, dt); this.flapT = (this.flapT || 0) + dt * fl.hz * 6.283 * (0.5 + this.flapW * 0.5);
      const a = Math.sin(this.flapT) * fl.amp * this.flapW;
      this.bones[fl.bones[0]].rotation.y = a; this.bones[fl.bones[1]].rotation.y = -a;
    }
    this.motion2.update(dt, this.root, ctx, k < TUNE.springMaxHeights && (this.R.q?.level ?? 3) > 0);
    if (this.heldProps) for (const o of this.heldProps) o.userData.follow(dt, ctx);
    this.fresh = false;
  }

  moveEars(dt) {
    if (!this.ears.length) return;
    const ch = this.face.ch, base = clamp((ch.ears || 0) + this.fx.get('ears') - this.fx.get('droop') + (this.earBias || 0), -1, 1);
    for (const e of this.ears) {
      const side = e.side || 1; let goal = base + (ch.earSplit || 0) * side * 0.7 + (this.earPose?.[side > 0 ? 0 : 1] || 0);
      if (SWITCH.earTwitch) { e.next -= dt; if (e.next < 0) { e.tw = 1; e.next = TUNE.earTwitchEverySec[0] + Math.random() * 6; } }
      e.tw = Math.max(0, e.tw - dt * 5);
      e.v = this.fresh ? goal : follow(e.v, clamp(goal, -1.2, 1.2), TUNE.earRate, dt);
      const r = e.v >= 0 ? e.up : e.down, a = Math.abs(e.v), tw = Math.sin(e.tw * 12) * e.tw * 0.15;
      tmpQ.setFromEuler(tmpE.set(r[0] * a + tw, r[1] * a * side, r[2] * a * side + tw * side));
      if (e.chain) e.chain.goal[0].copy(tmpQ); else e.b.quaternion.copy(tmpQ);
    }
  }

  dispose() {
    this.dead = true; this.entry.refs--; if (this.heldProps) for (const o of [...this.heldProps]) o.userData.release?.(); this.entry.used = epoch;
    this.onDispose?.(); this.fx.dispose();
    for (const m of this.meshes) if (m.userData.own) dropGeometry(m.geometry, m.userData.part.geo);
    for (const m of this.mats) m.dispose();
    this.skeleton?.dispose(); this.root.removeFromParent();
  }
}

export const customKinds = {};

// Recolour tint slots: colours authored on a neutral base (or the base skin for slot 1) become the given sRGB colours.
const lin = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
const NEUTRAL = lin('#b4b4b4'), SKINBASE = lin('#d8a488');
export function palette(pal, tints = []) {
  const out = [...tints];
  for (const s in pal) { if (!pal[s]) continue; const c = lin(pal[s]), b = +s === 1 ? SKINBASE : NEUTRAL; out[s] = [c[0] / b[0], c[1] / b[1], c[2] / b[2], 1]; }
  return out;
}

// Builds a module's createCast from a table: resolve(info, o) -> def | Figure | null
export function castModule(R, prefix, resolve, extra = {}) {
  loadDetail(R);
  return {
    async preload(ids) { await Promise.all([loadDetail(R), ...ids.map(id => { const c = castInfo(id); const d = c && resolve(c, {}); return d?.model ? Promise.all((d.models || [d.model]).map(f => loadModel(R, f).ready.catch(() => null))) : d?.preload?.(); })]); },
    create(id, o = {}) { const c = castInfo(id); if (!c) return null; const d = resolve(c, o); if (!d) return null; return d.make ? d.make(R, id, o) : new Figure(R, id, d, o); },
    ready: () => Promise.all([pending(), loadDetail(R), extra.ready?.()]),
    trim() { trimModels(prefix); extra.trim?.(); },
  };
}
