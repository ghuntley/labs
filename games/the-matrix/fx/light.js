// Estimates the light falling on particles and drives short-lived dynamic lights.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { color, toHex, clamp } from './util.js';
import { plainRamp, calibrate, FireGrade, RAMP_N } from './grade.js';

// Fallback ambient (linear) per look, used when the scene exposes too little light to read.
const LOOK_AMB = {
  'matrix-night': [0.07, 0.1, 0.09], 'matrix-noir': [0.05, 0.07, 0.06], 'matrix-rain': [0.07, 0.1, 0.1], 'matrix-day': [0.45, 0.52, 0.5],
  'matrix-interior': [0.16, 0.2, 0.17], club: [0.06, 0.1, 0.09], office: [0.4, 0.45, 0.42], interrogation: [0.25, 0.3, 0.26],
  'real-world': [0.08, 0.11, 0.16], pod: [0.1, 0.1, 0.14], construct: [0.9, 0.9, 0.9], wasteland: [0.12, 0.13, 0.15], dojo: [0.4, 0.34, 0.26],
  'warm-interior': [0.25, 0.2, 0.14], oracle: [0.35, 0.28, 0.2], lobby: [0.32, 0.38, 0.37], rooftop: [0.5, 0.58, 0.58], subway: [0.14, 0.18, 0.15],
  alarm: [0.16, 0.05, 0.04], code: [0.03, 0.15, 0.06], neutral: [0.3, 0.3, 0.3],
};
const lum = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const ROOM = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]];

// Lighting hooks speak linear values that may exceed 1.
const lin = c => (Array.isArray(c) ? [c[0], c[1], c[2]] : color(c));

export class Lighting {
  constructor(R) {
    this.R = R;
    this.sunDir = [0.35, 0.85, 0.4]; this.sun = [0.6, 0.6, 0.6]; this.sky = [0.3, 0.3, 0.3]; this.ground = [0.1, 0.1, 0.1];
    this.exposure = 1;      // multiplies emissive values so they sit right in the pipeline's units
    this.fog = [0, 0, 0]; this.fogDensity = 0;
    this.local = [];        // static scene lights near the camera
    this.flashes = [];      // transient fx lights
    this.held = [];         // sustained fx lights owned by emitters
    this.active = [];       // the few that light particles this frame
    this.scanT = 0; this.look = 'neutral'; this.override = null; this.frameFlashes = 0; this.lastFlash = -1; this.time = 0;
    this.flashScale = 1; this.grade = null; this.gradeKey = null; this.warmK = 1; this.sceneExposure = 1; this.fog2 = [0, 0, 0, 1];
    const n = TUNE.maxLocalLights;
    this.uniforms = {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Vector3() },
      uSkyCol: { value: new THREE.Vector3() }, uGndCol: { value: new THREE.Vector3() },
      uLPos: { value: Array.from({ length: n }, () => new THREE.Vector4()) }, uLCol: { value: Array.from({ length: n }, () => new THREE.Vector4()) },
      uFog: { value: new THREE.Vector4() }, uExposure: { value: 1 },
      uFog2: { value: new THREE.Vector4(0, 0, 0, 1) }, uWarm: { value: 1 }, uRamp: { value: null },
    };
    this.rampTex = new THREE.DataTexture(new Uint16Array(RAMP_N * 4), RAMP_N, 1, THREE.RGBAFormat, THREE.HalfFloatType);
    this.rampTex.magFilter = this.rampTex.minFilter = THREE.LinearFilter;
    this.uniforms.uRamp.value = this.rampTex; this.setRamp(plainRamp());
  }

  setWorld(def) { this.def = def || {}; this.look = def?.look || 'neutral'; this.scanT = 0; this.warm = 4; this.override = def?.env?.fxLight || null; }

  scan(cam) {
    const R = this.R, scene = R.scene;
    let hook = typeof R.fxLight === 'function' ? R.fxLight(cam) : R.fxLight;
    this.managed = !!hook;
    hook = this.override ? { ...(hook || {}), ...this.override } : hook;
    const sky = [0, 0, 0], gnd = [0, 0, 0]; let best = 0, sun = [0, 0, 0], dir = null; const local = [];
    const cp = cam ? cam.position : _a.set(0, 0, 0);
    const visit = o => {
      if (!o.visible) return;
      if (o.isLight && o.intensity > 0 && !o.userData?.fxOwned) {
        const k = o.intensity / Math.PI, c = [o.color.r * k, o.color.g * k, o.color.b * k];
        if (o.isAmbientLight) for (let i = 0; i < 3; i++) { sky[i] += c[i]; gnd[i] += c[i]; }
        else if (o.isHemisphereLight) { const g = [o.groundColor.r * k, o.groundColor.g * k, o.groundColor.b * k]; for (let i = 0; i < 3; i++) { sky[i] += c[i]; gnd[i] += g[i]; } }
        else if (o.isDirectionalLight) {
          const l = lum(c);
          if (l > best) { best = l; sun = c; o.getWorldPosition(_b); const t = o.target ? o.target.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(); _b.sub(t).normalize(); dir = [_b.x, _b.y, _b.z]; }
          else for (let i = 0; i < 3; i++) sky[i] += c[i] * 0.3;
        } else if (o.isPointLight || o.isSpotLight) {
          o.getWorldPosition(_b); const range = o.distance || 20, d = _b.distanceTo(cp);
          if (d < range + 40) local.push({ p: [_b.x, _b.y, _b.z], c: [o.color.r * o.intensity, o.color.g * o.intensity, o.color.b * o.intensity], range, score: o.intensity / (1 + d * d) });
        }
      }
      const ch = o.children; for (let i = 0; i < ch.length; i++) if (ch[i] !== this.skip) visit(ch[i]);
    };
    if (scene && !hook?.lights) visit(scene);
    // The renderer's own lights are already folded into its ambient; keep a share for local shaping.
    if (hook?.lights) for (const l of hook.lights) { const d = Math.hypot(l.pos[0] - cp.x, l.pos[1] - cp.y, l.pos[2] - cp.z), c = [l.color[0] * 0.3, l.color[1] * 0.3, l.color[2] * 0.3]; local.push({ p: l.pos, c, range: l.range || 12, score: (c[0] + c[1] + c[2]) / (1 + d * d) }); }
    local.sort((a, b) => b.score - a.score); this.local = local.slice(0, 4);

    const fb = LOOK_AMB[this.look] || LOOK_AMB.neutral;
    const env = this.def?.env || {};
    if (!dir && env.sun?.dir) { const d = env.sun.dir, l = Math.hypot(d[0], d[1], d[2]) || 1; dir = [d[0] / l, d[1] / l, d[2] / l]; if (dir[1] < 0) dir = dir.map(v => -v); }
    // Image-based or baked light is invisible to the scan: fall back to the look's level.
    const amb = lum(sky);
    if (amb < lum(fb) * 0.5 && (scene?.environment || amb < 1e-3)) {
      const k = scene?.environment ? clamp(scene.environmentIntensity ?? 1, 0.3, 2) : 1;
      for (let i = 0; i < 3; i++) { sky[i] = Math.max(sky[i], fb[i] * k); gnd[i] = Math.max(gnd[i], fb[i] * k * 0.4); }
    }
    if (!best) { sun = fb.map(v => v * 0.8); }
    // A renderer working in physical units lights scenes far above 1. Without an explicit hook, follow it.
    const level = lum(sky) + lum(sun) * 0.5, auto = !hook?.exposure && level > 12 ? level / 1.5 : 1;
    // Bounced light keeps the dark side of smoke readable.
    for (let i = 0; i < 3; i++) { gnd[i] += sun[i] * 0.06; sky[i] = Math.max(sky[i], TUNE.ambientFloor * 0.5 * auto); }
    this.sky = sky; this.ground = gnd; this.sun = sun; if (dir) this.sunDir = dir;
    this.exposure = auto; this.lightGain = auto;
    if (hook) {
      if (hook.sunDir) { const d = hook.sunDir, l = Math.hypot(d[0], d[1], d[2]) || 1; this.sunDir = [d[0] / l, d[1] / l, d[2] / l]; }
      if (hook.sunColor) this.sun = lin(hook.sunColor);
      if (hook.ambient) { this.sky = lin(hook.ambient); this.ground = hook.ground ? lin(hook.ground) : this.sky.map(v => v * 0.45); }
      if (hook.exposure) this.exposure = hook.exposure;
      if (hook.lightGain) this.lightGain = hook.lightGain;
      if (hook.sceneExposure > 0 && !this.override?.ambient) this.balance(hook);
    }
    const f = scene?.fog; this.fogExp = false;
    this.fog2 = [0, 0, 0, 1]; this.interior = !!hook?.interior;
    if (hook?.fogDensity != null) {
      this.fog = hook.fog ? lin(hook.fog) : [0, 0, 0]; this.fogDensity = hook.fogDensity; this.fogExp = true;
      const L = R.look || {}, F = typeof L.fog === 'object' && L.fog ? L.fog : {};
      this.fog2 = Array.isArray(hook.fog2) && hook.fog2.length >= 4 ? [hook.fog2[0], hook.fog2[1], hook.fog2[2], hook.fog2[3]] : [F.height || (typeof L.ground === 'number' ? L.ground : 0), F.falloff ?? 0, F.start ?? 0, F.max ?? 1];
    }
    else if (f) { this.fog = [f.color.r, f.color.g, f.color.b]; this.fogDensity = f.isFogExp2 ? f.density : 1.5 / Math.max(1, f.far); }
    else this.fogDensity = 0;
  }

  // A one-point estimate of indoor light swings widely between sets. Pull it toward the level the
  // exposure is aiming for, and tame strong colour casts.
  balance(hook) {
    this.sceneExposure = hook.sceneExposure;
    const E = this.meter?.cpu || hook.sceneExposure, key = hook.key ?? this.R.look?.key ?? 0.16;
    const level = ((lum(this.sky) + lum(this.ground)) * 0.5 + lum(this.sun) * 0.35) * E;
    if (level <= 1e-5) return;
    // Newer renderers meter lower keys for the same picture.
    const ref = clamp(key * (hook.key != null ? TUNE.smokeKeyScale : 1), 0.04, 0.4) * TUNE.smokeLightPerKey * (hook.interior ? 1 : 1.15), pull = hook.interior ? TUNE.indoorLightPull : TUNE.outdoorLightPull;
    const want = (ref * (level / ref) ** (1 - pull)) / level, knee = TUNE.lightGainKnee;
    let k = clamp(want, knee, 3);
    // Indoors, strong lamps near the sample point can overstate the light many times over. Past the knee,
    // hold the result where the knee left it, level with the brightest ordinary interiors.
    if (hook.interior && want < knee && pull > 0) k = Math.max(Math.min(knee, TUNE.indoorLightGainMin), knee * (want / knee) ** (1 / pull));
    const fix = c => { const l = lum(c); return c.map(v => (l + (v - l) * 0.75) * k); };
    this.sky = fix(this.sky); this.ground = fix(this.ground); this.sun = fix(this.sun);
    for (const l of this.local) l.c = l.c.map(v => v * Math.min(1, k));
    // Fire is authored in display terms, so follow the exposure fully.
    this.fireExp = clamp(1 / this.sceneExposure, 0.05, 20);
  }
  setRamp(ramp) {
    this.ramp = ramp; const d = this.rampTex.image.data;
    ramp.forEach((c, i) => { for (let k = 0; k < 3; k++) d[i * 4 + k] = THREE.DataUtils.toHalfFloat(c[k]); d[i * 4 + 3] = 15360; });
    this.rampTex.needsUpdate = true;
  }
  regrade() {
    if (!this.managed) return;
    const g = this.R.look?.grade, key = this.grade ? JSON.stringify(g || {}) : '';
    if (key === this.gradeKey) return; this.gradeKey = key;
    let fn = null; try { fn = this.grade ? this.grade(g || {}) : null; } catch (e) { fn = null; }
    this.gradeFn = fn;
    this.fireGrade ||= new FireGrade(this.R, this.grade);
    const L = this.R.look || {}, stylised = (g?.monoAmt > 0.2) || L.code > 0 || L.id === 'alarm';
    const c = calibrate(fn, this.fireGrade.ok && !stylised, key + stylised); this.warmK = c.warm; this.setRamp(c.ramp); this.fireGrade.set(c.protect);
  }
  // Warm light colours lose their orange in a green grade.
  deepen(c) { return this.warmK < 1 && c[0] > c[1] && c[1] > c[2] && c[2] < c[0] * 0.6 ? [c[0], c[1] * (0.4 + 0.6 * this.warmK), c[2]] : c; }

  // Lights this close to walls would burn them out; scale by the free space around the point.
  room(p) {
    const C = this.col; if (!C?.world) return 1; let m = 4;
    for (const d of ROOM) { const h = C.ray(p, d, 4); if (h && h.t < m) m = h.t; }
    return clamp(0.25 + m / 4, 0.3, 1);
  }

  // One-shot light. intensity follows R.flashLight's scale (about 20 for a muzzle flash).
  flash(pos, col, intensity, dur, range = 10, o = {}) {
    if (!TUNE.enable.lights || intensity <= 0) return;
    const c = color(col, [1, 0.6, 0.3]);
    const k = o.soft ? 1 : 0.25 + 0.75 * this.flashScale;
    const roomK = o.room ? this.room(pos) : 1;
    const I = intensity * k * TUNE.lightGain * roomK;
    // Merge with a nearby live flash so automatic fire does not flood the pool.
    for (const f of this.flashes) if (f.t < 0.05 && Math.abs(f.p[0] - pos[0]) + Math.abs(f.p[1] - pos[1]) + Math.abs(f.p[2] - pos[2]) < 1.5 && f.I >= I * 0.7) return;
    if (this.flashes.length > 12) this.flashes.shift();
    this.flashes.push({ p: [pos[0], pos[1], pos[2]], c, I, t: 0, dur: Math.max(0.03, dur), range, flick: o.flicker || 0 });
    if (this.frameFlashes < TUNE.maxFlashesPerFrame || I > 60) {
      this.frameFlashes++;
      // A renderer with its own comfort scaling gets the unscaled value.
      const send = (this.managed ? intensity * TUNE.lightGain * roomK : I) * (this.lightGain || 1);
      // Renderers that age flashes in simulation time get the same bound on real duration.
      const life = this.managed && dur < 0.3 && this.timeScale < 0.5 ? Math.max(dur * 0.15, Math.min(dur, dur * 6 * this.timeScale)) : dur;
      try { this.R.flashLight?.([pos[0], pos[1], pos[2]], toHex(this.deepen(c)), send, life, range); } catch (e) { /* renderer without pooled lights */ }
    }
  }

  // Sustained light for an emitter. Returns {p, c, I, range, remove()}.
  hold(pos, col, intensity, range = 10) {
    const L = { p: [...pos], c: color(col), I: intensity, range, acc: 0, handle: null, remove: () => { const i = this.held.indexOf(L); if (i >= 0) this.held.splice(i, 1); L.dead = true; this.dropHandle(L); } };
    if (!TUNE.enable.lights) return L;
    this.held.push(L);
    this.attach(L);
    return L;
  }
  attach(L) {
    const mk = this.R.fxAddLight || this.R.addDynamicLight;
    if (mk && !L.handle && !L.dead) try { L.handle = mk.call(this.R, { type: 'point', pos: L.p, color: toHex(L.c), intensity: L.I, range: L.range, priority: 2 }); } catch (e) { L.handle = null; }
  }
  dropHandle(L) { const h = L.handle; if (!h) return; L.handle = null; if (h.remove && !h.isObject3D) h.remove(); else if (h.dispose && !h.isObject3D) h.dispose(); else { h.removeFromParent?.(); h.dispose?.(); } }

  update(dt, rdt, cam) {
    this.time += rdt; this.frameFlashes = 0; this.stepHold(Math.max(dt, rdt * 0.25)); if (rdt > 0) this.timeScale = dt / rdt;
    this.flashScale = clamp(this.R.settings?.flash ?? 1);
    // The renderer refreshes its summary while drawing, so the first frames of a set keep sampling.
    if ((this.scanT -= rdt) <= 0 || this.warm > 0) { this.warm = (this.warm || 0) - 1; this.scanT = this.managed ? 0.1 : 0.5; this.scan(cam); this.regrade(); }
    const act = [];
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i]; f.t += Math.max(dt, rdt * 0.15);
      if (f.t >= f.dur) { this.flashes.splice(i, 1); continue; }
      const u = f.t / f.dur; let k = (1 - u) * (1 - u);
      if (f.flick) k *= 1 - f.flick * (0.5 + 0.5 * Math.sin(f.t * 37) * Math.sin(f.t * 23.3));
      const G = f.I * k * (this.lightGain || 1); act.push({ p: f.p, c: [f.c[0] * G, f.c[1] * G, f.c[2] * G], range: f.range, w: f.I * k + 100 });
    }
    let chained = 0; const cp = cam?.position;
    for (const L of this.held) {
      if (L.I <= 0.01) { if (L.handle) this.syncHandle(L, 0); continue; }
      const I = L.I * TUNE.lightGain;
      const G = I * (this.lightGain || 1); act.push({ p: L.p, c: [L.c[0] * G, L.c[1] * G, L.c[2] * G], range: L.range, w: I + 10 });
      if (L.handle) this.syncHandle(L, I);
      else if (cp && Math.hypot(L.p[0] - cp.x, L.p[1] - cp.y, L.p[2] - cp.z) > L.range + 30) continue;
      else if (chained++ < 4 && (L.acc -= rdt) <= 0 && this.frameFlashes < TUNE.maxFlashesPerFrame + 2) {
        // No sustained-light hook: chain overlapping flashes.
        L.acc = 0.1; this.frameFlashes++;
        try { this.R.flashLight?.(L.p, toHex(L.c), I * 0.8 * (this.lightGain || 1), 0.24, L.range); } catch (e) { /* ignore */ }
      }
    }
    act.sort((a, b) => b.w - a.w);
    for (const l of this.local) act.push(l);
    this.active = act.slice(0, TUNE.maxLocalLights);
    const U = this.uniforms;
    U.uSunDir.value.fromArray(this.sunDir); U.uSunCol.value.fromArray(this.sun); U.uSkyCol.value.fromArray(this.sky); U.uGndCol.value.fromArray(this.ground);
    U.uFog.value.set(this.fog[0], this.fog[1], this.fog[2], this.fogExp ? -this.fogDensity : this.fogDensity); U.uExposure.value = this.exposure * TUNE.emissiveGain; U.uFog2.value.fromArray(this.fog2); U.uWarm.value = this.warmK;
    for (let i = 0; i < TUNE.maxLocalLights; i++) {
      const l = this.active[i];
      if (l) { U.uLPos.value[i].set(l.p[0], l.p[1], l.p[2], l.range); U.uLCol.value[i].set(l.c[0], l.c[1], l.c[2], 1); }
      else { U.uLPos.value[i].set(0, -1e4, 0, 1); U.uLCol.value[i].set(0, 0, 0, 0); }
    }
  }
  syncHandle(L, I) {
    const h = L.handle, g = I * (this.lightGain || 1);
    if (h.isLight || (h.isObject3D && h.color?.isColor && 'intensity' in h)) { h.intensity = g; h.position.set(L.p[0], L.p[1], L.p[2]); const c = this.deepen(L.c); h.color.setRGB(c[0], c[1], c[2]); h.distance = L.range; }
    else if (h.set) h.set({ pos: L.p, color: toHex(L.c), intensity: g, range: L.range });
    else if ('intensity' in h) h.intensity = g;
  }
  // Approximate irradiance at a point, for CPU-tinted things.
  at(p) {
    const o = [0, 1, 2].map(i => this.sky[i] * 0.7 + this.ground[i] * 0.3 + this.sun[i] * 0.5);
    for (const l of this.active) { const d2 = (l.p[0] - p[0]) ** 2 + (l.p[1] - p[1]) ** 2 + (l.p[2] - p[2]) ** 2, w = clamp(1 - (d2 / (l.range * l.range)) ** 2); const k = w * w / Math.max(d2, 0.5) / Math.PI; for (let i = 0; i < 3; i++) o[i] += l.c[i] * k; }
    return o;
  }
  // Asks a renderer that can to keep its exposure steady while a blast fills the frame.
  steady(sec, k = TUNE.blastExposureHold) { if (k <= 0) return; this.holdT = Math.max(this.holdT || 0, sec); this.holdK = Math.max(this.holdK || 0, k); }
  stepHold(dt) {
    const R = this.R; if (!R.holdExposure && !R.fxExposure) return;
    this.holdT = Math.max(0, (this.holdT || 0) - dt);
    const k = this.holdT > 0 ? (this.holdK || 0) * Math.min(1, this.holdT / 0.8) : 0;
    if (this.holdT <= 0) this.holdK = 0;
    if (k === (this.held0 || 0)) return; this.held0 = k;
    try { if (R.holdExposure) R.holdExposure(k); else R.fxExposure.hold = k; } catch (e) { /* optional hook */ }
  }
  clear() { this.flashes.length = 0; this.holdT = 0; this.stepHold(0); }
  dispose() { this.holdT = 0; this.stepHold(0); this.fireGrade?.restore(); this.rampTex.dispose(); for (const L of [...this.held]) L.remove(); }
}

export const LIGHT_GLSL = /* glsl */`
#define FX_LIGHTS ${TUNE.maxLocalLights}
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSkyCol; uniform vec3 uGndCol;
uniform vec4 uLPos[FX_LIGHTS]; uniform vec4 uLCol[FX_LIGHTS];
uniform vec4 uFog; uniform vec4 uFog2; uniform float uExposure; uniform float uWarm;
// Deepen warm glows so they survive a green-leaning grade.
vec3 fxWarm(vec3 c) { float w = clamp((c.r - c.b) / max(c.r, 1e-4) * 2.0 - 0.6, 0.0, 1.0) * step(c.g, c.r) * step(c.b, c.g); return vec3(c.r, c.g * mix(1.0, uWarm, w), c.b); }
vec3 fxAmbient(vec3 n) { return mix(uGndCol, uSkyCol, n.y * 0.5 + 0.5); }
float fxAtten(float d2, float range) { float r = d2 / (range * range); float w = clamp(1.0 - r * r, 0.0, 1.0); return w * w / max(d2, 0.25) * 0.3183; }
// Sum of local lights; also returns the dominant direction.
vec3 fxLocalR(vec3 p, float r2, out vec3 dir) {
  vec3 sum = vec3(0.0); dir = vec3(0.0);
  for (int i = 0; i < FX_LIGHTS; i++) {
    if (uLCol[i].w <= 0.0) break;
    vec3 d = uLPos[i].xyz - p; float d2 = dot(d, d);
    vec3 c = uLCol[i].rgb * fxAtten(d2 + r2, uLPos[i].w);
    sum += c; dir += d * inversesqrt(max(d2, 1e-4)) * (c.r + c.g + c.b);
  }
  dir = normalize(dir + vec3(0.0, 1e-4, 0.0));
  return min(sum, vec3(12.0) * uExposure);
}
vec3 fxLocal(vec3 p, out vec3 dir) { return fxLocalR(p, 0.0, dir); }
// uFog.w > 0: exp2 density. uFog.w < 0: exponential height fog shaped by uFog2 (height, falloff, start, max).
float fxFogAt(vec3 p) {
  vec3 d = p - cameraPosition; float dist = length(d);
  if (uFog.w > 0.0) return 1.0 - exp(-uFog.w * uFog.w * dist * dist);
  if (uFog.w >= 0.0) return 0.0;
  float len = max(dist - uFog2.z, 0.0), k = uFog2.y, amt = -uFog.w * len;
  if (k > 1e-5) {
    float ry = d.y / max(dist, 1e-4), a = -uFog.w * exp(clamp(-k * (cameraPosition.y + ry * uFog2.z - uFog2.x), -40.0, 8.0)), t = k * ry * len;
    amt = abs(t) > 1e-3 ? a * len * (1.0 - exp(clamp(-t, -40.0, 40.0))) / t : a * len;
  }
  return min(1.0 - exp(-max(amt, 0.0)), uFog2.w);
}
`;
