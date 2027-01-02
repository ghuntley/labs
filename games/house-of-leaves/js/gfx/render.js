// Forward PBR renderer: shadowed sun and torch, baked and bounced light, relief mapping, decals,
// AO and contact shadows, volumetrics, depth of field, bloom.
import * as S from './shaders.js';
import { program, texture, target, shadowTarget, m4, persp, ortho, lookAt, mul, invert, frustum, inFrustum } from './gl.js';
import { QUALITY } from './quality.js';
import { MAT_NAMES, SEAM_NAMES, surfaceTables } from './mats.js';
import { IRR } from './matinfo.js';
import { turnSH } from './looks.js';
import { SHELL } from './shell.js';
import { COATS } from './coats.js';
import { loadImage, shrink, pool } from './assets.js';

const UNITS = { uMatC: 0, uMatN: 1, uFieldA: 2, uFieldB: 3, uSunSh: 4, uSpotSh: 5, uNoise: 6, uEnv: 7, uTex: 8, uTexN: 9, uDepth: 10, uSrc: 11, uAO: 12, uVolT: 13, uBloom: 14, uMatH: 15,
  // the scene pass borrows the units the post chain uses later
  uFieldC: 10, uGrime: 11, uStreak: 12, uCoat: 13, uDofT: 8 };
const SH1 = new Float32Array(27).fill(1, 0, 3), SH = Object.fromEntries(Object.entries(IRR).map(([k, v]) => [k, new Float32Array(v.flat())]));
const ID = m4(), MAXFX = 3000, ZERO4 = [0, 0, 0, 0], ZERO3 = [0, 0, 0];

export function probe(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!canvas.dataset.keep });
  if (!gl) return null;
  const e = gl.getExtension('WEBGL_debug_renderer_info');
  return { gl, gpu: String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) };
}

export class Renderer {
  constructor(canvas, gl, tier) {
    this.canvas = canvas; this.gl = gl;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.view = m4(); this.proj = m4(); this.vp = m4(); this.inv = m4(); this.sunVP = m4(); this.spotVP = m4();
    this.t1 = m4(); this.t2 = m4(); this.fr = new Float32Array(24); this.sfr = new Float32Array(24);
    this.list = []; this.skins = []; this.nList = 0; this.nSkin = 0; this.lamps = []; this.nLamp = 0;
    this.LP = new Float32Array(64); this.LC = new Float32Array(64);
    this.fx = new Float32Array(MAXFX * 16); this.nfx = 0; this.fxA = new Float32Array(MAXFX * 16); this.nfxA = 0;
    this.dyn = 1; this.skies = new Map(); this.skyJobs = new Map(); this.frame = 0;
    this.quad = gl.createVertexArray();
    this.white = this.solid([255, 255, 255, 255]); this.black = this.solid([0, 0, 0, 0]); this.flatN = this.solid([128, 128, 200, 255]);
    this.fieldA = this.solid([0, 0, 0, 255]); this.fieldB = this.solid([128, 128, 64, 0]); this.fieldRect = [0, 0, 1, 1]; this.fieldGain = 4;
    this.noise = this.solid([128, 128, 128, 255]);
    this.fieldC = this.solid([0, 0, 0, 255]); this.grime = this.solid([115, 0, 128, 255]); this.streak = this.solid([128, 128, 128, 255]); this.decals = null;
    this.matH = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.matH); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R8, 1, 1, 1);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, 1, 1, 1, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]));
    this.coat = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.coat); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 1, 1, 1);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
    gl.vertexAttrib4f(5, 0, 0, 0, 0); gl.vertexAttrib4f(6, 0, 1, 0, 0.35);
    this.atlas = this.white; this.atlasN = this.flatN;
    this.dummySh = shadowTarget(gl, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.dummySh.fb); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fxVao = gl.createVertexArray(); this.fxBuf = gl.createBuffer();
    gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf); gl.bufferData(gl.ARRAY_BUFFER, MAXFX * 2 * 64, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    this.setTier(tier);
  }
  solid(c) { return texture(this.gl, 1, 1, { data: new Uint8Array(c) }); }

  prog(vs, fs, defs = '') {
    const gl = this.gl, p = program(gl, vs, fs, defs); gl.useProgram(p.p);
    for (const k in UNITS) if (p.u[k]) gl.uniform1i(p.u[k], UNITS[k]);
    return p;
  }
  setTier(tier) {
    const gl = this.gl, q = this.q = QUALITY[tier]; this.tier = tier;
    if (this.P) for (const k in this.P) if (this.P[k]) gl.deleteProgram(this.P[k].p);
    const base = `#define MAXL ${q.lights}\n#define SHQ ${q.shq}\n#define OCC ${q.occ}\n` + (q.shadow ? '' : '#define NOSH\n') + (q.lite ? '#define LITE\n' : '');
    const surf = `#define POMN ${q.pom || 0}\n#define POMS ${q.poms || 0}\n` + (q.surf ? `#define SURF ${q.surf}\n#define NMAT ${MAT_NAMES.length}\n#define NSEAM ${SEAM_NAMES.length}\n` : q.worn ? '#define WORN\n' : '');
    const P = this.P = {
      main: this.prog(S.VS, S.FS, base + surf), skin: this.prog(S.VS, S.SKIN_FS, base + `#define SKIN\n#define HIDE ${q.surf || 0}\n`), decal: this.prog(S.VS, S.DECAL_FS, base), stain: this.prog(S.VS, S.DECAL_FS, base + '#define STAIN\n'),
      sky: this.prog(S.QUAD_VS, S.SKY_FS), fx: this.prog(S.FX_VS, S.FX_FS), comp: this.prog(S.QUAD_VS, S.COMP_FS),
    };
    if (q.shadow) Object.assign(P, { d: this.prog(S.DEPTH_VS, S.DEPTH_FS), dc: this.prog(S.DEPTH_VS, S.DEPTH_FS, '#define CUT\n'), ds: this.prog(S.DEPTH_VS, S.DEPTH_FS, '#define SKIN\n') });
    if (q.surf) { const t = surfaceTables(), u = this.use(P.main); gl.uniform4fv(u.uSurf, t.a); gl.uniform4fv(u.uSeam, t.c); }
    if (q.ao) P.ao = this.prog(S.QUAD_VS, S.AO_FS, `#define AON ${q.ao}\n#define CSN ${q.cs || 0}\n#define GIN ${q.gi || 0}\n`);
    if (q.dof && this.hdr) { P.dofPre = this.prog(S.QUAD_VS, S.DOF_PRE_FS); P.dof = this.prog(S.QUAD_VS, S.DOF_FS, `#define DOFN ${q.dof}\n`); }
    if (q.vol) P.vol = this.prog(S.QUAD_VS, S.VOL_FS, base + `#define VOLN ${q.vol}\n`);
    if (q.bloom) { P.down = this.prog(S.QUAD_VS, S.DOWN_FS); P.up = this.prog(S.QUAD_VS, S.UP_FS); }
    if (q.fxaa) P.fxaa = this.prog(S.QUAD_VS, S.FXAA_FS);
    this.sunSh?.free(); this.spotSh?.free();
    this.sunSh = q.shadow ? shadowTarget(gl, q.shadow) : null; this.spotSh = q.shadow ? shadowTarget(gl, Math.min(2048, q.shadow)) : null;
    this.w = 0;
  }

  // Height for relief mapping, cut from two sheets of twenty.
  async loadRelief() {
    const gl = this.gl, n = 512, sheets = await Promise.all([0, 1].map(i => loadImage(`m/relief${i}.webp`)));
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(n) + 1, gl.R8, n, n, MAT_NAMES.length);
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
    const x = c.getContext('2d', { willReadFrequently: true }), px = new Uint8Array(n * n);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    MAT_NAMES.forEach((k, i) => {
      const j = i % 20; x.drawImage(sheets[(i / 20) | 0], (j % 5) * n, ((j / 5) | 0) * n, n, n, 0, 0, n, n);
      const d = x.getImageData(0, 0, n, n).data; for (let p = 0; p < n * n; p++) px[p] = d[p * 4];
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, n, n, 1, gl.RED, gl.UNSIGNED_BYTE, px);
    });
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const s of sheets) s.close?.();
    gl.deleteTexture(this.matH); this.matH = t; this.hasRelief = true;
  }
  // Hide, fur, crust and horn for the creatures, cut from one sheet.
  loadCoats() {
    return this.coatJob ||= loadImage('m/coats.webp').then(img => {
      const gl = this.gl, n = this.q.lite ? 256 : 512, ids = Object.keys(COATS).length, src = img.width / 4;
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(n) + 1, gl.RGBA8, n, n, ids);
      const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
      const x = c.getContext('2d');
      for (let i = 0; i < ids; i++) { x.drawImage(img, (i % 4) * src, ((i / 4) | 0) * src, src, src, 0, 0, n, n); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); }
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      img.close?.(); gl.deleteTexture(this.coat); this.coat = t;
    }).catch(e => { this.coatJob = null; throw e; });
  }
  loadMaterials() { const job = (this.matJob || Promise.resolve()).catch(() => {}).then(() => this.fillMaterials()); this.matJob = job; return job; }
  async fillMaterials() {
    const gl = this.gl, n = this.q.tex, nn = Math.min(n, 512), key = n + (this.q.lite ? 'l' : '');
    if (this.matSize === key) return;
    const mk = (size, fmt) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, fmt, size, size, MAT_NAMES.length); return t; };
    const C = mk(n, gl.SRGB8_ALPHA8), N = this.q.lite ? null : mk(nn, gl.RGBA8);
    const put = (t, i, size, img) => { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, img); img.close?.(); };
    const jobs = MAT_NAMES.map((k, i) => async () => put(C, i, n, await loadImage(`m/${k}.webp`, n)));
    if (N) MAT_NAMES.forEach((k, i) => jobs.push(async () => put(N, i, nn, await loadImage(`m/${k}_n.webp`, nn))));
    jobs.push(async () => { this.noise = this.tex(await loadImage('m/noise.webp'), { srgb: false, wrap: true }); });
    if (!this.decals) jobs.push(async () => { this.decals = this.tex(await loadImage('m/decals.webp'), { scale: this.q.atlas < 0.5 ? 0.25 : this.q.lite ? 0.5 : 1 }); });
    if (this.q.surf && !this.hasRelief) {
      jobs.push(() => this.loadRelief());
      jobs.push(async () => { this.grime = this.tex(await loadImage('m/grime.webp'), { srgb: false, wrap: true }); });
      jobs.push(async () => { this.streak = this.tex(await loadImage('m/streaks.webp'), { srgb: false, wrap: true }); });
    }
    await pool(jobs, 10);
    for (const t of [C, N]) {
      if (!t) continue;
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (this.aniso && this.q.aniso > 1) gl.texParameterf(gl.TEXTURE_2D_ARRAY, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, this.q.aniso);
    }
    if (this.matC) gl.deleteTexture(this.matC); if (this.matN && this.matN !== this.matC) gl.deleteTexture(this.matN);
    this.matC = C; this.matN = N || C; this.matSize = key;
  }
  tex(img, { srgb = true, wrap = false, scale = 1, mips = true } = {}) {
    const gl = this.gl;
    if (scale < 1) img = shrink(img, Math.max(4, img.width * scale | 0), Math.max(4, img.height * scale | 0));
    const t = texture(gl, img.width, img.height, { fmt: srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, data: { image: img }, mips, wrap: wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE });
    if (this.aniso && mips && this.q.aniso > 1) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, this.q.aniso));
    img.close?.();
    return t;
  }
  loadSky(k) {
    if (!k) return Promise.resolve(null);
    if (!this.skyJobs.has(k)) this.skyJobs.set(k, loadImage(`m/sky_${k}.webp`).then(img => {
      const t = this.tex(img, { srgb: false, scale: this.q.atlas < 0.5 ? 0.5 : 1 });
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.REPEAT);
      this.skies.set(k, t); return t;
    }).catch(e => { this.skyJobs.delete(k); throw e; }));
    return this.skyJobs.get(k);
  }

  // ---- geometry
  mesh(m) {
    const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(m.buf, 0, m.n * 32), gl.STATIC_DRAW);
    const A = [[3, gl.FLOAT, false, 0], [4, gl.BYTE, true, 12], [2, gl.FLOAT, false, 16], [4, gl.UNSIGNED_BYTE, true, 24], [4, gl.UNSIGNED_BYTE, true, 28]];
    A.forEach(([s, t, n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, t, n, 32, o); });
    let sb = null;
    if (m.shell) {
      sb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(m.shell, 0, m.n * SHELL), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, SHELL, 0);
      gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 4, gl.UNSIGNED_BYTE, true, SHELL, 16);
    }
    const big = m.n > 65535, I = big ? new Uint32Array(m.idx.length + m.cut.length) : new Uint16Array(m.idx.length + m.cut.length);
    I.set(m.idx); I.set(m.cut, m.idx.length);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const b = m.n ? m.bounds() : { c: [0, 0, 0], r: 0 };
    return { vao, vb, ib, sb, n: m.idx.length, nc: m.cut.length, type: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, isz: big ? 4 : 2, c: b.c, r: b.r, tex: m.map, texN: m.mapN };
  }
  free(g) { if (!g) return; const gl = this.gl; gl.deleteVertexArray(g.vao); gl.deleteBuffer(g.vb); gl.deleteBuffer(g.ib); if (g.sb) gl.deleteBuffer(g.sb); }
  skin(v, idx, sc, r, tex, texN) {
    const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    [[4, gl.SHORT, true, 0], [4, gl.BYTE, true, 8], [2, gl.UNSIGNED_SHORT, true, 12], [4, gl.UNSIGNED_BYTE, false, 16], [4, gl.UNSIGNED_BYTE, true, 20]]
      .forEach(([s, t, n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, t, n, 24, o); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
    return { vao, vb, ib, sc, n: r[0], nc: r[1], tex, texN: texN || this.flatN };
  }
  setField(f) {
    const gl = this.gl;
    if (this.ownField) { gl.deleteTexture(this.fieldA); gl.deleteTexture(this.fieldB); gl.deleteTexture(this.fieldC); }
    this.ownField = true;
    this.fieldA = texture(gl, f.w, f.h, { data: f.a }); this.fieldB = texture(gl, f.w, f.h, { data: f.b });
    this.fieldC = f.c ? texture(gl, f.w, f.h, { data: f.c }) : this.solid([0, 0, 0, 255]);
    this.fieldRect = [f.x, f.z, 1 / (f.w * f.cell), 1 / (f.h * f.cell)]; this.fieldGain = f.gain;
  }

  // ---- per-frame submission
  begin() { this.nList = 0; this.nSkin = 0; this.nLamp = 0; this.nfx = 0; this.nfxA = 0; }
  // o: {tint:[r,g,b,a], rim:[r,g,b,a], emis, noShadow, shadowOnly, cull}
  draw(g, M = null, o = null) {
    if (!g || !(g.n + g.nc)) return;
    const e = this.list[this.nList] ||= {}; this.nList++;
    e.g = g; e.M = M; e.o = o;
    if (M) { const c = g.c; e.x = M[0] * c[0] + M[4] * c[1] + M[8] * c[2] + M[12]; e.y = M[1] * c[0] + M[5] * c[1] + M[9] * c[2] + M[13]; e.z = M[2] * c[0] + M[6] * c[1] + M[10] * c[2] + M[14]; e.r = g.r * Math.max(Math.hypot(M[0], M[1], M[2]), Math.hypot(M[4], M[5], M[6]), Math.hypot(M[8], M[9], M[10])); }
    else { e.x = g.c[0]; e.y = g.c[1]; e.z = g.c[2]; e.r = g.r; }
  }
  // f: {gpu, bones, x,y,z, r, tint, rim, dye, shade, noShadow}
  drawSkin(f) { if (f.gpu) this.skins[this.nSkin++] = f; }
  lamp(x, y, z, r, cr, cg, cb, occ = 1) {
    const l = this.lamps[this.nLamp] ||= {}; this.nLamp++;
    l.x = x; l.y = y; l.z = z; l.r = r; l.cr = cr; l.cg = cg; l.cb = cb; l.occ = occ;
  }
  // shape: see FX_FS. mode 0 billboard, 1 stretched along (ax,ay,az), 2 flat on ground with half extents ax, ay
  sprite(x, y, z, s, r, g, b, a, shape = 0, add = 1, rot = 0, k = 0, mode = 0, ax = 0, ay = 0, az = 0) {
    let A, i;
    if (add) { if (this.nfx >= MAXFX) return; A = this.fx; i = this.nfx++ * 16; } else { if (this.nfxA >= MAXFX) return; A = this.fxA; i = this.nfxA++ * 16; }
    A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = s; A[i + 4] = r; A[i + 5] = g; A[i + 6] = b; A[i + 7] = a;
    A[i + 8] = ax; A[i + 9] = ay; A[i + 10] = az; A[i + 11] = shape; A[i + 12] = rot; A[i + 13] = k; A[i + 14] = mode; A[i + 15] = add;
  }

  resize() {
    const c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, Math.max(1, this.q.scale)) * Math.min(1, this.q.scale) * this.dyn;
    let w = (c.clientWidth || 800) * dpr, h = (c.clientHeight || 600) * dpr;
    const k = Math.min(1, Math.sqrt(this.q.maxPx / (w * h))); w = Math.max(64, Math.round(w * k)); h = Math.max(64, Math.round(h * k));
    if (w === this.w && h === this.h) return;
    this.w = c.width = w; this.h = c.height = h;
    const gl = this.gl, q = this.q, fmt = this.hdr ? gl.R11F_G11F_B10F : gl.RGBA8;
    for (const t of this.targets || []) t.free();
    const T = this.targets = [];
    const mk = (...a) => { const t = target(gl, ...a); T.push(t); return t; };
    this.scene = mk(w, h, { fmt, depth: true });
    if (gl.checkFramebufferStatus && this.hdr && !this.checked) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fb);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { this.hdr = false; this.w = 0; return this.resize(); }
      this.checked = true;
    }
    this.aoT = q.ao ? mk(w / 2, h / 2) : null;
    const soft = this.P.dof && this.hdr; this.dofA = soft ? mk(w / 2, h / 2, { fmt: gl.RGBA16F }) : null; this.dofB = soft ? mk(w / 2, h / 2, { fmt: gl.RGBA16F }) : null;
    this.volT = q.vol ? mk(w / 2, h / 2, { fmt }) : null;
    this.bloom = []; for (let i = 0; i < q.bloom; i++) this.bloom.push(mk(w >> (i + 1), h >> (i + 1), { fmt }));
    this.ldr = q.fxaa ? mk(w, h) : null;
  }
  bind(u, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(u < 2 || u === 15 ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, t); }
  use(p) { this.gl.useProgram(p.p); return (this.cur = p).u; }
  into(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : this.w, t ? t.h : this.h); }
  pass() { this.gl.bindVertexArray(this.quad); this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }

  shadowPass(t, vp, warp, time, skip) {
    const gl = this.gl, P = this.P, fr = frustum(vp, this.sfr);
    this.bind(4, this.dummySh.dep); this.bind(5, this.dummySh.dep);
    this.into(t); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
    for (let pass = 0; pass < 2; pass++) {
      const u = this.use(pass ? P.dc : P.d); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform1f(u.uTime, time);
      for (let i = 0; i < this.nList; i++) {
        const e = this.list[i], g = e.g, n = pass ? g.nc : g.n;
        if (!n || e.o?.noShadow || e.o?.decal || (skip && e.o?.noSpot) || !inFrustum(fr, e.x, e.y, e.z, e.r)) continue;
        gl.uniformMatrix4fv(u.uM, false, e.M || ID); gl.uniform1f(u.uWarp, e.M ? 0 : warp);
        if (pass) this.bind(8, g.tex || this.atlas);
        gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, n, g.type, pass ? g.n * g.isz : 0);
      }
    }
    const u = this.use(P.ds); gl.uniformMatrix4fv(u.uVP, false, vp);
    for (let i = 0; i < this.nSkin; i++) {
      const f = this.skins[i];
      if (f.noShadow || (skip && f.noSpot) || !inFrustum(fr, f.x, f.y + 1, f.z, f.r || 1.5)) continue;
      gl.uniform4fv(u.uBones, f.bones); gl.uniform1f(u.uScale, f.gpu.sc);
      gl.bindVertexArray(f.gpu.vao); gl.drawElements(gl.TRIANGLES, f.gpu.n, gl.UNSIGNED_SHORT, 0);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  envUniforms(u, E, cam, nl) {
    const gl = this.gl, sp = E.spot;
    gl.uniformMatrix4fv(u.uVP, false, this.vp); gl.uniform1f(u.uTime, E.time);
    gl.uniform3fv(u.uEye, cam.eye); gl.uniform3fv(u.uSunDir, E.sunDir); gl.uniform3fv(u.uSunCol, E.sunCol);
    gl.uniform3fv(u.uAmbSky, E.ambSky); gl.uniform3fv(u.uAmbGnd, E.ambGnd); gl.uniform3fv(u.uAmbIn, E.ambIn);
    gl.uniform4fv(u.uFog, E.fog); gl.uniform3fv(u.uFogCol, E.fogCol); gl.uniform4fv(u.uField, this.fieldRect);
    gl.uniformMatrix4fv(u.uSunVP, false, this.sunVP); gl.uniformMatrix4fv(u.uSpotVP, false, this.spotVP);
    if (sp) { gl.uniform4f(u.uSpotP, sp.p[0], sp.p[1], sp.p[2], sp.range); gl.uniform4f(u.uSpotD, sp.d[0], sp.d[1], sp.d[2], sp.outer); gl.uniform4f(u.uSpotC, sp.c[0], sp.c[1], sp.c[2], sp.inner); }
    else gl.uniform4f(u.uSpotC, 0, 0, 0, 1);
    gl.uniform4fv(u.uLP, this.LP, 0, this.q.lights * 4); gl.uniform4fv(u.uLC, this.LC, 0, this.q.lights * 4); gl.uniform1i(u.uNL, nl);
    gl.uniform4fv(u.uEnvK, this.envK); gl.uniform4fv(u.uEcho, E.echo); gl.uniform4f(u.uMisc, 1.3 / (this.q.shadow || 1024), this.fieldGain * (E.fieldK ?? 1), 0, E.echoK || 0);
    gl.uniform3fv(u.uFill, E.fill);
    gl.uniform4fv(u.uDeep, E.abyss || ZERO4); gl.uniform3fv(u.uDeepCol, E.deepCol || ZERO3); if (u.uVast) gl.uniform4fv(u.uVast, E.vast || ZERO4);
    if (u.uWin) gl.uniform4f(u.uWin, E.winCol[0], E.winCol[1], E.winCol[2], E.daylight || 0);
    if (u.uSH) gl.uniform3fv(u.uSH, this.sh);
    const B = E.bounce;
    if (u.uBounceC) { if (B) { gl.uniform4f(u.uBounceP, B.p[0], B.p[1], B.p[2], B.r); gl.uniform4f(u.uBounceC, B.c[0], B.c[1], B.c[2], 1); } else gl.uniform4f(u.uBounceC, 0, 0, 0, 0); }
    if (u.uGroundB) gl.uniform4fv(u.uGroundB, this.groundB);
    if (u.uRimK) gl.uniform4fv(u.uRimK, this.rimK);
    if (u.uWorn) gl.uniform1f(u.uWorn, E.worn ?? 0.4);
    if (u.uReach) gl.uniform1f(u.uReach, this.hasRelief ? (this.q.reach || 0) : 0);
  }

  render(cam, E) {
    const gl = this.gl, q = this.q, P = this.P;
    if (gl.isContextLost() || !this.matC) return;
    this.resize(); this.frame++;
    const asp = this.w / this.h, near = cam.near || 0.1, far = cam.far || 400;
    persp(this.proj, cam.fov, asp, near, far);
    if (cam.shift) this.proj[8] = cam.shift;
    if (cam.lift) this.proj[9] = -cam.lift;
    lookAt(this.view, cam.eye, cam.at); mul(this.vp, this.proj, this.view); invert(this.inv, this.vp); frustum(this.vp, this.fr);

    const sky = E.sky && this.skies.get(E.sky);
    this.envK = [E.skyRot || 0, E.envI ?? 1, sky ? 1 : 0, E.wet || 0];
    this.bind(0, this.matC); this.bind(1, this.matN); this.bind(2, this.fieldA); this.bind(3, this.fieldB); this.bind(6, this.noise);
    this.bind(7, sky || this.skies.get('room') || this.black); this.bind(9, this.atlasN);
    this.bind(10, this.fieldC); this.bind(11, this.grime); this.bind(12, this.streak); this.bind(15, this.matH);
    this.sh = turnSH(SH[sky ? E.sky : 'room'] || SH1, E.skyRot || 0, this.shOut ||= new Float32Array(27));
    // sunlight thrown back up off the ground
    const gc = E.groundCol || [0.2, 0.18, 0.15], up = Math.max(0, E.sunDir[1]) * 0.5;
    this.groundB = [E.sunCol[0] * gc[0] * up, E.sunCol[1] * gc[1] * up, E.sunCol[2] * gc[2] * up, 1];
    const kc = E.keyCol || ZERO3, kw = (E.key?.[3] || 0) * 0.05;
    this.rimK = [kc[0] * kw, kc[1] * kw, kc[2] * kw, 1];

    // nearest, brightest lamps
    const F = cam.focus || cam.at, L = this.lamps.slice(0, this.nLamp);
    for (const l of L) l.s = Math.hypot(l.x - F[0], l.z - F[2]) - l.r * 0.5 - (l.cr + l.cg + l.cb) * 0.3;
    if (L.length > q.lights) L.sort((a, b) => a.s - b.s);
    const nl = Math.min(L.length, q.lights);
    for (let i = 0; i < nl; i++) { const l = L[i]; this.LP.set([l.x, l.y, l.z, l.r], i * 4); this.LC.set([l.cr, l.cg, l.cb, l.occ], i * 4); }

    const warp = E.warp || 0, sunOn = E.sunCol[0] + E.sunCol[1] > 0.001;
    if (q.shadow) {
      if (sunOn) {
        const R = E.shadowR || 26, d = E.sunDir;
        // snap to texels in light space
        lookAt(this.t1, [0, 0, 0], [-d[0], -d[1], -d[2]], Math.abs(d[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
        const v = this.t1, tx = 2 * R / q.shadow;
        const cx = Math.round((v[0] * F[0] + v[4] * F[1] + v[8] * F[2]) / tx) * tx, cy = Math.round((v[1] * F[0] + v[5] * F[1] + v[9] * F[2]) / tx) * tx, cz = v[2] * F[0] + v[6] * F[1] + v[10] * F[2];
        ortho(this.t2, cx - R, cx + R, cy - R, cy + R, -cz - 80, -cz + 80); mul(this.sunVP, this.t2, this.t1);
        this.shadowPass(this.sunSh, this.sunVP, warp, E.time, false);
      }
      const sp = E.spot;
      if (sp) {
        persp(this.t2, Math.min(2.6, Math.acos(sp.outer) * 2 + 0.05), 1, 0.25, sp.range);
        lookAt(this.t1, sp.p, [sp.p[0] + sp.d[0], sp.p[1] + sp.d[1], sp.p[2] + sp.d[2]]); mul(this.spotVP, this.t2, this.t1);
        this.shadowPass(this.spotSh, this.spotVP, warp, E.time, true);
      }
      this.bind(4, this.sunSh.dep); this.bind(5, this.spotSh.dep);
    } else { this.bind(4, this.dummySh.dep); this.bind(5, this.dummySh.dep); }

    this.into(this.scene); gl.clearColor(E.fogCol[0], E.fogCol[1], E.fogCol[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);

    // people first so they occlude
    gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.coat);
    let u = this.use(P.skin); this.envUniforms(u, E, cam, nl);
    gl.uniform4fv(u.uKey, E.key); gl.uniform3fv(u.uKeyCol, E.keyCol);
    for (let i = 0; i < this.nSkin; i++) {
      const f = this.skins[i], g = f.gpu;
      if (!inFrustum(this.fr, f.x, f.y + 1, f.z, f.r || 1.5)) continue;
      gl.uniform4fv(u.uBones, f.bones); gl.uniform1f(u.uScale, g.sc);
      gl.uniform4fv(u.uTint, f.tint); gl.uniform4fv(u.uRim, f.rim); gl.uniform4fv(u.uDye, f.dye); gl.uniform4fv(u.uShade, f.shade);
      if (g.pelt && u.uPelt) gl.uniform4fv(u.uPelt, f.pelt || g.pelt);
      this.bind(8, g.tex); this.bind(9, g.texN); gl.bindVertexArray(g.vao);
      gl.drawElements(gl.TRIANGLES, f.shade[0] > 0.5 ? g.n : g.n + g.nc, gl.UNSIGNED_SHORT, 0);
    }
    u = this.use(P.main); this.envUniforms(u, E, cam, nl);
    let lastTex = null, custom = true;
    for (let i = 0; i < this.nList; i++) {
      const e = this.list[i], g = e.g, o = e.o;
      if (o?.shadowOnly || o?.decal || !inFrustum(this.fr, e.x, e.y, e.z, e.r)) continue;
      if (o?.far && Math.hypot(e.x - cam.eye[0], e.z - cam.eye[2]) - e.r > o.far) continue;
      const t = g.tex || this.atlas;
      if (t !== lastTex) { this.bind(8, t); this.bind(9, g.texN || (g.tex ? this.flatN : this.atlasN)); lastTex = t; }
      gl.uniformMatrix4fv(u.uM, false, e.M || ID); gl.uniform1f(u.uWarp, e.M ? 0 : warp);
      if (o) {
        o.tint ? gl.uniform4fv(u.uTint, o.tint) : gl.uniform4f(u.uTint, 0, 0, 0, 1);
        o.rim ? gl.uniform4fv(u.uRim, o.rim) : gl.uniform4f(u.uRim, 0, 0, 0, 0);
        gl.uniform1f(u.uEmis, o.emis ?? 1); custom = true;
      } else if (custom) { gl.uniform4f(u.uTint, 0, 0, 0, 1); gl.uniform4f(u.uRim, 0, 0, 0, 0); gl.uniform1f(u.uEmis, 1); custom = false; }
      gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n + g.nc, g.type, 0);
    }
    // decals over what has been drawn
    if (this.decals) for (let pass = 2; pass >= 1; pass--) { // stains first, then what lies on top of them
      let on = false;
      for (let i = 0; i < this.nList; i++) {
        const e = this.list[i], g = e.g, o = e.o;
        if (o?.decal !== pass || !inFrustum(this.fr, e.x, e.y, e.z, e.r) || (o.far && Math.hypot(e.x - cam.eye[0], e.z - cam.eye[2]) - e.r > o.far)) continue;
        if (!on) { on = true; u = this.use(pass === 2 ? P.stain : P.decal); this.envUniforms(u, E, cam, nl); this.bind(8, this.decals);
          gl.enable(gl.BLEND); pass === 2 ? gl.blendFunc(gl.DST_COLOR, gl.ZERO) : gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -4); }
        gl.uniformMatrix4fv(u.uM, false, e.M || ID); gl.uniform1f(u.uWarp, e.M ? 0 : warp);
        gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, g.type, 0);
      }
      if (on) { gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.POLYGON_OFFSET_FILL); }
    }
    if (sky || E.abyss?.[3] > 0) {
      u = this.use(P.sky); gl.depthRange(1, 1);
      gl.uniform4fv(u.uDeep, E.abyss || ZERO4); gl.uniform3fv(u.uDeepCol, E.deepCol || ZERO3);
      gl.uniformMatrix4fv(u.uInvVP, false, this.inv); gl.uniform3fv(u.uEye, cam.eye); gl.uniform3fv(u.uFogCol, E.fogCol); gl.uniform4fv(u.uEnvK, this.envK);
      gl.uniform4f(u.uSkyK, E.stars || 0, E.skyMix || 0, E.time, E.haze ?? 0.6); this.pass(); gl.depthRange(0, 1);
    }
    // sprites
    const nf = this.nfx + this.nfxA;
    if (nf) {
      u = this.use(P.fx); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      const v = this.view; gl.uniformMatrix4fv(u.uVP, false, this.vp); gl.uniform3f(u.uRight, v[0], v[4], v[8]); gl.uniform3f(u.uUp, v[1], v[5], v[9]); gl.uniform1f(u.uTime, E.time);
      gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
      if (this.nfxA) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fxA, 0, this.nfxA * 16);
      if (this.nfx) gl.bufferSubData(gl.ARRAY_BUFFER, this.nfxA * 64, this.fx, 0, this.nfx * 16);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nf);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    gl.disable(gl.DEPTH_TEST);

    this.bind(10, this.scene.dep);
    if (this.aoT) {
      u = this.use(P.ao); this.into(this.aoT); gl.uniform2f(u.uNF, near, far); gl.uniform2f(u.uProj, 1 / this.proj[0], 1 / this.proj[5]); gl.uniform1f(u.uRad, 0.7);
      if (u.uCSk) {
        // contact shadows fall away from whichever light matters most here
        const v = this.view, tv = (x, y, z, w) => [v[0] * x + v[4] * y + v[8] * z + v[12] * w, v[1] * x + v[5] * y + v[9] * z + v[13] * w, v[2] * x + v[6] * y + v[10] * z + v[14] * w];
        let k = 0, c = ZERO4;
        const key = E.contact;
        if (sunOn && E.sunCol[0] > 0.5 && !E.indoors) { c = [...tv(...E.sunDir, 0), 0]; k = 0.45; }
        else if (key) { c = [...tv(key[0], key[1], key[2], 1), key[3]]; k = 0.4; }
        else if (E.spot) { c = [...tv(...E.spot.p, 1), 14]; k = 0.35; }
        else if (sunOn) { c = [...tv(...E.sunDir, 0), 0]; k = 0.3; }
        gl.uniform4fv(u.uCS, c); gl.uniform1f(u.uCSk, k);
      }
      this.bind(11, this.scene.tex); this.pass();
    }
    const volOn = this.volT && E.vol && (E.vol[0] + E.vol[1] + E.vol[2] > 0);
    if (volOn) { u = this.use(P.vol); this.into(this.volT); this.envUniforms(u, E, cam, nl); gl.uniform2f(u.uNF, near, far); gl.uniformMatrix4fv(u.uInvVP, false, this.inv); gl.uniform4f(u.uVol, E.vol[0], sunOn ? E.vol[1] : 0, E.vol[2], E.time); this.pass(); }
    if (this.bloom.length) {
      u = this.use(P.down); let src = this.scene;
      this.bloom.forEach((t, i) => { this.into(t); this.bind(11, src.tex); gl.uniform2f(u.uPx, 1 / src.w, 1 / src.h); gl.uniform1f(u.uFirst, i ? 0 : (this.hdr ? 1.0 / Math.max(0.5, E.exposure) : 0.7)); this.pass(); src = t; });
      u = this.use(P.up); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = this.bloom.length - 1; i > 0; i--) { const s = this.bloom[i]; this.into(this.bloom[i - 1]); this.bind(11, s.tex); gl.uniform2f(u.uPx, 1 / s.w, 1 / s.h); this.pass(); }
      gl.disable(gl.BLEND);
    }
    const dof = this.dofA && cam.dof && cam.dof[2] > 0.01 ? cam.dof : null;
    if (dof) {
      u = this.use(P.dofPre); this.into(this.dofA); this.bind(11, this.scene.tex);
      gl.uniform2f(u.uNF, near, far); gl.uniform2f(u.uPx, 1 / this.w, 1 / this.h); gl.uniform4fv(u.uDof, dof); this.pass();
      u = this.use(P.dof); this.into(this.dofB); this.bind(11, this.dofA.tex);
      gl.uniform2f(u.uPx, 1 / this.dofA.w, 1 / this.dofA.h); gl.uniform1f(u.uMaxR, Math.max(2, this.dofA.h * 0.012)); this.pass();
    }
    u = this.use(P.comp); this.into(this.ldr);
    this.bind(8, dof ? this.dofB.tex : this.black); gl.uniform4fv(u.uDof, dof || ZERO4); gl.uniform2f(u.uNF, near, far); gl.uniform1f(u.uGI, q.gi ? 0.5 : 0);
    this.bind(11, this.scene.tex); this.bind(12, this.aoT?.tex || this.white); this.bind(13, volOn ? this.volT.tex : this.black); this.bind(14, this.bloom[0]?.tex || this.black);
    gl.uniform4f(u.uK, E.exposure, this.bloom.length ? (E.bloom ?? 0.08) : 0, this.aoT ? 0.8 : 0, volOn ? 1 : 0);
    gl.uniform4fv(u.uGrade, E.grade); gl.uniform3fv(u.uLift, E.lift); gl.uniform3fv(u.uGain, E.gain); gl.uniform3fv(u.uShadowT, E.shadowT);
    gl.uniform4fv(u.uFx, E.fx); gl.uniform4f(u.uFx2, E.time % 100, E.vhs || 0, E.aber || 0, E.white || 0); gl.uniform3fv(u.uFlashCol, E.flashCol || [1, 1, 1]);
    gl.uniform2f(u.uPx, 1 / this.w, 1 / this.h); this.pass();
    if (this.ldr) { u = this.use(P.fxaa); this.into(null); this.bind(11, this.ldr.tex); gl.uniform2f(u.uPx, 1 / this.w, 1 / this.h); this.pass(); }
    for (let i = 10; i < 15; i++) this.bind(i, this.white);
    gl.bindVertexArray(null);
  }
  // world -> css pixels; returns [x, y, visible]
  project(x, y, z, out = [0, 0, 0]) {
    const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    out[0] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * this.canvas.clientWidth;
    out[1] = (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * this.canvas.clientHeight;
    out[2] = w > 0 ? 1 : 0; return out;
  }
}
