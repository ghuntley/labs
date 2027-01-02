// Owns the WebGL context, environment lighting, planar reflections and the post chain.
import * as THREE from './three.js';
import { QUALITY, renderScale } from './quality.js';
import { Post, GRADE } from './post.js';
import { U, LITE, makeNoise, clearMats } from './materials.js';
import { loadTex, texCfg } from './assets.js';
import { G, setBudget } from './relief.js';

const _v = new THREE.Vector3(), _d = new THREE.Vector3();

export function gpuName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return null;
    const e = gl.getExtension('WEBGL_debug_renderer_info'), n = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext(); return String(n);
  } catch { return null; }
}

export class Renderer {
  constructor(canvas, tier) {
    this.canvas = canvas; this.tier = tier; this.q = QUALITY[tier];
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = !!this.q.shadow; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.info.autoReset = false;
    LITE.on = !!this.q.lite; texCfg.max = this.q.tex; texCfg.skin = this.q.skin || this.q.tex; texCfg.aniso = Math.min(this.q.aniso, r.capabilities.getMaxAnisotropy());
    makeNoise(); clearMats(); setBudget(this.q); G.uContact.value = null; G.uContactK.value = 0;
    this.post = new Post(r, this.q);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 1500);
    this.pmrem = new THREE.PMREMGenerator(r); this.envs = new Map();
    this.sun = new THREE.DirectionalLight(0xffffff, 0); this.sun.castShadow = !!this.q.shadow;
    if (this.q.shadow) { this.sun.shadow.mapSize.set(this.q.shadow, this.q.shadow); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 3; }
    this.scene.add(this.sun, this.sun.target);
    this.lights = []; for (let i = 0; i < this.q.lights; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); this.lights.push(l); this.scene.add(l); }
    this.reflT = this.q.refl ? new THREE.WebGLRenderTarget(4, 4, { type: this.post.type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null;
    this.reflCam = new THREE.PerspectiveCamera();
    this.grade = { ...GRADE }; this.fx = {}; this.dyn = 1; this.time = 0; this.reflY = null; this.sunDir = new THREE.Vector3(0.3, 1, 0.2).normalize(); this.shadowR = 14;
    this.lamps = []; this.extra = [];
    this.post.light = this.light = { key: new THREE.Vector4(), keyW: new THREE.Vector3(0, 1, 0), keyK: 0, scale: 1, gi: 0, vol: new THREE.Vector4(), lamps: [], noise: U.uNoise.value, sunDir: this.sunDir, sunCol: new THREE.Vector3(), shadowMap: null, shadowM: null };
  }
  resize(w, h, dpr = 1) {
    this.cw = w; this.ch = h; this.dpr = dpr;
    let s = renderScale(this.q, w, h, dpr, this.dyn);
    if (this.fixed) s = this.fixed;
    const W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s));
    this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.post.setSize(W, H);
    if (this.reflT) this.reflT.setSize(Math.round(W * this.q.refl), Math.round(H * this.q.refl));
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.W = W; this.H = H;
  }
  async env(name) {
    if (!this.envs.has(name)) this.envs.set(name, loadTex(`env/${name}.webp`, { srgb: false, max: 512 }).then(t => {
      const img = t.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data, f = new Uint16Array(d.length);
      for (let i = 0; i < d.length; i++) f[i] = THREE.DataUtils.toHalfFloat(i % 4 === 3 ? 1 : (d[i] / 255) ** 2 * 24);
      const dt = new THREE.DataTexture(f, c.width, c.height, THREE.RGBAFormat, THREE.HalfFloatType);
      dt.mapping = THREE.EquirectangularReflectionMapping; dt.flipY = true; dt.minFilter = dt.magFilter = THREE.LinearFilter; dt.colorSpace = THREE.LinearSRGBColorSpace; dt.needsUpdate = true;
      const out = this.pmrem.fromEquirectangular(dt).texture; dt.dispose(); c.width = c.height = 0; return out;
    }));
    return this.envs.get(name);
  }
  // look: {env, envI, envRot, bg, fog:[color, density], sun:[color, I, dir], grade, wet, bake, glow, rim, fill, refl, win, amb}
  async setLook(L) {
    const env = L.env && !this.q.lite ? await this.env(L.env) : null;
    const s = this.scene; s.environment = env; s.environmentIntensity = L.envI ?? 1; s.environmentRotation.set(0, L.envRot || 0, 0);
    s.background = new THREE.Color(L.bg || '#000000');
    s.fog = L.fog ? new THREE.FogExp2(L.fog[0], L.fog[1]) : new THREE.FogExp2(0x000000, 0);
    const [sc, si, sd] = L.sun || ['#ffffff', 0, [0.3, 1, 0.2]];
    this.sun.color.set(sc); this.sun.intensity = si; this.sunDir.set(...sd).normalize(); this.shadowR = L.shadowR || 14;
    const cam = this.sun.shadow.camera, R = this.shadowR; cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 1; cam.far = R * 6; cam.updateProjectionMatrix();
    this.sun.castShadow = !!this.q.shadow && si > 0;
    this.grade = { ...GRADE, ...L.grade };
    U.uWet.value = L.wet || 0; U.uBake.value = L.bake ?? 3; U.uGlow.value = L.glow ?? 1; U.uWin.value = L.win ?? 1;
    const rim = new THREE.Color(L.rim?.[0] || '#8090b0'); U.uRim.value.set(rim.r, rim.g, rim.b, L.rim?.[1] ?? 0.4);
    const fill = new THREE.Color(L.fill?.[0] || '#ffffff').multiplyScalar(L.fill?.[1] ?? 0.15); U.uFill.value.set(fill.r, fill.g, fill.b);
    this.reflY = L.refl ?? null; this.reflK = L.reflK ?? 1;
    const amb = new THREE.Color(L.amb || '#a0a0b0').multiplyScalar(L.ambI ?? 0.6); LITE.amb.value.set(amb.r, amb.g, amb.b);
    LITE.sun.value.set(this.sun.color.r * si, this.sun.color.g * si, this.sun.color.b * si); LITE.sunD.value.copy(this.sunDir);
    // age: [grime, edge wear, outdoors, dust]; vol: [lamp haze, reach, sun haze, downward bias]
    G.uAge.value.fromArray(L.age || [0.5, 0.6, 0, 0.3]);
    G.uSunDir.value.copy(this.sunDir); G.uSunCol.value.set(this.sun.color.r * si, this.sun.color.g * si, this.sun.color.b * si);
    const bo = new THREE.Color(L.bounce?.[0] || '#000000').multiplyScalar(L.bounce?.[1] ?? 0); G.uBounce.value.set(bo.r, bo.g, bo.b);
    G.uEdgeRim.value.set(rim.r, rim.g, rim.b, (L.rim?.[1] ?? 0.4) * (L.edgeRim ?? 0.5));
    const C = L.contact;
    if (C && !this.q.lite) { G.uContact.value = C.tex; G.uContactB.value.set(C.x0, C.z0, 1 / (C.w * C.cell), 1 / (C.h * C.cell)); G.uContactK.value = L.contactK ?? 1; } else { G.uContact.value = null; G.uContactK.value = 0; }
    const P = this.light; P.vol.fromArray(L.vol || [0.012, 30, si > 1 ? 0.004 : 0, 0.6]); P.sunCol.set(this.sun.color.r * si, this.sun.color.g * si, this.sun.color.b * si);
    P.scale = L.aoScale || 1; P.gi = L.gi ?? 0.35; P.volK = 1; this.volBase = P.vol.x;
    this.look = L;
  }
  // Hand the nearest baked lamps to the real light pool for highlights.
  focus(p) {
    const R = this.shadowR, texel = 2 * R / (this.q.shadow || 1024);
    const c = new THREE.Vector3(Math.round(p.x / texel) * texel, Math.round(p.y / texel) * texel, Math.round(p.z / texel) * texel);
    this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(this.sunDir, R * 3);
    const near = this.lamps.filter(l => !l.noReal).map(l => [Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) - l.i * 0.3, l]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
    const list = [...this.extra, ...near], P = this.light;
    // the light contact shadows fall away from
    if (this.sun.intensity > 0.4) { P.keyW.copy(this.sunDir); P.keyK = 1; }
    else {
      P.keyW.set(0, 0.3, 0);
      for (const l of list.slice(0, 4)) { _d.set(l.x - p.x, l.y - p.y - 0.5, l.z - p.z); const d = _d.length() || 1; P.keyW.addScaledVector(_d, l.i / (d * (1 + d * d * 0.2))); }
      P.keyW.normalize(); P.keyK = list.length ? 0.8 : 0;
    }
    if (this.q.vol) {
      const cam = this.cam.position, fwd = this.cam.getWorldDirection(_d);
      const all = [...this.extra, ...this.lamps].filter(l => !l.noVol && (l.real ?? 1) > 0).map(l => {
        _v.set(l.x - cam.x, l.y - cam.y, l.z - cam.z); const d = _v.length(); return [d - l.i + (_v.dot(fwd) < -l.r * 0.5 ? 100 : 0), l];
      }).filter(a => a[0] < 100).sort((a, b) => a[0] - b[0]).slice(0, this.q.vol);
      P.lamps = all.map(([, l]) => ({ x: l.x, y: l.y, z: l.z, c: l.c, k: (l.vol ?? l.i) * (l.f && l.f < 0.2 ? 2.5 : 1), r: l.r * 0.8, soft: l.soft ?? (l.f && l.f < 0.2 ? 1.5 : 0.2) }));
    }
    if (!this.lights.length) return;
    this.lights.forEach((L, i) => {
      const l = list[i]; if (!l) { L.intensity = 0; return; }
      L.position.set(l.x, l.y, l.z); L.color.setRGB(l.c[0], l.c[1], l.c[2]); L.intensity = l.real ?? l.i * (this.look?.realK ?? 2.5); L.distance = l.r * 1.5;
    });
  }
  reflect() {
    U.uReflK.value.x = 0;
    if (!this.reflT || this.reflY === null || this.cam.position.y < this.reflY + 0.05) return;
    const cam = this.cam, rc = this.reflCam, y = this.reflY;
    cam.updateMatrixWorld();
    const pos = cam.position.clone(), dir = cam.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    rc.position.set(pos.x, 2 * y - pos.y, pos.z); rc.up.set(up.x, -up.y, up.z);
    rc.lookAt(pos.x + dir.x, 2 * y - pos.y - dir.y, pos.z + dir.z); rc.updateMatrixWorld();
    rc.projectionMatrix.copy(cam.projectionMatrix); rc.near = cam.near; rc.far = cam.far;
    U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
    // oblique near plane clips everything under the floor
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + 0.02).applyMatrix4(rc.matrixWorldInverse);
    const cp = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), e = rc.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1 - 0.003; e[14] = cp.w;
    rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();
    const hidden = []; this.scene.traverseVisible(o => { if (o.userData.floor || o.userData.noRefl) hidden.push(o); });
    for (const o of hidden) o.visible = false;
    U.uRefl.value = null; G.uPomOn.value = 0;
    const au = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false;
    this.r.setRenderTarget(this.reflT); this.r.clear(); this.r.render(this.scene, rc);
    this.r.shadowMap.autoUpdate = au; G.uPomOn.value = 1;
    for (const o of hidden) o.visible = true;
    U.uRefl.value = this.reflT.texture; U.uReflK.value.set(this.reflK, y, 0, 0);
  }
  render(dt) {
    this.time += dt; U.uTime.value = this.time; this.r.info.reset();
    this.reflect();
    this.r.setRenderTarget(this.post.main); this.r.clear(); this.r.render(this.scene, this.cam);
    const P = this.light; _v.copy(P.keyW).transformDirection(this.cam.matrixWorldInverse); P.key.set(_v.x, _v.y, _v.z, P.keyK);
    P.shadowMap = this.sun.castShadow ? this.sun.shadow.map?.texture || null : null; P.shadowM = this.sun.shadow.matrix; P.vol.x = (this.volBase || 0) * P.volK;
    this.post.render(this.cam, this.grade, this.fx, this.time);
  }
  dispose() { this.post.dispose(); this.reflT?.dispose(); this.pmrem.dispose(); clearMats(); this.r.dispose(); this.r.forceContextLoss(); }
}
