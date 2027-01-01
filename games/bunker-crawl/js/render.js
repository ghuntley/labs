// Forward WebGL 2 renderer: baked level light, dynamic point lights, one
// shadow-casting key, planar floor reflections, GPU skinning, HDR post.
import { m4, program, target, shadowTarget } from './gl.js';
import * as S from './shaders.js';
import { upload } from './mesh.js';
import { rng } from './util.js';

export const QUALITY = {
  low: { ratio: 0.75, maxPx: 0.55e6, lights: 4, shadow: 0, refl: 0, ao: false, bloom: 3, fxaa: false, lown: true, parts: 0.45, tex: 256 },
  medium: { ratio: 1, maxPx: 1.1e6, lights: 6, shadow: 1024, refl: 0, ao: false, bloom: 4, fxaa: true, parts: 0.75, tex: 512 },
  high: { ratio: 1.5, maxPx: 2.2e6, lights: 8, shadow: 2048, refl: 0.5, ao: true, bloom: 5, fxaa: true, soft: true, parts: 1, tex: 512 },
  ultra: { ratio: 2, maxPx: 4.2e6, lights: 12, shadow: 2048, refl: 0.75, ao: true, bloom: 6, fxaa: true, soft: true, parts: 1.3, tex: 512 },
};
const MAX_FX = 6000, MAX_BONES = 680; // three texels per bone

export async function loadImages() {
  const load = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('load ' + src)); i.src = src; });
  const [alb, srf] = await Promise.all([load('assets/albedo.webp'), load('assets/surface.webp')]);
  return { alb, srf };
}

function noiseTexture(gl) {
  const N = 256, R = rng(99), out = new Uint8Array(N * N * 4);
  for (let ch = 0; ch < 4; ch++) {
    const acc = new Float32Array(N * N); let amp = 1, tot = 0;
    for (let f = [4, 8, 4, 32][ch], o = 0; o < 5 && f <= 128; o++, f *= 2, amp *= 0.5) {
      const g = Float32Array.from({ length: f * f }, () => R()); tot += amp;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x / N * f, v = y / N * f, i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        const i1 = (i + 1) % f, j1 = (j + 1) % f;
        acc[y * N + x] += amp * ((g[j * f + i] * (1 - a) + g[j * f + i1] * a) * (1 - b) + (g[j1 * f + i] * (1 - a) + g[j1 * f + i1] * a) * b);
      }
    }
    let lo = 1e9, hi = -1e9; for (const v of acc) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < N * N; i++) out[i * 4 + ch] = ((acc[i] - lo) / (hi - lo)) * 255;
  }
  return tex2D(gl, N, N, out, { repeat: true, mip: true });
}
export function tex2D(gl, w, h, data, o = {}) {
  const t = o.tex || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  const one = o.one;
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, one ? gl.R8 : gl.RGBA8, w, h, 0, one ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, data);
  const wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (o.mip) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}

export class Renderer {
  constructor(canvas, level, images, opts = {}) {
    this.canvas = canvas; this.level = level; this.q = { ...QUALITY[level], ...(opts.q || {}) }; this.opts = opts;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: !!opts.preserve, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl');
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const q = this.q;
    const defs = `#define MAXL ${q.lights}\n` + (q.shadow ? `#define SHADOW\n#define SHADOWN ${q.shadow}\n` : '') + (q.soft ? '#define SOFT\n#define RIPPLE\n' : '') + (q.lown ? '#define LOWN\n' : '');
    const lit = defs + (q.refl ? '#define REFLON\n' : '');
    const nodefs = `#define MAXL 2\n#define LOWN\n#define REFL\n`;
    this.pStatic = program(gl, S.VS, S.FS, lit);
    this.pSkin = program(gl, S.VS, S.FS, lit + '#define SKIN\n');
    if (q.refl) { this.pStaticR = program(gl, S.VS, S.FS, nodefs); this.pSkinR = program(gl, S.VS, S.FS, nodefs + '#define SKIN\n'); }
    this.pDepth = program(gl, S.VS, S.DEPTH_FS); this.pDepthS = program(gl, S.VS, S.DEPTH_FS, '#define SKIN\n');
    this.pFx = program(gl, S.FX_VS, S.FX_FS);
    this.pDown = program(gl, S.POST_VS, S.DOWN_FS); this.pUp = program(gl, S.POST_VS, S.UP_FS);
    this.pFinal = program(gl, S.POST_VS, S.FINAL_FS, q.fxaa ? '#define FXAA\n' : '');
    if (q.ao) this.pAO = program(gl, S.POST_VS, S.AO_FS);
    for (const p of [this.pStatic, this.pSkin, this.pStaticR, this.pSkinR, this.pDepthS]) {
      if (!p) continue; gl.useProgram(p.p);
      ['uAlb', 'uSrf', 'uLight', 'uLDir', 'uMask', 'uNoise', 'uFog', 'uRefl', 'uShadow', 'uBones'].forEach((n, i) => p.u[n] && gl.uniform1i(p.u[n], i));
    }
    this.albT = this.array(images.alb); this.srfT = this.array(images.srf);
    this.noiseT = noiseTexture(gl);
    this.white = tex2D(gl, 1, 1, new Uint8Array([255, 255, 255, 255])); this.black = tex2D(gl, 1, 1, new Uint8Array([0, 0, 0, 255]));
    // bones: one row texture
    this.maxBones = Math.min(MAX_BONES * 2, Math.floor(gl.getParameter(gl.MAX_TEXTURE_SIZE) / 3));
    this.boneData = new Float32Array(this.maxBones * 12); this.boneN = 0;
    this.boneT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.boneT);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, this.maxBones * 3, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    // fx
    this.fx = [this.fxBatch(), this.fxBatch()]; // 0 ground (under), 1 air
    this.empty = gl.createVertexArray();
    if (q.shadow) this.shadow = shadowTarget(gl, q.shadow);
    else this.shadowDummy = shadowTarget(gl, 1);
    this.view = m4.id(); this.proj = m4.id(); this.vp = m4.id(); this.ivp = m4.id(); this.svp = m4.id(); this.I = m4.id();
    this.cam = { eye: [0, 10, 10], at: [0, 0, 0], fov: 0.6, near: 1, far: 120 };
    this.env = { sky: [0.1, 0.1, 0.12], ground: [0.04, 0.04, 0.04], keyDir: [0.4, 0.85, 0.3], key: [0.5, 0.5, 0.5], fog: [0, 0, 0], fogP: [30, 0.02, 0.6, 0.1], envA: [0.1, 0.1, 0.1], envB: [0.2, 0.2, 0.2], rim: 1, floor: [10, 1, 0, 0.5], exposure: 1, bloom: 0.5, lift: [0, 0, 0], gain: [1, 1, 1], sat: 1, vig: 0.5, lightK: 1 };
    this.post = { fade: 1, hurt: 0, desat: 0, ca: 0, grain: 0.025, pulse: 0, pulseC: [1, 0.5, 0.2], tilt: 0 };
    this.lights = []; this.lp = new Float32Array(q.lights * 4); this.lc = new Float32Array(q.lights * 4);
    this.draws = []; this.chunks = []; this.cut = [0, 0, 0, 0]; this.scale = 1; this.time = 0; this.maps = null;
    this.resize();
  }
  array(img) {
    const gl = this.gl, n = this.q.tex, c = document.createElement('canvas'); c.width = n; c.height = n * 16;
    const x = c.getContext('2d', { willReadFrequently: true }), s = img.width / 4;
    for (let i = 0; i < 16; i++) x.drawImage(img, (i % 4) * s, (i >> 2) * s, s, s, 0, i * n, n, n);
    const data = x.getImageData(0, 0, n, n * 16).data;
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, n, n, 16, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an && this.level !== 'low') gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(this.q.soft ? 8 : 4, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return t;
  }
  fxBatch() {
    const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, MAX_FX * 64, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    return { vao, vb, d: new Float32Array(MAX_FX * 16), n: 0 };
  }
  // Queue one effect quad. Colours are straight; `cover` 0 adds light, 1 occludes.
  quad(layer, x, y, z, s, r, g, b, alpha, ax, ay, az, rot, shape, mode, seed = 0, k = 0, cover = 0) {
    const B = this.fx[layer]; if (B.n >= MAX_FX) return;
    const d = B.d, o = B.n++ * 16;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = s; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = alpha;
    d[o + 8] = ax; d[o + 9] = ay; d[o + 10] = az; d[o + 11] = rot; d[o + 12] = shape; d[o + 13] = mode + cover * 0.45; d[o + 14] = seed; d[o + 15] = k;
  }
  mesh(m) { return upload(this.gl, m); }

  setLevel(chunks, maps) {
    for (const c of this.chunks) c.free();
    if (this.maps) for (const k of ['light', 'dir', 'mask', 'fog']) this.gl.deleteTexture(this.maps[k]);
    this.chunks = chunks.map(c => Object.assign(this.mesh(c.mesh), { box: c.box, floor: c.floor, far: c.far }));
    const gl = this.gl;
    this.maps = maps && {
      light: tex2D(gl, maps.n, maps.n, maps.light), dir: tex2D(gl, maps.n, maps.n, maps.dir), mask: tex2D(gl, maps.n, maps.n, maps.mask),
      fog: tex2D(gl, maps.fn, maps.fn, maps.fog, { one: true }), xf: [maps.x0, maps.z0, 1 / maps.size, maps.fn > 1 ? 1 : 0], fn: maps.fn,
    };
  }
  updateFog(data) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.maps.fog); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.maps.fn, this.maps.fn, gl.RED, gl.UNSIGNED_BYTE, data); }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    let r = this.opts.ratio || Math.min(devicePixelRatio || 1, this.q.ratio);
    if (!this.opts.ratio) r = Math.min(r, Math.sqrt(this.q.maxPx / (w * h)));
    r *= this.scale;
    const W = Math.max(2, Math.round(w * r)), H = Math.max(2, Math.round(h * r));
    this.cw = w; this.ch = h;
    if (W === this.W && H === this.H) return;
    this.W = W; this.H = H; this.canvas.width = W; this.canvas.height = H;
    const gl = this.gl, hdr = this.hdr;
    this.freeTargets();
    this.rt = target(gl, W, H, { hdr, depth: true });
    this.mips = []; for (let i = 0; i < this.q.bloom; i++) this.mips.push(target(gl, Math.max(1, W >> (i + 1)), Math.max(1, H >> (i + 1)), { hdr }));
    if (this.q.refl) this.refl = target(gl, Math.round(W * this.q.refl), Math.round(H * this.q.refl), { hdr, depth: true });
    if (this.q.ao) this.aoT = target(gl, W >> 1, H >> 1, { hdr: false });
  }
  freeTargets() { for (const t of [this.rt, this.refl, this.aoT, ...(this.mips || [])]) t?.free(); }

  begin(time) { this.time = time; this.draws.length = 0; this.lights.length = 0; this.boneN = 0; this.fx[0].n = this.fx[1].n = 0; }
  light(x, y, z, r, cr, cg, cb, pri = 0, shadowed = 0) { this.lights.push({ x, y, z, r, cr, cg, cb, pri, shadowed }); }
  // Reserve n bones; returns float offset into boneData (12 floats per bone, 3x4 row-major).
  bones(n) { if (this.boneN + n > this.maxBones) return -1; const b = this.boneN; this.boneN += n; return b; }
  drawSkinned(mesh, base, o = {}) { if (base >= 0) this.draws.push({ mesh, base, ...o }); }
  drawStatic(mesh, model, o = {}) { this.draws.push({ mesh, model, ...o }); }

  setCamera() {
    const c = this.cam;
    m4.look(c.eye, c.at, c.up || [0, 1, 0], this.view);
    m4.persp(c.fov, this.W / this.H, c.near, c.far, this.proj);
    if (c.shift) { this.proj[8] = c.shift[0]; this.proj[9] = c.shift[1]; }
    m4.mul(this.proj, this.view, this.vp); m4.inv(this.vp, this.ivp);
  }
  project(x, y, z, out = [0, 0, 0]) {
    const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    out[0] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * this.cw; out[1] = (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * this.ch; out[2] = w; return out;
  }
  // Screen point to the ground plane y=h.
  pick(sx, sy, h = 0) {
    const nx = sx / this.cw * 2 - 1, ny = 1 - sy / this.ch * 2, m = this.ivp;
    const un = z => { const w = m[3] * nx + m[7] * ny + m[11] * z + m[15]; return [(m[0] * nx + m[4] * ny + m[8] * z + m[12]) / w, (m[1] * nx + m[5] * ny + m[9] * z + m[13]) / w, (m[2] * nx + m[6] * ny + m[10] * z + m[14]) / w]; };
    const a = un(-1), b = un(1), t = (h - a[1]) / (b[1] - a[1]);
    return { x: a[0] + (b[0] - a[0]) * t, z: a[2] + (b[2] - a[2]) * t };
  }
  visible(box, vp = this.vp) {
    // reject if all 8 corners fall outside one clip plane
    let out = [0, 0, 0, 0, 0];
    for (let i = 0; i < 8; i++) {
      const x = box[i & 1 ? 3 : 0], y = box[i & 2 ? 4 : 1], z = box[i & 4 ? 5 : 2];
      const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12], cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13], w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
      if (cx < -w) out[0]++; if (cx > w) out[1]++; if (cy < -w) out[2]++; if (cy > w) out[3]++; if (w < 0) out[4]++;
    }
    return !out.some(n => n === 8);
  }

  bindCommon(p, vp, eye, W, H) {
    const gl = this.gl, u = p.u, e = this.env;
    gl.useProgram(p.p);
    gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3fv(u.uCam, eye);
    if (u.uModel) gl.uniformMatrix4fv(u.uModel, false, this.I);
    gl.uniform1f(u.uTime, this.time);
    gl.uniformMatrix4fv(u.uShadowVP, false, this.svp);
    gl.uniform4fv(u.uMapXf, this.maps ? this.maps.xf : [0, 0, 1, 0]);
    gl.uniform3fv(u.uAmbSky, e.sky); gl.uniform3fv(u.uAmbGround, e.ground); gl.uniform3fv(u.uKeyDir, e.keyDir); gl.uniform3fv(u.uKeyCol, e.key);
    gl.uniform3fv(u.uFogCol, e.fog); gl.uniform4fv(u.uFogP, e.fogP);
    gl.uniform4fv(u.uLP, this.lpv); gl.uniform4fv(u.uLC, this.lcv); gl.uniform1i(u.uNL, this.nl);
    gl.uniform4f(u.uTint, 1, 1, 1, 1); gl.uniform4f(u.uFlash, 0, 0, 0, 0); gl.uniform4fv(u.uCut, this.cut);
    gl.uniform2f(u.uRes, W, H); gl.uniform4f(u.uEnv, 0, 0, 0, e.rim); gl.uniform3fv(u.uEnvA, e.envA); gl.uniform3fv(u.uEnvB, e.envB);
    gl.uniform4fv(u.uFloor, e.floor); gl.uniform1f(u.uLightK, e.lightK);
  }
  drawMesh(m) { const gl = this.gl; gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, m.type, 0); }
  drawList(ps, pk, vp, refl, depthOnly) {
    const gl = this.gl;
    const each = (p, skinned) => {
      let bound = false;
      for (const d of this.draws) {
        if ((d.base !== undefined) !== skinned || (depthOnly && d.noShadow) || (refl && d.noRefl)) continue;
        if (!bound) { bound = true; if (depthOnly) { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, vp); } else this.bindCommon(p, vp, this.curEye, this.curW, this.curH); }
        if (skinned) gl.uniform1i(p.u.uBoneBase, d.base); else gl.uniformMatrix4fv(p.u.uModel, false, d.model);
        if (!depthOnly) { const t = d.tint, f = d.flash; gl.uniform4f(p.u.uTint, t ? t[0] : 1, t ? t[1] : 1, t ? t[2] : 1, t ? t[3] ?? 1 : 1); gl.uniform4f(p.u.uFlash, f ? f[0] : 0, f ? f[1] : 0, f ? f[2] : 0, f ? f[3] : 0); }
        this.drawMesh(d.mesh);
      }
    };
    each(ps, false); each(pk, true);
  }
  drawFx(B, vp, view, eye) {
    if (!B.n) return;
    const gl = this.gl, u = this.pFx.u;
    gl.useProgram(this.pFx.p);
    gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3f(u.uRight, view[0], view[4], view[8]); gl.uniform3f(u.uUp, view[1], view[5], view[9]); gl.uniform3fv(u.uCam, eye);
    gl.uniform1f(u.uTime, this.time); gl.uniform1i(u.uNoise, 5); gl.uniform1i(u.uMask, 4); gl.uniform4fv(u.uMapXf, this.maps ? this.maps.xf : [0, 0, 1, 0]);
    gl.bindVertexArray(B.vao); gl.bindBuffer(gl.ARRAY_BUFFER, B.vb);
    if (!B.sent) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, B.d, 0, B.n * 16); B.sent = true; }
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, B.n);
  }
  tex(i, t, type) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(type || gl.TEXTURE_2D, t); }

  render() {
    const gl = this.gl, e = this.env, c = this.cam;
    this.setCamera();
    // pick the most relevant lights
    const L = this.lights;
    for (const l of L) l.s = l.pri * 100 - Math.hypot(l.x - c.at[0], l.z - c.at[2]) + l.r * 0.5;
    L.sort((a, b) => b.s - a.s);
    this.nl = Math.min(L.length, this.q.lights);
    for (let i = 0; i < this.nl; i++) { const l = L[i]; this.lp.set([l.x, l.y, l.z, l.r], i * 4); this.lc.set([l.cr, l.cg, l.cb, l.shadowed], i * 4); }
    this.lpv = this.lp; this.lcv = this.lc;
    if (this.boneN) { this.tex(9, this.boneT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.boneN * 3, 1, gl.RGBA, gl.FLOAT, this.boneData, 0); }
    this.fx[0].sent = this.fx[1].sent = false;

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    this.tex(9, this.boneT);
    // shadow pass
    if (this.shadow) {
      const R = c.shadowR || 16, d = e.keyDir, n = this.q.shadow;
      // snap to texels to stop shimmering
      const lv = m4.look([d[0] * 40, d[1] * 40, d[2] * 40], [0, 0, 0], Math.abs(d[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
      const cx = lv[0] * c.at[0] + lv[4] * c.at[1] + lv[8] * c.at[2] + lv[12], cy = lv[1] * c.at[0] + lv[5] * c.at[1] + lv[9] * c.at[2] + lv[13], cz = lv[2] * c.at[0] + lv[6] * c.at[1] + lv[10] * c.at[2] + lv[14];
      const tx = (2 * R) / n, sx = Math.round(cx / tx) * tx, sy = Math.round(cy / tx) * tx;
      m4.mul(m4.ortho(sx - R, sx + R, sy - R, sy + R, -cz - 30, -cz + 30), lv, this.svp);
      this.tex(8, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.fb); gl.viewport(0, 0, n, n); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.CULL_FACE);
      if (e.staticShadow !== false) {
        gl.useProgram(this.pDepth.p); gl.uniformMatrix4fv(this.pDepth.u.uVP, false, this.svp); gl.uniformMatrix4fv(this.pDepth.u.uModel, false, this.I);
        for (const ch of this.chunks) if (!ch.floor && !ch.far && this.visible(ch.box, this.svp)) this.drawMesh(ch);
      }
      this.drawList(this.pDepth, this.pDepthS, this.svp, false, true);
      gl.enable(gl.CULL_FACE);
    }
    const M = this.maps;
    this.tex(0, this.albT, gl.TEXTURE_2D_ARRAY); this.tex(1, this.srfT, gl.TEXTURE_2D_ARRAY);
    this.tex(2, M ? M.light : this.black); this.tex(3, M ? M.dir : this.black); this.tex(4, M ? M.mask : this.white); this.tex(5, this.noiseT); this.tex(6, M ? M.fog : this.white);
    this.tex(7, this.black); this.tex(8, (this.shadow || this.shadowDummy).tex);

    const vis = this.chunks.filter(ch => this.visible(ch.box));
    if (this.refl && e.floor[1] > 0) {
      const mir = m4.id(); mir[5] = -1;
      const rv = m4.mul(this.view, mir), rvp = m4.mul(this.proj, rv);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.refl.fb); gl.viewport(0, 0, this.refl.w, this.refl.h);
      gl.clearColor(e.fog[0], e.fog[1], e.fog[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.frontFace(gl.CW);
      const nl = this.nl; this.nl = Math.min(2, nl); this.lpv = this.lp.subarray(0, 8); this.lcv = this.lc.subarray(0, 8);
      this.curEye = [c.eye[0], -c.eye[1], c.eye[2]]; this.curW = this.refl.w; this.curH = this.refl.h;
      this.bindCommon(this.pStaticR, rvp, this.curEye, this.curW, this.curH);
      for (const ch of this.chunks) if (!ch.floor && this.visible(ch.box, rvp)) this.drawMesh(ch);
      this.drawList(this.pStaticR, this.pSkinR, rvp, true);
      gl.frontFace(gl.CCW); gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      this.drawFx(this.fx[1], rvp, rv, this.curEye);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE);
      this.nl = nl; this.lpv = this.lp; this.lcv = this.lc;
      this.tex(7, this.refl.tex);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rt.fb); gl.viewport(0, 0, this.W, this.H);
    const bg = e.bg || [0, 0, 0];
    gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.curEye = c.eye; this.curW = this.W; this.curH = this.H;
    this.bindCommon(this.pStatic, this.vp, c.eye, this.W, this.H);
    for (const ch of vis) if (!ch.floor) this.drawMesh(ch);
    for (const ch of vis) if (ch.floor) this.drawMesh(ch);
    this.drawList(this.pStatic, this.pSkin, this.vp, false);
    gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    this.drawFx(this.fx[0], this.vp, this.view, c.eye); this.drawFx(this.fx[1], this.vp, this.view, c.eye);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

    // post
    gl.bindVertexArray(this.empty);
    const pass = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : this.W, t ? t.h : this.H); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    if (this.aoT) {
      const u = this.pAO.u; gl.useProgram(this.pAO.p); this.tex(0, this.rt.dep); gl.uniform1i(u.uDepth, 0);
      gl.uniformMatrix4fv(u.uInvP, false, m4.inv(this.proj)); gl.uniform2f(u.uPx, 1 / this.W, 1 / this.H); gl.uniform1f(u.uScale, this.proj[5] * 0.5);
      pass(this.aoT);
    }
    gl.useProgram(this.pDown.p); gl.uniform1i(this.pDown.u.uSrc, 0);
    let src = this.rt;
    this.mips.forEach((m, i) => { this.tex(0, src.tex); gl.uniform2f(this.pDown.u.uPx, 1 / src.w, 1 / src.h); gl.uniform1f(this.pDown.u.uFirst, i ? 0 : 1); pass(m); src = m; });
    gl.useProgram(this.pUp.p); gl.uniform1i(this.pUp.u.uSrc, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; this.tex(0, m.tex); gl.uniform2f(this.pUp.u.uPx, 1 / m.w, 1 / m.h); pass(this.mips[i - 1]); }
    gl.disable(gl.BLEND);
    const u = this.pFinal.u, P = this.post; gl.useProgram(this.pFinal.p);
    this.tex(0, this.rt.tex); this.tex(1, this.mips[0].tex); this.tex(2, this.aoT ? this.aoT.tex : this.white);
    gl.uniform1i(u.uSrc, 0); gl.uniform1i(u.uBloom, 1); gl.uniform1i(u.uAO, 2);
    gl.uniform2f(u.uPx, 1 / this.W, 1 / this.H);
    gl.uniform1f(u.uExposure, e.exposure); gl.uniform1f(u.uBloomK, e.bloom / this.mips.length * 2); gl.uniform1f(u.uAOK, this.aoT ? 0.85 : 0);
    gl.uniform1f(u.uTime, this.time); gl.uniform1f(u.uFade, P.fade); gl.uniform1f(u.uHurt, P.hurt); gl.uniform1f(u.uDesat, P.desat); gl.uniform1f(u.uCA, P.ca);
    gl.uniform1f(u.uGrain, P.grain); gl.uniform1f(u.uSharp, 0.25); gl.uniform1f(u.uAspect, this.W / this.H); gl.uniform1f(u.uPulse, P.pulse); gl.uniform3fv(u.uPulseC, P.pulseC);
    gl.uniform3fv(u.uLift, e.lift); gl.uniform3fv(u.uGain, e.gain); gl.uniform1f(u.uSat, e.sat); gl.uniform1f(u.uVig, e.vig); gl.uniform1f(u.uTilt, P.tilt);
    pass(null);
    this.tex(2, null); this.tex(1, null); this.tex(0, null);
  }
  dispose() { this.freeTargets(); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
