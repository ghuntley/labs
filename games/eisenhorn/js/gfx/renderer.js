// WebGL context, lights, environment capture and the frame.
import * as THREE from './three.js';
import { Post } from './post.js';
import { QUALITY, EASED, pickQuality } from './quality.js';
import { G, setLite, loadDetail } from './materials.js';
import { makeSky } from './sky.js';
import { setTexQuality, tex } from './assets.js';

export class Renderer {
  constructor(canvas, level, preserve = false) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: preserve });
    r.autoClear = false; r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping;
    r.debug.onShaderError = (gl, prog, vs, fs) => {
      canvas.dataset.shaderErrors = String(+(canvas.dataset.shaderErrors || 0) + 1);
      console.error('THREE.WebGLProgram: shader error', gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs));
    };
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const gl = r.getContext();
    let gpu = '';
    try { const e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ }
    const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    this.auto = pickQuality(gpu, mobile, navigator.deviceMemory || 8);
    this.floatOK = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.15, 900);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 2;
    this.scene.add(this.sun, this.sun.target);
    this.sky = makeSky(); this.scene.add(this.sky);
    this.pool = []; this.lamps = []; this.flashes = [];
    this.pmrem = new THREE.PMREMGenerator(r);
    this.dyn = 1; this.focus = new THREE.Vector3(); this.shadowR = 22; this.tmp = new THREE.Vector3();
    this.setQuality(QUALITY[level] ? level : this.auto);
    this.ready = Promise.all([tex('tex/noise.webp', { repeat: true, full: true }).then(t => { G.uNoise.value = t; }), this.q.lite ? null : loadDetail()]);
  }

  setQuality(level, eased = false) {
    this.level = level; this.eased = eased; const q = this.q = { ...QUALITY[level], ...(eased ? EASED : {}) };
    setLite(!!q.lite); setTexQuality(q.aniso, q.tex); G.uPom.value.set(...q.pom);
    if (!q.lite && this.post) loadDetail();
    this.post?.dispose(); this.post = new Post(this.r, q);
    if (!this.floatOK) for (const t of [this.post.scene, ...this.post.mips, this.post.rayRT, ...(this.post.aoRT || []), ...(this.post.volRT || [])]) if (t) t.texture.type = THREE.UnsignedByteType;
    this.post.down.uniforms.uThr.value.set(1.1, 0.6);
    this.sun.castShadow = q.shadow > 0;
    if (q.shadow) { this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    for (const l of this.pool) this.scene.remove(l);
    this.pool = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 10, 1.6); this.scene.add(l); return l; });
    this.canvas.dataset.quality = level;
    this.canvas.dataset.effects = [q.pom[0] && 'pom', q.ao && 'ao', q.ao > 1 && 'gi', q.vol && 'vol', q.bloom && 'bloom', q.dof && 'dof'].filter(Boolean).join(' ');
    this.dyn = 1; this.w = 0;
    if (this.cssW) this.resize(this.cssW, this.cssH, this.dpr);
  }

  resize(w, h, dpr = 1) {
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    let s = Math.min(dpr, 2) * this.q.scale;
    const px = w * h * s * s; if (px > this.q.maxPx) s *= Math.sqrt(this.q.maxPx / px);
    s = this.fixed || s * this.dyn;
    const W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s));
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (W === this.w && H === this.h) return;
    this.w = W; this.h = H; this.r.setSize(W, H, false); this.post.setSize(W, H);
  }

  // Image-based light from the current sky (or an interior probe).
  captureEnv(intensity = 1) {
    const holder = new THREE.Scene(), u = this.sky.material.uniforms;
    holder.add(this.sky); u.uCap.value = 1;
    const rt = this.pmrem.fromScene(holder, 0.02, 0.1, 50);
    u.uCap.value = 0; this.scene.add(this.sky);
    this.envRT?.dispose(); this.envRT = rt;
    this.scene.environment = rt.texture; this.scene.environmentIntensity = intensity;
  }

  flash(x, y, z, color, power, range = 8, life = 0.15) {
    if (this.flashes.length > 6) this.flashes.shift();
    this.flashes.push({ x, y, z, c: new THREE.Color(color), p: power, r: range, life, max: life });
  }

  updateLights(dt, t) {
    const f = this.focus, list = [];
    for (const l of this.flashes) { l.life -= dt; if (l.life > 0) list.push({ l, s: -100, k: l.life / l.max }); }
    this.flashes = this.flashes.filter(l => l.life > 0);
    for (const l of this.lamps) {
      const d = Math.hypot(l.x - f.x, l.z - f.z) - l.r * 0.5;
      if (d < 40) list.push({ l, s: d, k: l.flick ? 0.82 + 0.18 * Math.sin(t * 11 + l.x) * Math.sin(t * 7.3 + l.z) + 0.08 * Math.sin(t * 23 + l.y) : 1 });
    }
    list.sort((a, b) => a.s - b.s);
    this.pool.forEach((p, i) => {
      const e = list[i];
      if (!e) { p.intensity = 0; return; }
      p.position.set(e.l.x, e.l.y, e.l.z); p.color.copy(e.l.c); p.distance = e.l.r; p.intensity = e.l.p * e.k;
    });
  }

  // Hands the scene's lights to the screen-space passes.
  feed() {
    const P = this.post, sd = G.uSunD.value, vol = this.vol ?? 0;
    if (P.aoRT) {
      const v = this.tmp.copy(sd).transformDirection(this.cam.matrixWorldInverse);
      P.ao.uniforms.uL.value.set(v.x, v.y, v.z, this.q.shadow ? (this.indoor ? 0.35 : 0.5) : 0);
    }
    if (P.volRT) {
      const u = P.vol.uniforms, map = this.sun.castShadow && this.sun.shadow.map?.texture;
      u.tShadow.value = map || null; u.uShadowM.value.copy(this.sun.shadow.matrix); u.uSunD.value.copy(sd);
      u.uSunC.value.copy(this.sun.color).multiplyScalar(this.sun.intensity);
      const haze = Math.min(2, 0.5 + G.uFogP.value.x * 80);
      u.uV.value.set(map && !this.indoor ? 0.003 * vol * haze : 0, 45, (this.indoor ? 0.0016 : 0.001) * (vol || 0.3), 0.6);
      for (let i = 0; i < 4; i++) {
        const l = this.pool[i], on = l && l.intensity > 0;
        u.uLampP.value[i].set(on ? l.position.x : 0, on ? l.position.y : 0, on ? l.position.z : 0, on ? l.distance : 0);
        if (on) u.uLampC.value[i].copy(l.color).multiplyScalar(Math.min(l.intensity, 80));
      }
    }
  }

  render(dt = 0.016) {
    const r = this.r, cam = this.cam, g = this.post.grade;
    G.uTime.value += dt; const t = G.uTime.value;
    cam.updateMatrixWorld();
    this.updateLights(dt, t);
    const sd = G.uSunD.value, R = this.shadowR, sc = this.sun.shadow.camera;
    if (sc.right !== R) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = 160; sc.updateProjectionMatrix(); }
    // snap to shadow texels to stop shimmering
    const snap = (R * 2) / (this.q.shadow || 1024) * 4;
    this.sun.target.position.set(Math.round(this.focus.x / snap) * snap, 0, Math.round(this.focus.z / snap) * snap);
    this.sun.position.copy(this.sun.target.position).addScaledVector(sd, 70);
    this.sun.target.updateMatrixWorld();

    const s = this.tmp.copy(sd).multiplyScalar(500).add(cam.position);
    const fwd = cam.getWorldDirection(new THREE.Vector3()).dot(sd);
    s.project(cam);
    const edge = Math.max(Math.abs(s.x), Math.abs(s.y));
    g.uSun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, fwd > 0 ? 1 - THREE.MathUtils.smoothstep(edge, 0.9, 1.6) : 0, this.rays ?? 0.4);
    g.uTime.value = t;
    r.setRenderTarget(this.post.scene); r.setClearColor(0x000000, 1); r.clear(true, true, false);
    r.render(this.scene, cam);
    this.feed();
    this.post.render(cam, dt);
  }
}
