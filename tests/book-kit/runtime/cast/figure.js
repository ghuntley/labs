// A cast figure: skinned parts on the canonical rig, face morphs, LOD and states.
import * as THREE from '../three.js';
import { Figure } from '../core/figure.js';
import { BONE, expandRegions } from '../core/rig.js';
import { clamp } from '../core/util.js';
import { makeSample, blendSample } from '../core/lighting.js';
import { resolveFace, wrinkles } from './face.js';
import { makeDrivers, TWISTS } from './rig.js';
import { T } from './tuning.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
export const STATES = ['wet', 'sweat', 'dirt', 'frost', 'pallor', 'flush', 'hologram', 'dissolve', 'flash', 'fade', 'glow', 'shimmer', 'tint', 'eyeTint', 'eyeGlow', 'pupil', 'bruise', 'mono', 'glitch'];
export const COLORS = ['flashColor', 'hologramColor', 'dissolveColor', 'glowColor', 'shimmerColor', 'tintColor', 'eyeColor', 'eyeGlowColor'];
const ALIAS = { aura: 'glow', auraColor: 'glowColor', iris: 'eyeColor', irisColor: 'eyeColor' };
const _col = new THREE.Color();
// Colours arrive as linear [r,g,b], '#rrggbb', 0xrrggbb or a THREE.Color.
export function toRGB(v) {
  if (v == null) return null;
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return [v[0], v[1], v[2]];
  if (v.isColor) return [v.r, v.g, v.b];
  if (typeof v === 'string' || typeof v === 'number') { _col.set(v); return [_col.r, _col.g, _col.b]; }
  return null;
}

// Shared geometry for one decoded part.
export function buildGeometry(p) {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(p.attributes)) g.setAttribute(k, new THREE.BufferAttribute(a.array, a.size, a.normalized));
  g.setIndex(new THREE.BufferAttribute(p.index, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

class Morpher {
  constructor(geo, p, normals) {
    this.base = p.attributes.position.array; this.baseN = p.attributes.normal.array;
    this.pos = new THREE.BufferAttribute(this.base.slice(), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos);
    this.nrm = null;
    if (normals && Object.values(p.morphs).some(m => m.normal)) { this.nrm = new THREE.BufferAttribute(this.baseN.slice(), 3).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('normal', this.nrm); }
    this.list = Object.entries(p.morphs).map(([name, m]) => ({ name, ...m, w: 0 }));
    let lo = Infinity, hi = 0; for (const m of this.list) for (const i of m.index) { if (i < lo) lo = i; if (i > hi) hi = i; }
    this.lo = lo * 3; this.hi = (hi + 1) * 3;
  }
  apply(w) {
    let dirty = false;
    for (const m of this.list) { const v = w[m.name] || 0; if (Math.abs(v - m.w) > T.morphEpsilon || (v === 0 && m.w !== 0)) { m.w = v; dirty = true; } }
    if (!dirty) return false;
    const P = this.pos.array, N = this.nrm?.array;
    P.set(this.base.subarray(this.lo, this.hi), this.lo); if (N) N.set(this.baseN.subarray(this.lo, this.hi), this.lo);
    for (const m of this.list) {
      if (!m.w) continue; const k = m.w * (m.scale ?? 1), kn = m.w, I = m.index, D = m.delta, DN = N && m.normal;
      for (let i = 0, j = 0; i < I.length; i++, j += 3) {
        const o = I[i] * 3; P[o] += D[j] * k; P[o + 1] += D[j + 1] * k; P[o + 2] += D[j + 2] * k;
        if (DN) { N[o] += DN[j] * kn; N[o + 1] += DN[j + 1] * kn; N[o + 2] += DN[j + 2] * kn; }
      }
    }
    this.pos.clearUpdateRanges(); this.pos.addUpdateRange(this.lo, this.hi - this.lo); this.pos.needsUpdate = true;
    if (N) { this.nrm.clearUpdateRanges(); this.nrm.addUpdateRange(this.lo, this.hi - this.lo); this.nrm.needsUpdate = true; }
    return true;
  }
}

const _zero = {};
const WHOLE = new Set(['wet', 'dirt', 'frost', 'hologram', 'dissolve', 'flash', 'fade', 'flashColor', 'hologramColor', 'dissolveColor', 'glow', 'glowColor', 'shimmer', 'shimmerColor', 'tint', 'tintColor', 'mono', 'glitch']);
const IS_COLOR = new Set(COLORS);
// Whether a linear colour is acceptable for a minor's fixed clothing: nothing that could pass for skin.
export function safeCover(c) {
  if (!c) return false;
  const [r, g, b] = c, f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  const L = 116 * y - 16, A = 500 * (x - y), B = 200 * (y - z), C = Math.hypot(A, B), h = Math.atan2(B, A) * 180 / Math.PI;
  return !(L > 20 && L < 93 && h > 22 && h < 88 && C > 7 && C < 55 && !(C > 30 && h < 48));
}
export const isMinor = m => !!m && (m.minor === true || (typeof m.age === 'number' && m.age < 18));

export class CastFigure extends Figure {
  constructor(cast, asset, opts = {}) {
    const meta = asset.meta, minor = isMinor(meta);
    if (minor && !asset.parts.some(p => p.locked && p.lods.every(l => l[1] > 0))) throw new Error(`cast: ${meta.id} is a minor without fixed clothing`);
    super({ id: meta.id, joints: Float32Array.from(meta.joints.flat()), height: meta.height, meta });
    this.minor = minor; this.locked = [];
    this.cast = cast; this.asset = asset; this.opts = opts; this.seed = opts.seed ?? meta.seed ?? 1;
    this.root.userData.kit = { character: true, dynamic: true }; this.root.userData.figure = this;
    const drives = { ...(meta.drives || TWISTS) };
    for (const e of meta.extra || []) {
      const b = this.addBone(e.name, e.parent, e.pos, e.data || {});
      if (e.drive) drives[e.name] = [e.drive.kind, e.drive.of, e.drive.k];
      b.userData.driven = !!e.drive;
    }
    this.drive = makeDrivers(this, drives);
    this.root.updateMatrixWorld(true);
    const all = [...this.bones, ...this.extra];
    this.skeleton = new THREE.Skeleton(all, all.map(b => new THREE.Matrix4().makeTranslation(this.bindOf(b.name).negate())));
    this.faceInfo = { shapes: this.shapes, jaw: meta.face?.jaw, correctives: meta.face?.correctives, kind: meta.face?.kind || 'human' };
    this.wrinkle = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    this.hidden = new Map(); this.morphers = []; this.lodCount = 1;
    this.manual = !!opts.manual; this.fixedLod = opts.lod ?? null; this.lod = -1; this.acc = 0; this.lightT = 0; this.sample = null; this.flashK = 0; this.flashAt = -1;
    for (const p of asset.parts) this._addAssetPart(p);
    this._setLod(this.fixedLod ?? cast.tier.lod);
    if (opts.scale) this.root.scale.setScalar(opts.scale);
    if (meta.graft) this.graft = meta.graft;
    for (const [k, v] of Object.entries({ ...meta.state, ...opts.state })) this.set(k, v);
    this.on('apply', dt => this._apply(dt), -100);
  }

  _addAssetPart(p) {
    const cast = this.cast, shared = p.geometry;
    const geo = new THREE.BufferGeometry();
    for (const k in shared.attributes) geo.setAttribute(k, shared.attributes[k]);
    geo.setIndex(shared.index); geo.boundingSphere = shared.boundingSphere; geo.boundingBox = shared.boundingBox;
    const material = cast.makeMaterial(p, this);
    if (p.locked) { material.transparent = false; material.opacity = 1; material.alphaTest = 0; material.side = THREE.DoubleSide; material.visible = true; material.depthWrite = true; }
    const mesh = new THREE.SkinnedMesh(geo, material); mesh.name = p.name;
    mesh.bind(this.skeleton, new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.height * 0.5, 0), this.height * 0.75);
    mesh.castShadow = p.shadow !== false && this.opts.shadows !== false; mesh.receiveShadow = true;
    if (p.order) mesh.renderOrder = p.order;
    this.root.add(mesh); this.meshes.push(mesh);
    const part = { name: p.name, slot: p.slot || p.name, mesh, object: mesh, material, family: p.family, data: p.data || {}, src: p };
    if (p.locked) { part.locked = true; part.range = [0, 0]; this.locked.push(part); mesh.userData.locked = true; }
    if (Object.keys(p.morphs).length) { part.morph = new Morpher(geo, p, cast.tier.morphNormals); this.morphers.push(part.morph); }
    this.lodCount = Math.max(this.lodCount, p.lods.length);
    if (p.hide) { part.hide = p.hide; for (const r of expandRegions(p.hide)) this.hidden.set(r, (this.hidden.get(r) || 0) + 1); }
    this.parts[p.name] = part;
    return part;
  }

  _setLod(n) {
    n = clamp(n, 0, this.lodCount - 1); if (n === this.lod) return;
    this.lod = n;
    for (const k in this.parts) this._range(this.parts[k]);
    this.attire?.setLod?.(n);
  }
  _range(part) {
    const p = part.src; if (!p) return;
    const l = Math.min(this.lod, p.lods.length - 1), g = part.mesh.geometry;
    part.mesh.visible = !(p.maxLod != null && this.lod > p.maxLod) && !(p.slot === 'lashes' && !this.cast.tier.lashes) && !part.off;
    if (part.locked) { part.mesh.visible = true; part.range = p.lods[l]; g.setDrawRange(p.lods[l][0], p.lods[l][1]); return; }
    const cut = this.cover?.[p.name], over = p.underMask && this.parts[p.under], under = over && !over.off ? p.underMask : null;
    if ((p.regions && this.hidden.size) || cut || under) {
      const spans = p.regions ? p.regions[l].filter(r => !this.hidden.has(r[0])).map(r => [r[1], r[2]]) : [p.lods[l]];
      const idx = new p.index.constructor(p.lods[l][1]); let n = 0;
      for (const [s, c] of spans) for (let i = s; i < s + c; i += 3) {
        const a = p.index[i], b = p.index[i + 1], d = p.index[i + 2];
        if (cut && cut[a] && cut[b] && cut[d]) continue;
        if (under && under[a] && under[b] && under[d]) continue;
        idx[n++] = a; idx[n++] = b; idx[n++] = d;
      }
      g.setIndex(new THREE.BufferAttribute(idx.subarray(0, n), 1)); g.setDrawRange(0, n); if (!n) part.mesh.visible = false;
    } else { if (g.index !== p.geometry.index) g.setIndex(p.geometry.index); g.setDrawRange(p.lods[l][0], p.lods[l][1]); }
  }
  setLod(n) { this.fixedLod = n; if (n != null) this._setLod(n); return this; }

  hide(regions, on = true) {
    for (const r of expandRegions(regions)) { const c = (this.hidden.get(r) || 0) + (on ? 1 : -1); if (c > 0) this.hidden.set(r, c); else this.hidden.delete(r); }
    for (const k in this.parts) if (this.parts[k].src?.regions) this._range(this.parts[k]);
    return this;
  }
  // The skin as one mesh in bind space, for tools that fit clothing at runtime.
  get body() { return this.asset.body || (this.asset.body = skinOf(this.asset)); }
  // Hides skin under runtime clothing. cover: { mask (per body vertex), regions: [{ part, from, to }] or names, test(x,y,z) } or null.
  hideSkin(cover) {
    this.cover = null;
    if (cover) {
      const b = this.body, m = new Uint8Array(b.count), P = b.pos;
      if (cover.mask) for (let i = 0; i < b.count; i++) m[i] = cover.mask[i] ? 1 : 0;
      for (const r of cover.regions || []) {
        if (typeof r === 'string') { const set = new Set(expandRegions(r)); for (let i = 0; i < b.count; i++) if (set.has(b.region[i])) m[i] = 1; continue; }
        const span = coverSpan(this, r.part); if (!span) continue;
        for (let i = 0; i < b.count; i++) if (span.regions.has(b.region[i])) { const t = span.t(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (t >= (r.from ?? 0) && t <= (r.to ?? 1)) m[i] = 1; }
      }
      if (cover.test) for (let i = 0; i < b.count; i++) if (!m[i] && cover.test(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])) m[i] = 1;
      this.cover = {}; for (const s of b.spans) this.cover[s.name] = m.subarray(s.start, s.start + s.count);
    }
    for (const k in this.parts) if (this.parts[k].src?.skin) this._range(this.parts[k]);
    return this;
  }
  // Tints the scalp under runtime hair: { color, amount }.
  setScalp(o) { this.parts.head?.material.userData.kit?.setScalp?.(o ? { color: toRGB(o.color), amount: o.amount ?? 1 } : null); return this; }
  showPart(name, on = true) {
    const p = this.parts[name]; if (!p || p.locked || !p.off === on) return this;
    p.off = !on; if (p.hide) this.hide(p.hide, on);
    for (const k in this.parts) if (this.parts[k].src?.under === name) this._range(this.parts[k]);
    if (p.src) this._range(p); else p.object.visible = on; return this;
  }
  addBone(name, parent, pos, data) {
    const n = this.extra.length, b = super.addBone(name, parent, pos, data);
    if (this.skeleton && this.extra.length > n) {
      const all = [...this.bones, ...this.extra], inv = [...this.skeleton.boneInverses, new THREE.Matrix4().makeTranslation(this.bindOf(name).negate())];
      const old = this.skeleton; this.skeleton = new THREE.Skeleton(all, inv);
      for (const m of this.meshes) if (m.skeleton === old) m.bind(this.skeleton, m.bindMatrix);
      old.dispose();
    }
    return b;
  }
  addPart(desc) {
    if (this.parts[desc.name]?.locked) throw new Error(`cast: part ${desc.name} is fixed`);
    if (this.parts[desc.name]) this.removePart(desc.name);
    const o = desc.object || desc.mesh, part = { slot: desc.name, data: {}, owns: true, ...desc, object: o, mesh: o, material: desc.material || o.material };
    if (o.isSkinnedMesh && !desc.bone) { if (desc.rebind !== false) o.bind(this.skeleton, new THREE.Matrix4()); o.frustumCulled = false; this.root.add(o); }
    else if (desc.bone) {
      const b = this.bone(desc.bone);
      if (b) { o.position.sub(this.bindOf(desc.bone, _v)); b.add(o); } else this.socket(desc.bone).add(o);
    } else this.root.add(o);
    this.parts[desc.name] = part; if (o.isMesh) this.meshes.push(o);
    if (desc.hide) this.hide(desc.hide, true);
    for (const k in this.state) this._each(part, kit => kit.set?.(k, this.state[k]));
    if (this.sample) this._each(part, kit => kit.setLight?.(this.sample));
    return part;
  }
  removePart(name) {
    const p = this.parts[name]; if (!p || p.locked) return;
    if (p.src) { this.showPart(name, false); return; }
    if (p.hide) this.hide(p.hide, false);
    p.object.removeFromParent(); const i = this.meshes.indexOf(p.object); if (i >= 0) this.meshes.splice(i, 1);
    if (p.owns) p.object.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => m.dispose()); });
    delete this.parts[name];
  }
  _each(part, fn) {
    const visit = o => { if (o.userData.kit?.set || o.userData.kit?.setLight) fn(o.userData.kit); for (const m of [].concat(o.material || [])) if (m.userData.kit) fn(m.userData.kit); };
    if (part.src) visit(part.mesh); else part.object.traverse(visit);
  }
  set(name, value) {
    name = ALIAS[name] || name;
    if ((name === 'glow' || name === 'tint') && (typeof value === 'string' || (value && typeof value === 'object'))) { this._set(name + 'Color', toRGB(value)); value = 1; }
    if (name === 'hologramSoft') { name = 'hologramStyle'; value = value ? 'soft' : 'tech'; }
    if (name === 'hologramStyle') {
      const was = this._soft; this.state.hologramStyle = value; this._soft = value === 'shimmer' || value === 'soft';
      if (was && !this._soft) this._set('shimmer', 0);
      if (this._soft && this.state.hologramColor) this._set('shimmerColor', this.state.hologramColor);
      return this._holo ? this.set('hologram', this._holo) : this;
    }
    if (name === 'hologram') { this._holo = value; if (this._soft) { this._set('hologram', 0); return this._set('shimmer', value); } }
    if (name === 'hologramColor' && this._soft) this._set('shimmerColor', toRGB(value));
    if (IS_COLOR.has(name)) {
      value = toRGB(value);
      if (name === 'eyeColor' && !this._tintSet) { this._set(name, value); return this._set('eyeTint', value ? 1 : 0); }
    } else if (name === 'eyeTint') this._tintSet = true;
    return this._set(name, value);
  }
  get(name) { name = ALIAS[name] || name; return name === 'hologram' ? this._holo ?? 0 : this.state[name] ?? 0; }
  _set(name, value) {
    this.state[name] = value;
    if (name === 'flash' || name === 'glitch') value *= this.cast.engine.comfort?.flash ?? 1;
    for (const k in this.parts) {
      const p = this.parts[k];
      // fixed clothing only takes whole-figure effects, which act on the skin alike
      if (p.locked && !WHOLE.has(name)) continue;
      this._each(p, kit => kit.set?.(name, value));
    }
    if (this.attire) this._forward(name, value, this.attire);
    if (name === 'fade') this.root.visible = value < 0.999;
    return this;
  }
  // attire knows the soft look as a style of its hologram
  _forward(name, value, to) {
    if (!to.set) return;
    if (name === 'shimmer') { if (value > 0 || this._fwdSoft) { this._fwdSoft = value > 0; to.set('hologramSoft', value > 0 ? 1 : 0); to.set('hologramColor', this.state.shimmerColor || [0.75, 0.8, 1]); to.set('hologram', value); } return; }
    if (name === 'shimmerColor') { if (value) to.set('hologramColor', value); return; }
    if (name === 'hologram' && this._fwdSoft && !value) return;
    to.set(name === 'frost' ? 'snow' : name, value);
  }
  // Recolours a minor's fixed clothing to sit under runtime garments: { top, bottom }. null restores it.
  coverColor(o) {
    const top = toRGB(o?.top), bottom = toRGB(o?.bottom);
    for (const p of this.locked) p.material.userData.kit?.setCover?.(safeCover(top) ? top : null, safeCover(bottom) ? bottom : null);
    return this;
  }
  // Mounts an upper body (recipe "extent": "upper") on another object so that its cut sits at that object's origin.
  attachTo(parent, offset) {
    const g = this.graft?.pos || this.bindOf('hips').toArray();
    parent.add(this.root); this.root.position.set(-g[0], -g[1], -g[2]).multiply(this.root.scale);
    if (offset) this.root.position.add(offset.isVector3 ? offset : _v.fromArray(offset));
    this.teleport(); return this;
  }
  hit(k = 1) {
    const now = this.cast.engine.time; if (now - this.flashAt < T.flashMinGapS) return this;
    this.flashAt = now; this.flashK = k; this.set('flash', k); return this;
  }
  setLight(sample) { this.light = sample; this.lightT = 0; }

  // A caller that updates the figure itself takes over from cast's automatic updates.
  update(dt) { this.manual = true; this.step(dt); }
  step(dt) { this.stepped = true; super.update(dt); }

  _guard() {
    for (const p of this.locked) {
      const m = p.mesh; m.visible = true; p.material.visible = true;
      if (m.parent !== this.root) this.root.add(m);
      m.geometry.setDrawRange(p.range[0], p.range[1]);
    }
  }

  _apply(dt) {
    if (this.locked.length) this._guard();
    this.drive();
    const st = resolveFace(this.face, this.gaze, this.faceInfo, this.faceState, this.autoLids);
    const g = st.gaze;
    for (const [n, s] of [['eyeL', -1], ['eyeR', 1]]) this.bones[BONE[n]].quaternion.multiply(_q.setFromEuler(_e.set(-g.pitch, g.yaw + s * g.vergence, 0, 'YXZ')));
    const jm = this.meta.face?.jawRad ?? 0.3, w = st.weights;
    this.bones[BONE.jaw].quaternion.multiply(_q.setFromEuler(_e.set(st.jaw * jm, ((w.jawLeft || 0) - (w.jawRight || 0)) * 0.08, 0, 'YXZ')));
    const live = this.lod <= T.faceMaxLod || this.fixedLod != null;
    for (const m of this.morphers) m.apply(live ? w : _zero);
    wrinkles(live ? w : _zero, this.wrinkle);
    if (this.flashK > 0) { this.flashK = Math.max(0, this.flashK - dt / T.flashDecayS); this.set('flash', this.flashK); }
    for (const k of ['flush', 'pallor']) { const v = this.face[k]; if (v !== undefined && v !== this.state[k]) this.set(k, v); }
    this._light(dt);
    for (const k in this.parts) this.parts[k].material?.userData.kit?.frame?.(this, dt);
    this.cast.backend?.frame?.(this, dt);
  }

  _light(dt) {
    const e = this.cast.engine, mode = this.cast.options.light || 'auto';
    if (mode === 'host' || (!this.light && !e.light && mode !== 'kit')) {
      if (this.sample) { this.sample = null; for (const k in this.parts) this._each(this.parts[k], kit => kit.setLight?.(null)); this._lit?.remove(); this._lit = null; }
      return;
    }
    this.lightT -= dt;
    if (this.lightT <= 0 || !this.sample) {
      this.lightT = T.lightIntervalS;
      const s = this.light || e.lightAt(this.bones[BONE.head].getWorldPosition(_v), this._target || (this._target = makeSample()));
      this._goal = s;
      if (!this.sample || e.fixedStep || this._cutAt !== this.cut) { this.sample = blendSample(makeSample(), s, 1); this._cutAt = this.cut; }
    }
    blendSample(this.sample, this._goal, this.light ? 1 : 1 - Math.exp(-T.lightBlendPerS * dt));
    this.sample.live = !!this._goal.live;
    // one light slot for the whole figure where the backend offers it
    if (e.impl?.lightObject && this.cast.backend?.frame) { if (this._lit) this._lit.set(this.sample); else this._lit = e.impl.lightObject(this.root, { sample: this.sample }); }
    for (const k in this.parts) this._each(this.parts[k], kit => kit.setLight?.(this.sample));
    this.attire?.setLight?.(this.sample);
  }
  teleport() { super.teleport(); this.attire?.reset?.(); return this; }

  dispose() {
    if (this.disposed) return;
    this.attire?.dispose?.(); this._lit?.remove();
    for (const k in this.parts) {
      const p = this.parts[k];
      if (!p.src) { this.removePart(k); continue; }
      // release only what this instance owns
      const g = p.mesh.geometry; for (const a in g.attributes) if (g.attributes[a] === p.src.geometry.attributes[a]) g.deleteAttribute(a);
      if (g.index === p.src.geometry.index) g.setIndex(null);
      g.dispose(); p.material.dispose();
    }
    this.skeleton.dispose(); this.cast._release(this); super.dispose();
  }
}

function skinOf(asset) {
  const ps = asset.parts.filter(p => p.skin), count = ps.reduce((n, p) => n + p.nv, 0), ni = ps.reduce((n, p) => n + p.lods[0][1], 0);
  const pos = new Float32Array(count * 3), normal = new Float32Array(count * 3), skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4);
  const index = new Uint32Array(ni), region = new Array(count).fill(''), spans = []; let o = 0, io = 0;
  for (const p of ps) {
    const A = p.attributes; pos.set(A.position.array, o * 3); normal.set(A.normal.array, o * 3); skinIndex.set(A.skinIndex.array, o * 4);
    for (let i = 0; i < p.nv * 4; i++) skinWeight[o * 4 + i] = A.skinWeight.array[i] / 255;
    const [s, c] = p.lods[0]; for (let i = 0; i < c; i++) index[io + i] = p.index[s + i] + o;
    for (const l of [...(p.regions || [])].reverse()) for (const [r, st, n] of l) for (let i = st; i < st + n; i++) region[o + p.index[i]] = r;
    spans.push({ name: p.name, start: o, count: p.nv }); o += p.nv; io += c;
  }
  const m = asset.meta;
  return { count, pos, normal, index, skinIndex, skinWeight, region, spans, landmarks: m.landmarks, sex: m.sexK, age: m.age, minor: isMinor(m), height: m.height };
}

function coverSpan(f, part) {
  const J = n => f.bindOf(n), s = part.slice(-1), kind = /[LR]$/.test(part) ? part.slice(0, -1) : part;
  const along = (a, b, regs) => { const d = b.clone().sub(a), L = d.lengthSq(); return { regions: new Set(regs), t: (x, y, z) => ((x - a.x) * d.x + (y - a.y) * d.y + (z - a.z) * d.z) / L }; };
  const R = (...r) => r.map(x => x + s), lm = n => new THREE.Vector3().fromArray(f.landmarks[n] || [0, 0, 0]);
  switch (kind) {
    case 'torso': return along(J('neck'), lm('crotch'), expandRegions('torso'));
    case 'neck': return along(J('head'), J('neck'), ['neck']);
    case 'head': return along(lm('crown'), lm('menton'), expandRegions('head'));
    case 'arm': return along(J('ua' + s), J('hand' + s), R('shoulder', 'upperArm', 'elbow', 'forearm', 'wrist'));
    case 'hand': return along(J('hand' + s), lm('fingertip' + s), R('hand', 'fingers'));
    case 'leg': return along(J('th' + s), J('ft' + s), R('thigh', 'knee', 'shin', 'ankle'));
    case 'foot': return along(lm('heel' + s), lm('toeTip' + s), R('foot', 'toes'));
  }
  return null;
}
