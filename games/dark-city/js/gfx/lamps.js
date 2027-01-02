// Chooses which declared lights shine this frame and hands them to the shaders.
import * as THREE from '../vendor/three.js';
import { GOBOS, flicker, importance, flashK, Clusters, castLamp, isFaceFill } from './lights.js';
import { ShadowAtlas, SH_STRIDE } from './shadows.js';
import { v3, col, visible } from './extras.js';
import { throwsBodies, chooseBodyLamps } from './bodies.js';

const GCOUNT = { 1: 14, 2: 3, 3: 6, 4: 1, 5: 4, 6: 10, 7: 5 };
const _v = new THREE.Vector3(), _s = new THREE.Sphere(), _m = new THREE.Matrix4();

export class Lamps {
  constructor(R, G, T) {
    Object.assign(this, { R, G, T });
    this.list = []; this.live = []; this.seed = 1; this.gain = 1; this.tint = [1, 1, 1]; this.cast = 0; this.castTo = [1, 1, 1];
    const nx = T.grid, ny = Math.max(4, Math.round(T.grid * 0.6)), nz = T.live > 8 ? 12 : 4;
    this.atlas = T.atlas ? new ShadowAtlas(R, G, T.atlas) : null;
    this.C = new Clusters(nx, ny, nz, T.cell, T.live, 1 + Math.ceil((this.atlas?.count || 0) * SH_STRIDE / 256));
    this.tex = new THREE.DataTexture(this.C.data, this.C.W, this.C.total, THREE.RGBAFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    G.tLights.value = this.tex; G.uGrid.value.set(nx, ny, nz, T.cell);
    this.frustum = new THREE.Frustum();
    this.group = new THREE.Group(); this.group.name = 'lights'; R.scene.add(this.group);
    this.spots = []; this.points = []; // once pools of three.js lights; every lamp now lives in the table
    this.duck = 1; // share left of the acts' own face fills
    // Stand-ins for the strongest table lights, on a layer no camera draws, so that code which
    // looks for three.js lights in the scene finds them.
    this.proxies = [];
    for (let i = 0; i < Math.min(8, T.live); i++) {
      const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.layers.set(31); l.name = 'lightProxy'; l.userData.gfxProxy = true;
      this.group.add(l); this.proxies.push(l);
    }
  }

  add(o = {}) {
    const tune = this.R.tune, spot = o.type === 'spot' || (!o.type && !!(o.target || o.dir || o.gobo));
    const obj = new THREE.Object3D(); obj.name = 'light';
    obj.color = col(o.color ?? 0xffc890); obj.intensity = o.intensity ?? (spot ? tune.defaultSpotIntensity : tune.defaultIntensity);
    obj.distance = o.range ?? o.distance ?? (spot ? tune.defaultSpotRangeM : tune.defaultRangeM);
    obj.angle = o.angle ?? tune.defaultAngleRad; obj.penumbra = o.penumbra ?? 0.5;
    const L = { obj, spot, wp: new THREE.Vector3(), wd: new THREE.Vector3(0, -1, 0), dir: new THREE.Vector3(0, -1, 0), target: null, k: 0, seed: o.seed ?? this.seed++, c: [0, 0, 0], slot: null, bc: new THREE.Vector3(), br: 1 };
    obj.decay = 2; obj.isLamp = true; obj.lampType = spot ? 'spot' : 'point';
    if (spot) { obj.target = new THREE.Object3D(); obj.target.name = 'lightTarget'; }
    Object.defineProperty(obj, 'castShadow', { configurable: true, get: () => !!L.shadow, set: v => { L.shadow = !!v; } });
    const aim = () => { L.target = obj.target.position; };
    const set = p => {
      if (p.pos) v3(p.pos, obj.position);
      if (p.intensity !== undefined) obj.intensity = p.intensity;
      if (p.color !== undefined && p.color !== null) obj.color.copy(col(p.color));
      if ((p.range ?? p.distance) !== undefined) obj.distance = p.range ?? p.distance;
      if (p.angle !== undefined) obj.angle = p.angle > 1.6 ? p.angle * Math.PI / 180 : p.angle; // forgive degrees
      if (p.penumbra !== undefined) obj.penumbra = p.penumbra;
      if (p.target) { obj.target ||= new THREE.Object3D(); v3(p.target, obj.target.position); aim(); }
      if (p.dir) { L.target = null; v3(p.dir, L.dir).normalize(); }
      for (const k of ['shadow', 'flicker', 'priority', 'haze', 'vol', 'bounce', 'on', 'near', 'dynamic', 'cast', 'keep', 'soft', 'name', 'rig', 'radius', 'bodyShadow']) if (p[k] !== undefined) L[k] = p[k];
      if (p.rig !== undefined) L.fill = !!p.rig;
      if (p.on !== undefined) obj.visible = !!p.on;
      const gb = p.gobo ?? p.cookie ?? p.pattern ?? p.mask;
      if (gb !== undefined) { L.gobo = typeof gb === 'number' ? gb : GOBOS[gb] || 0; L.gn = GCOUNT[L.gobo] || 4; }
      if ((p.slats ?? p.count) !== undefined) L.gn = p.slats ?? p.count;
      if (p.aspect !== undefined) L.aspect = p.aspect;
      if (p.size) L.size = Array.isArray(p.size) ? p.size : [p.size, p.size];
      if (p.through !== undefined) { if (typeof p.through === 'number') L.at = p.through; else { L.through = v3(p.through); if (!p.target && !p.dir) { obj.target ||= new THREE.Object3D(); obj.target.position.copy(L.through); aim(); } } }
      return h;
    };
    const h = { obj, set, remove: () => this.remove(L), get light() { return L; } };
    L.h = h; L.off = true; L.shade = null; L.bake = 0; set({ angle: obj.angle, ...o });
    L.fill = isFaceFill({ ...o, range: obj.distance });
    (o.parent || this.R.world).add(obj);
    this.list.push(L);
    return h;
  }
  remove(L) {
    const i = this.list.indexOf(L); if (i >= 0) this.list.splice(i, 1);
    L.obj.removeFromParent(); L.dead = true;
    if (L.shade) this.atlas.release(L.shade);
    if (L.cast) { L.cast.cur = null; L.cast.k = 0; L.cast.pick = null; L.cast = null; }
  }
  flash(pos, color = 0xffffff, intensity = 20, dur = 0.2, range) {
    const t = this.R.tune, s = this.R.settings.flash ?? 1;
    const h = this.add({ type: 'point', pos, color, intensity: Math.min(intensity, t.flashLightMax) * (0.25 + 0.75 * s), range: range ?? Math.min(30, 6 + Math.sqrt(intensity) * 1.5), parent: this.R.scene });
    const L = h.light; L.flash = { age: 0, dur: Math.max(0.03, dur), i: L.obj.intensity }; L.k = 1;
    return h;
  }
  world(L) {
    const o = L.obj; o.updateWorldMatrix(true, false); L.wp.setFromMatrixPosition(o.matrixWorld);
    if (L.spot) {
      if (L.target) { L.wd.copy(L.target); if (o.parent) L.wd.applyMatrix4(o.parent.matrixWorld); L.wd.sub(L.wp); if (L.wd.lengthSq() < 1e-8) L.wd.set(0, -1, 0); L.wd.normalize(); }
      else L.wd.copy(L.dir).transformDirection(o.matrixWorld);
    }
  }
  colour(L, out) { const c = L.obj.color; return L.cast === false ? castLamp(c.r, c.g, c.b, 0, this.castTo, this.tint, out) : this.recast(c, out); }
  recast(c, out) { return castLamp(c.r, c.g, c.b, this.cast, this.castTo, this.tint, out, this.cool || 0, this.coolTo || this.castTo, this.tame || 0); }
  // gobo id, count and the scale from beam tangent to -1..1
  gobo(L, out) {
    if (!L.gobo) return out.set(0, 0, 0, 0);
    let sx, sy;
    if (L.size) {
      const ref = L.through || L.target; let d = L.at || 4;
      if (!L.at && ref) { _v.copy(ref); if (L.obj.parent) _v.applyMatrix4(L.obj.parent.matrixWorld); d = Math.max(0.3, L.wp.distanceTo(_v)); }
      L.gd = d; sx = d / (L.size[0] / 2); sy = d / (L.size[1] / 2);
    }
    else { const a = L.aspect || 0.75, t = Math.tan(L.obj.angle) / Math.hypot(1, a); sx = 1 / (t * a); sy = 1 / t; }
    return out.set(L.gobo, L.gn, sx, sy);
  }
  coneCos(L) {
    if (L.gobo && L.size) { const g = this.gobo(L, this._g ||= new THREE.Vector4()); return Math.cos(Math.min(1.5, Math.atan(Math.hypot(1 / g.z, 1 / g.w)) + 0.02)); }
    return Math.cos(Math.min(1.55, L.obj.angle));
  }

  update(dt, time, cam, snap) {
    const tune = this.R.tune, fs = this.R.settings.flash ?? 1;
    _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(_m);
    const cand = [];
    for (let i = this.list.length - 1; i >= 0; i--) {
      const L = this.list[i];
      if (L.flash) { L.flash.age += dt; if (L.flash.age >= L.flash.dur) { this.remove(L); continue; } }
    }
    const reach = this.reach || 1;
    for (const L of this.list) {
      L.want = false; L.score = 0;
      const I = L.obj.intensity;
      if (!(I > 0) || !visible(L.obj, this.R.scene)) { L.k = 0; L.off = true; continue; }
      this.world(L); L.seen = true;
      L.intensity = I; L.range = Math.max(0.1, L.obj.distance || 50);
      let f = L.flash ? flashK(L.flash.age - dt, L.flash.dur) : 1;
      if (L.flicker) f *= 1 + (flicker(L.flicker, time, L.seed, tune.flickerDepth, tune.flickerMaxHz) - 1) * fs;
      L.f = f;
      if (L.spot) { const a = Math.acos(this.coneCos(L)); if (a < 0.78) { L.br = L.range / (2 * Math.cos(a) ** 2); L.br = Math.min(L.br, L.range); L.bc.copy(L.wp).addScaledVector(L.wd, L.br); } else { L.br = L.range; L.bc.copy(L.wp); } }
      else { L.br = L.range; L.bc.copy(L.wp); }
      _s.set(L.bc, L.br * reach);
      const inView = this.frustum.intersectsSphere(_s);
      L.score = importance(L, L.wp.distanceTo(cam.position), inView, L.k > 0, tune.lightHysteresis);
      if (inView || L.k > 0) cand.push(L); else L.off = false;
    }
    cand.sort((a, b) => b.score - a.score);
    const step = snap ? 1 : dt / Math.max(1e-3, tune.lightFadeS);

    let n = 0;
    const cap = this.T.live + this.T.spots + this.T.points;
    if (this.atlas && cand.length > cap) { // lamps that cast shadows keep their place, as when they stood apart
      let ns = this.T.spots, np = this.T.points;
      for (const L of cand) if (L.shadow && !L.flash && (L.spot ? ns-- > 0 : np-- > 0)) { L.want = true; n++; }
    }
    for (const L of cand) { if (n >= cap) break; if (!L.want) { L.want = true; n++; } }
    this.live = [];
    for (const L of cand) {
      // only the renderer's own choices fade; a lamp switched on by its owner lights at once
      const now = L.off || L.dynamic; L.off = false;
      if (now) L.k = L.want ? 1 : 0;
      else L.k = L.want ? Math.min(1, L.k + step) : Math.max(0, L.k - step);
      if (L.k > 0) this.live.push(L);
    }
    if (this.live.length > 255) this.live.length = 255;
    const gain = this.gain * tune.lightGain;
    for (const L of cand) {
      const c = L.obj.color; let k = L.intensity * L.f * L.k * (L.flash ? 1 : gain);
      L.full = k; if (L.fill) k *= this.duck;
      if (L.flash || L.dynamic) { L.c[0] = c.r * k; L.c[1] = c.g * k; L.c[2] = c.b * k; } else { this.colour(L, L.c); L.c[0] *= k; L.c[1] *= k; L.c[2] *= k; }
    }
    this.cand = cand;

    const A = this.atlas;
    if (A) {
      const want = this.live.filter(L => L.shadow && !L.flash && !L.noShade);
      if (want.length > 1) want.sort((a, b) => b.score * (b.shade ? 1.5 : 1) - a.score * (a.shade ? 1.5 : 1));
      A.assign(want, step);
      for (const s of A.slots) if (s.cur) A.fit(s, s.cur, s.cur.spot ? this.coneCos(s.cur) : -1);
      if (A.bodies.length) this.castBodies(cam, step);
      if (snap) A.force = true;
      // a full cell drops the last lamps put in it; shadowed ones go first
      if (this.live.some(L => L.shade)) this.live = this.live.filter(L => L.shade).concat(this.live.filter(L => !L.shade));
    }

    const D = this.C.data, W = this.C.W * 4, g4 = this._g4 ||= new THREE.Vector4(), X = this.C.ext * W;
    this.live.forEach((L, i) => {
      const o = i * 4, s = L.shade;
      D[X + o] = s ? (L.spot ? s.first + 1 : -(s.first + 1)) : 0;
      D[X + o + 1] = L.bake > 0 && !L.flash ? L.bake : 0;
      D[X + o + 2] = L.flash || L.obj.userData.fxOwn || L.obj.userData.keep ? 1 : typeof L.keep === 'number' ? L.keep : L.keep ? 1 : 0;
      D[X + o + 3] = s ? s.k * (typeof L.shadow === 'number' ? Math.min(1, L.shadow) : 1) : 0;
      if (!s && L.cast) { D[X + o] = L.cast.first + 1; D[X + o + 3] = L.cast.k * this.bodyK * (typeof L.bodyShadow === 'number' ? L.bodyShadow : 1); }
      D[o] = L.wp.x; D[o + 1] = L.wp.y; D[o + 2] = L.wp.z; D[o + 3] = L.range;
      D[W + o] = L.c[0]; D[W + o + 1] = L.c[1]; D[W + o + 2] = L.c[2];
      if (L.spot) {
        const co = this.coneCos(L), ang = Math.acos(co);
        D[W + o + 3] = co; D[2 * W + o] = L.wd.x; D[2 * W + o + 1] = L.wd.y; D[2 * W + o + 2] = L.wd.z; D[2 * W + o + 3] = Math.cos(ang * (1 - Math.max(0.01, L.obj.penumbra)));
        this.gobo(L, g4).toArray(D, 3 * W + o);
      } else { D[W + o + 3] = -2; D.fill(0, 2 * W + o, 2 * W + o + 4); D.fill(0, 3 * W + o, 3 * W + o + 4); }
    });
    let pi = 0;
    for (const L of this.live) {
      if (pi >= this.proxies.length) break;
      if (L.obj.userData.fxOwn || L.dynamic) continue;
      const l = this.proxies[pi++], k = L.spot ? 0.6 : 1;
      l.position.copy(L.wp); l.updateMatrixWorld(); l.color.setRGB(L.c[0] * k, L.c[1] * k, L.c[2] * k); l.intensity = 1; l.distance = L.range;
    }
    for (; pi < this.proxies.length; pi++) this.proxies[pi].intensity = 0;
    this.G.uFall.value.set(tune.lightDecay, tune.lightNearM, this.live.length, reach);
  }

  // Lamps without a full shadow map still throw the shadows of the people near them.
  castBodies(cam, step) {
    const A = this.atlas, tune = this.R.tune, src = this.bodies?.() || [];
    this.bodyK = tune.on.bodies && tune.on.shadows ? tune.bodyShadow * (this.bodyGain ?? 1) : 0;
    if (!(this.bodyK > 0) || !src.length) { A.castBodies([], step); return; }
    const bodies = [];
    for (const c of src) {
      const o = c.obj; if (!visible(o, this.R.scene)) continue;
      let b = c.gq;
      if (!b || b.n !== o.children.length) {
        b = c.gq = { n: o.children.length, all: [], bone: null };
        o.traverse(m => { if (m.isMesh && !m.userData.noShadow && m.userData.cast !== 'fringe') { b.all.push(m); if (!b.bone && m.isSkinnedMesh) b.bone = m.skeleton.bones[0]; } });
      }
      if (!b.bone && !c.body) continue;
      const meshes = b.all.filter(m => m.castShadow && m.visible);
      if (!meshes.length) continue;
      const at = b.bone || o; at.updateWorldMatrix(true, false);
      const h = c.height || (c.radius || 0.42) / 0.42 * 1.8, p = (b.p ||= new THREE.Vector3()).setFromMatrixPosition(at.matrixWorld);
      if (!b.bone) p.y += h * 0.52;
      const d = p.distanceTo(cam.position); if (d > tune.bodyReachM) continue;
      _s.set(p, h * 1.5); if (!this.frustum.intersectsSphere(_s)) continue;
      bodies.push({ p: p.toArray(), r: h * 0.62, w: 1 / (1 + d * d * 0.04), d, meshes });
    }
    bodies.sort((x, y) => x.d - y.d); bodies.length = Math.min(bodies.length, A.cfg.bodyCount || 6);
    const baker = this.R.baker, lamps = [];
    for (const L of this.live) {
      if (!L.want || (!L.shade && !throwsBodies(L))) continue;
      if (L.shade && L.flash) continue;
      lamps.push({ L, c: L.c, p: L.wp.toArray(), held: !!L.cast, full: !!L.shade, at: q => {
        _v.fromArray(q); const d = L.wp.distanceTo(_v);
        if (d < tune.bodyNearM && !L.shade) return 0;
        let k = this.at(L, _v); if (k <= 0) return 0;
        if (L.bake && baker?.visible) { try { k *= Math.max(0, Math.min(1, +baker.visible(L, q) || 0)); } catch { /* unshaded */ } }
        return k;
      } });
    }
    A.castBodies(chooseBodyLamps(lamps, bodies, A.bodies.length, { perBody: A.cfg.perBody || 2 }), step);
  }

  // Applies a changed share for face fills to the table already written.
  reduck() {
    const D = this.C.data, W = this.C.W * 4;
    this.live.forEach((L, i) => {
      if (!L.fill) return;
      const k = L.full * this.duck, c = L.obj.color;
      if (L.dynamic) { L.c[0] = c.r * k; L.c[1] = c.g * k; L.c[2] = c.b * k; } else { this.colour(L, L.c); for (let j = 0; j < 3; j++) L.c[j] *= k; }
      D[W + i * 4] = L.c[0]; D[W + i * 4 + 1] = L.c[1]; D[W + i * 4 + 2] = L.c[2];
    });
  }

  // Lays the cluster grid over one camera's view.
  bin(cam) {
    const C = this.C, e = cam.projectionMatrix.elements, tx = (1 + Math.abs(e[8])) / e[0], ty = (1 + Math.abs(e[9])) / e[5];
    C.clear();
    const reach = this.reach || 1;
    this.live.forEach((L, i) => { _v.copy(L.bc).applyMatrix4(cam.matrixWorldInverse); C.insert(i, _v.x, _v.y, _v.z, L.br * reach, tx, ty); });
    this.G.uGridZ.value.set(C.near, 1 / Math.log(C.far / C.near), tx, ty);
    this.atlas?.upload(C.data, (C.ext + 1) * C.W);
    this.tex.needsUpdate = true;
  }
  binAll() { this.atlas?.upload(this.C.data, (this.C.ext + 1) * this.C.W); this.C.clear(); this.C.fillAll(this.live.length); this.tex.needsUpdate = true; }

  // Strongest light near a point, for contact shadows and for other systems.
  dominant(p) {
    let best = null, bs = 0;
    for (const L of this.cand || []) { const d = L.wp.distanceTo(p); if (d > L.range) continue; const s = (L.c[0] + L.c[1] + L.c[2]) / Math.max(1, d * d); if (s > bs) { bs = s; best = L; } }
    return best;
  }
  clear(all, world) {
    for (const L of this.list.slice()) {
      if (all || L.flash) { this.remove(L); continue; }
      if (visible(L.obj, this.R.scene, true)) continue;
      // lamps hung on things not yet placed wait for the next set
      if (!L.seen && L.obj.parent && L.obj.parent !== world && (L.wait = (L.wait || 0) + 1) < 3) continue;
      this.remove(L);
    }
    this.live = []; this.cand = []; for (const l of this.proxies) l.intensity = 0;
    this.atlas?.clear(); this.duck = 1;
  }
  // Light arriving at p from lamp L, unshadowed, as the shaders compute it.
  at(L, p) {
    const d = L.wp.distanceTo(p), range = L.range || L.obj.distance || 50; if (d >= range) return 0;
    const w = Math.max(0, 1 - (d / range) ** 4), n = this.R.tune.lightNearM;
    let k = w * w / (d * d + n * n);
    const pool = this.G.uShape.value.x; if (pool > 0 && !L.gobo) { const q = 1 - (d / range) ** 2; k *= 1 + (q * q - 1) * pool; }
    if (L.spot) {
      const cs = -_v.subVectors(L.wp, p).normalize().dot(L.wd), co = this.coneCos(L);
      if (cs <= co) return 0;
      const ci = Math.cos(Math.acos(co) * (1 - Math.max(0.01, L.obj.penumbra))), t = Math.min(1, (cs - co) / Math.max(1e-4, ci - co));
      k *= L.gobo ? 0.5 : t * t * (3 - 2 * t);
    }
    return k;
  }
  dispose() { this.clear(true); this.atlas?.dispose(); this.tex.dispose(); this.group.removeFromParent(); }
}
