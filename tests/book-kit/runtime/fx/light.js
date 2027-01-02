// Light in and light out. Reads the scene's light for lit particles and hands effect lights to the engine.
import * as THREE from '../three.js';
import { makeSample, luminance } from '../core/lighting.js';
import { TUNE } from './tuning.js';
import { rgb, vec } from './util.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const INV_PI = 1 / Math.PI;

// What one effect receives. Colours are irradiance.
export const makeLight = () => ({ sh: new Float32Array(12), keyDir: [0, 1, 0], key: [0, 0, 0], dir2: [0, 1, 0], col2: [0, 0, 0], t: -1e9 });

export class Lighting {
  constructor(fx) {
    this.fx = fx; this.engine = fx.engine; this.sample = makeSample();
    this.sunDir = [0, 1, 0]; this.sun = [0, 0, 0]; this.sky = [1, 1, 1]; this.ground = [0.3, 0.3, 0.3];
    this.fog = [0.6, 0.6, 0.6]; this.fogDensity = 0; this.exposure = 1; this.gain = 1; this.emit = 1; this.fireEmit = 1;
    this.override = null; this.scene = []; this.host = null; this.scanT = -1e9;
    this.active = [];      // effect lights: { pos, color, intensity, range, ... }
    this.pool = []; this.flashes = []; this.lastWeak = -1;
    this.global = makeLight();
  }

  get impl() { return this.engine.impl || {}; }

  // ---------------------------------------------------------------- input
  scanHost() {
    const h = { sun: null, sky: [0, 0, 0], ground: [0, 0, 0], any: false, locals: [] };
    this.engine.scene.traverseVisible(o => {
      if (!o.isLight || o.userData.fx || o.userData.kitInternal) return;
      const c = [o.color.r * o.intensity, o.color.g * o.intensity, o.color.b * o.intensity];
      if (o.isDirectionalLight) {
        if (!h.sun || luminance(...c) > luminance(...h.sun.c)) {
          o.getWorldPosition(_v); o.target.getWorldPosition(_w); _v.sub(_w).normalize(); h.sun = { c, d: [_v.x, _v.y, _v.z] };
        }
        h.any = true;
      } else if (o.isHemisphereLight) { for (let i = 0; i < 3; i++) { h.sky[i] += c[i]; h.ground[i] += o.groundColor.toArray()[i] * o.intensity; } h.any = true; }
      else if (o.isAmbientLight) { for (let i = 0; i < 3; i++) { h.sky[i] += c[i]; h.ground[i] += c[i]; } h.any = true; }
      else if ((o.isPointLight || o.isSpotLight) && o.intensity > 0) { h.locals.push({ pos: o.getWorldPosition(new THREE.Vector3()), c, range: o.distance || 0, o }); h.any = true; }
    });
    if (this.engine.scene.environment && !h.sky.some(v => v > 0)) {
      const k = (this.engine.scene.environmentIntensity ?? 1) * 1.5; h.sky = [k, k, k]; h.ground = [k * 0.4, k * 0.4, k * 0.4]; h.any = true;
    }
    this.host = h;
  }

  update(dt) {
    const e = this.engine, env = e.env, o = this.override || {}, impl = this.impl, now = this.fx.time;
    const rescan = now - this.scanT > 0.5 || now < this.scanT;
    if (rescan) {
      this.scanT = now;
      if (e.embedded && !e.light && impl.mode?.lighting !== 'kit') this.scanHost(); else this.host = null;
      this.scene = [];
      const list = impl.lights?.();
      if (list) for (const l of list) {
        if (l.enabled === false || !(l.intensity > 0) || l.desc?.fx || l.source?.fx || l.desc?.baked || !l.position) continue;
        this.scene.push({ pos: l.position, c: [l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity], range: l.range || 0 });
      }
      else if (this.host) this.scene = this.host.locals;
    }
    const h = this.host?.any ? this.host : null;
    vec(o.sunDir || (h?.sun ? h.sun.d : env.sunDir), _v).normalize(); this.sunDir = [_v.x, _v.y, _v.z];
    const sc = rgb(o.sunColor || env.sunColor), si = o.sunIntensity ?? env.sunIntensity;
    this.sun = h && !o.sunColor && o.sunIntensity == null ? (h.sun ? h.sun.c : [0, 0, 0]) : sc.map(v => v * si);
    this.sky = rgb(o.sky || (h ? h.sky : env.sky)); this.ground = rgb(o.ground || (h ? h.ground : env.ground));
    this.useHost = !!h && !o.sky;
    this.gain = o.gain ?? 1;
    const fog = e.scene.fog;
    if (o.fogDensity != null) { this.fogDensity = o.fogDensity; this.fog = rgb(o.fogColor || env.fogColor); }
    else if (e.embedded && fog) { this.fog = rgb(fog.color); this.fogDensity = fog.isFogExp2 ? fog.density : 1.5 / Math.max(1, fog.far); }
    else {
      this.fog = rgb(env.fogColor); this.fogDensity = env.fogDensity || 0;
      const f = impl.environment?.fog; // height fog of the kit renderer, flattened for the distances effects live at
      if (f?.falloff > 0 && this.fogDensity > 0) { const h = e.camera.position.y - (f.height || env.groundY || 0); this.fogDensity *= Math.exp(Math.min(2, Math.max(-10, -f.falloff * h))); }
    }
    this.readExposure();
    this.stepLights(dt);
    if (rescan || !this.primed) { this.primed = true; this.sampleAt(e.camera.getWorldPosition(_w), this.global); }
  }

  // Emission follows the exposure in use, so fire reads the same at noon and at midnight.
  readExposure() {
    const e = this.engine, env = e.env, o = this.override || {}, impl = this.impl;
    let ex = o.exposure;
    if (ex == null) {
      const live = typeof impl.exposure === 'number' ? impl.exposure : env.exposureNow;
      if (e.embedded && (!impl.mode || !impl.mode.post)) ex = e.renderer?.toneMappingExposure ?? 1;
      else if (live > 0 && (typeof impl.exposure === 'number' || env.exposureSteady != null)) {
        ex = live / 2 ** (this.fx.screenFx?.routed ? this.fx.screenFx.state.exposure || 0 : 0); // our own kick must show
        if (env.exposureSteady > 0) ex = Math.min(env.exposureSteady * 4, Math.max(env.exposureSteady / 6, ex));
      } else ex = env.exposure || 1;
    }
    this.exposure = Math.min(50, Math.max(0.02, ex || 1));
    this.emit = TUNE.emissionGain / this.exposure ** TUNE.exposureFollow;
    this.fireEmit = TUNE.emissionGain * TUNE.fireGain / this.exposure ** TUNE.fireExposureFollow;
    this.lightK = TUNE.lightGain / this.exposure ** TUNE.lightExposureFollow;
  }

  // Fills `L` with the light arriving at pos.
  sampleAt(pos, L, facing = null) {
    const e = this.engine, s = this.sample, o = this.override;
    let sunVis = 1, keys = [];
    if (this.useHost || o?.sky || o?.ground || (!e.light && !this.impl.sampleLight)) {
      L.sh.fill(0);
      for (let c = 0; c < 3; c++) { L.sh[c] = (this.sky[c] + this.ground[c]) / 2; L.sh[6 + c] = (this.sky[c] - this.ground[c]) / 2; }
      if (!this.useHost && !o?.sky && e.env.sh?.length === 12) L.sh.set(e.env.sh);
    } else {
      e.lightAt(pos, s); L.sh.set(s.sh); sunVis = s.sun ?? 1; keys = s.keys || [];
    }
    // Smoke hugging a wall sits in that wall's shadow when the sun is behind it.
    if (facing) { const d = this.sunDir[0] * facing.x + this.sunDir[1] * facing.y + this.sunDir[2] * facing.z, t = Math.min(1, Math.max(0, (d + 0.25) / 0.35)); sunVis *= 0.1 + 0.9 * t * t * (3 - 2 * t); }
    const g = this.gain;
    for (let i = 0; i < 12; i++) L.sh[i] *= g;
    // Strongest directional source becomes the key; the rest fold into a second light.
    const cand = [];
    const sun = this.sun.map(v => v * sunVis * g);
    if (luminance(...sun) > 1e-4) cand.push({ d: this.sunDir, c: sun });
    if (!s.live || e.light) for (const k of keys) cand.push({ d: k.dir, c: k.col.map(v => v * g) });
    if (!keys.length || s.live) for (const l of this.scene) {
      _v.subVectors(l.pos, pos); const d2 = _v.lengthSq(), r = l.range;
      if (r && d2 > r * r) continue;
      let k = 1 / Math.max(d2, 0.25); if (r) { const w = Math.max(0, 1 - (d2 / (r * r)) ** 2); k *= w * w; }
      const c = l.c.map(v => v * k * g); if (luminance(...c) < 0.01) continue;
      _v.normalize(); cand.push({ d: [_v.x, _v.y, _v.z], c });
    }
    cand.sort((a, b) => luminance(...b.c) - luminance(...a.c));
    L.keyDir = cand[0]?.d || [0, 1, 0]; L.key = cand[0]?.c || [0, 0, 0];
    let x = 0, y = 0, z = 0; const c2 = [0, 0, 0];
    for (let i = 1; i < cand.length; i++) { const { d, c } = cand[i], w = luminance(...c); x += d[0] * w; y += d[1] * w; z += d[2] * w; for (let j = 0; j < 3; j++) c2[j] += c[j]; }
    const n = Math.hypot(x, y, z) || 1; L.dir2 = [x / n, y / n, z / n]; L.col2 = c2;
    L.t = this.fx.time;
    return L;
  }

  // ---------------------------------------------------------------- output
  allowFlash(intensity) {
    const now = this.fx.time;
    if (intensity < TUNE.strongFlash) { if (now - this.lastWeak < TUNE.weakFlashGapS && now >= this.lastWeak) return false; this.lastWeak = now; return true; }
    this.flashes = this.flashes.filter(t => now - t < 1 && t <= now);
    if (this.flashes.length >= TUNE.maxFlashesPerS) return false;
    this.flashes.push(now); return true;
  }

  // A light owned by fx. life = Infinity keeps it until removed; the owner then drives `k`.
  add(pos, color, intensity, range, life = Infinity, o = {}) {
    const l = { pos: vec(pos), color: rgb(color).slice(), intensity, range, life, age: 0, k: 1, cur: 0, handle: null, slot: null, prio: o.prio || 1, attack: o.attack ?? 0.02, curve: o.curve ?? 2, dead: false, smoke: o.smoke ?? 1, radius: o.radius ?? 0.3 };
    if (life !== Infinity) {
      l.flash = true;
      if (!this.allowFlash(intensity)) l.muted = true;
    }
    this.active.push(l); l.cur = life === Infinity ? intensity : 0;
    if (l.flash) l.cur = intensity;
    return l;
  }
  remove(l) { if (l) l.dead = true; }

  ensurePool() {
    const want = this.fx.o.lights === false || this.fx.o.hooks?.addLight || this.impl.addLight || !this.fx.backend ? 0 : Math.min(this.fx.q.lights, 4);
    while (this.pool.length < want) { const p = new THREE.PointLight(0xffffff, 0, 10, 2); p.userData.fx = true; p.castShadow = false; this.fx.root.add(p); this.pool.push({ p, l: null }); }
    while (this.pool.length > want) { const s = this.pool.pop(); if (s.l) s.l.slot = null; s.p.removeFromParent(); s.p.dispose(); }
  }

  stepLights(dt) {
    const fx = this.fx, comfort = this.engine.comfort?.flash ?? 1, hooks = fx.o.hooks || {}, impl = this.impl;
    const cam = this.engine.camera.getWorldPosition(_w);
    const live = [];
    for (const l of this.active) {
      l.age += dt;
      if (l.flash) {
        const u = l.age / l.life;
        if (u >= 1) l.dead = true;
        else l.cur = l.intensity * Math.min(1, (l.age + 0.008) / Math.max(l.attack, 1e-3)) * (1 - u) ** l.curve * comfort;
      } else l.cur = l.intensity * l.k;
      if (l.dead) { this.release(l); continue; }
      live.push(l);
      const d = l.pos.distanceTo(cam);
      l.score = l.muted || l.cur <= 0 ? 0 : l.cur * l.prio / (1 + (d / Math.max(l.range, 1)) ** 2);
    }
    this.active = live;
    if (fx.o.lights === false) return;
    const ranked = live.filter(l => l.score > 0).sort((a, b) => b.score - a.score);
    const keep = new Set(ranked.slice(0, fx.q.lights));
    for (const l of live) if (!keep.has(l)) this.release(l);
    const gain = this.lightK;
    for (const l of keep) {
      const I = l.cur * gain;
      if (!l.handle && !l.slot) {
        const desc = { type: 'point', pos: [l.pos.x, l.pos.y, l.pos.z], color: l.color, intensity: I, range: l.range, radius: l.radius, shadow: false, fx: true, priority: l.prio, volumetric: 0.5 };
        if (hooks.addLight) l.handle = hooks.addLight(desc) || {};
        else if (l.flash && (hooks.flash || (!impl.addLight && impl.flash))) {
          if (!l.sent) { l.sent = true; if (hooks.flash) hooks.flash(l.pos.clone(), l.color, l.intensity * gain * comfort, l.range, l.life); else this.engine.flash(l.pos.clone(), l.color, l.intensity * gain, l.range, l.life); }
          continue;
        } else if (impl.addLight) l.handle = impl.addLight(desc) || {};
        else { const s = this.pool.find(s => !s.l); if (s) { s.l = l; l.slot = s; } }
      }
      if (l.handle?.removed) { l.handle = null; continue; }
      const h = l.handle;
      if (h) {
        if (h.position?.isVector3 && 'intensity' in h) { h.position.copy(l.pos); h.intensity = I; h.range = l.range; h.color?.setRGB?.(l.color[0], l.color[1], l.color[2]); }
        else h.set?.({ pos: [l.pos.x, l.pos.y, l.pos.z], intensity: I, range: l.range, color: l.color });
      } else if (l.slot) { const p = l.slot.p; p.position.copy(l.pos); p.intensity = I; p.distance = l.range; p.color.setRGB(l.color[0], l.color[1], l.color[2]); }
    }
  }
  release(l) {
    if (l.handle) { (l.handle.remove || l.handle.dispose)?.call(l.handle); l.handle = null; }
    if (l.slot) { l.slot.p.intensity = 0; l.slot.l = null; l.slot = null; }
  }

  // Sum of effect lights at a point. Writes irradiance into out[0..2] and the mean direction into out[3..5].
  local(x, y, z, r, out, skip) {
    let R = 0, G = 0, B = 0, X = 0, Y = 0, Z = 0;
    for (const l of this.active) {
      if (l.cur <= 0 || l === skip || !l.smoke) continue;
      const dx = l.pos.x - x, dy = l.pos.y - y, dz = l.pos.z - z, d2 = dx * dx + dy * dy + dz * dz, rr = l.range * l.range;
      if (d2 > rr) continue;
      const w = 1 - (d2 / rr) ** 2, k = l.cur * l.smoke * w * w / (d2 + 0.5 + r * r * 0.5), inv = 1 / Math.sqrt(d2 + 1e-4);
      R += l.color[0] * k; G += l.color[1] * k; B += l.color[2] * k; X += dx * inv * k; Y += dy * inv * k; Z += dz * inv * k;
    }
    const m = Math.max(R, G, B) * INV_PI, cap = TUNE.smokeLocalMax / this.exposure, s = 1 / (1 + m / cap);
    out[0] = R * s; out[1] = G * s; out[2] = B * s;
    const n = Math.hypot(X, Y, Z) || 1; out[3] = X / n; out[4] = Y / n; out[5] = Z / n;
    return out;
  }

  clear() { for (const l of this.active) this.release(l); this.active = []; this.flashes = []; }
  dispose() { this.clear(); for (const s of this.pool) { s.p.removeFromParent(); s.p.dispose(); } this.pool = []; }
}
