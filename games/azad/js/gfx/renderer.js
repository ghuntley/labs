// WebGL context, quality levels, key light, bounce and rim light, and HDRI image-based lighting.
import * as THREE from './three.js';
import { Post, MAX_SHAFTS, MAX_LAMPS } from './post.js';
import { url, setAniso } from './assets.js';
import { shared } from './models.js';
import { shade, U, tierFor } from './shade.js';
import { light as skinLight } from './people.js';
import { T, ON } from '../tuning.js';

// pom: relief tier (see shade.js). ao, vol, dof: 0 off, 1 light, 2 full.
export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.2e6, msaa: 0, bloom: 0, ao: 0, gi: 0, vol: 0, dof: 0, pom: 0, shadow: 0, fx: 0.3, detail: 0, crowd: 0.25, clutter: 0.3, lights: 0, aniso: 1, fxaa: false, people: 3 },
  low: { name: 'Low', scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, ao: 1, gi: 0, vol: 0, dof: 0, pom: 1, shadow: 1024, fx: 0.5, detail: 0, crowd: 0.5, clutter: 0.5, lights: 2, aniso: 2, people: 5 },
  medium: { name: 'Medium', scale: 1, maxPx: 1.6e6, msaa: 0, bloom: 5, ao: 2, gi: 1, vol: 1, dof: 1, pom: 2, shadow: 2048, fx: 0.8, detail: 1, crowd: 0.8, clutter: 0.8, lights: 4, aniso: 4, people: 8 },
  high: { name: 'High', scale: 1, maxPx: 2.6e6, msaa: 4, bloom: 6, ao: 2, gi: 1, vol: 2, dof: 2, rich: 1, pom: 3, shadow: 2048, fx: 1, detail: 1, crowd: 1, clutter: 1, lights: 6, aniso: 8, people: 12 },
  ultra: { name: 'Ultra', scale: 1.3, maxPx: 4.5e6, msaa: 4, bloom: 6, ao: 2, gi: 1, vol: 2, dof: 2, rich: 1, pom: 4, shadow: 4096, fx: 1.3, detail: 1, crowd: 1.2, clutter: 1.3, lights: 8, aniso: 16, people: 14 },
};
const isMobile = () => matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

export function pickQuality(gl) {
  let name = '';
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ }
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'min';
  if (isMobile()) return /Apple|Adreno.*(7[3-9]|8)\d\d|Immortalis/i.test(name) ? 'medium' : 'low';
  if (/Intel(?!.*Arc)|Mali|Adreno|PowerVR/i.test(name)) return 'medium';
  return 'high';
}

const probes = new Map();
function probe(name) {
  if (!probes.has(name)) probes.set(name, new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
      res({ w: im.width, h: im.height, d: x.getImageData(0, 0, im.width, im.height).data });
    };
    im.onerror = () => rej(new Error('probe ' + name)); im.src = url(`env_${name}.webp`);
  }));
  return probes.get(name);
}

export class Renderer {
  constructor(canvas, level) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.floatOK = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.auto = pickQuality(r.getContext()); this.mobile = isMobile();
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(55, 1, 0.1, 900);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5); this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x302820, 0.3); this.scene.add(this.hemi);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.sunDir = new THREE.Vector3(0.4, 1, 0.3).normalize();
    this.pool = []; this.lamps = []; this.shafts = []; this.flashes = [];
    this.dyn = 1; this.time = 0; this.shadowR = 20; this.slow = 0; this.clear = new THREE.Color(0);
    this.setQuality(QUALITY[level] ? level : this.auto);
  }
  setQuality(level) {
    this.level = level; const q = this.q = { ...QUALITY[level] };
    const chosen = level !== this.auto;
    shade.tier = q.pom = tierFor(q.pom, this.mobile, chosen); shade.rich = !!q.rich; U.uPom.value.y = 1;
    if (this.mobile && !chosen) Object.assign(q, { ao: Math.min(q.ao, 1), gi: 0, vol: 0, dof: Math.min(q.dof, 1), clutter: Math.min(q.clutter, 0.6) });
    this.post?.dispose(); this.post = new Post(this.r, q);
    if (!this.floatOK) for (const t of [this.post.scene, ...this.post.mips, ...(this.post.aoRT || []), ...(this.post.volRT || [])]) t.texture.type = THREE.UnsignedByteType;
    setAniso(Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()));
    this.r.shadowMap.enabled = q.shadow > 0; this.sun.castShadow = q.shadow > 0;
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.sun.shadow.mapSize.set(q.shadow || 512, q.shadow || 512); this.shadowSet = 0;
    for (const l of this.pool) this.scene.remove(l);
    this.pool = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 20, 1.6); this.scene.add(l); return l; });
    this.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
    if (this.look) this.apply(this.look);
    this.dyn = 1; this.w = 0;
    if (this.cssW) this.resize(this.cssW, this.cssH, this.dpr);
  }
  resize(w, h, dpr = 1) {
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    let s = Math.min(dpr, 2) * this.q.scale;
    if (w * h * s * s > this.q.maxPx) s = Math.sqrt(this.q.maxPx / (w * h));
    s = this.fixed || s * this.dyn;
    const W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s));
    if (W === this.w && H === this.h) return;
    this.w = W; this.h = H; this.r.setSize(W, H, false); this.post.setSize(W, H);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  get grade() { return this.post.grade; }

  async setLook(L) {
    this.look = L;
    const p = await probe(L.env || 'hall').catch(() => null);
    if (this.look !== L) return;
    if (p) {
      const tint = new THREE.Color(L.envTint ?? 0xffffff), data = new Uint16Array(p.w * p.h * 4), dec = new Float32Array(256).map((_, i) => 2 ** ((i / 255) * 16 - 10));
      for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
        const i = (y * p.w + x) * 4, o = ((p.h - 1 - y) * p.w + x) * 4;
        let r = dec[p.d[i]], g = dec[p.d[i + 1]], b = dec[p.d[i + 2]];
        const l = (r + g + b) / 3, k = L.envSat ?? 0.6; r = l + (r - l) * k; g = l + (g - l) * k; b = l + (b - l) * k;
        data[o] = THREE.DataUtils.toHalfFloat(Math.min(30, r * tint.r)); data[o + 1] = THREE.DataUtils.toHalfFloat(Math.min(30, g * tint.g)); data[o + 2] = THREE.DataUtils.toHalfFloat(Math.min(30, b * tint.b)); data[o + 3] = 15360;
      }
      const t = new THREE.DataTexture(data, p.w, p.h, THREE.RGBAFormat, THREE.HalfFloatType);
      t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
      const rt = this.pmrem.fromEquirectangular(t); t.dispose();
      this.envRT?.dispose(); this.envRT = rt; this.scene.environment = rt.texture;
    }
    this.apply(L);
  }
  apply(L) {
    const g = this.grade, C = c => new THREE.Color(c);
    this.scene.environmentIntensity = L.amb ?? 0.8;
    this.sun.color.set(L.sun ?? 0xfff0dc); this.sun.intensity = L.power ?? 2.5;
    this.sunDir.set(...(L.dir || [0.4, 1, 0.3])).normalize();
    this.hemi.color.set(L.sky ?? 0x8090a0); this.hemi.groundColor.set(L.ground ?? 0x302820); this.hemi.intensity = (L.hemi ?? 0.4) + (this.q.lights < 3 ? 0.35 : 0);
    const f = C(L.fog ?? 0x101010);
    g.uFog.value.set(f.r, f.g, f.b, L.dens ?? 0.01);
    const fs = C(L.sun ?? 0xffffff).multiplyScalar(L.fogSun ?? 0.1);
    g.uFogSun.value.set(fs.r, fs.g, fs.b, L.fall ?? 0.03);
    g.uFogP.value.set(0, L.fogMax ?? 0.9, L.fogStart ?? 10, L.fogSky ?? 400);
    g.uSunD.value.copy(this.sunDir);
    g.uExp.value = L.exp ?? 1; g.uBloom.value = (L.bloom ?? 0.08) * 0.85;
    g.uShadowTint.value.set(...(L.shade || [0.95, 1, 1.08])); g.uHighTint.value.set(...(L.high || [1.05, 1, 0.95]));
    g.uLift.value.set(0.006, 0.006, 0.01);
    g.uLook.value.set(L.sat ?? 1.05, L.con ?? 1.05, L.vig ?? 0.45, 0.02);
    g.uFx2.value.set(0, 0, 0, 0);
    this.post.down.uniforms.uThr.value.set(L.thr ?? 1.2, 0.6);
    this.clear.copy(f);
    skinLight.uRim.value.copy(C(L.sun ?? 0xffffff)).lerp(C(L.sky ?? 0x8090a0), 0.4).multiplyScalar(0.4); skinLight.uFill.value.copy(C(L.sky ?? 0x8090a0)).multiplyScalar(0.12);
    // light thrown back by the floor, a rim to lift figures off the background, and the age of the place
    const key = C(L.sun ?? 0xfff0dc).multiplyScalar(L.power ?? 2.5);
    U.uSun.value.copy(this.sunDir);
    U.uBounce.value.copy(C(L.bounce ?? L.ground ?? 0x403830)).multiply(key).multiplyScalar(L.bounceK ?? 0.6);
    U.uEdgeL.value.copy(C(L.rim ?? L.sky ?? 0x8090a0)).lerp(C(L.sun ?? 0xffffff), 0.35).multiplyScalar(L.rimK ?? 0.7);
    const [age, wear, moss, soot] = L.age || [0.4, 0.6, 0, 0];
    U.uAge.value.set(age, wear, moss || 0, soot || 0); U.uGrime.value.set(L.grime ?? 0x8a7c6c);
    g.uGi.value = L.gi ?? 0.6;
    this.post.ao.uniforms.uContact.value = 0.4;
    const v = this.post.vol.uniforms; v.uSunD.value.copy(this.sunDir); v.uSunC.value.copy(key);
    v.uAir.value.set(L.air ?? 0.0004, 70, 0.06, L.halo ?? 0.007);
    shared.uGlow.value = L.glow ?? 2.4;
  }
  flash(pos, color, power = 30, range = 12, life = 0.4) { if (this.pool.length) this.flashes.push({ pos: pos.clone(), color, power, range, life, t: 0 }); }

  /** Lower the internal resolution when frames run long. */
  pace(ms) {
    if (!ON.autoQuality || this.fixed) return;
    this.avg = (this.avg || 16) * 0.95 + Math.min(ms, 100) * 0.05;
    this.slow += ms;
    if (this.slow < 2500) return;
    this.slow = 0;
    const d = this.avg > T.slowFrameMs ? Math.max(0.6, this.dyn - 0.1) : this.avg < T.fastFrameMs ? Math.min(1, this.dyn + 0.05) : this.dyn;
    if (d !== this.dyn) { this.dyn = d; this.resize(this.cssW, this.cssH, this.dpr); }
    // still struggling at the lowest resolution: give up the relief
    else if (d <= 0.6 && this.avg > T.slowFrameMs * 1.3 && shade.tier) U.uPom.value.y = 0;
  }

  render(dt, focus) {
    const { r, cam, sun } = this;
    this.time += dt; shared.uTime.value = this.time;
    cam.updateMatrixWorld();
    if (this.q.shadow) {
      const R = this.shadowR, sc = sun.shadow.camera;
      if (this.shadowSet !== R) { this.shadowSet = R; sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = R * 5; sc.updateProjectionMatrix(); sun.shadow.bias = -0.0005; sun.shadow.normalBias = R / 700; }
    }
    sun.target.position.set(0, 0, 0); sun.position.copy(this.sunDir).multiplyScalar(this.shadowR * 2.5); sun.target.updateMatrixWorld();
    // nearest lamps and live flashes share the pool
    for (const f of this.flashes) f.t += dt;
    this.flashes = this.flashes.filter(f => f.t < f.life);
    if (this.pool.length) {
      const act = this.flashes.slice(-2).map(f => ({ ...f, i: f.power * (1 - f.t / f.life) }));
      const near = this.lamps.map(l => [l.pos.distanceToSquared(focus), l]).sort((a, b) => a[0] - b[0]);
      for (const [, l] of near) { if (act.length >= this.pool.length) break; act.push({ ...l, i: l.power * (l.flicker ? 0.85 + 0.15 * Math.sin(this.time * 9 + l.pos.x) * Math.sin(this.time * 5.3 + l.pos.z) : 1) }); }
      this.pool.forEach((p, i) => { const a = act[i]; if (!a) { p.intensity = 0; return; } p.position.copy(a.pos); p.color.set(a.color); p.intensity = a.i; p.distance = a.range; });
    }
    U.uPom.value.x = this.h / (2 * Math.tan((cam.fov * Math.PI) / 360)); U.uSun.value.copy(this.sunDir);
    const g = this.grade;
    g.uCamW.value.copy(cam.matrixWorld); g.uCamP.value.copy(cam.position); g.uTime.value = this.time;
    r.autoClear = true; r.setRenderTarget(this.post.scene); r.setClearColor(this.clear, 1);
    r.render(this.scene, cam);
    const P = this.post;
    if (P.aoRT) P.ao.uniforms.uL.value.copy(this.sunDir).transformDirection(cam.matrixWorldInverse);
    if (P.volRT) {
      const v = P.vol.uniforms, map = this.q.shadow && sun.shadow.map;
      v.uHasShadow.value = map ? 1 : 0; v.tShadow.value = map ? map.texture : null; v.uShadowM.value.copy(sun.shadow.matrix); v.uSunD.value.copy(this.sunDir);
      const near = (list, n, at) => (list.length > n ? list.slice().sort((a, b) => at(a).distanceToSquared(cam.position) - at(b).distanceToSquared(cam.position)).slice(0, n) : list);
      const S = near(this.shafts, MAX_SHAFTS, s => s.mid); v.uNS.value = S.length;
      S.forEach((s, i) => { v.uShO.value[i].set(s.o.x, s.o.y, s.o.z, s.w); v.uShD.value[i].set(s.d.x, s.d.y, s.d.z, s.len); v.uShU.value[i].set(s.u.x, s.u.y, s.u.z, s.h); v.uShC.value[i].set(s.c.r, s.c.g, s.c.b, s.k); });
      const Ls = this.pool.filter(p => p.intensity > 0).slice(0, MAX_LAMPS); v.uNL.value = Ls.length;
      Ls.forEach((p, i) => { v.uLaP.value[i].set(p.position.x, p.position.y, p.position.z, 1.5); v.uLaC.value[i].set(p.color.r * p.intensity * 0.05, p.color.g * p.intensity * 0.05, p.color.b * p.intensity * 0.05, Math.min(12, p.distance * 0.3)); });
    }
    this.post.render(cam);
  }
}
