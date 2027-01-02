// Renderer, quality presets, lighting and atmosphere.
import * as THREE from './three.js';
import { Post, MAXG } from './post.js';
import { atmos } from './atmos.js';
import { shared } from './model.js';
import { FX } from './fx.js';
import { SURF } from './props.js';
import { LIGHTS, MAXL, setLighting, lightCount, envTexture } from './light.js';
import { albedoOf } from './surface.js';
import { groundY } from '../core/layout.js';

// tier scales surface detail; pom is the most steps a relief march may take, out to `reach` metres;
// selfShadow is how many lights per pixel cast shadows inside that relief; contact and gi are screen-space samples.
export const QUALITY = {
  min: { label: 'Minimal', pr: 0.5, maxPx: 2.2e5, shadow: 0, post: false, particles: 0.25, fxLights: 0, lights: 4, detail: 0, capes: false, tier: 0, pom: 0 },
  low: { label: 'Low', pr: 0.8, fill: 5e5, maxPx: 8e5, shadow: 0, post: false, particles: 0.45, fxLights: 0, lights: 6, detail: 0, capes: false, tier: 1, pom: 8, reach: 11 },
  medium: { label: 'Medium', pr: 1, fill: 1.1e6, maxPx: 1.6e6, shadow: 1024, post: true, bloom: 5, ao: 6, contact: 6, msaa: 0, haze: 8, particles: 0.75, fxLights: 1, lights: 10, detail: 1, capes: true, tier: 2, pom: 14, reach: 18, selfShadow: 1 },
  high: { label: 'High', pr: 1.5, fill: 2.4e6, maxPx: 3.7e6, shadow: 2048, post: true, bloom: 6, ao: 10, contact: 10, gi: 8, vol: 10, msaa: 4, haze: 14, refl: 20, particles: 1, fxLights: 2, lights: 14, detail: 1, capes: true, tier: 3, pom: 24, reach: 28, selfShadow: 2 },
  ultra: { label: 'Ultra', pr: 2, maxPx: 8.3e6, shadow: 4096, post: true, bloom: 6, ao: 16, contact: 14, gi: 12, vol: 16, msaa: 4, haze: 16, refl: 28, particles: 1.4, fxLights: 3, lights: 16, detail: 1, capes: true, tier: 3, pom: 32, reach: 40, selfShadow: 3 },
};

export function guessQuality(renderer) {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'low';
  if (matchMedia('(pointer: coarse)').matches) return /apple gpu|adreno \(tm\) [78]|mali-g7[1-9]|mali-g9|immortalis|xclipse/i.test(name) ? 'medium' : 'low';
  if (/intel/i.test(name) && !/arc/i.test(name)) return 'medium';
  if (/mali|adreno|powervr/i.test(name)) return 'low';
  return 'high';
}

/** Keeps play smooth: trims resolution while frames are slow, and says when even that is not enough.
 *  `step` returns true once the frame rate has stayed unplayable at the lowest resolution. */
export class Governor {
  constructor() { this.t = this.n = this.good = this.bad = 0; this.scale = 1; }
  step(dt) {
    if (dt > 2) return false; // back from a hidden tab
    dt = Math.min(dt, 0.25); // one long stall is not a slow device
    this.t += dt; this.n++;
    if (this.t < 2.5) return false;
    const fps = this.n / this.t, d = this.scale; this.t = this.n = 0;
    if (fps < 38 && d > 0.6) { this.scale = Math.max(0.6, d - (fps < 24 ? 0.2 : 0.1)); this.good = 0; }
    else if (fps > 57 && d < 1 && ++this.good > 3) { this.scale = Math.min(1, d + 0.05); this.good = 0; }
    // well under 30, which is where battery savers hold the frame rate
    this.bad = d <= 0.6 && fps < 24 ? this.bad + 1 : 0;
    return this.bad >= 3;
  }
}
/** The preset that automatic quality falls back to. */
export const cheaper = q => ({ ultra: 'high', high: 'medium', medium: 'low' })[q] || q;

const _v = new THREE.Vector3(), _c = new THREE.Color();

export class Stage {
  constructor(canvas, noise, quality, o = {}) {
    this.canvas = canvas;
    const r = this.renderer = o.renderer || new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!o.preserve });
    this.qname = QUALITY[quality] ? quality : guessQuality(r);
    const q = this.q = { ...QUALITY[this.qname] };
    setLighting(q);
    r.shadowMap.enabled = q.shadow > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = q.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0, 0); this.scene.background = new THREE.Color();
    this.camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.15, 400);
    // a steep key light gives characters grounded shadows
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = q.shadow > 0;
    if (q.shadow) { const s = this.sun.shadow, e = 14; s.mapSize.set(q.shadow, q.shadow); Object.assign(s.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 60 }); s.bias = -0.0005; s.normalBias = 0.03; }
    this.lightDir = new THREE.Vector3(0.35, 1, 0.25).normalize();
    this.scene.add(this.sun, this.sun.target);
    this.fill = new THREE.HemisphereLight(0xffffff, 0x221a14, 1); this.scene.add(this.fill);
    this.fx = new FX(this.scene, noise, q);
    this.post = q.post ? new Post(r, { ...q, noise }) : null;
    if (this.post) { this.post.params.shafts = 0; this.post.params.bloom = 0.7; this.post.params.threshold = 1.0; this.post.params.vignette = 0.45; }
    this.pmrem = new THREE.PMREMGenerator(r); this.envCache = {};
    this.time = 0; this.scale = 1; this.focus = new THREE.Vector3(); this.fixed = !!o.fixed; this.world = null;
    this.carry = { x: 0, y: 2, z: 0, col: [1, 0.8, 0.6], power: 0.5, range: 10 };
    this.extraLights = []; this.dim = 1; this.alarm = 0;
    atmos.uSunCol.value.setRGB(0, 0, 0);
  }
  env(def) {
    const key = def.env + '|' + def.amb + '|' + def.light;
    return (this.envCache[key] ||= envTexture(this.pmrem, def)).texture;
  }
  setWorld(w) {
    if (this.world) this.world.dispose();
    this.fx.clear(); this.world = w; this.scene.add(w.root); this.alarm = 0; this.dim = 1;
    const d = this.def = w.def;
    this.scene.background.setRGB(...d.fog);
    atmos.uFogCol.value.setRGB(...d.fog); atmos.uFog.value.set(d.fogD, 0.02, w.L.slope ? -w.L.slope.drop : 0, 0.97);
    // most of the ambient light comes from the HDRI; a little flat fill keeps the darkest corners readable
    this.scene.environment = this.env(d); this.scene.environmentIntensity = 0.72;
    this.fill.color.setRGB(...d.amb); this.fill.groundColor.setRGB(d.amb[0] * 0.6, d.amb[1] * 0.5, d.amb[2] * 0.45); this.fill.intensity = 2.0;
    // what the floor and walls send back; lifted, because one bounce stands in for many
    const lift = (c, k) => { const l = Math.max(0.02, (c[0] + c[1] + c[2]) / 3), g = Math.min(4, Math.max(1, 0.3 / l)); return c.map(v => Math.min(0.8, v * g) * k); };
    this.floorB = lift(albedoOf(d.floor), 1); LIGHTS.uWallB.value.setRGB(...lift(albedoOf(d.wall), d.sky ? 0.05 : 0.15));
    SURF.uAge.value = d.age ?? 0.6; SURF.uGround.value = w.L.slope ? -999 : 0;
    this.sun.color.setRGB(...(d.sky ? [0.5, 0.6, 1] : d.light)); this.sun.intensity = d.sky ? 0.9 : d.style === 'room' || d.style === 'studio' ? 0.7 : 0.35;
    shared.uRim.value.setRGB(...d.rim).multiplyScalar(0.55); shared.uKey.value.setRGB(...d.key).multiplyScalar(0.75);
    this.carry.col = d.sky ? [0.6, 0.7, 1] : d.light; this.carry.power = d.style === 'dungeon' ? 0.55 : 0.3;
    if (this.post) {
      const P = this.post.params, inside = d.style === 'room' || d.style === 'studio';
      P.exposure = d.exp * 0.95; P.haze = d.haze ?? (inside ? 0.02 : 0.045); P.mist = d.mist ?? (inside ? 0 : 0.1);
      P.mistCol.set(d.fog[0] * 1.2 + d.amb[0] * 0.2, d.fog[1] * 1.2 + d.amb[1] * 0.2, d.fog[2] * 1.2 + d.amb[2] * 0.2);
      P.refl = w.L.slope ? 0 : (d.refl ?? (d.wet ? 1 : 0)); P.floorY = w.L.slope ? -w.L.slope.drop : 0;
    } else this.renderer.toneMappingExposure = d.exp * 1.1;
    this.fx.dust = [0.1 + d.amb[0] * 1.2 + d.light[0] * 0.08, 0.08 + d.amb[1] * 1.2 + d.light[1] * 0.06, 0.07 + d.amb[2] * 1.2 + d.light[2] * 0.05];
    this.camera.far = d.sky ? 400 : 160; this.camera.updateProjectionMatrix();
  }
  resize(w, h) {
    this.w = w; this.h = h;
    // small, dense screens get a sharper image from the same pixel budget
    const cap = this.q.fill ? Math.max(this.q.pr, Math.min(2, Math.sqrt(this.q.fill / (w * h)))) : this.q.pr;
    let pr = this.fixed ? 1 : Math.min(devicePixelRatio || 1, cap) * this.scale;
    if (this.q.maxPx && !this.fixed && w * h * pr * pr > this.q.maxPx) pr = Math.sqrt(this.q.maxPx / (w * h));
    const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr));
    this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false);
    this.post?.setSize(W, H);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  update(dt) {
    this.time += dt; shared.uTime.value = this.time;
    const w = this.world, t = this.time, fx = this.fx;
    if (w) {
      w.update(dt, t);
      const cp = this.camera.position;
      this.fireAcc = (this.fireAcc || 0) + dt * 16; const nF = Math.floor(this.fireAcc); this.fireAcc -= nF;
      for (const f of w.fires) {
        const d = Math.hypot(f.x - cp.x, f.z - cp.z); if (d > (f.far ? 300 : 60)) continue;
        const seed = f.seed ??= Math.random(), s = f.s * 1.15;
        if (f.far) { // a blaze on the horizon, dimmed by distance
          for (let i = 0; i < 4; i++) fx.flame(f.x + (i - 1.5) * s * 0.5, f.y - s * 0.3, f.z + (i % 2) * s * 0.3, s * (0.7 + (i % 3) * 0.2), seed + i * 0.31, [1.5, 0.42, 0.06], 0.7);
          fx.add.now(f.x, f.y + s, f.z, s * 6, 1.2, 0.35, 0.08, 0.16 + 0.03 * Math.sin(t * 7 + seed * 20));
          if (nF && Math.random() < 0.15) fx.alpha.add(f.x, f.y + s * 2, f.z, 3, 5, 1, 9, s, s * 4, 0.03, 0.025, 0.025, 0.4, 1, 0.1, -0.1);
          continue;
        }
        fx.flame(f.x, f.y - s * 0.15, f.z, s, seed, undefined, f.a ?? 1);
        if (f.s > 0.5) for (let i = 0; i < 3; i++) { const a = seed * 6 + i * 2.1; fx.flame(f.x + Math.cos(a) * s * 0.45, f.y - s * 0.2, f.z + Math.sin(a) * s * 0.45, s * (0.6 + i * 0.08), seed + i * 0.37 + 0.1, undefined, 0.8 * (f.a ?? 1)); }
        fx.add.now(f.x, f.y + s * 0.7, f.z, s * 3.2, 1.6, 0.55, 0.15, 0.1 + 0.02 * Math.sin(t * 9 + seed * 20));
        for (let i = 0; i < Math.min(nF, 2); i++) {
          if (f.s > 0.5 && d < 30) fx.fire(f.x, f.y + s * 0.3, f.z, s * 0.9, 0.4);
          if (Math.random() < 0.08) fx.add.add(f.x, f.y + f.s, f.z, (Math.random() - 0.5), 1.5 + Math.random() * 2, (Math.random() - 0.5), 1.5, 0.03, 0.01, 5, 1.5, 0.3, 1, 0, 0.3, -0.5);
          if (f.s > 1 && Math.random() < 0.12) fx.alpha.add(f.x, f.y + f.s * 1.8, f.z, 0.4, 1.8, 0.2, 3.5, f.s * 0.6, f.s * 2.4, 0.05, 0.045, 0.04, 0.3, 1, 0.2, -0.1);
        }
      }
      if (w.sparks && Math.random() < dt * 6) fx.sparks(w.sparks.x, w.sparks.y, w.sparks.z, [5, 2, 0.5], 8, 5);
      // drifting motes, embers or snow
      const d = this.def, snow = d.sky, ember = d.lamp === 'fire';
      this.moteAcc = (this.moteAcc || 0) + dt * (snow ? 160 : ember ? 40 : 14) * fx.k;
      while (this.moteAcc > 1) {
        this.moteAcc--; const a = Math.random() * 6.283, r = Math.random() * (snow ? 22 : 14), x = this.focus.x + Math.cos(a) * r, z = this.focus.z + Math.sin(a) * r, y = this.focus.y;
        if (snow) fx.add.add(x, y + 9, z, 1.2, -2.2 - Math.random(), 0.4, 4.5, 0.035, 0.035, 0.8, 0.85, 1, 0.8, 0);
        else if (ember) fx.add.add(x, y + Math.random() * 3, z, 0.5, 0.6 + Math.random(), 0.2, 4, 0.03, 0.01, 4, 1.3, 0.3, 0.9, 0);
        else fx.add.add(x, y + 0.3 + Math.random() * 3.5, z, 0.15, 0.05, 0.1, 5, 0.018, 0.018, 1, 0.85, 0.7, 0.35, 0);
      }
      this.pickLights();
      if (this.alarm > 0) {
        const k = this.alarm * (0.65 + 0.35 * Math.sin(t * 5)), l = (d.fog[0] + d.fog[1] + d.fog[2]) / 3;
        atmos.uFogCol.value.setRGB(d.fog[0] + (l * 2.2 + 0.02 - d.fog[0]) * k, d.fog[1] * (1 - k * 0.75), d.fog[2] * (1 - k * 0.85)); this.scene.background.copy(atmos.uFogCol.value);
        this.fill.color.setRGB(d.amb[0] * (1 + k * 0.6), d.amb[1] * (1 - k * 0.5), d.amb[2] * (1 - k * 0.6)); this.alarmed = true;
      } else if (this.alarmed) { this.alarmed = false; atmos.uFogCol.value.setRGB(...d.fog); this.scene.background.copy(atmos.uFogCol.value); this.fill.color.setRGB(...d.amb); }
    }
    fx.u.uFloor.value = this.focus.y;
    fx.update(dt, this.camera);
  }
  pickLights() {
    const f = this.focus, t = this.time, N = lightCount(), list = [];
    for (const l of this.world.lights) if (l.power > 0) { l.d = Math.hypot(l.x - f.x, l.y - f.y, l.z - f.z) - l.range * 0.5; if (l.d < 60) list.push(l); }
    list.sort((a, b) => a.d - b.d);
    const all = [this.carry, ...this.extraLights, ...list];
    for (let i = 0; i < MAXL; i++) {
      const l = i < N ? all[i] : null, P = LIGHTS.uLP.value[i], C = LIGHTS.uLC.value[i];
      if (!l) { P.set(0, -999, 0, 0.001); C.set(0, 0, 0); continue; }
      let k = l.power * 3.2 * this.dim;
      if (l.flick) k *= 0.86 + 0.14 * Math.sin(t * 11 + l.ph) * Math.sin(t * 7.3 + l.ph * 2) + 0.05 * Math.sin(t * 23 + l.ph);
      if (l.pulse !== undefined) k *= 0.55 + 0.45 * Math.sin(t * 4 + l.pulse * 1.7);
      if (i === N - 1 && all[N] && l.d !== undefined) k *= Math.min(1, Math.max(0, (all[N].d - l.d) / 4)); // fade the last slot to hide popping
      P.set(l.x, l.y, l.z, l.range);
      _c.setRGB(...l.col); if (this.alarm > 0) _c.lerp(_red, this.alarm * 0.6);
      C.set(_c.r * k, _c.g * k, _c.b * k, l.spec ?? (i === 0 || l.glow === 0 || l.range > 26 ? 0 : 1)); // unseen fill lights cast no sharp glints
      const gy = this.world.L.slope ? groundY(this.world.L, l.x, l.z) : 0, h2 = Math.max(0.5, l.y - gy) ** 2, fall = Math.max(0, 1 - h2 / (l.range * l.range));
      const e = k * 0.92 * fall * fall / (1 + h2 * 0.12) * (6 + h2 * 1.5) * BOUNCE, B = this.floorB || [0.2, 0.2, 0.2];
      LIGHTS.uLB.value[i].set(_c.r * B[0] * e, _c.g * B[1] * e, _c.b * B[2] * e, gy);
    }
    if (this.post) {
      const K = this.post.keyLights; K.length = 0;
      for (const l of [...this.extraLights, ...list]) {
        if ((l.glow ?? (l.range > 26 ? 0 : 1)) <= 0 || l.power <= 0) continue;
        const k = l.power * 3.2 * this.dim; K.push({ x: l.x, y: l.y, z: l.z, r: Math.min(l.range, 14) * 0.6, c: [l.col[0] * k, l.col[1] * k, l.col[2] * k] });
        if (K.length === 3) break;
      }
    }
    if (this.post && this.q.haze) {
      // sources that light the air: the flames and lamps themselves, never the invisible fill
      const G = this.post.glow, n = Math.min(MAXG, this.q.haze); let i = 0;
      const put = (x, y, z, R, c, k) => { if (i < n && k > 0.001) { G.uGP.value[i].set(x, y, z, R); G.uGC.value[i].set(c[0] * k, c[1] * k, c[2] * k); i++; } };
      for (const l of this.fx.lights) if (l.intensity > 0) put(l.position.x, l.position.y, l.position.z, 12, [l.color.r, l.color.g, l.color.b], l.intensity * 0.25);
      const src = [...this.extraLights, ...list].filter(l => (l.glow ?? (l.range > 26 ? 0 : 1)) > 0);
      src.forEach((l, j) => {
        let k = l.power * 3.2 * this.dim * (l.glow ?? 1);
        if (l.flick) k *= 0.86 + 0.14 * Math.sin(t * 11 + l.ph) * Math.sin(t * 7.3 + l.ph * 2);
        if (l.pulse !== undefined) k *= 0.55 + 0.45 * Math.sin(t * 4 + l.pulse * 1.7);
        const left = n - i, nx = src[j + left]; if (left === 1 && nx && l.d !== undefined && nx.d !== undefined) k *= Math.min(1, Math.max(0, (nx.d - l.d) / 4));
        const at = l.at || l; _c.setRGB(...l.col); if (this.alarm > 0) _c.lerp(_red, this.alarm * 0.6);
        put(at.x, at.y, at.z, Math.min(l.range, 16) * 0.6, [_c.r, _c.g, _c.b], k);
      });
      for (; i < MAXG; i++) { G.uGP.value[i].set(0, -999, 0, 1); G.uGC.value[i].set(0, 0, 0); }
    }
  }
  render() {
    const ext = 14, snap = ext * 2 / (this.q.shadow || 1024) * 4;
    const f = this.sun.target.position.set(Math.round(this.focus.x / snap) * snap, Math.round(this.focus.y), Math.round(this.focus.z / snap) * snap);
    this.sun.position.copy(f).addScaledVector(this.lightDir, 30); this.sun.target.updateMatrixWorld();
    const cd = this.camera.getWorldDirection(_v); shared.uRimDir.value.set(cd.x + 0.3, 0.45, cd.z).normalize();
    if (this.post) this.post.render(this.scene, this.camera, this.lightDir, this.time);
    else { this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera); }
  }
  dispose() {
    this.world?.dispose(); this.post?.dispose(); for (const k in this.envCache) this.envCache[k].dispose(); this.pmrem.dispose(); this.sun.shadow.map?.dispose();
  }
}
const _red = new THREE.Color(1, 0.16, 0.04), BOUNCE = 0.4;
