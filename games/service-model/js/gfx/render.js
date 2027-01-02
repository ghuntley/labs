// Adapted from games/inception/js/gfx/render.js.
// Physically based forward renderer: image-based light, soft shadows, planar
// reflections, occlusion, depth of field, bloom and a film grade.
import { program, target, shadowMap, M4 } from './gl.js';
import * as S from './shaders.js';
import { rng } from '../util.js';
import { NMAT, materialSet, isCutout, hasRelief } from './materials.js';
import { loadImage, pool, shrink, release } from './assets.js';
import { ENVS } from './manifest.js';
import { QUALITY } from './quality.js';

export { QUALITY };
const MAXFX = 6000;
function noiseTex(gl) {
  const N = 256, R = rng(7), out = new Uint8Array(N * N * 4);
  [[4, 5], [8, 4], [32, 3], [4, 3]].forEach(([f0, oct], ch) => {
    const acc = new Float32Array(N * N); let amp = 1;
    for (let o = 0, f = f0; o < oct && f <= N; o++, f *= 2, amp *= 0.5) {
      const g = Float32Array.from({ length: f * f }, R);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x / N * f, v = y / N * f, i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        const i1 = (i + 1) % f, j1 = (j + 1) % f;
        acc[y * N + x] += amp * ((g[j * f + i] * (1 - a) + g[j * f + i1] * a) * (1 - b) + (g[j1 * f + i] * (1 - a) + g[j1 * f + i1] * a) * b);
      }
    }
    let lo = 1e9, hi = -1e9; for (const v of acc) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < N * N; i++) out[i * 4 + ch] = (acc[i] - lo) / (hi - lo) * 255;
  });
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, out);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  return t;
}

export class Renderer {
  constructor(canvas, q = 'medium', o = {}) {
    this.canvas = canvas; this.qname = QUALITY[q] ? q : 'medium'; this.q = { ...QUALITY[this.qname], ...o.q }; this.dyn = 1;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: !!o.preserve, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    if (this.hdr) { const t = target(gl, 4, 4, { hdr: true }); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); this.hdr = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); t.free(); }
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const Q = this.q;
    const plain = `#define MAXL ${Q.lights}\n` + (Q.shadow ? `#define SHADOW ${Q.shadow}\n` : '') + (Q.soft ? '#define SOFT\n' : '') + (Q.detail < 2 ? '#define LOWQ\n' : '');
    const lit = defs => { this.defs = defs; this.progs = {}; this.pLit = this.prog(''); this.pSkin = this.prog('SKIN'); this.pBot = this.prog('BOT'); if (Q.relief) this.prog('DECAL'); };
    if (Q.relief) try { lit(plain + `#define SURF\n#define POMN ${Q.relief}\n#define POMS ${Q.reliefSh || 0}\n`); }
    catch (e) { console.warn('relief unavailable', e); Q.relief = 0; } // a driver that cannot take it gets plain surfaces
    if (!Q.relief) lit(plain);
    this.pDepthBot = program(gl, S.DEPTH_VS, S.DEPTH_FS, '#define BOT\n');
    this.pDepth = program(gl, S.DEPTH_VS, S.DEPTH_FS);
    this.pDepthCut = program(gl, S.DEPTH_VS, S.DEPTH_FS, '#define CUT\n');
    this.pDepthSkin = program(gl, S.DEPTH_VS, S.DEPTH_FS, '#define SKIN\n');
    this.pSky = this.bindUnits(program(gl, S.SKY_VS, S.SKY_FS));
    this.pFx = this.bindUnits(program(gl, S.FX_VS, S.FX_FS));
    this.pDown = program(gl, S.SKY_VS, S.DOWN_FS); this.pUp = program(gl, S.SKY_VS, S.UP_FS);
    if (Q.streak) this.pStreak = program(gl, S.SKY_VS, S.STREAK_FS);
    const vol = Q.ao && Q.vol !== undefined;
    if (Q.ao && Q.gi) { const t = target(gl, 4, 4, { hdr: this.hdr, second: this.hdr ? gl.RGBA16F : gl.RGBA8 }); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) Q.gi = 0; gl.bindFramebuffer(gl.FRAMEBUFFER, null); t.free(); }
    if (Q.ao) this.pAO = this.bindUnits(program(gl, S.SKY_VS, S.AO_FS, `#define AON ${Q.ao}\n` + (Q.contact ? `#define CSN ${Q.contact}\n` : '') + (Q.gi ? `#define GIN ${Q.gi}\n` : '')));
    if (vol) this.pVol = this.bindUnits(program(gl, S.SKY_VS, S.VOL_FS, `#define MAXL ${Q.lights}\n#define VOLN ${Q.vol}\n` + (Q.shadow && Q.vol ? '#define SHADOW 1\n' : '')));
    if (Q.ao || Q.dof) this.pComp = this.bindUnits(program(gl, S.SKY_VS, S.COMP_FS, (Q.ao ? '#define AO\n' : '') + (Q.ao && Q.gi ? '#define GI\n' : '') + (vol ? '#define VOL\n' : '') + (Q.dof ? `#define DOF\n#define DOFN ${Q.dof}\n` : '')));
    this.beams = []; this.shA = new Float32Array(16); this.shB = new Float32Array(16); this.shC = new Float32Array(16);
    this.pFinal = this.bindUnits(program(gl, S.SKY_VS, S.FINAL_FS, Q.fxaa ? '#define FXAA\n' : ''));
    this.noise = noiseTex(gl);
    this.black = this.solid([0, 0, 0, 255]); this.grey = this.solid([128, 128, 128, 255]); this.flatN = this.solid([128, 128, 180, 255]); this.white = this.solid([255, 255, 255, 255]);
    this.noArr = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.noArr); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([137, 137, 137, 255]));
    this.noCube = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.noCube);
    for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([90, 90, 90, 255]));
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
    if (Q.shadow) this.sm = shadowMap(gl, Math.min(Q.shadow, this.maxTex));
    this.empty = gl.createVertexArray();
    this.fx = [this.fxBatch(), this.fxBatch()]; // additive, alpha
    this.I = M4.id(); this.vp = M4.id(); this.view = M4.id(); this.proj = M4.id(); this.svp = M4.id(); this.inv = M4.id();
    this.lp = new Float32Array(Q.lights * 4); this.lc = new Float32Array(Q.lights * 4);
    this.items = []; this.skinned = []; this.lights = [];
    this.w = this.h = 0; this.tris = 0;
    this.sets = new Map(); this.envs = new Map();
    this.set = { ...materialSet('city', new Set()), alb: this.noArr, dat: this.noArr }; this.set.tab = this.matTable(this.set);
  }
  fxBatch() {
    const gl = this.gl, vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, MAXFX * 64, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    return { vao, buf, d: new Float32Array(MAXFX * 16), n: 0 };
  }
  // push one effect quad
  sprite(add, x, y, z, size, r, g, b, a, shape = 0, ax = 0, ay = 0, az = 0, rot = 0, p1 = 0, mode = 0, p2 = 0) {
    const B = this.fx[add ? 0 : 1]; if (B.n >= MAXFX) return;
    const d = B.d, i = B.n++ * 16;
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = size; d[i + 4] = r; d[i + 5] = g; d[i + 6] = b; d[i + 7] = a;
    d[i + 8] = ax; d[i + 9] = ay; d[i + 10] = az; d[i + 11] = shape; d[i + 12] = rot; d[i + 13] = p1; d[i + 14] = mode; d[i + 15] = p2;
  }
  // a ground marker laid over the heights of a drapeGrid
  draped(add, D, lift, r, g, b, a, shape, p1) {
    if (D.flat) { this.sprite(add, D.x, D.y + lift, D.z, 1, r, g, b, a, shape, D.r, D.r, 0, 0, p1, 3); return; }
    const n = D.n, s = D.r * 2 / n, H = D.h, w = n + 1;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const cx = (i + 0.5) * s - D.r, cz = (j + 0.5) * s - D.r;
      if (Math.hypot(Math.max(0, Math.abs(cx) - s / 2), Math.max(0, Math.abs(cz) - s / 2)) > D.r) continue; // outside the circle
      if (shape === 2 && Math.hypot(Math.abs(cx) + s / 2, Math.abs(cz) + s / 2) < D.r * (0.97 - p1 * 20)) continue; // inside a ring's wake
      const k = j * w + i;
      this.sprite(add, D.x + cx, H[k] + lift, D.z + cz, s / 2, r, g, b, a, shape, H[k + 1] + lift, H[k + w] + lift, H[k + w + 1] + lift, i + 32 * j + 1024 * n, p1, 4);
    }
  }
  bindUnits(p) {
    const gl = this.gl; gl.useProgram(p.p);
    for (const k in UNITS) if (p.u[k]) gl.uniform1i(p.u[k], UNITS[k]);
    return p;
  }
  prog(kind) {
    let p = this.progs[kind];
    if (!p) {
      let defs = this.defs + kind.split(' ').filter(Boolean).map(k => `#define ${k}\n`).join('');
      if (kind.includes('REFL')) defs = defs.replace(/#define (SURF|POMN|POMS).*\n/g, ''); // reflections stay plain
      const lite = this.q.detail === 0;
      p = this.progs[kind] = this.bindUnits(program(this.gl, S.VS, kind.includes('BOT') ? (lite ? S.LITE_BOT_FS : S.BOT_FS) : kind.includes('SKIN') ? (lite ? S.LITE_SKIN_FS : S.SKIN_FS) : (lite ? S.LITE_FS : S.FS), defs));
    }
    return p;
  }
  tex(unit, t, type) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(type || gl.TEXTURE_2D, t); }
  solid(c) { const gl = this.gl, t = gl.createTexture(); this.tex(15, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(c)); return t; }
  params(type, repeat, aniso) {
    const gl = this.gl, w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.generateMipmap(type);
    gl.texParameteri(type, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(type, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(type, gl.TEXTURE_WRAP_S, w); gl.texParameteri(type, gl.TEXTURE_WRAP_T, repeat === 2 ? gl.CLAMP_TO_EDGE : w);
    if (aniso && this.aniso && this.q.aniso) gl.texParameterf(type, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(this.q.aniso, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  }
  texture(img, { srgb = true, repeat = 0, scale = 1 } = {}) {
    const gl = this.gl, t = gl.createTexture();
    scale = Math.min(scale, this.maxTex / Math.max(img.width, img.height));
    if (scale < 1) img = shrink(img, Math.max(4, img.width * scale | 0), Math.max(4, img.height * scale | 0));
    this.tex(15, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
    this.params(gl.TEXTURE_2D, repeat, true); release(img);
    return t;
  }

  // ------------------------------------------------------------ material sets and probes
  matTable(set) {
    const gl = this.gl, t = gl.createTexture(), d = new Float32Array(NMAT * 20);
    [set.A, set.B, set.C, set.D, set.E].forEach((r, i) => d.set(r, NMAT * 4 * i));
    this.tex(15, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, NMAT, 5, 0, gl.RGBA, gl.FLOAT, d);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  }
  async loadSet(key, name, used) {
    if (this.sets.has(key)) return this.sets.get(key);
    const job = (async () => {
      const gl = this.gl, set = materialSet(name, used), n = Math.max(1, set.layers.length);
      const S1 = this.q.tex, S2 = Math.min(512, S1);
      const mk = (size, srgb) => { const t = gl.createTexture(); this.tex(15, t, gl.TEXTURE_2D_ARRAY); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, size, size, n); return t; };
      const tasks = [];
      set.layers.forEach((l, i) => { tasks.push(() => loadImage(`mat/${l}.webp`, S1)); tasks.push(() => loadImage(`mat/${l}_n.webp`, S2)); });
      const S3 = this.q.relief ? this.q.hgt : 0;
      if (S3) set.layers.forEach(l => tasks.push(() => (hasRelief(l) ? loadImage(`mat/${l}_h.webp`, S3) : null)));
      const imgs = await pool(tasks);
      if (this.dead) throw new Error('disposed');
      if (S3) {
        const A3 = gl.TEXTURE_2D_ARRAY, H = set.layers.map((l, i) => imgs[set.layers.length * 2 + i]);
        const fill = (inner, fmt) => {
          set.hgt = gl.createTexture(); this.tex(15, set.hgt, A3);
          gl.texStorage3D(A3, Math.log2(S3) + 1, inner, S3, S3, n);
          H.forEach((im, i) => { if (im) gl.texSubImage3D(A3, 0, 0, 0, i, S3, S3, 1, fmt, gl.UNSIGNED_BYTE, im); });
        };
        if (this.wideH === undefined && H.some(Boolean)) { while (gl.getError() !== gl.NO_ERROR && !gl.isContextLost()); fill(gl.R8, gl.RED); this.wideH = gl.getError() !== gl.NO_ERROR; if (this.wideH) gl.deleteTexture(set.hgt); }
        else if (!this.wideH) fill(gl.R8, gl.RED);
        if (this.wideH) fill(gl.RGBA8, gl.RGBA); // for browsers that will not unpack an image into one channel
        H.forEach(im => im && release(im));
        this.params(A3, 1, false);
      }
      set.alb = mk(S1, true); set.dat = mk(S2, false);
      for (const [k, t, s] of [[0, set.alb, S1], [1, set.dat, S2]]) {
        this.tex(15, t, gl.TEXTURE_2D_ARRAY);
        set.layers.forEach((l, i) => { const im = imgs[i * 2 + k]; gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, s, s, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); release(im); });
        this.params(gl.TEXTURE_2D_ARRAY, 1, true);
      }
      set.tab = this.matTable(set);
      set.ready = true;
      return set;
    })();
    this.sets.set(key, job);
    job.catch(() => { if (this.sets.get(key) === job) this.sets.delete(key); });
    return job;
  }
  freeSet(key) {
    const job = this.sets.get(key); if (!job) return; this.sets.delete(key);
    job.then(s => { for (const k of ['alb', 'dat', 'hgt', 'tab']) if (s[k]) this.gl.deleteTexture(s[k]); s.ready = false; }).catch(() => {});
  }
  loadEnv(name) {
    if (this.envs.has(name)) return this.envs.get(name).job;
    const E = { ...ENVS[name], name }; this.envs.set(name, E);
    E.shf = new Float32Array(E.sh.flat());
    E.job = (async () => {
      const [e, s] = await Promise.all([loadImage(`env/${name}_e.webp`), E.sr ? loadImage(`env/${name}_s.webp`) : null]);
      if (this.dead) throw new Error('disposed');
      E.cube = this.prefilter(e, E.er);
      if (s) E.sky = this.texture(s, { srgb: false, repeat: 2 });
      E.ready = true; return E;
    })();
    E.job.catch(() => { if (this.envs.get(name) === E) this.envs.delete(name); });
    return E.job;
  }
  prefilter(img, range) {
    const gl = this.gl, src = this.texture(img, { srgb: false, repeat: 2 });
    const p = this.pPre ||= program(gl, S.SKY_VS, S.PREFILTER_FS);
    const N = this.q.detail ? 128 : 32, L = this.q.detail ? 6 : 4;
    const cube = gl.createTexture(); this.tex(15, cube, gl.TEXTURE_CUBE_MAP);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, L, this.hdr ? gl.RGBA16F : gl.RGBA8, N, N);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.useProgram(p.p); gl.uniform1i(p.u.uSrc, 10); this.tex(10, src); gl.uniform1f(p.u.uRange, range);
    gl.bindVertexArray(this.empty);
    for (let l = 0; l < L; l++) {
      const s = N >> l; gl.viewport(0, 0, s, s);
      gl.uniform1f(p.u.uRough, l / (L - 1)); gl.uniform1f(p.u.uLod, l === 0 ? 0 : l + 0.5);
      for (let f = 0; f < 6; f++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, cube, l); gl.uniform1i(p.u.uFace, f); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(src);
    this.envLods = L - 1;
    return cube;
  }

  // ------------------------------------------------------------ geometry
  upload(mesh) {
    const gl = this.gl;
    if (!mesh || !mesh.n) return null;
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mesh.buf, 0, mesh.n * 24), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 24, 20);
    let ub = null, idx = mesh.idx, solid = idx.length;
    if (mesh.uv) {
      ub = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ub); gl.bufferData(gl.ARRAY_BUFFER, mesh.uv.subarray(0, mesh.n * 2), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, 8, 0);
      // cut-out triangles go last so shadows can test their alpha
      const a = [], b = [];
      for (let i = 0; i < idx.length; i += 3) (isCutout(mesh.u8[idx[i] * 24 + 20]) ? b : a).push(idx[i], idx[i + 1], idx[i + 2]);
      solid = a.length; idx = new Uint32Array(idx.length); idx.set(a); idx.set(b, a.length);
    } else idx = new Uint32Array(idx);
    let rb = null;
    if (mesh.rel && this.q.relief) {
      rb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, rb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mesh.rel.buf, 0, mesh.n * 8), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 8, 0);
      gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 4, gl.BYTE, true, 8, 4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = 0; i < mesh.n; i++) { const x = mesh.f[i * 6], y = mesh.f[i * 6 + 1], z = mesh.f[i * 6 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    return { vao, vb, ib, ub, rb, count: idx.length, solid, c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 };
  }
  uploadSkin(verts, idx, scale, ranges, tex, ntex) {
    const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const at = (i, n, t, norm, o) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, 24, o); };
    at(0, 4, gl.SHORT, true, 0); at(1, 4, gl.BYTE, true, 8); at(2, 2, gl.UNSIGNED_SHORT, true, 12); at(3, 4, gl.UNSIGNED_BYTE, false, 16); at(4, 4, gl.UNSIGNED_BYTE, true, 20);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vb, ib, scale, ranges, tex, ntex, count: ranges[0] + ranges[1] };
  }
  uploadBot(verts, idx, scale, ranges) {
    const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const at = (i, n, t, norm, o) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, 20, o); };
    at(0, 3, gl.SHORT, true, 0); at(4, 2, gl.UNSIGNED_BYTE, false, 6); at(1, 4, gl.BYTE, true, 8); at(2, 4, gl.UNSIGNED_BYTE, true, 12);
    at(3, 4, gl.UNSIGNED_BYTE, false, 16);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vb, ib, scale, ranges, bot: true };
  }
  dispose() { this.dead = true; this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  free(m) { if (!m) return; const gl = this.gl; gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); if (m.ub) gl.deleteBuffer(m.ub); if (m.rb) gl.deleteBuffer(m.rb); }
  faceTable(T) {
    const gl = this.gl, t = gl.createTexture(); this.tex(15, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, T.w, T.h, 0, gl.RGBA, gl.FLOAT, T.d);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  }

  resize(cw, ch, dpr = 1) {
    let s = Math.min(dpr, 2) * this.q.scale * this.dyn;
    if (this.q.scale > 1) s = Math.min(dpr, this.q.scale) * this.dyn;
    const px = cw * ch * s * s; if (px > this.q.maxPx) s *= Math.sqrt(this.q.maxPx / px);
    if (this.fixed) s = this.ss || 1;
    const ow = Math.max(16, Math.round(cw * (this.fixed ? 1 : s))), oh = Math.max(16, Math.round(ch * (this.fixed ? 1 : s)));
    const w = Math.round(ow * (this.fixed ? s : 1)), h = Math.round(oh * (this.fixed ? s : 1));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.ow = ow; this.oh = oh; this.canvas.width = ow; this.canvas.height = oh;
    for (const t of [this.rt, this.rt2, this.rtAO, this.rtV, this.rtR, this.rtS0, this.rtS1, ...(this.mips || [])]) t?.free();
    const gl = this.gl, hdr = this.hdr, Q = this.q;
    this.rt = target(gl, w, h, { hdr, depth: true });
    if (this.pComp) this.rt2 = target(gl, w, h, { hdr });
    const dv = Q.aoDiv || 2;
    if (Q.ao) this.rtAO = target(gl, Math.ceil(w / dv), Math.ceil(h / dv), Q.gi ? { hdr, second: hdr ? gl.RGBA16F : gl.RGBA8 } : { fmt: gl.RG8 });
    if (this.pVol) this.rtV = target(gl, Math.ceil(w / dv), Math.ceil(h / dv), { hdr });
    if (Q.refl) this.rtR = target(gl, Math.round(w * Q.refl), Math.round(h * Q.refl), { hdr, depth: true, mips: true });
    if (Q.streak) { this.rtS0 = target(gl, w >> 2, h >> 3, { hdr }); this.rtS1 = target(gl, w >> 2, h >> 3, { hdr }); }
    this.mips = [];
    let mw = w >> 1, mh = h >> 1;
    for (let i = 0; i < Q.bloom && mw > 4 && mh > 4; i++) { this.mips.push(target(gl, mw, mh, { hdr })); mw >>= 1; mh >>= 1; }
  }

  begin(cam) {
    this.cam = cam; this.items.length = 0; this.skinned.length = 0; this.lights.length = 0; this.beams.length = 0; (this.marks ||= []).length = 0; this.fx[0].n = this.fx[1].n = 0;
    cam.near ||= 0.5; cam.far ||= 1500;
    M4.persp(cam.fov, this.w / this.h, cam.near, cam.far, this.proj);
    if (cam.shift) this.proj[9] = cam.shift; // off-axis lens: more sky, verticals stay true
    if (cam.shiftX) this.proj[8] = cam.shiftX;
    M4.look(cam.eye, cam.at, cam.up || [0, 1, 0], this.view);
    M4.mul(this.proj, this.view, this.vp);
    const m = this.vp, P = this.planes || (this.planes = new Float32Array(24));
    for (let i = 0; i < 6; i++) {
      const a = i >> 1, s = i & 1 ? -1 : 1;
      let x = m[3] + s * m[a], y = m[7] + s * m[4 + a], z = m[11] + s * m[8 + a]; const w = m[15] + s * m[12 + a], l = Math.hypot(x, y, z);
      P[i * 4] = x / l; P[i * 4 + 1] = y / l; P[i * 4 + 2] = z / l; P[i * 4 + 3] = w / l;
    }
  }
  visible(x, y, z, r) { const P = this.planes; for (let i = 0; i < 24; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z + P[i + 3] < -r) return false; return true; }
  draw(mesh, M = null, o = null) {
    if (!mesh) return;
    let vis = true;
    if (!M) vis = this.visible(mesh.c[0], mesh.c[1], mesh.c[2], mesh.r);
    else if (!o?.nocull) { const c = mesh.c; vis = this.visible(M[0] * c[0] + M[4] * c[1] + M[8] * c[2] + M[12], M[1] * c[0] + M[5] * c[1] + M[9] * c[2] + M[13], M[2] * c[0] + M[6] * c[1] + M[10] * c[2] + M[14], mesh.r * (o?.s || 1.5)); }
    const fc = this.cam.focus || this.cam.at;
    if (!vis && !(!M && !mesh.nocast && this.sm && Math.hypot(mesh.c[0] - fc[0], mesh.c[2] - fc[2]) < mesh.r + 30) && !(M && this.rtR && o?.mirror)) return;
    this.items.push({ mesh, M, o, vis });
  }
  skin(mesh, bones, o) { if (mesh) this.skinned.push({ mesh, bones, o }); }
  light(x, y, z, r, cr, cg, cb) { this.lights.push([x, y, z, r, cr, cg, cb]); }
  mark(m) { if (m && this.visible(m.c[0], m.c[1], m.c[2], m.r)) this.marks.push(m); }
  // a beam of lit air from x,y,z along dx,dy,dz
  beam(x, y, z, dx, dy, dz, r, cr, cg, cb) { this.beams.push([x, y, z, r, dx, dy, dz, cr, cg, cb]); }

  project(x, y, z, out = [0, 0, 0]) {
    const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    out[0] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * 0.5 + 0.5; out[1] = 0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5; out[2] = w; return out;
  }

  env(p, E, pass) {
    const gl = this.gl, u = p.u, pr = this.probe;
    gl.useProgram(p.p); this.E = E; this.sunSet = false;
    const v3 = (n, v) => u[n] && gl.uniform3f(u[n], v[0], v[1], v[2]);
    const v4 = (n, a, b, c, d) => u[n] && gl.uniform4f(u[n], a, b, c, d);
    const f1 = (n, v) => u[n] && gl.uniform1f(u[n], v);
    v3('uSunDir', E.sunDir); v3('uSunCol', E.sunCol); v3('uSunGlow', E.sunGlow || ZERO);
    v3('uEye', pass.eye); v3('uFogCol', E.fogCol); v3('uFogSun', E.fogSun || ZERO); v3('uBelow', E.below || E.fogCol);
    v3('uEnvTint', E.envTint || ONE); v3('uSkyTint', E.skyTint || ONE); v3('uFill', E.fill || ZERO); v3('uBakeCol', E.bakeCol || ZERO); v3('uCover', E.cover || ONE); v3('uKeyCol', E.keyCol || ONE);
    f1('uTime', E.time); f1('uKnee', 0.9 / (E.post?.exposure || 1)); f1('uEdgeDark', E.edgeDark || 0); f1('uShelter', E.shelter ?? 1);
    if (u.uIndoors) gl.uniform4fv(u.uIndoors, E.indoors || NOIN); f1('uSunSize', E.sunSize || 0); f1('uShadowSoft', E.shadowSoft || 1.6);
    if (u.uFog) gl.uniform4fv(u.uFog, E.fog);
    if (u.uMisc) gl.uniform4fv(u.uMisc, E.misc);
    if (u.uSH) gl.uniform3fv(u.uSH, E.sh || pr?.shf || FLAT_SH);
    v4('uEnvK', E.ibl ?? 1, E.spec ?? 1, this.envLods || 0, E.envRot || 0);
    v4('uSkyK', this.vistaEnv?.sky ? this.vistaEnv.sr : 0, E.skyGain ?? 1, E.skyHaze ?? 0.6, E.skyRot || 0);
    v4('uFade', pass.clip || 0, 0, E.envRefl ?? 1, E.fgDark || 0);
    v4('uReflK', pass.refl ? 1 : 0, E.mirrorY || 0, 1 / this.w, 1 / this.h);
    v4('uVistaK', 1, E.vistaGain ?? 1, E.vistaRot || 0, E.vistaTilt || 0);
    if (u.uPano) gl.uniform4f(u.uPano, E.stars || 0, 0, 0, 0);
    if (u.uKey) gl.uniform4fv(u.uKey, E.key || NOKEY);
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, pass.vp);
    if (u.uSVP) gl.uniformMatrix4fv(u.uSVP, false, this.svp);
    if (u.uRelief) v4('uRelief', this.q.reliefM * (E.reliefK ?? 1), E.relief ?? 1, this.proj[5] * this.h * 0.5, this.q.hgt);
    if (u.uAge) gl.uniform4fv(u.uAge, E.age || NOAGE);
    if (u.uBounce) { const b = E.bounce || ZERO, b2 = E.bounce2 || ZERO; v4('uBounce', b[0], b[1], b[2], E.groundY || 0); v4('uBounce2', b2[0], b2[1], b2[2], E.lampBounce ?? 0.1); }
    if (u.uRimL) { gl.uniform4fv(u.uRimL, E.rimL || NOKEY); v3('uRimC', E.rimC || ONE); }
    if (u.uNL) { gl.uniform1i(u.uNL, this.nl); gl.uniform4fv(u.uLP, this.lp); gl.uniform4fv(u.uLC, this.lc); }
  }
  obj(p, o) {
    const gl = this.gl, t = o?.tint, r = o?.rim;
    if (p.u.uTint) gl.uniform4f(p.u.uTint, t ? t[0] : 0, t ? t[1] : 0, t ? t[2] : 0, o?.alpha ?? 1);
    if (p.u.uHaze) gl.uniform1f(p.u.uHaze, o?.haze ?? 1);
    if (p.u.uSunDir && (o?.sun || this.sunSet)) { const E = this.E, s = o?.sun; gl.uniform3fv(p.u.uSunDir, s ? s[0] : E.sunDir); gl.uniform3fv(p.u.uSunCol, s ? s[1] : E.sunCol); this.sunSet = !!s; }
    if (p.u.uEdge) gl.uniform1f(p.u.uEdge, o?.edge || 0);
    if (p.u.uAmb) { const a = o?.amb; gl.uniform4f(p.u.uAmb, a ? a[0] : 0, a ? a[1] : 1, a ? a[2] : 0, a ? a[3] : 0); }
    if (p.u.uRim) gl.uniform4f(p.u.uRim, r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0, r ? r[3] : 0);
  }
  drawSkin(p, s, depth) {
    const gl = this.gl, m = s.mesh, R = m.ranges, lod = (s.o?.lod ?? this.q.lod) ? 1 : 0;
    gl.uniform4fv(p.u.uBones, s.bones); gl.uniform1f(p.u.uScale, m.scale);
    gl.bindVertexArray(m.vao);
    const off = lod ? R[0] + R[1] : 0, n0 = R[lod * 2], n1 = R[lod * 2 + 1];
    if (depth) { gl.drawElements(gl.TRIANGLES, n0, gl.UNSIGNED_SHORT, off * 2); return; }
    this.obj(p, s.o);
    const d = s.o?.dye; if (p.u.uDye) gl.uniform4f(p.u.uDye, d ? d[0] : 1, d ? d[1] : 1, d ? d[2] : 1, d ? d[3] : 0);
    this.tex(5, m.tex); this.tex(6, m.ntex || this.flatN);
    gl.drawElements(gl.TRIANGLES, n0, gl.UNSIGNED_SHORT, off * 2);
    if (n1) { gl.disable(gl.CULL_FACE); gl.drawElements(gl.TRIANGLES, n1, gl.UNSIGNED_SHORT, (off + n0) * 2); gl.enable(gl.CULL_FACE); }
    this.tris += (n0 + n1) / 3;
  }

  drawBot(p, s, depth) {
    const gl = this.gl, m = s.mesh, o = s.o, lod = (o?.lod ?? this.q.lod) ? 2 : 0, mask = o?.mask ?? 1;
    gl.uniform4fv(p.u.uBones, s.bones); gl.uniform1f(p.u.uScale, m.scale);
    gl.bindVertexArray(m.vao);
    if (!depth) {
      this.obj(p, o);
      const d = o?.dye, w = o?.wear, g = o?.glow;
      if (p.u.uDye) gl.uniform4f(p.u.uDye, d ? d[0] : 1, d ? d[1] : 1, d ? d[2] : 1, d ? d[3] : 0);
      if (p.u.uWear) gl.uniform4f(p.u.uWear, w ? w[0] : 0.15, w ? w[1] : 0, w ? w[2] : 1, w ? w[3] ?? 1 : 1);
      if (p.u.uGlowCol) gl.uniform3f(p.u.uGlowCol, g ? g[0] : 1, g ? g[1] : 1, g ? g[2] : 1);
    }
    for (const r of m.ranges) {
      const n = r[3 + lod]; if (!n || !(mask & (1 << r[0]))) continue;
      if (r[1] && !depth) gl.disable(gl.CULL_FACE);
      gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, r[2 + lod] * 2);
      if (r[1] && !depth) gl.enable(gl.CULL_FACE);
      if (!depth) this.tris += n / 3;
    }
  }
  scene(E, pass) {
    const gl = this.gl, kind = pass.mirror ? 'REFL' : '';
    this.tex(5, this.atlas || this.grey); this.tex(6, this.atlasN || this.flatN); this.tex(14, this.sign || this.grey);
    let p = kind ? this.prog(kind) : this.pLit; this.env(p, E, pass); this.obj(p, null); let dirty = false;
    gl.enable(gl.CULL_FACE); gl.frontFace(pass.mirror ? gl.CW : gl.CCW);
    for (const it of this.items) {
      if ((pass.mirror ? it.o?.noref || it.mesh.noref : !it.vis) || it.mesh.hidden) continue;
      const m = it.mesh;
      gl.uniformMatrix4fv(p.u.uM, false, it.M || this.I);
      if (it.o || dirty) { this.obj(p, it.o); dirty = !!it.o; }
      if (it.o?.two) gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(m.vao);
      if (m.solid) gl.drawElements(gl.TRIANGLES, m.solid, gl.UNSIGNED_INT, 0);
      if (m.count > m.solid) { gl.disable(gl.CULL_FACE); gl.drawElements(gl.TRIANGLES, m.count - m.solid, gl.UNSIGNED_INT, m.solid * 4); gl.enable(gl.CULL_FACE); }
      if (!pass.mirror) this.tris += m.count / 3;
      if (it.o?.two) gl.enable(gl.CULL_FACE);
    }
    if (!pass.mirror && this.decals && this.marks?.length) {
      const q = this.prog('DECAL'); this.env(q, E, pass); this.obj(q, null); gl.uniformMatrix4fv(q.u.uM, false, this.I);
      this.tex(5, this.decals); this.tex(6, this.decalsN);
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4);
      for (const m of this.marks) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); this.tris += m.count / 3; }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.BLEND); gl.depthMask(true);
    }
    if (this.skinned.length) {
      let bound = false;
      for (const s of this.skinned) if (!s.mesh.bot) { if (!bound) { p = kind ? this.prog('SKIN REFL') : this.pSkin; this.env(p, E, pass); bound = true; } this.drawSkin(p, s); }
      bound = false;
      for (const s of this.skinned) if (s.mesh.bot) { if (!bound) { p = kind ? this.prog('BOT REFL') : this.pBot; this.env(p, E, pass); this.tex(5, this.detail || this.grey); bound = true; } this.drawBot(p, s); }
    }
    gl.frontFace(gl.CCW); gl.disable(gl.CULL_FACE);
    if (!E.noSky) {
      gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
      this.env(this.pSky, E, pass); M4.inv(pass.vp, this.inv); gl.uniformMatrix4fv(this.pSky.u.uInvVP, false, this.inv);
      gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthFunc(gl.LESS); gl.depthMask(true);
    }
  }
  drawFx(E, vp, mirror) {
    const gl = this.gl, v = this.view, u = this.pFx.u;
    gl.depthMask(false); gl.enable(gl.BLEND); gl.useProgram(this.pFx.p);
    gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3f(u.uRight, v[0], v[4], v[8]); gl.uniform3f(u.uUp, v[1], v[5], v[9]); gl.uniform1f(u.uTime, E.time);
    for (const k of mirror ? [0] : [1, 0]) {
      const B = this.fx[k]; if (!B.n) continue;
      if (k) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(B.vao);
      if (!B.sent) { gl.bindBuffer(gl.ARRAY_BUFFER, B.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, B.d, 0, B.n * 16); B.sent = true; }
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, B.n);
    }
    gl.disable(gl.BLEND); gl.depthMask(true);
  }
  volume(E, setZ) {
    const gl = this.gl, u = this.pVol.u, cam = this.cam, air = E.air || [0, 0];
    setZ(this.pVol);
    gl.uniformMatrix4fv(u.uInvView, false, M4.inv(this.view, this.inv));
    gl.uniform3fv(u.uEye, cam.eye); if (u.uTime) gl.uniform1f(u.uTime, E.time);
    const sun = E.outdoor && E.shadows !== false ? air[0] * 0.004 : 0;
    gl.uniform4f(u.uVol, sun, air[1] * (E.outdoor ? 0.008 : 0.004), (E.shadowR || 26) * 1.6, E.groundY || 0);
    if (u.uSunDir) { gl.uniform3fv(u.uSunDir, E.sunDir); gl.uniform3fv(u.uSunCol, E.sunCol); gl.uniformMatrix4fv(u.uSVP, false, this.svp); }
    if (u.uNL) { gl.uniform1i(u.uNL, this.nl); gl.uniform4fv(u.uLP, this.lp); gl.uniform4fv(u.uLC, this.lc); }
    const B = this.beams, e = cam.eye, far = b => Math.hypot(b[0] + b[4] / 2 - e[0], b[1] + b[5] / 2 - e[1], b[2] + b[6] / 2 - e[2]);
    if (B.length > 4) B.sort((a, b) => far(a) - far(b));
    const n = Math.min(4, B.length);
    for (let i = 0; i < n; i++) { const b = B[i]; this.shA.set([b[0], b[1], b[2], b[3]], i * 4); this.shB.set([b[4], b[5], b[6], 0], i * 4); this.shC.set([b[7], b[8], b[9], 0], i * 4); }
    if (u.uNSh) { gl.uniform1i(u.uNSh, n); if (n) { gl.uniform4fv(u.uShA, this.shA); gl.uniform4fv(u.uShB, this.shB); gl.uniform4fv(u.uShC, this.shC); } }
    this.full(this.rtV);
  }
  full(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : this.ow, t ? t.h : this.oh); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  render(E) {
    const gl = this.gl, cam = this.cam;
    this.tris = 0; this.fx[0].sent = this.fx[1].sent = false;
    const L = this.lights, at = cam.focus || cam.at;
    for (const l of L) l[7] = Math.hypot(l[0] - at[0], l[1] - at[1], l[2] - at[2]) - l[3] * 0.5 - (l[8] || 0);
    L.sort((a, b) => a[7] - b[7]);
    this.nl = Math.min(L.length, this.q.lights);
    for (let i = 0; i < this.nl; i++) { const l = L[i]; this.lp.set([l[0], l[1], l[2], l[3]], i * 4); this.lc.set([l[4], l[5], l[6], l[8] === 100 ? 0 : l[8] === 50 ? 0.3 : 1], i * 4); } // w: how far it spreads beyond its direct light; none for the fill that follows the hero
    const pr = this.envs.get(E.env); this.probe = pr?.ready ? pr : null;
    const ve = this.envs.get(E.vista || E.env); this.vistaEnv = ve?.ready ? ve : null;
    if (E.set?.ready) this.set = E.set;

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    if (this.sm) {
      const R = E.shadowR || 26, d = E.sunDir, c = E.shadowC || at, texel = (2 * R) / this.sm.n;
      const view = M4.look([d[0] * 80, d[1] * 80, d[2] * 80], [0, 0, 0], Math.abs(d[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
      const cx = view[0] * c[0] + view[4] * c[1] + view[8] * c[2] + view[12], cy = view[1] * c[0] + view[5] * c[1] + view[9] * c[2] + view[13], cz = view[2] * c[0] + view[6] * c[1] + view[10] * c[2] + view[14];
      const sx = Math.round(cx / texel) * texel, sy = Math.round(cy / texel) * texel;
      M4.mul(M4.ortho(sx - R, sx + R, sy - R, sy + R, -cz - 70, -cz + 70), view, this.svp);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sm.fb); gl.viewport(0, 0, this.sm.n, this.sm.n); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.CULL_FACE);
      if (E.shadows !== false) {
        const casters = this.items.filter(it => !(it.o?.cast === false || it.mesh.nocast || (!it.M && Math.hypot(it.mesh.c[0] - c[0], it.mesh.c[1] - c[1], it.mesh.c[2] - c[2]) > it.mesh.r + R * 1.5)));
        gl.useProgram(this.pDepth.p); gl.uniformMatrix4fv(this.pDepth.u.uVP, false, this.svp);
        for (const it of casters) if (it.mesh.solid) { gl.uniformMatrix4fv(this.pDepth.u.uM, false, it.M || this.I); gl.bindVertexArray(it.mesh.vao); gl.drawElements(gl.TRIANGLES, it.mesh.solid, gl.UNSIGNED_INT, 0); }
        if (this.atlas) {
          gl.useProgram(this.pDepthCut.p); gl.uniformMatrix4fv(this.pDepthCut.u.uVP, false, this.svp); gl.uniform1i(this.pDepthCut.u.uAtlas, 5); this.tex(5, this.atlas);
          for (const it of casters) if (it.mesh.count > it.mesh.solid) { gl.uniformMatrix4fv(this.pDepthCut.u.uM, false, it.M || this.I); gl.bindVertexArray(it.mesh.vao); gl.drawElements(gl.TRIANGLES, it.mesh.count - it.mesh.solid, gl.UNSIGNED_INT, it.mesh.solid * 4); }
        }
        gl.useProgram(this.pDepthSkin.p); gl.uniformMatrix4fv(this.pDepthSkin.u.uVP, false, this.svp);
        for (const s of this.skinned) if (!s.mesh.bot && !(s.o?.alpha < 0.5)) this.drawSkin(this.pDepthSkin, s, true);
        gl.useProgram(this.pDepthBot.p); gl.uniformMatrix4fv(this.pDepthBot.u.uVP, false, this.svp);
        for (const s of this.skinned) if (s.mesh.bot && !(s.o?.alpha < 0.5) && s.o?.cast !== false) this.drawBot(this.pDepthBot, s, true);
      }
    }
    this.tex(0, this.noise);
    if (this.sm) this.tex(1, this.sm.tex);
    this.tex(2, this.probe?.cube || this.noCube, gl.TEXTURE_CUBE_MAP);
    this.tex(3, this.set.alb, gl.TEXTURE_2D_ARRAY); this.tex(4, this.set.dat, gl.TEXTURE_2D_ARRAY);
    this.tex(7, this.black); this.tex(8, this.black); this.tex(9, this.vistaEnv?.sky || this.black);
    this.tex(13, this.black); this.tex(15, this.set.tab);
    if (this.q.relief) {
      this.tex(8, this.set.hgt || this.noArr, gl.TEXTURE_2D_ARRAY); this.tex(10, this.faces || this.black);
      this.tex(11, this.wearT || this.grey); this.tex(12, this.wearN || this.flatN);
    }

    // mirror pass for wet streets and polished floors
    const mirror = !!(this.rtR && E.mirrorY !== undefined && E.mirrorY !== null && cam.eye[1] > E.mirrorY + 0.05);
    if (mirror) {
      const y = E.mirrorY, F = M4.id(); F[5] = -1; F[13] = 2 * y;
      const vp = M4.mul(this.vp, F, this.mvp ||= M4.id());
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.rtR.fb); gl.viewport(0, 0, this.rtR.w, this.rtR.h);
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
      this.scene(E, { vp, eye: [cam.eye[0], 2 * y - cam.eye[1], cam.eye[2]], mirror: true, clip: y - 0.02 });
      this.drawFx(E, vp, true);
      this.tex(7, this.rtR.tex); gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rt.fb); gl.viewport(0, 0, this.w, this.h);
    const cc = E.clear || [0, 0, 0]; gl.clearColor(cc[0], cc[1], cc[2], 1);
    gl.clear(gl.DEPTH_BUFFER_BIT | (E.noSky ? gl.COLOR_BUFFER_BIT : 0));
    this.scene(E, { vp: this.vp, eye: cam.eye, refl: mirror });
    this.drawFx(E, this.vp, false);
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.empty);

    const post = E.post;
    let src = this.rt;
    if (this.pComp) {
      this.tex(13, this.rt.depth);
      const setZ = p => { gl.useProgram(p.p); gl.uniform4f(p.u.uProj, 1 / this.proj[0], 1 / this.proj[5], cam.near, cam.far); gl.uniform2f(p.u.uShift, this.proj[8], this.proj[9]); };
      if (this.pAO) {
        const a = this.pAO.u; setZ(this.pAO); gl.uniform2f(a.uPx, 1 / this.w, 1 / this.h); gl.uniform2f(a.uAOK, E.aoR || 0.7, E.aoK ?? 1.6);
        if (a.uCSL) {
          // toward the sun outdoors, toward the nearest lamp within
          let d = E.sunDir, k = E.shadows === false ? 0 : Math.min(0.55, 0.15 + 0.15 * (E.sunCol[0] + E.sunCol[1]));
          if (!E.outdoor) { k = 0; for (let i = 0; i < this.nl; i++) if (this.lc[i * 4 + 3] > 0.5) { const l = L[i], x = l[0] - at[0], y = Math.max(1, l[1] - at[1]), z = l[2] - at[2], n = Math.hypot(x, y, z); d = [x / n, y / n, z / n]; k = 0.35; break; } }
          const v = this.view; gl.uniform4f(a.uCSL, v[0] * d[0] + v[4] * d[1] + v[8] * d[2], v[1] * d[0] + v[5] * d[1] + v[9] * d[2], v[2] * d[0] + v[6] * d[1] + v[10] * d[2], E.contact ?? k);
        }
        if (a.uGIK) { this.tex(10, this.rt.tex); gl.uniform1f(a.uGIK, E.gi ?? (E.outdoor ? 0.35 : 0.5)); }
        this.full(this.rtAO);
      }
      if (this.pVol) this.volume(E, setZ);
      const p = this.pComp, u = p.u; setZ(p);
      this.tex(10, this.rt.tex); this.tex(14, this.rtAO?.tex || this.white);
      if (this.rtAO?.tex2) this.tex(11, this.rtAO.tex2); if (this.rtV) this.tex(12, this.rtV.tex);
      if (u.uPx) gl.uniform2f(u.uPx, 1 / this.w, 1 / this.h);
      if (u.uAOpx) gl.uniform2f(u.uAOpx, 1 / (this.rtAO?.w || this.w), 1 / (this.rtAO?.h || this.h));
      const D = cam.dof || E.dof;
      if (u.uDof) { if (D) gl.uniform4f(u.uDof, D[0] ?? Math.hypot(cam.eye[0] - at[0], cam.eye[1] - at[1], cam.eye[2] - at[2]), D[1], D[2] * this.h / 1080, D[3] ?? 1); else gl.uniform4f(u.uDof, 10, 1e6, 0, 0); }
      this.full(this.rt2); src = this.rt2;
    }
    if (this.mips.length) {
      gl.useProgram(this.pDown.p); gl.uniform1i(this.pDown.u.uT, 10);
      let s = src;
      this.mips.forEach((m, i) => {
        this.tex(10, s.tex);
        gl.uniform2f(this.pDown.u.uPx, 1 / s.w, 1 / s.h); gl.uniform1f(this.pDown.u.uThr, i ? 0 : (this.hdr ? (E.bloomThr ?? 1.0) / Math.max(0.5, post.exposure) : 0.7));
        this.full(m); s = m;
      });
      if (this.pStreak && this.mips[1]) {
        const u = this.pStreak.u; gl.useProgram(this.pStreak.p); gl.uniform1i(u.uT, 10);
        this.tex(10, this.mips[1].tex); gl.uniform2f(u.uPx, 1.5 / this.rtS0.w, 0); gl.uniform1f(u.uThr, 0.6); this.full(this.rtS0);
        this.tex(10, this.rtS0.tex); gl.uniform2f(u.uPx, 5 / this.rtS0.w, 0); gl.uniform1f(u.uThr, 0); this.full(this.rtS1);
        this.tex(10, this.rtS1.tex); gl.uniform2f(u.uPx, 14 / this.rtS0.w, 0); this.full(this.rtS0);
      }
      gl.useProgram(this.pUp.p); gl.uniform1i(this.pUp.u.uT, 10); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = this.mips.length - 1; i > 0; i--) { const a = this.mips[i]; this.tex(10, a.tex); gl.uniform2f(this.pUp.u.uPx, 1 / a.w, 1 / a.h); this.full(this.mips[i - 1]); }
      gl.disable(gl.BLEND);
    }
    const u = this.pFinal.u;
    gl.useProgram(this.pFinal.p);
    this.tex(10, src.tex); this.tex(11, this.mips[0]?.tex || this.black); this.tex(12, this.rtS0?.tex || this.black);
    gl.uniform4f(u.uG, post.exposure, post.bloom, post.sat, post.vig);
    gl.uniform3fv(u.uLift, post.lift); gl.uniform3fv(u.uGain, post.gain); gl.uniform3fv(u.uGamma, post.gamma || ONE);
    gl.uniform4f(u.uFx, post.fade || 0, post.flash || 0, post.aberr || 0, post.warp || 0);
    gl.uniform4f(u.uFx2, post.hurt || 0, E.time % 100, post.grain ?? 0.03, post.contrast ?? 0.3);
    gl.uniform4f(u.uLens, post.streak ?? 0.5, post.halation ?? 0.03, this.q.detail > 1 ? post.lensCA ?? 0.25 : 0, this.q.detail > 1 ? post.distort ?? 0.04 : 0);
    gl.uniform3fv(u.uFlashCol, post.flashCol || ONE);
    gl.uniform2f(u.uPx, 1 / this.w, 1 / this.h);
    this.full(null);
  }
}
const UNITS = { uNoise: 0, uShadow: 1, uEnv: 2, uAlb: 3, uDat: 4, uAtlas: 5, uAtlasN: 6, uRefl: 7, uGI: 11, uVolT: 12, uHgt: 8, uFaces: 10, uWearT: 11, uWearN: 12, uSky: 9, uT: 10, uB: 11, uS: 12, uDepth: 13, uAO: 14, uSign: 14, uMatT: 15 };
const ZERO = [0, 0, 0], ONE = [1, 1, 1], NOKEY = [0, 1, 0, 0], NOIN = [0, 0, 0, 0], NOAGE = [0.3, 0, 0.1, 0.5];
const FLAT_SH = new Float32Array(27); FLAT_SH.fill(1.2, 0, 3);
