import { program, mesh, target, perspective, lookAt, mul, invert, model, v3, rng } from './gl.js';
import * as S from './shaders.js';
import { LAYOUT } from './geo.js';
import { buildWorld, surfaceMap, hazeMap, lin } from './world.js';
import * as M from './models.js';
import { Batch, K } from './fx.js';
import { THEMES } from './themes.js';
import { place, jetAngle, jetPhase, jetOn } from './physics.js';
import { SIM } from './tuning.js';

const HOLE_EXTENT = 11; // in Schwarzschild radii; shadow radius is 2.6
const SHADOW = 2.6;
export const PLAYER_COLORS = [0x35c8ff, 0xff5d73, 0xffc233, 0x7dff6a, 0xc77dff, 0xff8a3d, 0x2dffc8, 0xff7de0];

export class Renderer {
  constructor(canvas, { quality = 'auto', preserve = false } = {}) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: preserve, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl; this.canvas = canvas;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
    this.soft = /swiftshader|llvmpipe|software|basic render/i.test(name);
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    if (this.hdr) {
      const probe = target(gl, 4, 4, { hdr: true });
      gl.bindFramebuffer(gl.FRAMEBUFFER, probe.fbo);
      this.hdr = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); probe.free();
    }
    this.qualityMode = quality;
    this.scale = 1;
    this.level = quality === 'low' ? 0 : quality === 'high' ? 2 : this.soft ? 0 : 1;
    if (quality === 'high' || quality === 'ultra') this.level = 2;

    const P = (vs, fs, d) => program(gl, vs, fs, d);
    this.pSky = P(S.FULL_VS, S.SKY_FS);
    this.pBakeSky = P(S.FULL_VS, S.BAKE_SKY_FS);
    this.pBakeHole = P(S.FULL_VS, S.BAKE_HOLE_FS);
    this.pHole = P(S.HOLE_VS, S.HOLE_FS);
    this.pLit = P(S.LIT_VS, S.LIT_FS);
    this.pGrid = P(S.GRID_VS, S.GRID_FS);
    this.pFx = P(S.FX_VS, S.FX_FS);
    this.pDown = P(S.FULL_VS, S.DOWN_FS);
    this.pUp = P(S.FULL_VS, S.UP_FS);
    this.pPost = P(S.FULL_VS, S.POST_FS);
    this.empty = gl.createVertexArray();
    this.noise = this.makeNoise();
    this.fx = new Batch(gl);
    this.fxTop = new Batch(gl, 6000);
    this.skies = {};
    this.luts = new Map();
    this.ident = model(new Float32Array(16), 0, 0, 0);
    this.mm = new Float32Array(16);
    this.models = {
      ball: this.upload(M.ballModel()), mote: this.upload(M.moteModel()), comet: this.upload(M.cometModel()),
    };
    const f = M.flagModel();
    this.models.pole = this.upload(f.pole); this.models.cloth = this.upload(f.cloth); this.models.cup = this.upload(f.cup);
    this.golfers = [];
    this.cam = { eye: [0, -1000, 1000], at: [0, 0, 0], fov: 0.7, right: [1, 0, 0], up: [0, 1, 0], back: [0, 0, 1], vp: this.ident, shiftX: 0, shiftY: 0, roll: 0 };
    this.time = 0;
    this.post = { exposure: 1.0, bloom: 0.4, fade: 1, flash: [1, 1, 1, 0], abberr: 0, desat: 0 };
    this.w = 1; this.h = 1;
    this.frameAvg = 16; this.slowT = 0;
  }

  upload(g) { return mesh(this.gl, g.data, LAYOUT, g.index); }
  golfer(i) {
    i %= PLAYER_COLORS.length;
    if (!this.golfers[i]) {
      const p = M.golferParts(PLAYER_COLORS[i]);
      this.golfers[i] = { body: this.upload(p.body), head: this.upload(p.head), arms: this.upload(p.arms), pad: this.upload(M.hoverPad(PLAYER_COLORS[i])), color: lin(PLAYER_COLORS[i]) };
    }
    return this.golfers[i];
  }

  makeNoise() {
    const gl = this.gl, N = 256, r = rng(7), base = new Uint8Array(N * N), d = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) base[i] = r() * 256;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      d[i * 4] = base[i]; d[i * 4 + 1] = base[((y + 17) & 255) * N + ((x + 37) & 255)]; d[i * 4 + 2] = r() * 256; d[i * 4 + 3] = 255;
    }
    return this.texture(d, N, N, gl.REPEAT);
  }
  texture(d, w, h, wrap) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE);
    return t;
  }
  bind(unit, tex, loc) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); if (loc) gl.uniform1i(loc, unit); }
  fullscreen(t) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(0, 0, t ? t.w : this.canvas.width, t ? t.h : this.canvas.height);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  setQuality(q) {
    this.qualityMode = q;
    this.level = q === 'low' ? 0 : q === 'high' ? 2 : this.soft ? 0 : 1;
    this.scale = 1; this.resize(true);
  }
  resize(force) {
    const cw = this.canvas.clientWidth || innerWidth, ch = this.canvas.clientHeight || innerHeight;
    const dpr = this.fixedDpr || Math.min(devicePixelRatio || 1, 2);
    const cap = this.fixedDpr ? 1e9 : [0.55e6, 1.5e6, 3.7e6][this.level] * (this.soft && this.qualityMode === 'auto' ? 0.6 : 1);
    const ratio = Math.min(dpr, Math.sqrt(cap / (cw * ch))) * this.scale;
    const w = Math.max(2, Math.round(cw * ratio)), h = Math.max(2, Math.round(ch * ratio));
    this.cw = cw; this.ch = ch;
    if (!force && w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.canvas.width = w; this.canvas.height = h;
    const gl = this.gl;
    this.rt?.free(); this.mips?.forEach(m => m.free());
    if (this.msaa) { gl.deleteFramebuffer(this.msaa.fbo); this.msaa.rbs.forEach(r => gl.deleteRenderbuffer(r)); this.msaa = null; }
    this.rt = target(gl, w, h, { hdr: this.hdr, depth: true });
    if (this.level >= 1 && !this.soft || this.forceMsaa) {
      const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
      const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      const c = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, c);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, this.hdr ? gl.RGBA16F : gl.RGBA8, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
      const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) this.msaa = { fbo, rbs: [c, d] };
      else { gl.deleteFramebuffer(fbo); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    this.mips = [];
    let mw = w >> 1, mh = h >> 1;
    const n = this.level === 0 ? 4 : 6;
    for (let i = 0; i < n && mw > 4 && mh > 4; i++) { this.mips.push(target(gl, mw, mh, { hdr: this.hdr })); mw >>= 1; mh >>= 1; }
  }
  // Dynamic resolution: trade pixels for frame rate.
  adapt(dt) {
    if (this.qualityMode !== 'auto' || this.fixedDpr) return;
    this.frameAvg += (dt * 1000 - this.frameAvg) * 0.05;
    this.slowT += dt;
    if (this.slowT < 2) return;
    if (this.frameAvg > 26 && this.scale > 0.55) { this.scale = Math.max(0.55, this.scale - 0.15); this.slowT = 0; this.frameAvg = 18; this.resize(); this.dropped = (this.dropped || 0) + 1; }
    else if (this.frameAvg < 15 && this.scale < 1 && this.slowT > 6 && (this.dropped || 0) < 4) { this.scale = Math.min(1, this.scale + 0.1); this.slowT = 0; this.resize(); }
  }

  sky(name) {
    if (this.skies[name]) return this.skies[name];
    const gl = this.gl, T = THEMES[name];
    const w = this.level === 0 ? 768 : 1536;
    const t = target(gl, w, w / 2);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    const u = this.pBakeSky.use();
    this.bind(0, this.noise, u.uNoise);
    gl.uniform3fv(u.uA, T.nebula); gl.uniform3fv(u.uB, T.nebula2); gl.uniform3fv(u.uDeep, lin(T.sky[1]).map(v => v * 0.5));
    gl.uniform1f(u.uSeed, Object.keys(THEMES).indexOf(name) * 3.7 + 1.3);
    this.fullscreen(t);
    return (this.skies[name] = t);
  }

  lut(elev) {
    // quantise elevation; 1.5 degree buckets
    const step = this.level === 0 ? 4 : 1.5;
    const key = Math.round((elev * 180) / Math.PI / step);
    let L = this.luts.get(key);
    if (L) { L.used = this.time; return L; }
    const gl = this.gl, n = this.level === 0 ? 160 : this.level === 1 ? 288 : 448;
    if (this.luts.size > 10) {
      let oldK, old = Infinity;
      for (const [k, v] of this.luts) if (v.used < old) { old = v.used; oldK = k; }
      const o = this.luts.get(oldK); this.luts.delete(oldK);
      L = o.a.w === n ? o : (o.a.free(), o.b.free(), null);
    }
    L ||= { a: target(gl, n, n, { hdr: true }), b: target(gl, n, n, { hdr: true }) };
    L.used = this.time; L.elev = (key * step * Math.PI) / 180;
    const prev = gl.getParameter(gl.FRAMEBUFFER_BINDING), vp = gl.getParameter(gl.VIEWPORT);
    const blend = gl.isEnabled(gl.BLEND), depth = gl.isEnabled(gl.DEPTH_TEST);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    const u = this.pBakeHole.use();
    gl.uniform1f(u.uElev, Math.max(0.03, L.elev)); gl.uniform1f(u.uExtent, HOLE_EXTENT);
    gl.uniform1i(u.uWhich, 0); this.fullscreen(L.a);
    gl.uniform1i(u.uWhich, 1); this.fullscreen(L.b);
    gl.bindFramebuffer(gl.FRAMEBUFFER, prev); gl.viewport(...vp);
    if (blend) gl.enable(gl.BLEND); if (depth) gl.enable(gl.DEPTH_TEST);
    this.luts.set(key, L);
    return L;
  }

  setCourse(c, index = 0) {
    const gl = this.gl;
    if (this.course === c) return;
    this.freeCourse();
    this.course = c;
    const tname = c.def.theme || 'amber';
    const T = (this.T = THEMES[tname]);
    this.skyTex = this.sky(tname);
    const W = buildWorld(c, T, index + 1);
    this.world = this.upload(W.geo);
    const sm = surfaceMap(c, this.level === 0 ? 5 : 3);
    this.surf = this.texture(sm.data, sm.W, sm.H); this.surfRect = sm.rect;
    const hm = hazeMap(c); this.haze = this.texture(hm.data, hm.W, hm.H);
    // grid
    const ext = 500, cell = this.level === 0 ? 50 : 28;
    const nx = Math.ceil((c.w + ext * 2) / cell), ny = Math.ceil((c.h + ext * 2) / cell);
    const gv = new Float32Array((nx + 1) * (ny + 1) * 2), gi = new Uint32Array(nx * ny * 6);
    for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { gv[k++] = -c.hw - ext + (i / nx) * (c.w + ext * 2); gv[k++] = -c.hh - ext + (j / ny) * (c.h + ext * 2); }
    for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; gi.set([a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1], k); k += 6; }
    this.grid = mesh(gl, gv, [[0, 2]], gi);

    this.owned = [];
    const own = g => { const m = this.upload(g); this.owned.push(m); return m; };
    this.bodyModels = c.bodies.map(b => b.kind === 'hole' ? null : own(b.kind === 'moon' ? M.planetModel(b.r, b.look, T) : M.starModel(b.r, b.kind)));
    const rockCache = [0, 1, 2].map(i => own(M.rockModel(1, 40 + i * 7 + index, T)));
    this.rockModels = c.rocks.map((r, i) => r.kind === 'bumper' ? own(M.bumperModel(r.r)) : rockCache[i % 3]);
    this.gateModels = c.gates.map(g => own(M.gateModel(g.r)));
    this.portalModels = c.portals.map((p, i) => [own(M.portalModel(p.r, i % 2 ? 0x9dff5a : 0xff9a2a)), own(M.portalModel(p.r, i % 2 ? 0xff5ad8 : 0x3aa8ff))]);
    const a = Math.atan2(c.cup.y - c.tee.y, c.cup.x - c.tee.x) + 0.5;
    this.stripe = [Math.cos(a), Math.sin(a), 0];
    // ambient drifting motes around wells
    const R = rng(index + 99);
    this.drift = Array.from({ length: this.level === 0 ? 50 : 140 }, () => ({ b: Math.floor(R() * Math.max(1, c.bodies.length)), r: 1.5 + R() * 6, a: R() * 6.28, z: (R() - 0.5) * 20, s: 0.5 + R() }));
    this.courseIndex = index;
    this.setTilt(0);
  }
  // Lean each disk away from the default viewer so its far side arches over the shadow.
  setTilt(viewYaw) {
    this.tiltYaw = viewYaw;
    const c = this.course;
    this.holeTilt = c.bodies.map((b, i) => {
      const d = c.def.bodies[i];
      const t = d.tilt ?? 0.62;
      const roll = d.roll ?? [0.28, -0.35, 0.1, -0.2][(i + this.courseIndex) % 4];
      // viewer sits at -y rotated by viewYaw; "away" is +y rotated likewise
      const az = Math.PI / 2 + viewYaw + roll;
      return v3.norm([Math.sin(t) * Math.cos(az), Math.sin(t) * Math.sin(az), Math.cos(t)]);
    });
  }
  freeCourse() {
    const gl = this.gl;
    this.world?.free(); this.grid?.free(); this.owned?.forEach(m => m.free());
    if (this.surf) gl.deleteTexture(this.surf);
    if (this.haze) gl.deleteTexture(this.haze);
    this.surf = this.haze = null; this.course = null;
  }

  // ---- camera ----
  setCamera(eye, at, fov, up = [0, 0, 1], shiftX = 0, shiftY = 0) {
    const cam = this.cam;
    const L = lookAt(eye, at, up);
    const aspect = this.cw / this.ch;
    const dist = Math.hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]);
    const proj = perspective(fov, aspect, Math.max(5, dist * 0.05), dist * 6 + 6000, shiftX, shiftY);
    Object.assign(cam, { eye, at, fov, right: L.right, up: L.up, back: L.back, view: L.m, proj, dist });
    cam.vp = mul(proj, L.m);
    cam.inv = invert(cam.vp);
    // world units per css pixel at the target distance
    cam.upp = (2 * dist * Math.tan(fov / 2)) / this.ch;
  }
  project(x, y, z = 0) {
    const m = this.cam.vp;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const cx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, cy = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    return { x: (cx * 0.5 + 0.5) * this.cw, y: (0.5 - cy * 0.5) * this.ch, w };
  }
  // screen -> point on plane z
  unproject(sx, sy, z = 0) {
    const nx = (sx / this.cw) * 2 - 1, ny = 1 - (sy / this.ch) * 2, m = this.cam.inv;
    const un = d => { const w = m[3] * nx + m[7] * ny + m[11] * d + m[15]; return [(m[0] * nx + m[4] * ny + m[8] * d + m[12]) / w, (m[1] * nx + m[5] * ny + m[9] * d + m[13]) / w, (m[2] * nx + m[6] * ny + m[10] * d + m[14]) / w]; };
    const a = un(-1), b = un(1);
    const t = (z - a[2]) / (b[2] - a[2] || 1e-6);
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t };
  }

  draw(m, x, y, z, rz = 0, s = 1, rx = 0, ry = 0) {
    this.gl.uniformMatrix4fv(this.pLit.u.uModel, false, model(this.mm, x, y, z, rz, s, rx, ry));
    m.draw();
  }
  drawMat(m, mat) { this.gl.uniformMatrix4fv(this.pLit.u.uModel, false, mat); m.draw(); }
  tint(r = 1, g = 1, b = 1, a = 0) { this.gl.uniform4f(this.pLit.u.uTint, r, g, b, a); }
  flash(f) { this.gl.uniform1f(this.pLit.u.uFlash, f); }

  // ---- frame ----
  // scene: { tick, time, mass, draw(renderer) ... } populated by the caller through hooks
  render(scene) {
    const gl = this.gl, c = this.course, T = this.T, cam = this.cam;
    if (!c || !this.rt) return;
    this.time = scene.time;
    const tick = scene.tick || 0;
    place(c, tick);
    const massK = 1 + (scene.mass || 0) * SIM.massStep;

    // Prepare hole impostors (may bake).
    const holes = [];
    c.bodies.forEach((b, i) => {
      if (b.kind !== 'hole') return;
      const C = [b.x, b.y, 0];
      const toEye = v3.norm(v3.sub(cam.eye, C));
      let n = scene.diskNormal?.[i] || this.holeTilt[i];
      let d = v3.dot(n, toEye);
      let flip = 1;
      if (d < 0) { n = v3.scale(n, -1); d = -d; flip = -1; }
      const elev = Math.asin(Math.min(1, d));
      let rt = v3.cross(n, toEye);
      const rl = Math.hypot(...rt);
      rt = rl < 1e-4 ? cam.right : v3.scale(rt, 1 / rl);
      const up = v3.cross(toEye, rt);
      // azimuth of the canonical x axis in the disk plane
      let ref = v3.cross(n, [0.3, 1, 0.1]); ref = v3.norm(ref);
      const ref2 = v3.cross(n, ref);
      const az = Math.atan2(v3.dot(rt, ref2), v3.dot(rt, ref));
      const grow = 1 + (scene.mass || 0) * 0.025;
      const L = this.hdr ? this.lut(elev) : null;
      holes.push({ b, i, C, rt, up, az, L, rs: (b.r / SHADOW) * grow, flip });
    });

    const fb = this.msaa ? this.msaa.fbo : this.rt.fbo;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, this.w, this.h);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);

    // sky
    let u = this.pSky.use();
    gl.uniformMatrix4fv(u.uInvVP, false, cam.inv);
    gl.uniform3fv(u.uEye, cam.eye); gl.uniform1f(u.uTime, this.time); gl.uniform1f(u.uAspect, this.cw / this.ch);
    gl.uniform1f(u.uSkyGain, (scene.skyGain ?? 0.8) * (T.skyGain || 1));
    const lens = new Float32Array(16); let ln = 0;
    for (const h of holes) {
      if (ln >= 4) break;
      const p = this.project(...h.C); if (p.w <= 0) continue;
      const q = this.project(h.C[0] + cam.up[0] * h.b.r, h.C[1] + cam.up[1] * h.b.r, cam.up[2] * h.b.r);
      lens.set([p.x / this.cw, 1 - p.y / this.ch, Math.max(1e-3, Math.hypot(q.x - p.x, q.y - p.y) / this.ch), 1.6], ln * 4); ln++;
    }
    gl.uniform4fv(u.uLens, lens); gl.uniform1i(u.uLensN, ln);
    this.bind(0, this.skyTex.tex, u.uSky);
    gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);

    // grid (under everything solid)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (scene.grid !== 0) {
      u = this.pGrid.use();
      const wells = new Float32Array(24), wx = new Float32Array(24);
      const nb = Math.min(6, c.bodies.length);
      for (let i = 0; i < nb; i++) {
        const b = c.bodies[i];
        const kind = b.kind === 'hole' ? 0 : b.kind === 'white' ? 2 : b.kind === 'moon' ? 1 : 3;
        const g = b.kind === 'hole' ? b.grip * Math.sqrt(massK) : b.grip;
        const scaleR = b.kind === 'hole' ? b.r : b.r * 0.8;
        wells.set([b.x, b.y, scaleR, b.kind === 'hole' ? b.r * 1.6 : b.kind === 'white' ? -b.r * 0.8 : b.gm > 0 ? b.r * 0.5 : 0.001], i * 4);
        wx.set([g, b.spin, kind, b.reach], i * 4);
      }
      gl.uniformMatrix4fv(u.uVP, false, cam.vp);
      gl.uniform4fv(u.uWells, wells); gl.uniform4fv(u.uWellX, wx); gl.uniform1i(u.uWellN, nb);
      gl.uniform3fv(u.uGridC, T.grid); gl.uniform3fv(u.uGripC, T.grip);
      gl.uniform2f(u.uHalf, c.hw, c.hh); gl.uniform1f(u.uTime, this.time);
      gl.uniform1f(u.uAlpha, scene.grid ?? 1); gl.uniform1f(u.uGridSize, 60);
      gl.uniform1f(u.uHasHaze, c.drift ? 1 : 0);
      this.bind(0, this.noise, u.uNoise); this.bind(1, this.haze || this.noise, u.uHaze);
      this.grid.draw();
    }

    // opaque
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    u = this.pLit.use();
    gl.uniformMatrix4fv(u.uVP, false, cam.vp);
    gl.uniform3fv(u.uEye, cam.eye); gl.uniform1f(u.uTime, this.time);
    gl.uniform3fv(u.uKeyDir, v3.norm(scene.keyDir || [-0.45, -0.35, 0.82]));
    gl.uniform3fv(u.uKey, T.key); gl.uniform3fv(u.uFill, T.fill);
    gl.uniform3fv(u.uTurf, lin(T.turf)); gl.uniform3fv(u.uTurf2, lin(T.turf2)); gl.uniform3fv(u.uGreen, lin(T.green));
    gl.uniform3fv(u.uFringe, lin(T.fringe)); gl.uniform3fv(u.uSand, lin(T.sand)); gl.uniform3fv(u.uIce, lin(T.ice));
    gl.uniform4fv(u.uSurfRect, this.surfRect); gl.uniform2f(u.uCup, c.cup.x, c.cup.y); gl.uniform3fv(u.uStripe, this.stripe);
    const gp = new Float32Array(12), gc = new Float32Array(9);
    c.bodies.filter(b => b.kind !== 'moon').slice(0, 3).forEach((b, i) => {
      gp.set([b.x, b.y, 60, b.kind === 'hole' ? 2.2 : 2.5], i * 4);
      gc.set(b.kind === 'hole' ? v3.mix(T.disk, T.diskHot, 0.3) : b.kind === 'star' ? [1, 0.7, 0.3] : [0.6, 0.75, 1], i * 3);
    });
    gl.uniform4fv(u.uGlowP, gp); gl.uniform3fv(u.uGlowC, gc);
    this.bind(0, this.noise, u.uNoise); this.bind(1, this.surf, u.uSurf);
    this.tint(); this.flash(0);
    this.drawMat(this.world, this.ident);

    this.fx.reset(cam); this.fxTop.reset(cam);
    this.drawProps(c, scene, tick);
    scene.drawSolid?.(this);

    // black holes
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    if (holes.length && this.hdr) {
      u = this.pHole.use();
      gl.uniformMatrix4fv(u.uVP, false, cam.vp);
      this.bind(0, this.noise, u.uNoise);
      gl.uniform1f(u.uExtent, HOLE_EXTENT); gl.uniform1f(u.uTime, this.time);
      for (const h of holes) {
        const look = h.b.look;
        const cool = look === 1 ? [0.25, 0.55, 1.0] : look === 2 ? [0.7, 0.3, 1.0] : look === 3 ? [0.2, 0.9, 0.8] : T.disk;
        const hot = look === 1 ? [0.85, 0.93, 1.0] : look ? [1, 0.92, 1] : T.diskHot;
        gl.uniform3fv(u.uCool, cool); gl.uniform3fv(u.uHot, hot);
        gl.uniform3fv(u.uC, h.C); gl.uniform3fv(u.uR, h.rt); gl.uniform3fv(u.uU, h.up);
        gl.uniform1f(u.uSize, h.rs * HOLE_EXTENT); gl.uniform1f(u.uAz, h.az);
        gl.uniform1f(u.uGain, scene.holeGain ?? 1.0); gl.uniform1f(u.uOuter, c.def.bodies[h.i].disk || 8.5);
        gl.uniform1f(u.uSpin, (h.b.spin < 0 ? 1 : -1) * h.flip * (h.b.spin ? 1.8 : 1));
        gl.uniform1f(u.uPulse, scene.pulse?.[h.i] || 0);
        this.bind(1, h.L.a.tex, u.uLut); this.bind(2, h.L.b.tex, u.uLut2);
        gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    } else for (const h of holes) {
      this.fx.spr(h.C[0], h.C[1], 0, h.b.r * 3, T.disk, 0.8, K.glow);
      this.fx.spr(h.C[0], h.C[1], 0, h.b.r * 1.1, [0, 0, 0], 1, K.disc);
      this.fx.spr(h.C[0], h.C[1], 0, h.b.r * 1.15, T.diskHot, 1, K.ring, 0.08);
    }

    this.drawAmbient(c, scene, tick);
    scene.drawFx?.(this);
    u = this.pFx.use();
    gl.uniformMatrix4fv(u.uVP, false, cam.vp); gl.uniform1f(u.uTime, this.time);
    this.bind(0, this.noise, u.uNoise);
    this.fx.flush();
    gl.disable(gl.DEPTH_TEST);
    this.fxTop.flush();
    gl.depthMask(true); gl.disable(gl.BLEND);

    if (this.msaa) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaa.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.rt.fbo);
      gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    this.postProcess();
  }

  postProcess() {
    const gl = this.gl, P = this.post;
    let u = this.pDown.use(), src = this.rt;
    this.mips.forEach((m, i) => {
      this.bind(0, src.tex, u.uTex); gl.uniform2f(u.uPx, 1 / src.w, 1 / src.h);
      gl.uniform1f(u.uThresh, i === 0 ? (this.hdr ? 1.1 : 0.75) : 0);
      this.fullscreen(m); src = m;
    });
    u = this.pUp.use();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.mips.length - 1; i > 0; i--) {
      const s = this.mips[i];
      this.bind(0, s.tex, u.uTex); gl.uniform2f(u.uPx, 1 / s.w, 1 / s.h);
      this.fullscreen(this.mips[i - 1]);
    }
    gl.disable(gl.BLEND);
    u = this.pPost.use();
    this.bind(0, this.rt.tex, u.uTex); this.bind(1, this.mips[0]?.tex || this.rt.tex, u.uBloom);
    gl.uniform1f(u.uBloomK, P.bloom * (this.level === 0 ? 0.3 : 0.22) * 1.6);
    gl.uniform1f(u.uExposure, P.exposure); gl.uniform1f(u.uTime, this.time); gl.uniform1f(u.uFade, P.fade);
    gl.uniform1f(u.uAbberr, P.abberr); gl.uniform1f(u.uDesat, P.desat); gl.uniform4fv(u.uFlash, P.flash);
    gl.uniform3f(u.uVig, 0.45, 0.42, 0.55);
    this.fullscreen(null);
  }

  drawProps(c, s, tick) {
    const t = this.time, gl = this.gl;
    c.bodies.forEach((b, i) => {
      const m = this.bodyModels[i]; if (!m) return;
      this.draw(m, b.x, b.y, 0, t * 0.05 + i, 1, 0.2, 0.1);
    });
    c.rocks.forEach((r, i) => {
      const hit = s.hits?.['rock' + i] || 0;
      if (hit) this.flash(hit * 0.6);
      if (r.kind === 'bumper') this.draw(this.rockModels[i], r.x, r.y, 0, 0, 1 + hit * 0.25);
      else this.draw(this.rockModels[i], r.x, r.y, 0, t * 0.2 * (i % 2 ? 1 : -1) + i, [r.r, r.r, r.r * 0.85], 0.3 * Math.sin(i), i);
      if (hit) this.flash(0);
    });
    c.gates.forEach((g, i) => {
      const hit = s.hits?.['gate' + i] || 0;
      this.draw(this.gateModels[i], g.x, g.y, 6, t * 0.8, 1 + hit * 0.3);
    });
    c.portals.forEach((p, i) => {
      this.draw(this.portalModels[i][0], p.ax, p.ay, 4, t * 0.5);
      this.draw(this.portalModels[i][1], p.bx, p.by, 4, -t * 0.5);
    });
    // flag
    const lift = s.flagLift || 0;
    this.draw(this.models.cup, c.cup.x, c.cup.y, 0);
    if (!s.noFlag) {
      const fs = s.flagScale || 1;
      const yaw = Math.atan2(this.cam.right[1], this.cam.right[0]) + 0.25;
      this.draw(this.models.pole, c.cup.x, c.cup.y, lift, yaw, fs);
      this.draw(this.models.cloth, c.cup.x, c.cup.y, lift, yaw, fs);
    }
    const got = s.got || 0;
    c.motes.forEach((m, i) => {
      if (got & (1 << i)) return;
      this.draw(this.models.mote, m.x, m.y, 16 + Math.sin(t * 2.5 + i) * 4, t * 2 + i, 1.35);
    });
    if (s.comet && c.comet) this.draw(this.models.comet, c.comet.x, c.comet.y, 18 + Math.sin(t * 3) * 4, t * 1.5, 1.2 + Math.sin(t * 6) * 0.08, 0.9);
  }

  drawAmbient(c, s, tick) {
    const fx = this.fx, t = this.time, T = this.T;
    // beacon over the cup
    if (!s.noFlag) {
      const k = s.beacon ?? 1;
      fx.seg(c.cup.x, c.cup.y, 0, c.cup.x, c.cup.y, 420, 16, 5, [1, 0.75, 0.45], 0.35 * k, 0, K.ribbon);
      const ph = (t * 0.7) % 1;
      fx.ring(c.cup.x, c.cup.y, 1.5, 16 + ph * 34, 2.5, [1, 0.85, 0.6], (1 - ph) * 0.7 * k);
    }
    c.bodies.forEach((b, i) => {
      if (b.kind === 'star') { fx.spr(b.x, b.y, 0, b.r * 3.2, [1, 0.55, 0.18], 0.9); fx.spr(b.x, b.y, 0, b.r * 1.7, [1, 0.8, 0.5], 0.8); }
      if (b.kind === 'white') { fx.spr(b.x, b.y, 0, b.r * 3.2, [0.45, 0.6, 1], 0.55); fx.spr(b.x, b.y, b.r, b.r * 2.6, [0.7, 0.8, 1], 0.35, K.spark, 0, t * 0.2); for (let k = 0; k < 3; k++) { const ph = (t * 0.45 + k / 3) % 1; fx.ring(b.x, b.y, 0, b.r + ph * b.r * 5, 3, [0.6, 0.75, 1], (1 - ph) * 0.4); } }
      if (b.kind === 'pulsar') { fx.spr(b.x, b.y, 0, b.r * 4.5, [0.45, 0.4, 1], 0.6 + 0.2 * Math.sin(t * 20)); fx.spr(b.x, b.y, b.r, b.r * 3, [0.8, 0.8, 1.4], 0.6, K.spark, 0, t * 2); }
      if (b.kind === 'moon') fx.spr(b.x, b.y, -b.r * 0.2, b.r * 1.45, [0.5, 0.6, 0.9], 0.25);
      if (b.kind === 'hole') {
        // slingshot band: a slowly turning dotted orbit on the play plane
        if (s.grid !== 0 && (s.grid ?? 1) > 0.7) {
          const R0 = b.r * SIM.slingRadii, n = 48, dir = b.spin < 0 ? -1 : 1;
          for (let k = 0; k < n; k++) {
            const a0 = (k / n) * 6.2832 + t * 0.15 * dir, a1 = a0 + 0.035;
            fx.seg(b.x + Math.cos(a0) * R0, b.y + Math.sin(a0) * R0, 0, b.x + Math.cos(a1) * R0, b.y + Math.sin(a1) * R0, 0, 2.2, 2.2, [1.2, 1.0, 0.6], 0.4, 0.4, K.hard, 0, true);
          }
        }
      }
    });
    // infalling matter
    if (c.bodies.length) for (const d of this.drift) {
      const b = c.bodies[d.b]; if (b.kind !== 'hole') continue;
      const dir = b.spin < 0 ? -1 : 1;
      const life = ((d.r - 1.5) / 6 + 1 - ((t * 0.03 * d.s) % 1)) % 1;
      const rr = b.kind === 'white' ? 1.2 + (1 - life) * 6 : 1.1 + life * 6;
      const a = d.a + dir * t * d.s * 2.2 / Math.pow(rr, 1.2) * 1.5;
      const R = rr * b.r, a2 = a - dir * 0.25 / rr * 1.5;
      const al = Math.sin(life * Math.PI) * 0.55;
      const col = b.kind === 'hole' ? T.disk : [0.7, 0.8, 1];
      fx.seg(b.x + Math.cos(a2) * R * 1.01, b.y + Math.sin(a2) * R * 1.01, d.z * 0.3, b.x + Math.cos(a) * R, b.y + Math.sin(a) * R, d.z * 0.3, 0.5, 2.2, col, 0, al, K.ribbon, 0, true);
    }
    // orbit tracks
    const seen = new Set();
    for (const o of [...c.rocks, ...c.bodies]) {
      if (!o.orbit) continue;
      const key = `${o.orbit.cx},${o.orbit.cy},${o.orbit.radius}`; if (seen.has(key)) continue; seen.add(key);
      const n = 72, ry = o.orbit.ry ?? o.orbit.radius;
      for (let i = 0; i < n; i += 1) {
        if (i % 2) continue;
        const a0 = (i / n) * 6.2832, a1 = ((i + 1) / n) * 6.2832;
        fx.seg(o.orbit.cx + Math.cos(a0) * o.orbit.radius, o.orbit.cy + Math.sin(a0) * ry, 0, o.orbit.cx + Math.cos(a1) * o.orbit.radius, o.orbit.cy + Math.sin(a1) * ry, 0, 1.6, 1.6, [0.8, 0.85, 1], 0.22, 0.22, K.hard, 0, true);
      }
    }
    for (const [i, m] of c.motes.entries()) {
      if ((s.got || 0) & (1 << i)) continue;
      fx.spr(m.x, m.y, 6, 30, [0.1, 0.6, 1], 0.4 + 0.12 * Math.sin(t * 4 + i));
      const tw = Math.max(0, Math.sin(t * 2.2 + i * 2)); fx.spr(m.x + 6, m.y, 26, 16 * tw, [0.8, 1.3, 1.5], 0.9, K.spark, 0, t);
      fx.ring(m.x, m.y, 0, SIM.moteRadiusU * 0.75, 1.6, [0.2, 0.8, 1], 0.3);
    }
    if (s.comet && c.comet) {
      fx.spr(c.comet.x, c.comet.y, 18, 80, [1, 0.7, 0.2], 0.8);
      fx.spr(c.comet.x, c.comet.y, 18, 60, [1, 0.9, 0.6], 0.6, K.spark, 0, t);
      fx.ring(c.comet.x, c.comet.y, 0, SIM.cometRadiusU, 2.5, [1, 0.75, 0.25], 0.6);
    }
    c.gates.forEach((g, i) => {
      fx.flat(g.x, g.y, 4, g.r * 1.3, [0.2, 1, 0.7], 0.35);
      const ph = (t * 1.5) % 1; fx.ring(g.x, g.y, 6, g.r * (0.3 + ph * 0.7), 3, [0.3, 1, 0.75], (1 - ph) * 0.8);
    });
    c.portals.forEach((p, i) => {
      const A = i % 2 ? [0.5, 1, 0.3] : [1, 0.5, 0.1], B = i % 2 ? [1, 0.3, 0.8] : [0.2, 0.55, 1];
      fx.flat(p.ax, p.ay, 5, p.r * 1.05, A, 1.3, K.swirl, 1); fx.flat(p.bx, p.by, 5, p.r * 1.05, B, 1.3, K.swirl, -1);
      fx.spr(p.ax, p.ay, 8, p.r * 2.2, A, 0.35); fx.spr(p.bx, p.by, 8, p.r * 2.2, B, 0.35);
    });
    for (const j of c.jets) {
      const a = jetAngle(j, tick), on = jetOn(j, tick), cs = Math.cos(a), sn = Math.sin(a);
      let warn = 0;
      if (j.on && !on) { const left = j.on + j.off - jetPhase(j, tick); warn = left < 0.8 ? 1 - left / 0.8 : 0; }
      for (const sg of j.twin ? [1, -1] : [1]) {
        const x1 = j.x + cs * j.len * sg, y1 = j.y + sn * j.len * sg;
        if (on) {
          fx.seg(j.x, j.y, 4, x1, y1, 4, j.width * 1.2, j.width * 2.4, [0.5, 0.25, 1.3], 0.75, 0.25, K.beam, sg, true, 0, j.len / 60);
          fx.seg(j.x, j.y, 6, x1, y1, 6, j.width * 0.5, j.width * 0.9, [0.9, 0.7, 1.6], 0.7, 0.1, K.ribbon, 0, false);
        } else {
          const n = Math.floor(j.len / 30);
          for (let k = 1; k < n; k++) { const r0 = k * 30, r1 = r0 + 14; fx.seg(j.x + cs * r0 * sg, j.y + sn * r0 * sg, 2, j.x + cs * r1 * sg, j.y + sn * r1 * sg, 2, 2 + warn * 3, 2 + warn * 3, [0.8, 0.6, 1.4], 0.18 + warn * 0.9, 0.18 + warn * 0.9, K.hard, 0, true); }
        }
      }
    }
  }
}
