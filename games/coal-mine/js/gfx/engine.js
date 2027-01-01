// Renderer, shared textures and materials.
import * as THREE from 'three';
import { shellVert, shellFrag, propVert, propFrag, output } from './shaders.js';
import { Rig, QUALITY } from './light.js';
import { Post } from './post.js';
import { rng } from '../coal.js';

const LAYERS = ['rock', 'coal', 'floor', 'wood', 'iron', 'cloth', 'brick', 'mud'];

function noiseTexture() {
  const N = 256, r = rng(99), data = new Uint8Array(N * N * 4);
  for (let ch = 0; ch < 4; ch++) {
    const acc = new Float32Array(N * N);
    let amp = 0.5;
    for (let f = ch === 3 ? 32 : 4; f <= 128; f *= 2) {
      const g = Float32Array.from({ length: f * f }, r);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = (x / N) * f, fy = (y / N) * f, i = fx | 0, j = fy | 0;
        let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const a = g[j * f + i], b = g[j * f + ((i + 1) % f)], c = g[((j + 1) % f) * f + i], d = g[((j + 1) % f) * f + ((i + 1) % f)];
        acc[y * N + x] += (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * amp;
      }
      amp *= ch === 2 ? 0.7 : 0.55;
    }
    let lo = 1e9, hi = -1e9;
    for (const v of acc) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < N * N; i++) data[i * 4 + ch] = ((acc[i] - lo) / (hi - lo)) * 255;
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const loadImage = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

export async function loadTextures(size, aniso, base = './assets/') {
  const imgs = await Promise.all(LAYERS.flatMap((n) => [loadImage(`${base}${n}_a.webp`), loadImage(`${base}${n}_n.webp`)]));
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const make = (k) => {
    const data = new Uint8Array(size * size * 4 * LAYERS.length);
    LAYERS.forEach((_, i) => {
      const im = imgs[i * 2 + k];
      if (im) cx.drawImage(im, 0, 0, size, size);
      else { cx.fillStyle = k ? 'rgb(128,128,200)' : 'rgb(90,84,78)'; cx.fillRect(0, 0, size, size); }
      data.set(cx.getImageData(0, 0, size, size).data, i * size * size * 4);
    });
    const t = new THREE.DataArrayTexture(data, size, size, LAYERS.length);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso;
    if (!k) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { alb: make(0), nrm: make(1) };
}

export function detect(canvas) {
  try {
    const gl = canvas.getContext('webgl2');
    if (!gl) return { ok: false };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    return { ok: true, software: /swiftshader|llvmpipe|software|basic render/i.test(name) };
  } catch { return { ok: false }; }
}

export class Engine {
  constructor(canvas, quality, textures) {
    this.canvas = canvas;
    this.q = QUALITY[quality]; this.quality = quality;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }));
    r.autoClear = true;
    r.setClearColor(0x000000, 1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.08, 90);
    this.noise = noiseTexture();
    this.tex = textures;
    this.rig = new Rig(this.q.maxL);
    this.shared = {
      uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uFog: { value: new THREE.Vector4(0.006, 0.0065, 0.0075, 0.04) },
      uAmb: { value: new THREE.Vector3(0.022, 0.027, 0.036) }, uNoise: { value: this.noise },
      uAlb: { value: textures.alb }, uNrm: { value: textures.nrm }, uBounce: { value: new THREE.Vector4(0.012, 0.013, 0.016, 0.025) },
    };
    this.defines = { MAXL: this.q.maxL };
    if (this.q.cheap) this.defines.CHEAP = 1;
    if (!this.q.post) this.defines.DIRECT = 1;
    this.post = this.q.post ? new Post(r, this.q, this.noise) : null;
    this.time = 0;
    this.scale = 1;
    this.statics = [];
    this.dynamics = new Set();
  }
  shellMaterial() {
    return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: shellVert, fragmentShader: output(shellFrag), defines: this.defines, uniforms: { ...this.shared, ...this.rig.uniforms() } });
  }
  propMaterial(o = {}) {
    const defines = { ...this.defines };
    if (o.map) defines.MAPPED = 1;
    if (o.crack) defines.CRACK = 1;
    const m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: propVert, fragmentShader: output(propFrag), defines,
      uniforms: {
        ...this.shared, ...(o.lights || this.rig.uniforms()),
        uTint: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: new THREE.Color(0, 0, 0) }, uDynBake: { value: new THREE.Color(0, 0, 0) },
        uAlpha: { value: o.alpha ?? 1 }, uFlash: { value: new THREE.Vector4() }, uMap: { value: o.map || null }, uCrack: { value: new THREE.Vector4() },
      },
      side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, depthWrite: !o.transparent,
    });
    if (o.transparent) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    return m;
  }
  bakeFn(k = 1) {
    const tmp = [0, 0, 0];
    return (pos, nor) => {
      const out = new Float32Array(pos.length);
      for (let i = 0; i < pos.length; i += 3) {
        this.rig.bounce(pos[i] + nor[i] * 0.5, pos[i + 2] + nor[i + 2] * 0.5, tmp);
        out[i] = tmp[0] * k; out[i + 1] = tmp[1] * k; out[i + 2] = tmp[2] * k;
      }
      return out;
    };
  }
  // Static mesh with its own light list.
  addStatic(geo, material, o = {}) {
    const mesh = new THREE.Mesh(geo, material);
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const s = { mesh, u: material.uniforms, c: geo.boundingSphere.center.clone(), r: geo.boundingSphere.radius, fixed: this.rig.touching(geo.boundingBox), ...o };
    this.statics.push(s);
    this.scene.add(mesh);
    return mesh;
  }
  // A group of meshes lit as one moving thing.
  addDynamic(obj, o = {}) {
    const d = { obj, u: this.rig.uniforms(), r: o.r || 1, mats: [], bake: new THREE.Color(), ...o };
    d.mat = (mo = {}) => { const m = this.propMaterial({ ...mo, lights: d.u }); m.uniforms.uDynBake.value = d.bake; d.mats.push(m); return m; };
    this.dynamics.add(d);
    if (!obj.parent) this.scene.add(obj);
    return d;
  }
  removeDynamic(d) {
    this.dynamics.delete(d);
    d.obj.removeFromParent();
    for (const m of d.mats) m.dispose();
  }
  resize(w, h, fixed) {
    const dpr = fixed ? 1 : Math.min(window.devicePixelRatio || 1, this.q.dpr) * this.scale;
    let W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
    const cap = this.q.maxL >= 6 ? 2560 * 1440 : this.q.maxL >= 5 ? 1920 * 1080 : this.q.post ? 1280 * 720 : 480 * 300;
    if (!fixed && W * H > cap) { const k = Math.sqrt(cap / (W * H)); W = Math.round(W * k); H = Math.round(H * k); }
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);
    this.post?.size(W, H);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.W = W; this.H = H;
  }
  render(dt) {
    this.time += dt;
    const cam = this.camera, cp = cam.position;
    cam.updateMatrixWorld();
    this.shared.uTime.value = this.time;
    this.shared.uCam.value.copy(cp);
    const t = this.time;
    for (const l of this.rig.fixed) {
      if (l.flicker) {
        const f = Math.sin(t * 11 + l.seed) * 0.5 + Math.sin(t * 23.7 + l.seed * 3) * 0.3 + Math.sin(t * 5.3 + l.seed) * 0.4;
        l.k = 1 + f * l.flicker * (this.flickerK ?? 1);
      }
    }
    // nearest moving lights first; index 0 is reserved for the player's own
    const mv = this.rig.moving;
    if (mv.length > 2) {
      const head = mv[0], rest = mv.slice(1).sort((a, b) => Math.hypot(a.x - cp.x, a.z - cp.z) - Math.hypot(b.x - cp.x, b.z - cp.z));
      this.rig.moving = [head, ...rest];
    }
    const dyn = 1 + this.q.lightsDyn;
    const far = this.far || 60;
    for (const s of this.statics) {
      const d = s.c.distanceTo(cp) - s.r;
      s.mesh.visible = d < (s.far || far) && !s.hidden;
      if (s.mesh.visible) this.rig.assign(s.u, s.c.x, s.c.y, s.c.z, s.r, s.fixed, dyn);
    }
    const tmp = [0, 0, 0], v = new THREE.Vector3();
    for (const d of this.dynamics) {
      if (!d.obj.visible) continue;
      d.obj.getWorldPosition(v);
      this.rig.assign(d.u, v.x, v.y + 1, v.z, d.r, null, dyn);
      const own = d.own;
      if (own) for (let i = 0; i < d.u.uLN.value; i++) {
        // a lamp never glares on the one who carries it
        const l = d.u.uLP.value[i];
        if (l.x === own.x && l.y === own.y && l.z === own.z) { const k = 0.1 * own.on * own.k; d.u.uLC.value[i].set(own.base[0] * k, own.base[1] * k, own.base[2] * k, -2); }
      }
      this.rig.bounce(v.x, v.z, tmp);
      const k = d.bakeK ?? 1.6;
      d.bake.setRGB(tmp[0] * k + (d.fill || 0), tmp[1] * k + (d.fill || 0), tmp[2] * k + (d.fill || 0) * 1.1);
    }
    if (this.post) {
      const ls = [];
      for (const l of this.rig.moving) if (l.on > 0.01 && ls.length < 2 && Math.hypot(l.x - cp.x, l.z - cp.z) < 20) ls.push(l);
      const cand = this.rig.fixed.filter((l) => l.on > 0.01 && !l.noVol).map((l) => [Math.hypot(l.x - cp.x, l.y - cp.y, l.z - cp.z) - (l.volK ?? 1) * 2, l]).sort((a, b) => a[0] - b[0]);
      const room = 6 - ls.length;
      const edge = cand[room] ? cand[room][0] : 60;
      for (let i = 0; i < room && i < cand.length; i++) { cand[i][1].volW = Math.min(1, Math.max(0, (edge - cand[i][0]) / 4)); ls.push(cand[i][1]); }
      this.post.render(this.scene, cam, ls, t);
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, cam);
    }
  }
}
