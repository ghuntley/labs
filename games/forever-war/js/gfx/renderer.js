import * as THREE from './three.js';
import { TIERS, pickTier } from './quality.js';
import { Post, LOOK, LAMPS } from './post.js';
import { fogOf, airOf, lampGlow } from './atmos.js';
import { Sky } from './sky.js';
import { G, look, setRelief } from './materials.js';
import { RELIEF } from './relief.js';
import { texCfg } from './assets.js';

export function detectTier() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2');
    if (!gl) return null;
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const mobile = matchMedia('(pointer: coarse)').matches || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const mem = navigator.deviceMemory || 8;
    if (mobile) texCfg.budget = mem <= 4 ? 90e6 : 140e6;
    return pickTier(gpu, mobile, mem);
  } catch { return null; }
}

export class Renderer {
  constructor(canvas, tier, fixed = false) {
    this.canvas = canvas; this.fixed = fixed; this.dyn = 1;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: fixed });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 3000);
    this.sky = new Sky(); this.scene.add(this.sky.mesh);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true;
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0); this.scene.add(this.hemi);
    this.scene.fog = new THREE.FogExp2(0x000000, 0);
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.pool = [];
    this.shadowR = 40; this.time = 0; this.look = { ...LOOK };
    this.fx = { hurt: 0, flash: [1, 1, 1, 0], fade: 0, nv: 0, stasis: 0, frenzy: 0, warp: 0, dof: 0, focus: 10, far: 0, farAt: 100, blur: 0, exp: 1 };
    this.air = { L: new THREE.Vector3(0, 1, 0), col: new THREE.Color(), shadow: null, air: [0, 60, 0, 0.05], lamps: [], glow: 0, shaft: 0, contact: 0 };
    this.shafts = null; this.lit = []; this._lamps = Array.from({ length: LAMPS }, () => ({}));
    this._v = new THREE.Vector3(); this._m = new THREE.Matrix4(); this._mi = new THREE.Matrix4();
    this.setTier(tier);
  }

  setTier(tier) {
    const q = this.q = TIERS[tier] || TIERS.medium;
    Object.assign(texCfg, { scale: q.tex, aniso: Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()), detail: q.detail });
    setRelief(RELIEF[q.name]); look.fine = q.detail;
    // the post chain renders in half float; without it, draw straight to the screen
    const ext = this.r.extensions, hdr = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
    this.post?.dispose(); this.post = q.post && hdr ? new Post(this.r, q) : null;
    this.r.toneMapping = this.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.r.shadowMap.enabled = q.shadow > 0;
    this.sun.castShadow = q.shadow > 0;
    if (q.shadow) { this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.r.shadowMap.type = q.shadow >= 2048 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    for (const l of this.pool) l.removeFromParent();
    this.pool = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 30, 2); this.scene.add(l); return l; });
    this.setLook(this.look);
    this.w = 0; this.resize();
  }

  resize() {
    const cw = this.canvas.clientWidth || innerWidth, ch = this.canvas.clientHeight || innerHeight;
    let s = this.fixed ? 1 : Math.min(devicePixelRatio || 1, 2) * this.q.scale;
    if (!this.fixed) { if (cw * ch * s * s > this.q.maxPx) s = Math.sqrt(this.q.maxPx / (cw * ch)); s *= this.dyn; }
    const w = Math.max(16, Math.round(cw * s)), h = Math.max(16, Math.round(ch * s));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.post?.setSize(w, h);
    this.camera.aspect = cw / ch; this.camera.updateProjectionMatrix();
  }

  setLook(l) { this.look = { ...LOOK, ...l }; this.post?.setLook(this.look); this.r.toneMappingExposure = this.look.exp; }

  // e: environment description (see envs.js)
  async setEnv(e) {
    this.env = e;
    const s = e.sky || { mode: 'grad', top: 0, hor: 0, sun: [0, 0] };
    await this.sky.set(s);
    const f = fogOf(e);
    this.scene.fog.color.set(f.color ?? 0x000000).multiplyScalar(f.k ?? 1); this.scene.fog.density = f.d ?? 0;
    this.scene.environment = await this.sky.probe(this.r, s);
    this.scene.environmentIntensity = e.ibl ?? 1;
    this.sky.mesh.visible = !e.indoor || !!e.skyThrough;
    this.scene.background = this.sky.mesh.visible ? null : new THREE.Color(e.bg ?? 0x050505);
    const [sc, sp] = e.light || s.sun || [0xffffff, 0];
    this.sun.color.set(sc); this.sun.intensity = sp; this.sun.visible = sp > 0;
    this.lightDir = this.sky.sunDir.clone();
    if (e.lightDir) this.lightDir.set(...e.lightDir).normalize();
    this.sun.castShadow = this.q.shadow > 0 && sp > 0 && e.shadows !== false;
    this.shadowR = e.shadowR ?? 38;
    const cam = this.sun.shadow.camera, R = this.shadowR;
    cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 1; cam.far = R * 6; cam.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = R / 900; this.sun.shadow.radius = 2;
    const [hs, hg, hi] = e.hemi || [0xffffff, 0, 0];
    this.hemi.color.set(hs); this.hemi.groundColor.set(hg); this.hemi.intensity = hi + (this.post ? 0 : 0.15);
    if (s.haze) this.sky.u.uHazeCol.value.copy(this.scene.fog.color); // after the probe: the light keeps a darker horizon
    G.uFogA.value.set(f.base ?? 0, f.fall ?? 0.08, f.hd ?? 0, f.max ?? 1);
    G.uFogSun.value.copy(this.sky.sunDir); G.uFogSunCol.value.set(f.sun ?? sc).multiplyScalar((f.sunK ?? 0) * (this.post && this.q.vol > 4 ? 0.75 : 1));
    G.uWet.value = e.wet ?? 0; G.uSnow.value = e.snow ?? 0; G.uSnowCol.value.set(e.snowCol ?? 0xdde6f0);
    G.uCloth.value = e.cloth ?? 0; G.uRim.value.set(e.rim ?? 0x8090a0).multiplyScalar(e.rimK ?? 0.25);
    G.uWind.value.set(...(e.wind || [1, 0.3]));
    G.uKey.value.copy(this.lightDir);
    const air = airOf(e, sp, this.lightDir.y), A = this.air;
    G.uBounce.value.set(e.ground ?? e.dust ?? (e.indoor ? 0x8a8078 : 0x7a7468)).multiply(this.sun.color).multiplyScalar(air.bounce);
    this.camera.far = e.far ?? 3000; this.camera.near = e.near ?? 0.1; this.camera.updateProjectionMatrix();
    Object.assign(A, { air: air.air, glow: air.glow, shaft: air.shaft, contact: air.contact, base: f.base });
    A.col.copy(this.sun.color).multiplyScalar(air.key);
    this.setLook(e.look || {});
  }

  // Keep the shadow frustum around the focus, snapped to texels.
  focus(p) {
    const R = this.shadowR, d = this.lightDir || this.sky.sunDir;
    const fwd = this.camera.getWorldDirection(this._v); fwd.y = 0; fwd.normalize();
    const c = new THREE.Vector3(p.x + fwd.x * R * 0.45, p.y, p.z + fwd.z * R * 0.45);
    this._m.lookAt(new THREE.Vector3(), d.clone().negate(), Math.abs(d.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0));
    this._mi.copy(this._m).invert();
    const tx = 2 * R / (this.q.shadow || 1024);
    c.applyMatrix4(this._mi); c.x = Math.round(c.x / tx) * tx; c.y = Math.round(c.y / tx) * tx; c.applyMatrix4(this._m);
    if (this.air.base === undefined) this.air.air[2] = p.y - 1; // haze lies along the ground around the focus
    this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(d, R * 3);
    this.sun.target.updateMatrixWorld();
  }

  // Hand the pooled point lights to the most important requests.
  lights(list) {
    const cp = this.camera.position;
    for (const l of list) l._s = l.i / (1 + cp.distanceToSquared(l.p) * 0.01);
    list.sort((a, b) => b._s - a._s);
    this.lit = list;
    this.pool.forEach((L, i) => {
      const l = list[i];
      if (!l || l.i <= 0) { L.intensity = 0; return; }
      L.position.copy(l.p); L.color.set(l.c); L.intensity = l.i; L.distance = l.r || 30;
    });
  }

  render(dt) {
    this.time += dt; G.uTime.value = this.time;
    this.resize();
    const f = this.fx;
    if (!this.post) { this.r.toneMappingExposure = this.look.exp * f.exp * (1 - f.fade) * (1 + f.nv * 1.5); this.r.setRenderTarget(null); this.r.render(this.scene, this.camera); return; }
    const u = this.post.u;
    u.uExp.value = this.look.exp * f.exp; u.uHurt.value = f.hurt; u.uFlash.value.set(...f.flash); u.uFade.value = f.fade;
    u.uFx.value.set(f.nv, f.stasis, f.frenzy, f.warp); u.uDof.value.set(f.focus, f.dof); u.uBlur.value = f.blur; u.uFar.value.set(f.farAt, this.q.dof ? f.far : 0);
    let sun = null;
    if (this.q.rays && this.sky.mesh.visible && this.sun.intensity > 0) {
      const v = this._v.copy(this.camera.position).addScaledVector(this.sky.sunDir, 1000).project(this.camera);
      const facing = this.camera.getWorldDirection(new THREE.Vector3()).dot(this.sky.sunDir);
      if (facing > 0.2) sun = { x: v.x * 0.5 + 0.5, y: v.y * 0.5 + 0.5, k: Math.min(1, (facing - 0.2) * 2) };
    }
    this.post.render(this.scene, this.camera, sun, this.time, this.q.vol || this.q.contact ? this.gatherAir() : null);
  }

  // The lamps and shafts that matter most to this frame's air.
  gatherAir() {
    const A = this.air, cp = this.camera.position; A.lamps.length = 0;
    A.shadow = this.sun.castShadow ? this.sun.shadow : null; if (this.lightDir) A.L.copy(this.lightDir);
    if (!this.q.vol) return A;
    const most = this.q.vol > 4 ? LAMPS : 3;
    const add = (p, c, k, reach, shaft, w, d) => { if (A.lamps.length < most && k > 0.002) A.lamps.push(Object.assign(this._lamps[A.lamps.length], { p, c, k, reach, shaft, w, d })); };
    const shafts = A.shaft > 0 && this.shafts?.length ? this.shafts : null;
    let n = 0;
    for (const l of this.lit) {
      if (n >= (shafts ? 2 : Math.min(4, most))) break;
      if (l.i <= 0 || l.src === null) continue; // fill lights have no source to glow
      const r = l.r || 30, k = A.glow * lampGlow(l.i, r) * (l.src ? l.src.k : 0.8);
      add(l.src ? l.src.p : l.p, l.c, k, Math.min(r * 0.3, 12), false);
      n++;
    }
    if (shafts) {
      const fwd = this.camera.getWorldDirection(this._v);
      for (const s of shafts) { const dx = s.p.x - cp.x, dz = s.p.z - cp.z; s._s = Math.hypot(dx, dz) + (dx * fwd.x + dz * fwd.z < -2 ? 30 : 0); }
      shafts.sort((a, b) => a._s - b._s);
      for (const s of shafts) { if (A.lamps.length >= most) break; add(s.p, s.c, A.shaft * s.k * Math.max(0, 1 - s._s / 40), Math.min(s.p.y, 12), true, s.w, s.d); }
    }
    return A;
  }
}
