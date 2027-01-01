// Frame orchestration: terrain, sky, clouds, post.
import { createGL, program, texture, target, FULLSCREEN_VS } from './gl.js';
import { TRANS_FS, MULTI_FS } from './atmo.js';
import * as SH from './shaders.js';
import { CLOUD_FS, CLOUD_BLUR_FS } from './cloud.js';
import { makeDetail, makeVolume } from './texgen.js';
import { perspective, viewRot, mul, invert, frustumPlanes } from './mat.js';
import { G, GV, PAD, gridIndices, VSTRIDE } from './field.js';
import { A, B, R_MEAN, clamp, smooth, dot, cross, norm, madd, sub, tileSizeM } from './geo.js';
import { T } from './tuning.js';
import { splitDist } from './terrain.js';
import { Trees } from './trees.js';

export const QUALITY = {
  test: { name: 'low', label: 'minimal', lite: true, S: 32, C: 64, split: 1.3, scale: 0.5, maxPix: 0.16e6, atmScale: 0.3, atmSteps: 6, cloudScale: 0.3, cloudSteps: 0, bloom: false, fxaa: false, cheap: true, cache: 200, maxLevel: 15, shadow: 0, trees: 0, workers: 2, sourceCache: 24 },
  low: { name: 'low', lite: true, workers: 2, sourceCache: 32, S: 32, C: 128, split: 1.7, scale: 0.75, maxPix: 0.6e6, atmScale: 0.35, atmSteps: 8, cloudScale: 0.35, cloudSteps: 0, bloom: false, fxaa: false, cheap: true, cache: 260, maxLevel: 17, shadow: 0, trees: 0 },
  medium: { name: 'medium', workers: 3, sourceCache: 40, S: 64, C: 128, split: 2.0, scale: 0.8, maxPix: 1.2e6, atmScale: 0.5, atmSteps: 12, cloudScale: 0.4, cloudSteps: 14, bloom: true, fxaa: true, cheap: true, cache: 380, maxLevel: 18, shadow: 1024, trees: 0.5 },
  high: { name: 'high', workers: 4, sourceCache: 56, S: 64, C: 256, split: 2.3, scale: 1, maxPix: 2.4e6, atmScale: 0.5, atmSteps: 16, cloudScale: 0.5, cloudSteps: 24, bloom: true, fxaa: true, cheap: false, cache: 520, maxLevel: 19, shadow: 2048, trees: 1 },
  ultra: { name: 'ultra', workers: 6, sourceCache: 80, S: 128, C: 256, split: 2.6, scale: 1, maxPix: 4.2e6, atmScale: 0.5, atmSteps: 24, cloudScale: 0.75, cloudSteps: 40, bloom: true, fxaa: true, cheap: false, cache: 600, maxLevel: 19, shadow: 4096, trees: 1 },
};

const RG = 6360;
const DETAIL_PERIOD = 65536;

export class Renderer {
  constructor(canvas, quality, opts = {}) {
    const gl = (this.gl = createGL(canvas, opts));
    if (!gl) throw new Error('webgl2');
    if (!gl.caps.float) throw new Error('This graphics device cannot render to floating-point targets.');
    this.canvas = canvas;
    this.q = quality;
    this.reversed = !!gl.caps.clip && !opts.logz;
    this.defs = this.reversed ? {} : { LOGZ: 1 };
    if (this.reversed) gl.caps.clip.clipControlEXT(gl.caps.clip.LOWER_LEFT_EXT, gl.caps.clip.ZERO_TO_ONE_EXT);
    this.logC = 1 / Math.log2(1 + 2e8);
    this.vao = gl.createVertexArray();
    this.dynScale = 1;
    this.exposure = 1;
    this.sunE = [11, 10.8, 10.5];
    this.buildStatic();
    if (quality.trees) { this.trees = new Trees(this); this.drawShadowExtra = (f, m, i) => this.trees.shadow(f, m, i); }
  }
  prog(vs, fs, extra = {}) { return program(this.gl, vs, fs, { ...this.defs, ...extra }); }
  full() { this.gl.bindVertexArray(this.vao); this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }

  buildStatic() {
    const gl = this.gl, q = this.q;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    // atmosphere tables
    this.transT = target(gl, 256, 64);
    this.transT.bind(); this.prog(FULLSCREEN_VS, TRANS_FS).use(); this.full();
    this.multiT = target(gl, 32, 32);
    this.multiT.bind(); this.prog(FULLSCREEN_VS, MULTI_FS).use().set('uTrans', this.transT.tex); this.full();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.detail = makeDetail(gl, q.cheap ? 256 : 512);
    this.noise3 = makeVolume(gl, q.name === 'low' ? 32 : 64);

    const cheap = q.cheap ? { CHEAP: 1 } : {};
    this.pTerrain = this.prog(SH.TERRAIN_VS, SH.TERRAIN_FS, q.shadow ? { ...cheap, SHADOWS: 1 } : cheap);
    if (q.shadow) {
      this.pShadow = program(gl, SH.SHADOW_VS, SH.SHADOW_FS);
      const S = q.shadow;
      this.shadowTex = texture(gl, S * 2, S, { internal: gl.DEPTH_COMPONENT24, filter: gl.LINEAR });
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      this.shadowFb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
      gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.shadowVP = new Float32Array(32);
    }
    this.pAtmo = this.prog(FULLSCREEN_VS, SH.ATMO_FS);
    this.pCloud = this.prog(FULLSCREEN_VS, CLOUD_FS, q.cloudSteps ? {} : { SHELL_ONLY: 1 });
    this.pBlur = this.prog(FULLSCREEN_VS, CLOUD_BLUR_FS);
    this.pComp = this.prog(FULLSCREEN_VS, SH.COMPOSITE_FS, q.atmScale < 1 ? { UPSAMPLE: 1 } : {});
    this.pDown = this.prog(FULLSCREEN_VS, SH.BLOOM_DOWN_FS);
    this.pUp = this.prog(FULLSCREEN_VS, SH.BLOOM_UP_FS);
    this.pFinal = this.prog(FULLSCREEN_VS, SH.FINAL_FS, q.fxaa ? { FXAA: 1 } : {});

    // shared grid
    const idx = gridIndices();
    this.nIdx = idx.length;
    this.ibo = gl.createBuffer();
    this.gridVao = gl.createVertexArray();
    gl.bindVertexArray(this.gridVao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const grid = new Float32Array((GV * GV + 4 * GV) * 2);
    for (let j = 0; j < GV; j++) for (let i = 0; i < GV; i++) { grid[(j * GV + i) * 2] = i / G; grid[(j * GV + i) * 2 + 1] = j / G; }
    for (let e = 0; e < 4; e++) for (let k = 0; k < GV; k++) {
      const [i, j] = e === 0 ? [k, 0] : e === 1 ? [G, k] : e === 2 ? [G - k, G] : [0, G - k];
      const o = (GV * GV + e * GV + k) * 2; grid[o] = i / G; grid[o + 1] = j / G;
    }
    const gb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, gb); gl.bufferData(gl.ARRAY_BUFFER, grid, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
    gl.bindVertexArray(null);
  }

  setGlobals(img) {
    const gl = this.gl;
    const load = (im, srgb, single, mips = true) => {
      if (!single && im.width > gl.caps.maxTex) {
        const c = document.createElement('canvas'); c.width = gl.caps.maxTex; c.height = Math.round((im.height * c.width) / im.width);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); im = c;
      }
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      if (single) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, im.width, im.height, 0, gl.RED, gl.UNSIGNED_BYTE, im.data);
      else gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
      if (mips) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (gl.caps.aniso && mips) gl.texParameterf(gl.TEXTURE_2D, gl.caps.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      return t;
    };
    this.g = {
      col: load(img.color, true), mask: load(img.mask, false), night: load(img.night, false, true),
      clouds: load(img.clouds, false, true), sky: load(img.sky, true), moon: load(img.moon, true),
    };
  }

  // GPU side of the terrain cache.
  get tileStore() {
    const gl = this.gl, aniso = this.q.cheap ? 2 : 8;
    return {
      create: (m) => {
        const vb = gl.createBuffer();
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, vb);
        gl.bufferData(gl.ARRAY_BUFFER, m.verts, gl.STATIC_DRAW);
        let fb = null;
        if (m.settle) { fb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fb); gl.bufferData(gl.ARRAY_BUFFER, m.settle, gl.STATIC_DRAW); }
        const col = texture(gl, m.C, m.C, { internal: gl.SRGB8_ALPHA8, data: m.ctex, mips: true, aniso });
        const rel = texture(gl, m.RS, m.RS, { data: m.rel, mips: true });
        return { vb, col, rel, C: m.C, RS: m.RS, fb, trees: m.trees && this.trees ? this.trees.create(m.trees) : null };
      },
      settle: (g) => { if (g.fb) { gl.deleteBuffer(g.fb); g.fb = null; } },
      destroy: (g) => { if (g.fb) gl.deleteBuffer(g.fb); if (g.trees) gl.deleteBuffer(g.trees.b); gl.deleteBuffer(g.vb); gl.deleteTexture(g.col); gl.deleteTexture(g.rel); },
    };
  }

  resize(w, h, dpr) {
    const q = this.q;
    let s = Math.min(dpr, 2) * q.scale * this.dynScale;
    const pix = w * h * s * s;
    if (pix > q.maxPix * this.dynScale) s *= Math.sqrt((q.maxPix * this.dynScale) / pix);
    if (this.fixedSize) s = 1;
    const W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s));
    if (W === this.W && H === this.H) return;
    this.W = W; this.H = H;
    this.canvas.width = W; this.canvas.height = H;
    const gl = this.gl;
    for (const t of [this.tScene, this.tAtm, this.tCloud, this.tCloud2, this.tComp, ...(this.tBloom || [])]) t?.dispose();
    this.tScene = target(gl, W, H, { depthTex: true });
    const aw = Math.ceil(W * q.atmScale), ah = Math.ceil(H * q.atmScale);
    this.tAtm = target(gl, aw, ah, { count: 2 });
    this.tCloud = target(gl, Math.ceil(W * q.cloudScale), Math.ceil(H * q.cloudScale));
    this.tCloud2 = target(gl, this.tCloud.w, this.tCloud.h);
    this.tComp = target(gl, W, H);
    this.tBloom = [];
    if (q.bloom) for (let i = 1; i <= 5; i++) this.tBloom.push(target(gl, Math.max(4, W >> i), Math.max(4, H >> i)));
  }

  camera(cam) {
    const aspect = this.W / this.H;
    const near = clamp(cam.agl * 0.02, 0.05, 2000);
    const P = perspective(cam.fov, aspect, this.reversed ? near : Math.max(near, 0.5), 1e9, this.reversed, cam.shiftX || 0, cam.shiftY || 0);
    const V = viewRot(cam.right, cam.up, cam.fwd);
    const VP = mul(P, V);
    // inverse for ray reconstruction uses a well-conditioned projection
    const P2 = perspective(cam.fov, aspect, 1, 100, false, cam.shiftX || 0, cam.shiftY || 0);
    this.view = { VP, inv: invert(mul(P2, V)), near, frustum: frustumPlanes(mul(P2, V)), VP32: new Float32Array(VP) };
    this.view.inv32 = new Float32Array(this.view.inv);
    return this.view;
  }

  common(p, f) {
    p.use();
    p.set('uTrans', this.transT.tex).set('uMulti', this.multiT.tex);
    p.set('uSun', f.sun).set('uSunE', this.sunE).set('uCamA', f.camA).set('uToA', f.toA).set('uTime', f.time % 3600);
    p.set('uCloudMap', this.g.clouds).set('uNoise3', this.noise3).set('uCloudRot', f.cloudRot).set('uCloudAmt', f.cloudAmt).set('uClear', f.clear || [0, 1, 0, 0]);
    p.set('uInvVP', this.view.inv32).set('uCamFwd', f.cam.fwd).set('uNear', this.view.near).set('uLogC', this.logC);
    p.set('uVP', this.view.VP32);
    return p;
  }

  morph(p, n, k) {
    const par = n.parent && n.parent.gpu && n.level > 2 ? n.parent : null;
    const end = splitDist(n.level - 1, k), start = end * T.morphStartRatio;
    const a = n.arrive ?? 1;
    let f = n.fade && n.gpu.fb ? n.fadeK ?? 1 : 0;
    f = f * f * (3 - 2 * f);
    if (n.fade && n.gpu.fb) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, n.gpu.fb); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 12, 0);
      this.fadeOn = true;
    } else if (this.fadeOn) { this.gl.disableVertexAttribArray(3); this.fadeOn = false; }
    p.set('uMorph', par ? [start, 1 / (end - start), 1 - a * a * (3 - 2 * a), f] : [1e12, 0, 0, f]);
    return par;
  }
  bindShadow(p) {
    if (!this.shadowTex) return;
    p.set('uShadowMap', this.shadowTex).set('uShadowVP', this.shadowVP).set('uShadowP', this.shadowP || [0, 0, 1, 1]);
  }
  // Two stabilised orthographic cascades around the view focus.
  drawShadows(f, k) {
    this.shadowP = [0, 1 / (this.q.shadow || 1), 1, 1];
    if (!this.shadowTex || !f.shadowList) return;
    const gl = this.gl, cam = f.cam, S = this.q.shadow;
    const mu = dot(cam.up0 || norm(cam.pos), f.sun);
    const strength = smooth(0.0, 0.08, mu) * (1 - smooth(60000, 150000, cam.agl));
    if (strength <= 0) return;
    const focusD = Math.min(cam.focusDist || cam.agl * 2, Math.max(cam.agl * 4, 200));
    // quantise extents so texels do not swim while zooming
    const base = 2 ** (Math.round(Math.log2(clamp(Math.max(focusD, cam.agl) * 0.9, 150, 40000)) * 2) / 2);
    const ext = [base, base * 5];
    const L = f.sun;
    const zr = norm(cross(Math.abs(L[1]) < 0.99 ? [0, 1, 0] : [1, 0, 0], L)), yu = cross(L, zr);
    const center = madd(cam.pos, cam.fwd, focusD * 0.6);
    if (this.reversed) gl.caps.clip.clipControlEXT(gl.caps.clip.LOWER_LEFT_EXT, gl.caps.clip.NEGATIVE_ONE_TO_ONE_EXT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.viewport(0, 0, S * 2, S);
    gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    const p = this.pShadow.use();
    gl.bindVertexArray(this.gridVao);
    const list = f.shadowList(center, ext[1] * 1.5 + 20000);
    for (let i = 0; i < 2; i++) {
      const e = ext[i], texel = (2 * e) / S, depth = e * 1.5 + 12000;
      let cx = dot(center, zr), cy = dot(center, yu); const cz = dot(center, L);
      cx = Math.round(cx / texel) * texel; cy = Math.round(cy / texel) * texel;
      const ox = dot(cam.pos, zr) - cx, oy = dot(cam.pos, yu) - cy, oz = dot(cam.pos, L) - cz;
      const m = [zr[0] / e, yu[0] / e, -L[0] / depth, 0, zr[1] / e, yu[1] / e, -L[1] / depth, 0, zr[2] / e, yu[2] / e, -L[2] / depth, 0, ox / e, oy / e, -oz / depth - 0.0005, 1];
      this.shadowVP.set(m, i * 16);
      p.set('uSVP', m);
      gl.viewport(i * S, 0, S, S);
      for (const n of list) {
        const c = n.data.center, v = sub(c, center);
        if (Math.abs(dot(v, zr)) > e + n.r || Math.abs(dot(v, yu)) > e + n.r) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, n.gpu.vb);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VSTRIDE * 4, 0);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, VSTRIDE * 4, 12);
        this.morph(p, n, k);
        p.set('uOffset', sub(c, cam.pos));
        gl.drawElements(gl.TRIANGLES, G * G * 6, gl.UNSIGNED_SHORT, 0);
      }
      this.drawShadowExtra?.(f, m, i);
      p.use(); gl.bindVertexArray(this.gridVao);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindVertexArray(null);
    if (this.reversed) gl.caps.clip.clipControlEXT(gl.caps.clip.LOWER_LEFT_EXT, gl.caps.clip.ZERO_TO_ONE_EXT);
    this.shadowP = [strength, 1 / S, ext[0], ext[1]];
  }

  drawTerrain(f, list, k) {
    const gl = this.gl, p = this.common(this.pTerrain, f), cam = f.cam.pos;
    p.set('uGCol', this.g.col).set('uGMask', this.g.mask).set('uNight', this.g.night).set('uDetail', this.detail);
    p.set('uCloudShadow', f.cloudAmt > 0 ? 0.6 : 0).set('uMisc', [f.nightLift ?? 0.004, f.cityGain ?? 0.5, 0, 0]);
    p.set('uInvR', 1 / R_MEAN).set('uPixAng', (2 * Math.tan(f.cam.fov / 2)) / this.H);
    // Tile texels drop below the 10 km global map beyond this range.
    const g1 = (k * 40075016) / 4096 * (this.q.C - 2 * PAD) * 0.75;
    p.set('uGlobal', [g1 * 0.6, g1 * 1.3]);
    this.bindShadow(p);
    gl.bindVertexArray(this.gridVao);
    p.set('uFCol', this.detail).set('uFRel', this.detail);
    const off = [0, 0, 0], dO = [0, 0, 0];
    for (const n of list) {
      const g = n.gpu, d = n.data, c = d.center;
      off[0] = c[0] - cam[0]; off[1] = c[1] - cam[1]; off[2] = c[2] - cam[2];
      for (let i = 0; i < 3; i++) dO[i] = ((c[i] % DETAIL_PERIOD) + DETAIL_PERIOD) % DETAIL_PERIOD;
      gl.bindBuffer(gl.ARRAY_BUFFER, g.vb);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VSTRIDE * 4, 0);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, VSTRIDE * 4, 12);
      const par = this.morph(p, n, k);
      p.set('uOffset', off).set('uTileO', off).set('uDetailO', dO).set('uUp', d.n).set('uT1', d.T1);
      p.set('uColXf', [(g.C - 2 * PAD) / g.C, PAD / g.C, (g.RS - 1) / g.RS, 0.5 / g.RS]);
      p.set('uCol', g.col).set('uRel', g.rel);
      p.set('uPCol', par ? par.gpu.col : g.col).set('uPRel', par ? par.gpu.rel : g.rel);
      p.set('uPXf', [(n.x & 1) * 0.5, (n.y & 1) * 0.5, 0.5]);
      if (n.fade) p.set('uFCol', n.fade.prev.col).set('uFRel', n.fade.prev.rel);
      gl.drawElements(gl.TRIANGLES, this.nIdx, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }

  render(f, list, k) {
    const gl = this.gl, cam = f.cam;
    f.toA = [RG / A, RG / B, RG / A];
    f.camA = [cam.pos[0] * f.toA[0], cam.pos[1] * f.toA[1], cam.pos[2] * f.toA[2]];
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    if (this.trees) { this.trees.list = list; this.trees.k = k; }
    this.drawShadows(f, k);

    this.tScene.bind();
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1); gl.clearDepth(this.reversed ? 0 : 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(this.reversed ? gl.GEQUAL : gl.LEQUAL);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    this.drawTerrain(f, list, k);
    gl.disable(gl.CULL_FACE);
    this.trees?.draw(f);
    this.drawOpaque?.(f);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);

    this.tAtm.bind();
    this.common(this.pAtmo, f).set('uDepth', this.tScene.depth).set('uSteps', this.q.atmSteps).set('uHaze', f.haze ?? 1).set('uSkyGain', f.skyGain ?? 1);
    this.full();

    const clouds = f.cloudAmt > 0;
    if (clouds) {
      this.tCloud.bind();
      this.common(this.pCloud, f).set('uDepth', this.tScene.depth).set('uSteps', this.q.cloudSteps).set('uPixAng', (2 * Math.tan(cam.fov / 2)) / this.tCloud.h);
      this.full();
      this.cloudOut = this.tCloud.tex;
      if (this.q.cloudSteps && cam.alt < 130000) {
        this.tCloud2.bind();
        this.pBlur.use().set('uTex', this.tCloud.tex).set('uTexel', [1 / this.tCloud.w, 1 / this.tCloud.h]);
        this.full();
        this.cloudOut = this.tCloud2.tex;
      }
    }

    this.tComp.bind();
    this.common(this.pComp, f).set('uScene', this.tScene.tex).set('uDepth', this.tScene.depth)
      .set('uAtmL', this.tAtm.texs[0]).set('uAtmT', this.tAtm.texs[1]).set('uAtmTexel', [1 / this.tAtm.w, 1 / this.tAtm.h])
      .set('uSky', this.g.sky).set('uMoonTex', this.g.moon).set('uClouds', this.cloudOut || this.tCloud.tex).set('uCloudsOn', clouds ? 1 : 0)
      .set('uStarRot', f.starRot).set('uMoon', f.moon).set('uStars', f.stars ?? 0.05);
    this.full();
    this.drawOverlay?.(f);

    if (this.tBloom.length) {
      gl.disable(gl.BLEND);
      let src = this.tComp;
      this.pDown.use().set('uExposure', this.exposure);
      this.tBloom.forEach((t, i) => {
        t.bind(); this.pDown.set('uTex', src.tex).set('uTexel', [1 / src.w, 1 / src.h]).set('uFirst', i ? 0 : 1); this.full(); src = t;
      });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      this.pUp.use();
      for (let i = this.tBloom.length - 1; i > 0; i--) {
        const s = this.tBloom[i]; this.tBloom[i - 1].bind();
        this.pUp.set('uTex', s.tex).set('uTexel', [1 / s.w, 1 / s.h]); this.full();
      }
      gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.W, this.H);
    this.pFinal.use().set('uTex', this.tComp.tex).set('uBloom', this.tBloom[0]?.tex || this.tComp.tex)
      .set('uExposure', this.exposure).set('uBloomAmt', this.tBloom.length ? (f.bloom ?? 0.12) : 0)
      .set('uTexel', [1 / this.W, 1 / this.H]).set('uFade', f.fade || [0, 0, 0, 0]).set('uGrade', f.grade || [0, 0, 0, 0]);
    this.full();
  }
}
