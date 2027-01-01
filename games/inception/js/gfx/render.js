// Forward renderer: shadow-mapped key light, point lights, height fog,
// instanced effects, bloom and a filmic grade.
import { program, target, shadowMap, M4 } from './gl.js';
import * as S from './shaders.js';
import { rng } from '../util.js';

export const QUALITY = {
  min: { scale: 0.5, maxPx: 0.16e6, lights: 2, shadow: 0, bloom: 0, fxaa: false, parts: 0.3, detail: 0 },
  low: { scale: 0.75, maxPx: 0.6e6, lights: 4, shadow: 0, bloom: 3, fxaa: false, parts: 0.5, detail: 1 },
  medium: { scale: 1, maxPx: 1.3e6, lights: 6, shadow: 1024, bloom: 4, fxaa: true, parts: 0.8, detail: 2 },
  high: { scale: 1.5, maxPx: 2.4e6, lights: 8, shadow: 2048, bloom: 5, fxaa: true, soft: true, parts: 1, detail: 2 },
};
const MAXFX = 5000;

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
    this.canvas = canvas; this.qname = q; this.q = QUALITY[q] || QUALITY.medium; this.dyn = 1;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: !!o.preserve, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const Q = this.q;
    const defs = `#define MAXL ${Q.lights}\n` + (Q.shadow ? `#define SHADOW ${Q.shadow}\n` : '') + (Q.soft ? '#define SOFT\n' : '');
    this.pLit = program(gl, S.VS, S.FS, defs);
    this.pSkin = program(gl, S.VS, S.FS, defs + '#define SKIN\n');
    this.pDepth = program(gl, S.DEPTH_VS, S.DEPTH_FS);
    this.pDepthSkin = program(gl, S.DEPTH_VS, S.DEPTH_FS, '#define SKIN\n');
    this.pSky = program(gl, S.SKY_VS, S.SKY_FS);
    this.pFx = program(gl, S.FX_VS, S.FX_FS);
    this.pDown = program(gl, S.SKY_VS, S.DOWN_FS); this.pUp = program(gl, S.SKY_VS, S.UP_FS);
    this.pFinal = program(gl, S.SKY_VS, S.FINAL_FS, Q.fxaa ? '#define FXAA\n' : '');
    for (const p of [this.pLit, this.pSkin, this.pSky]) { gl.useProgram(p.p); gl.uniform1i(p.u.uNoise, 0); if (p.u.uShadow) gl.uniform1i(p.u.uShadow, 1); }
    gl.useProgram(this.pFinal.p); gl.uniform1i(this.pFinal.u.uT, 0); gl.uniform1i(this.pFinal.u.uB, 1);
    this.noise = noiseTex(gl);
    this.black = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.black); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    if (Q.shadow) this.sm = shadowMap(gl, Q.shadow);
    this.empty = gl.createVertexArray();
    this.fx = [this.fxBatch(), this.fxBatch()]; // additive, alpha
    this.I = M4.id(); this.vp = M4.id(); this.view = M4.id(); this.proj = M4.id(); this.svp = M4.id(); this.inv = M4.id();
    this.lp = new Float32Array(Q.lights * 4); this.lc = new Float32Array(Q.lights * 4);
    this.items = []; this.skinned = []; this.lights = [];
    this.w = this.h = 0; this.tris = 0;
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
  upload(mesh) {
    const gl = this.gl;
    if (!mesh.n) return null;
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mesh.buf, 0, mesh.n * 24), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 24, 20);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = 0; i < mesh.n; i++) { const x = mesh.f[i * 6], y = mesh.f[i * 6 + 1], z = mesh.f[i * 6 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    return { vao, vb, ib, count: mesh.idx.length, c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 };
  }
  free(m) { if (!m) return; const gl = this.gl; gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); }

  resize(cw, ch, dpr = 1) {
    let s = Math.min(dpr, 2) * this.q.scale * this.dyn;
    if (this.q.scale > 1) s = Math.min(dpr, this.q.scale) * this.dyn;
    const px = cw * ch * s * s; if (px > this.q.maxPx) s *= Math.sqrt(this.q.maxPx / px);
    if (this.fixed) s = 1;
    const w = Math.max(16, Math.round(cw * s)), h = Math.max(16, Math.round(ch * s));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h;
    this.rt?.free(); this.mips?.forEach(m => m.free());
    this.rt = target(this.gl, w, h, { hdr: this.hdr, depth: true });
    this.mips = [];
    let mw = w >> 1, mh = h >> 1;
    for (let i = 0; i < this.q.bloom && mw > 4 && mh > 4; i++) { this.mips.push(target(this.gl, mw, mh, { hdr: this.hdr })); mw >>= 1; mh >>= 1; }
  }

  begin(cam) {
    this.cam = cam; this.items.length = 0; this.skinned.length = 0; this.lights.length = 0; this.fx[0].n = this.fx[1].n = 0;
    M4.persp(cam.fov, this.w / this.h, cam.near || 0.5, cam.far || 1500, this.proj);
    if (cam.shift) this.proj[9] = cam.shift; // off-axis lens: more sky, verticals stay true
    M4.look(cam.eye, cam.at, cam.up || [0, 1, 0], this.view);
    M4.mul(this.proj, this.view, this.vp);
    // frustum planes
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
    if (!vis && !(this.sm && o?.cast !== false && !M && Math.abs(mesh.c[0] - this.cam.at[0]) < mesh.r + 30)) return;
    this.items.push({ mesh, M, o, vis });
  }
  skin(mesh, bones, o) { if (mesh) this.skinned.push({ mesh, bones, o }); }
  light(x, y, z, r, cr, cg, cb) { this.lights.push([x, y, z, r, cr, cg, cb]); }

  project(x, y, z, out = [0, 0, 0]) {
    const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    out[0] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * 0.5 + 0.5; out[1] = 0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5; out[2] = w; return out;
  }

  env(p, E) {
    const gl = this.gl, u = p.u;
    gl.useProgram(p.p);
    const v3 = (n, v) => u[n] && gl.uniform3f(u[n], v[0], v[1], v[2]);
    v3('uSkyTop', E.skyTop); v3('uSkyMid', E.skyMid); v3('uSkyHor', E.skyHor); v3('uSunDir', E.sunDir); v3('uSunCol', E.sunCol); v3('uSunGlow', E.sunGlow);
    v3('uEye', this.cam.eye); v3('uAmbSky', E.ambSky); v3('uAmbGround', E.ambGround); v3('uFogCol', E.fogCol); v3('uFogSun', E.fogSun);
    v3('uCloudCol', E.cloudCol || E.fogCol); v3('uBelow', E.below || E.fogCol);
    if (u.uTime) gl.uniform1f(u.uTime, E.time); if (u.uCloud) gl.uniform1f(u.uCloud, E.cloud || 0);
    if (u.uSunSize) gl.uniform1f(u.uSunSize, E.sunSize || 0);
    if (u.uFog) gl.uniform4fv(u.uFog, E.fog);
    if (u.uMisc) gl.uniform4fv(u.uMisc, E.misc);
    if (u.uFade) gl.uniform4f(u.uFade, 0, 0, E.envRefl ?? 1, E.fgDark || 0);
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, this.vp);
    if (u.uSVP) gl.uniformMatrix4fv(u.uSVP, false, this.svp);
    if (u.uNL) { gl.uniform1i(u.uNL, this.nl); gl.uniform4fv(u.uLP, this.lp); gl.uniform4fv(u.uLC, this.lc); }
  }
  obj(p, o) {
    const gl = this.gl, t = o?.tint, r = o?.rim;
    gl.uniform4f(p.u.uTint, t ? t[0] : 0, t ? t[1] : 0, t ? t[2] : 0, o?.alpha ?? 1);
    if (p.u.uHaze) gl.uniform1f(p.u.uHaze, o?.haze ?? 1);
    if (p.u.uRim) gl.uniform4f(p.u.uRim, r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0, r ? r[3] : 0);
  }

  render(E) {
    const gl = this.gl, cam = this.cam;
    this.tris = 0;
    // nearest lights
    const L = this.lights, at = cam.focus || cam.at;
    for (const l of L) l[7] = Math.hypot(l[0] - at[0], l[1] - at[1]) - l[3] * 0.5 - (l[8] || 0);
    L.sort((a, b) => a[7] - b[7]);
    this.nl = Math.min(L.length, this.q.lights);
    for (let i = 0; i < this.nl; i++) { const l = L[i]; this.lp.set([l[0], l[1], l[2], l[3]], i * 4); this.lc.set([l[4], l[5], l[6], 1], i * 4); }

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
    if (this.sm) {
      const R = E.shadowR || 26, d = E.sunDir, c = E.shadowC || at;
      // snap to texels to stop shimmering
      const texel = (2 * R) / this.sm.n;
      const view = M4.look([d[0] * 80, d[1] * 80, d[2] * 80], [0, 0, 0], Math.abs(d[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
      const cx = view[0] * c[0] + view[4] * c[1] + view[8] * c[2] + view[12], cy = view[1] * c[0] + view[5] * c[1] + view[9] * c[2] + view[13], cz = view[2] * c[0] + view[6] * c[1] + view[10] * c[2] + view[14];
      const sx = Math.round(cx / texel) * texel, sy = Math.round(cy / texel) * texel;
      M4.mul(M4.ortho(sx - R, sx + R, sy - R, sy + R, -cz - 70, -cz + 70), view, this.svp);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sm.fb); gl.viewport(0, 0, this.sm.n, this.sm.n); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.CULL_FACE);
      if (E.shadows !== false) {
        gl.useProgram(this.pDepth.p); gl.uniformMatrix4fv(this.pDepth.u.uVP, false, this.svp);
        for (const it of this.items) {
          if (it.o?.cast === false || it.mesh.nocast) continue;
          if (!it.M && Math.hypot(it.mesh.c[0] - c[0], it.mesh.c[1] - c[1]) > it.mesh.r + R * 1.5) continue;
          gl.uniformMatrix4fv(this.pDepth.u.uM, false, it.M || this.I); gl.bindVertexArray(it.mesh.vao); gl.drawElements(gl.TRIANGLES, it.mesh.count, gl.UNSIGNED_INT, 0);
        }
        gl.useProgram(this.pDepthSkin.p); gl.uniformMatrix4fv(this.pDepthSkin.u.uVP, false, this.svp);
        for (const s of this.skinned) { if (s.o?.alpha < 0.5) continue; gl.uniformMatrix4fv(this.pDepthSkin.u.uBones, false, s.bones); gl.bindVertexArray(s.mesh.vao); gl.drawElements(gl.TRIANGLES, s.mesh.count, gl.UNSIGNED_INT, 0); }
      }
      gl.enable(gl.CULL_FACE);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rt.fb); gl.viewport(0, 0, this.w, this.h);
    gl.clear(gl.DEPTH_BUFFER_BIT | (E.noSky ? gl.COLOR_BUFFER_BIT : 0));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.noise);
    if (this.sm) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.sm.tex); }

    // opaque
    let p = this.pLit; this.env(p, E); this.obj(p, null); let dirty = false;
    for (const it of this.items) {
      if (!it.vis) continue;
      gl.uniformMatrix4fv(p.u.uM, false, it.M || this.I);
      if (it.o || dirty) { this.obj(p, it.o); dirty = !!it.o; }
      if (it.o?.two) gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(it.mesh.vao); gl.drawElements(gl.TRIANGLES, it.mesh.count, gl.UNSIGNED_INT, 0); this.tris += it.mesh.count / 3;
      if (it.o?.two) gl.enable(gl.CULL_FACE);
    }
    if (this.skinned.length) {
      p = this.pSkin; this.env(p, E);
      for (const s of this.skinned) { this.obj(p, s.o); gl.uniformMatrix4fv(p.u.uBones, false, s.bones); gl.bindVertexArray(s.mesh.vao); gl.drawElements(gl.TRIANGLES, s.mesh.count, gl.UNSIGNED_INT, 0); this.tris += s.mesh.count / 3; }
    }
    gl.disable(gl.CULL_FACE);
    // sky behind everything
    if (!E.noSky) {
      gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
      this.env(this.pSky, E); M4.inv(this.vp, this.inv); gl.uniformMatrix4fv(this.pSky.u.uInvVP, false, this.inv);
      gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthFunc(gl.LESS);
    }
    // effects
    gl.depthMask(false); gl.enable(gl.BLEND);
    gl.useProgram(this.pFx.p);
    const v = this.view;
    gl.uniformMatrix4fv(this.pFx.u.uVP, false, this.vp); gl.uniform3f(this.pFx.u.uRight, v[0], v[4], v[8]); gl.uniform3f(this.pFx.u.uUp, v[1], v[5], v[9]); gl.uniform1f(this.pFx.u.uTime, E.time);
    for (const k of [1, 0]) {
      const B = this.fx[k]; if (!B.n) continue;
      if (k) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(B.vao); gl.bindBuffer(gl.ARRAY_BUFFER, B.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, B.d, 0, B.n * 16);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, B.n);
    }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.bindVertexArray(this.empty); gl.activeTexture(gl.TEXTURE0);

    // bloom
    if (this.mips.length) {
      gl.useProgram(this.pDown.p);
      let src = this.rt;
      this.mips.forEach((m, i) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb); gl.viewport(0, 0, m.w, m.h); gl.bindTexture(gl.TEXTURE_2D, src.tex);
        gl.uniform2f(this.pDown.u.uPx, 1 / src.w, 1 / src.h); gl.uniform1f(this.pDown.u.uThr, i ? 0 : (this.hdr ? E.bloomThr ?? 1.0 : 0.7));
        gl.drawArrays(gl.TRIANGLES, 0, 3); src = m;
      });
      gl.useProgram(this.pUp.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = this.mips.length - 1; i > 0; i--) {
        const s = this.mips[i], d = this.mips[i - 1];
        gl.bindFramebuffer(gl.FRAMEBUFFER, d.fb); gl.viewport(0, 0, d.w, d.h); gl.bindTexture(gl.TEXTURE_2D, s.tex);
        gl.uniform2f(this.pUp.u.uPx, 1 / s.w, 1 / s.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h);
    const u = this.pFinal.u, post = E.post;
    gl.useProgram(this.pFinal.p);
    gl.bindTexture(gl.TEXTURE_2D, this.rt.tex); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.mips[0]?.tex || this.black); gl.activeTexture(gl.TEXTURE0);
    gl.uniform4f(u.uG, post.exposure, post.bloom, post.sat, post.vig);
    gl.uniform3fv(u.uLift, post.lift); gl.uniform3fv(u.uGain, post.gain);
    gl.uniform4f(u.uFx, post.fade || 0, post.flash || 0, post.aberr || 0, post.warp || 0);
    gl.uniform4f(u.uFx2, post.hurt || 0, E.time % 100, post.grain ?? 0.025, post.contrast ?? 0.3);
    gl.uniform3fv(u.uFlashCol, post.flashCol || [1, 1, 1]);
    gl.uniform2f(u.uPx, 1 / this.w, 1 / this.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
