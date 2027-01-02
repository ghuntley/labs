// Owns the WebGL context, environment lighting, planar reflections and the post chain.
import * as THREE from './three.js';
import { QUALITY, renderScale } from './quality.js';
import { Post, GRADE } from './post.js';
import { U, LITE, makeNoise, clearMats } from './materials.js';
import { setPom, uPomK } from './pom.js';
import { SU, SURF_Q } from './surface.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
import { loadTex, texCfg, trimTex, canvasTex } from './assets.js';

export function gpuName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return null;
    const e = gl.getExtension('WEBGL_debug_renderer_info'), n = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext(); return String(n);
  } catch { return null; }
}

export class Renderer {
  constructor(canvas, tier) {
    this.canvas = canvas; this.tier = tier; this.q = QUALITY[tier]; this.backend = 'gl';
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = !!this.q.shadow; r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    LITE.on = !!this.q.lite; setPom(this.q.pom); SURF_Q.level = this.q.detail; texCfg.max = this.q.tex; texCfg.skin = this.q.skin || this.q.tex; texCfg.aniso = Math.min(this.q.aniso, r.capabilities.getMaxAnisotropy());
    makeNoise(); clearMats();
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
    this.lamps = []; this.extra = []; this.near = []; this.reach = 1;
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
    const out = !!L.out, age = L.age ?? (out ? 0.8 : 0.4);
    SU.uAge.value.set(age, out ? 1.6 : 0.7, age * 0.6, L.wet || 0); SU.uAgeC.value.set(L.ageC || (out ? '#2a241c' : '#3a3028'));
    // sunlight thrown back off the ground
    const gnd = new THREE.Color(L.ground || '#6a5a48');
    if (out && si > 0) SU.uBounce.value.set(this.sun.color.r * gnd.r, this.sun.color.g * gnd.g, this.sun.color.b * gnd.b).multiplyScalar(si * 0.9 * Math.max(0.3, this.sunDir.y));
    else SU.uBounce.value.set(gnd.r, gnd.g, gnd.b).multiplyScalar(0.25);
    this.look = L;
  }
  // Hands this frame's lights to the screen-space lighting pass.
  feed(dt) {
    const P = this.post; if (!P.ao) return;
    const a = P.ao.uniforms, L = this.look || {}, cam = this.cam, sun = this.sun.intensity;
    cam.updateMatrixWorld();
    const inv = cam.matrixWorldInverse;
    let n = 0;
    for (const l of this.near) {
      if (n >= P.nl) break; if (l.noVol) continue;
      _v.set(l.x, l.y, l.z).applyMatrix4(inv); if (_v.z > l.r) continue;
      a.lp.value[n].set(_v.x, _v.y, _v.z, Math.min(l.r, 14) * 0.7);
      const k = Math.min(l.i, 8) * 0.012; a.lc.value[n].set(l.c[0] * k, l.c[1] * k, l.c[2] * k); n++;
    }
    for (; n < P.nl; n++) a.lp.value[n].w = 0;
    a.volK.value = L.vol ?? (L.out ? (sun < 1 ? 1.1 : 0.4) : (L.envI ?? 0.3) >= 0.4 ? 0.3 : 0.6);
    a.giK.value = L.gi ?? 0.35;
    if (sun > 0.2) { a.keyL.value.copy(this.sunDir).transformDirection(inv); a.keyK.value = Math.min(0.45, 0.15 + sun * 0.12); }
    else if (this.near[0]) { const l = this.near[0]; _w.set(l.x, l.y, l.z).sub(this.at || _v.set(0, 0, 0)); _w.y = Math.max(_w.y, 1); a.keyL.value.copy(_w.normalize()).transformDirection(inv); a.keyK.value = 0.3; }
    else a.keyK.value = 0;
    const sm = this.sun.castShadow && this.sun.shadow.map;
    a.tS.value = sm ? sm.depthTexture : null; a.shM.value.copy(this.sun.shadow.matrix);
    a.sunK.value = sm && L.out ? (L.shafts ?? (sun > 1.4 ? 0.0014 : 0.0008)) : 0;
    a.sunC.value.set(this.sun.color.r, this.sun.color.g, this.sun.color.b).multiplyScalar(sun);
  }
  // Hand the nearest baked lamps to the real light pool for highlights.
  focus(p) {
    const R = this.shadowR, texel = 2 * R / (this.q.shadow || 1024);
    const c = new THREE.Vector3(Math.round(p.x / texel) * texel, Math.round(p.y / texel) * texel, Math.round(p.z / texel) * texel);
    this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(this.sunDir, R * 3);
    if (!this.lights.length) return;
    const near = this.lamps.filter(l => !l.noReal).map(l => [Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) - l.i * 0.3, l]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
    const list = this.near = [...this.extra, ...near.slice(0, 12)]; (this.at ||= new THREE.Vector3()).copy(p);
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
    U.uRefl.value = null;
    const au = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false;
    uPomK.value = 0; this.r.setRenderTarget(this.reflT); this.r.clear(); this.r.render(this.scene, rc); uPomK.value = this.reach;
    this.r.shadowMap.autoUpdate = au;
    for (const o of hidden) o.visible = true;
    U.uRefl.value = this.reflT.texture; U.uReflK.value.set(this.reflK, y, 0, 0);
  }
  render(dt) {
    this.time += dt; U.uTime.value = this.time; this.r.info.reset();
    uPomK.value = this.reach; this.reflect();
    this.r.setRenderTarget(this.post.main); this.r.clear(); this.r.render(this.scene, this.cam);
    this.feed(dt);
    this.post.render(this.cam, this.grade, this.fx, this.time);
  }
  // ------------------------------------------------------------ the rest of what the view asks for
  add(o) { this.scene.add(o); return o; }
  setLamps(list) { this.lamps = list; }
  // Lights that travel with the player and outrank the set's own.
  carry(list) { this.extra = list; }
  setClip(near, far) { this.cam.near = near; this.cam.far = far; this.cam.updateProjectionMatrix(); }
  // Multiplies the fog of the current look.
  thicken(k) { if (this.look?.fog) this.scene.fog.density = this.look.fog[1] * k; }
  setScale(dyn) { this.dyn = dyn; this.reach = dyn < 0.9 ? 0.6 : 1; }
  fixScale(s) { this.fixed = s; }
  setTime(t) { this.time = t; }
  cut() {}
  // Frees textures nothing on stage uses.
  trim() { const keep = new Set(); this.scene.traverse(o => { for (const m of [o.material].flat()) if (m) { keep.add(m.map); keep.add(m.normalMap); keep.add(m.userData.height); if (m.uniforms?.map) keep.add(m.uniforms.map.value); } }); trimTex(keep); }
  stats() { const i = this.r.info; return { calls: i.render.calls, tris: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs?.length }; }
  capture(type = 'image/jpeg', quality = 0.92) { this.render(0); return this.canvas.toDataURL(type, quality); }
  // Head-and-shoulders stills of an actor for a screen, one per mouth opening.
  async portrait(f, opens) {
    const sc = new THREE.Scene(); sc.background = new THREE.Color('#1a2430'); sc.environment = this.scene.environment;
    const key = new THREE.DirectionalLight('#ffffff', 2.5); key.position.set(1, 2, 2); sc.add(key, new THREE.AmbientLight('#ffffff', 0.8));
    f.update(0.016, { x: 0, y: 0, z: 0, yaw: 0.15 }); sc.add(f.root); const h = f.head(new THREE.Vector3(), true); f.light([1.2, 1.2, 1.2]);
    const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 10); cam.position.set(h.x, h.y + 0.05, h.z + 1.0); cam.lookAt(h.x, h.y + 0.02, h.z);
    const W = 384, H = 216, rt = new THREE.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4), prev = this.r.getRenderTarget();
    const lut = Uint8Array.from({ length: 256 }, (_, v) => Math.min(255, 255 * (v / 255) ** (1 / 2.2)));
    const frames = opens.map(o => {
      f.mouth(o);
      this.r.setRenderTarget(rt); this.r.clear(); this.r.render(sc, cam); this.r.readRenderTargetPixels(rt, 0, 0, W, H, px); this.r.setRenderTarget(prev);
      return canvasTex(W, H, x => { const im = x.createImageData(W, H); for (let j = 0; j < H; j++) for (let i = 0; i < W * 4; i++) im.data[j * W * 4 + i] = i % 4 === 3 ? 255 : lut[px[(H - 1 - j) * W * 4 + i]]; x.putImageData(im, 0, 0); x.fillStyle = 'rgba(0,0,0,0.18)'; for (let y = 0; y < H; y += 3) x.fillRect(0, y, W, 1); });
    });
    rt.dispose(); return frames;
  }
  dispose() { this.post.dispose(); this.reflT?.dispose(); this.pmrem.dispose(); clearMats(); this.r.dispose(); this.r.forceContextLoss(); }
}
