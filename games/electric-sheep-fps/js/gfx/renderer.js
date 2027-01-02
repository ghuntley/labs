// Owns the WebGL context, environment lighting, planar reflections and the post chain.
import * as THREE from './three.js';
import { QUALITY, renderScale } from './quality.js';
import { Post, GRADE, D0 } from './post.js';
import { U, LITE, makeNoise, clearMats, setRelief } from './materials.js';
import { loadTex, texCfg } from './assets.js';

export function gpuName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return null;
    const e = gl.getExtension('WEBGL_debug_renderer_info'), n = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext(); return String(n);
  } catch { return null; }
}

// Map a camera's depth into the window [a, b].
function squeeze(cam, a, b) {
  const e = cam.projectionMatrix.elements, k = b - a, o = a + b - 1;
  e[10] = e[10] * k + e[11] * o; e[14] = e[14] * k + e[15] * o;
}

export class Renderer {
  constructor(canvas, tier) {
    this.canvas = canvas; this.tier = tier; this.q = QUALITY[tier];
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = !!this.q.shadow; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.info.autoReset = false;
    LITE.on = !!this.q.lite; texCfg.max = this.q.tex; texCfg.skin = this.q.skin || this.q.tex; texCfg.aniso = Math.min(this.q.aniso, r.capabilities.getMaxAnisotropy());
    setRelief(this.q); makeNoise(); clearMats();
    this.post = new Post(r, this.q);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.08, 1500); this.cam.rotation.order = 'YXZ';
    this.over = new THREE.Scene(); this.overCam = new THREE.PerspectiveCamera(54, 16 / 9, 0.01, 10); this.overOn = false;
    this.pmrem = new THREE.PMREMGenerator(r); this.envs = new Map();
    this.sun = new THREE.DirectionalLight(0xffffff, 0); this.sun.castShadow = !!this.q.shadow;
    if (this.q.shadow) { this.sun.shadow.mapSize.set(this.q.shadow, this.q.shadow); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 3; }
    this.scene.add(this.sun, this.sun.target);
    this.bounce = new THREE.HemisphereLight(0x000000, 0x000000, 0); this.scene.add(this.bounce); // sunlight thrown back up off the ground
    this.lights = []; for (let i = 0; i < this.q.lights; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); this.lights.push(l); this.scene.add(l); }
    this.reflT = this.q.refl ? new THREE.WebGLRenderTarget(4, 4, { type: this.post.type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null;
    this.reflCam = new THREE.PerspectiveCamera();
    this.grade = { ...GRADE }; this.fx = {}; this.dyn = 1; this.time = 0; this.reflY = null; this.sunDir = new THREE.Vector3(0.3, 1, 0.2).normalize(); this.shadowR = 14;
    this.lamps = []; this.extra = []; this.near = [];
    this._c = new THREE.Vector3(); this.air = { lampV: new THREE.Vector4(), sunV: new THREE.Vector4(), sunS: new THREE.Vector4(), sunC: new THREE.Vector3(), dens: 0, shadow: null, shM: null, lamps: [] }; this._v = new THREE.Vector3();
  }
  resize(w, h, dpr = 1) {
    this.cw = w; this.ch = h; this.dpr = dpr;
    let s = renderScale(this.q, w, h, dpr, this.dyn);
    if (this.fixed) s = this.fixed;
    const W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s));
    this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.post.setSize(W, H);
    if (this.reflT) this.reflT.setSize(Math.round(W * this.q.refl), Math.round(H * this.q.refl));
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.overCam.aspect = w / h; this.overCam.updateProjectionMatrix(); this.W = W; this.H = H;
  }
  async env(name) {
    if (!this.envs.has(name)) this.envs.set(name, loadTex(`env/${name}.webp`, { srgb: false, max: 512 }).then(t => {
      const img = t.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data, f = new Uint16Array(d.length);
      for (let i = 0; i < d.length; i++) f[i] = THREE.DataUtils.toHalfFloat(i % 4 === 3 ? 1 : (d[i] / 255) ** 2 * 24);
      if (name === 'night') for (let i = 0; i < d.length; i += 4) { // tame the floodlit skyline so it does not wash one side of every street
        const r = (d[i] / 255) ** 2 * 24, g = (d[i + 1] / 255) ** 2 * 24, b = (d[i + 2] / 255) ** 2 * 24, l = r * 0.3 + g * 0.59 + b * 0.11, k = 1.9 / (1 + l / 3);
        f[i] = THREE.DataUtils.toHalfFloat((l * 0.65 + r * 0.35) * k); f[i + 1] = THREE.DataUtils.toHalfFloat((l * 0.65 + g * 0.35) * k); f[i + 2] = THREE.DataUtils.toHalfFloat((l * 0.65 + b * 0.35) * k);
      }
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
    if (si > 0) U.uSunD.value.set(this.sunDir.x, this.sunDir.y, this.sunDir.z, 0.75); else U.uSunD.value.set(0.36, 0.84, 0.4, -0.3); // indoors the relief shades the baked light
    U.uSunC.value.set(this.sun.color.r * si * 0.3, this.sun.color.g * si * 0.3, this.sun.color.b * si * 0.3);
    U.uAge.value.set(L.age ?? 0.5, 1, 1, 1);
    this.bounce.groundColor.set(L.ground || '#8a7a68').multiply(this.sun.color); this.bounce.color.set(L.fog?.[0] || '#808080'); this.bounce.intensity = this.q.lite ? 0 : si * 0.35;
    const dc = new THREE.Color(L.dust || '#9a9084'); U.uDustC.value.set(dc.r, dc.g, dc.b);
    this.grade = { ...GRADE, ...L.grade };
    U.uWet.value = L.wet || 0; U.uBake.value = L.bake ?? 3; U.uGlow.value = L.glow ?? 1; U.uWin.value = L.win ?? 1;
    const rim = new THREE.Color(L.rim?.[0] || '#8090b0'); U.uRim.value.set(rim.r, rim.g, rim.b, L.rim?.[1] ?? 0.4);
    const fill = new THREE.Color(L.fill?.[0] || '#ffffff').multiplyScalar(L.fill?.[1] ?? 0.15); U.uFill.value.set(fill.r, fill.g, fill.b);
    this.reflY = L.refl ?? null; this.reflK = L.reflK ?? 1;
    const amb = new THREE.Color(L.amb || '#a0a0b0').multiplyScalar(L.ambI ?? 0.6); LITE.amb.value.set(amb.r, amb.g, amb.b);
    LITE.sun.value.set(this.sun.color.r * si, this.sun.color.g * si, this.sun.color.b * si); LITE.sunD.value.copy(this.sunDir);
    this.look = L;
  }
  // Hand the nearest baked lamps to the real light pool for highlights.
  focus(p) {
    const R = this.shadowR, texel = 2 * R / (this.q.shadow || 1024);
    const c = new THREE.Vector3(Math.round(p.x / texel) * texel, Math.round(p.y / texel) * texel, Math.round(p.z / texel) * texel);
    this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(this.sunDir, R * 3);
    const near = this.near = this.lamps.filter(l => !l.noReal).map(l => [Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) - l.i * 0.3, l]).sort((a, b) => a[0] - b[0]).slice(0, 8).map(a => a[1]);
    if (!this.lights.length) return;
    const list = [...this.extra, ...near];
    this.lights.forEach((L, i) => {
      const l = list[i]; if (!l) { L.intensity = 0; return; }
      L.position.set(l.x, l.y - (l.down || 0), l.z); L.color.setRGB(l.c[0], l.c[1], l.c[2]); L.intensity = (l.real ?? l.i * (this.look?.realK ?? (l.down ? 0.6 : 1.1))) * (this.extra.includes(l) ? 1 : this.lampDim ?? 1); L.distance = l.r * 1.5;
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
    U.uRefl.value = null;
    const au = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false;
    this.r.setRenderTarget(this.reflT); this.r.clear(); this.r.render(this.scene, rc);
    this.r.shadowMap.autoUpdate = au;
    for (const o of hidden) o.visible = true;
    U.uRefl.value = this.reflT.texture; U.uReflK.value.set(this.reflK, y, 0, 0);
  }
  render(dt) {
    this.time += dt; U.uTime.value = this.time; this.r.info.reset();
    this.reflect();
    this.r.setRenderTarget(this.post.main); this.r.clear();
    // The world keeps most of the depth buffer; first-person hands take the nearest slice, so both stay readable afterwards.
    squeeze(this.cam, D0, 1); this.r.render(this.scene, this.cam); this.cam.updateProjectionMatrix();
    if (this.over && this.overOn) {
      const ac = this.r.autoClear, au = this.r.shadowMap.autoUpdate; this.r.autoClear = false; this.r.shadowMap.autoUpdate = false;
      squeeze(this.overCam, 0, D0 - 0.002); this.r.render(this.over, this.overCam); this.overCam.updateProjectionMatrix(); this.r.autoClear = ac; this.r.shadowMap.autoUpdate = au;
    }
    this.post.render(this.cam, this.grade, this.fx, this.time, this.lightAir());
  }
  // What the post chain needs to know about the light in the air.
  lightAir() {
    const A = this.air, L = this.look || {}, cam = this.cam, inv = cam.matrixWorldInverse, v = this._v, si = this.sun.intensity;
    A.dens = L.air ?? 0.012;
    v.copy(this.sunDir).transformDirection(inv); A.sunV.set(v.x, v.y, v.z, si > 0 && this.sun.castShadow ? 0.4 : 0);
    if (!(si > 0) && this.near[0]) { // indoors the nearest lamp casts the contact shadows
      const l = this.near[0]; A.sunV.set(0, 0, 0, 0); this._c.set(l.x, l.y, l.z).applyMatrix4(inv); A.lampV.set(this._c.x, this._c.y, this._c.z, 0.28 * (this.lampDim ?? 1));
    } else A.lampV.w = 0;
    const k = si > 0 ? si * (L.airSun ?? 1) : 0; A.sunC.set(this.sun.color.r * k, this.sun.color.g * k, this.sun.color.b * k);
    A.shadow = this.sun.castShadow && this.sun.shadow.map ? this.sun.shadow.map.texture : null; A.shM = this.sun.shadow.matrix;
    const facing = -v.z; v.copy(cam.position).addScaledVector(this.sunDir, 500).project(cam); A.sunS.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, Math.max(0, Math.min(1, (facing - 0.3) * 2)), 0);
    A.lamps.length = 0; const lk = (L.airLamp ?? 1) * (this.lampDim ?? 1);
    for (const l of this.extra) { v.set(l.x, l.y, l.z).applyMatrix4(inv); A.lamps.push({ x: v.x, y: v.y, z: v.z, r: 3, c: l.c, k: l.real * 0.01 }); }
    for (const l of this.near) { if (A.lamps.length >= 4) break; if (l.noAir) continue; v.set(l.x, l.y, l.z).applyMatrix4(inv); A.lamps.push({ x: v.x, y: v.y, z: v.z, r: Math.min(l.r, 8) * 0.5, c: l.c, k: Math.min(l.i, 8) * 0.012 * lk }); }
    return A;
  }
  dispose() { this.post.dispose(); this.reflT?.dispose(); this.pmrem.dispose(); clearMats(); this.r.dispose(); this.r.forceContextLoss(); }
}
