// Forward HDR renderer for Freeflow worlds.
import { GL } from './gl.js';
import * as S from './shaders.js';
import { Post } from './post.js';
import { LightField } from './raytrace.js';
import { Particles, Ribbons, Shells } from './fx.js';
import { m4, mul, perspective, ortho, lookAt, invert, hex, scale, add } from './math.js';
import { buildPropGeometry, rockChunk, terrainGrid, gridNormals, farTerrain } from './scenery.js';
import { loadFfk, loadImage } from './assets.js';
import { BodyKit } from './character.js';
import { AnimLib, MAX_BONES } from './anim.js';

export const QUALITY = {
  min: { scale: 0.5, shadow: 0, bloom: 0, fxaa: false, rays: 0, detail: 0, clouds: 2, trace: 0, reflect: 0, particles: 600, terrainStep: 3, charLod: 2, soft: false, propDetail: 0.4, far: 16, lights: 2 },
  low: { scale: 0.7, shadow: 1024, shadowTaps: 1, bloom: 3, fxaa: false, rays: 0, detail: 0, clouds: 3, trace: 0, reflect: 0, particles: 1500, terrainStep: 2, charLod: 1, soft: false, propDetail: 0.6, far: 24, lights: 4 },
  medium: { scale: 0.85, shadow: 2048, shadowTaps: 4, bloom: 5, fxaa: true, rays: 16, detail: 1, clouds: 4, trace: 128, gi: 8, reflect: 20, particles: 3000, terrainStep: 1, charLod: 1, heroLod: 0, soft: true, propDetail: 0.8, far: 36, lights: 6 },
  high: { scale: 1, shadow: 2048, shadowTaps: 4, bloom: 6, fxaa: true, rays: 24, detail: 1, clouds: 5, trace: 256, gi: 12, reflect: 32, particles: 5000, terrainStep: 1, charLod: 1, heroLod: 0, soft: true, propDetail: 1, far: 48, lights: 8 },
  ultra: { scale: 1, shadow: 4096, shadowTaps: 4, bloom: 6, fxaa: true, rays: 32, detail: 1, clouds: 5, trace: 384, gi: 24, reflect: 48, particles: 6000, terrainStep: 1, charLod: 0, heroLod: 0, soft: true, propDetail: 1.2, far: 64, lights: 8, dpr: 2 },
};

const KIT = new URL('../kit/', import.meta.url).href;
export async function loadKit(base = KIT, onProgress = () => {}) {
  const tex = { skin: 'skin.jpg', skinN: 'skin_n.jpg', m1: 'skin_m1.png', m2: 'skin_m2.jpg', noise: 'noise.png', rock: 'rock.jpg', rockN: 'rock_n.jpg', dirt: 'dirt.jpg', dirtN: 'dirt_n.jpg', grass: 'grass.jpg', grassN: 'grass_n.jpg' };
  const jobs = Object.entries(tex); let done = 0; const total = jobs.length + 2, tick = v => (onProgress(++done / total), v);
  const images = {};
  const [body, anims] = await Promise.all([loadFfk(base + 'body.ffk').then(tick), loadFfk(base + 'anims.ffk').then(tick),
    ...jobs.map(([k, f]) => loadImage(base + f).then(i => { images[k] = i; tick(); }))]);
  return { body: new BodyKit(body), anims: new AnimLib(anims), images };
}

const FRAME_FLOATS = 64 + 4 * 8 + 4 * S.MAX_LIGHTS * 2 + 4;

export class Renderer {
  constructor(canvas, kit, quality = 'high', o = {}) {
    this.G = new GL(canvas, o); this.kit = kit; this.qname = quality; this.q = { ...QUALITY[quality] ?? QUALITY.high, ...o.override };
    const G = this.G, gl = this.gl = G.gl, q = this.q;
    this.adapter = o.adapter ?? null;
    const defs = { SHADOW_TAPS: q.shadowTaps ?? 1, DETAIL: q.detail };
    this.pChar = G.program('char', S.CHAR_VS, S.CHAR_FS, defs);
    this.pCharDepth = G.program('charDepth', S.CHAR_VS, S.DEPTH_FS, { SHADOW: 1 });
    this.pGhost = G.program('ghost', S.CHAR_VS, S.GHOST_FS);
    this.pSky = G.program('sky', S.SKY_VS, S.SKY_FS, { CLOUD_OCT: q.clouds });
    this.pTerr = G.program('terrain', S.TERRAIN_VS, S.TERRAIN_FS, defs);
    this.pProp = G.program('prop', S.PROP_VS, S.PROP_FS, defs);
    this.pPropDepth = G.program('propDepth', S.PROP_VS, S.DEPTH_FS, { SHADOW: 1 });
    this.pDebris = G.program('debris', S.PROP_VS, S.PROP_FS, { ...defs, INSTANCED: 1 });
    this.pWater = G.program('water', S.WATER_VS, S.WATER_FS, { ...defs, RT_REFLECT: q.reflect });
    this.post = new Post(G, q);

    this.frame = new Float32Array(FRAME_FLOATS);
    this.ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferData(gl.UNIFORM_BUFFER, this.frame.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo);
    this.bubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.bubo); gl.bufferData(gl.UNIFORM_BUFFER, MAX_BONES * 48, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, this.bubo);

    const I = kit.images; this.T = {};
    for (const k in I) this.T[k] = G.texture(I[k], { srgb: ['skin', 'rock', 'dirt', 'grass'].includes(k), repeat: !['skin', 'skinN', 'm1', 'm2'].includes(k) });
    this.white = G.solid(255, 255, 255, 255);
    this.noShadow = G.target(1, 1, { color: false, shadow: true }); this.noShadow.bind(); gl.clear(gl.DEPTH_BUFFER_BIT);
    this.shadow = q.shadow ? G.target(q.shadow, q.shadow, { color: false, shadow: true }) : null;

    this.add = new Particles(G, q.particles, true, q.soft); this.alpha = new Particles(G, Math.floor(q.particles / 2), false, q.soft);
    this.ribbons = new Ribbons(G); this.shells = new Shells(G);

    const rc = rockChunk(3); this.debrisBuf = new Float32Array(400 * 8);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, this.debrisBuf.byteLength, gl.DYNAMIC_DRAW); this.debrisVbo = ib;
    this.debris = G.mesh([{ loc: 0, data: rc.pos, size: 3 }, { loc: 1, data: rc.nrm, size: 3 }, { loc: 2, data: rc.col, size: 4 },
      { loc: 4, buf: ib, data: this.debrisBuf, size: 4, stride: 32, divisor: 1 }, { loc: 5, buf: ib, data: this.debrisBuf, size: 4, stride: 32, offset: 16, divisor: 1 }], null, { count: rc.count });
    this.nDebris = 0;

    this.cam = { pos: [0, 2, 8], target: [0, 1, 0], up: [0, 1, 0], fov: 55, near: 0.15, far: 9000 };
    this.view = m4(); this.proj = m4(); this.vp = m4(); this.ivp = m4(); this.lvp = m4();
    this.chars = []; this.ghosts = []; this.lights = []; this.time = 0; this.dyn = 1; this.focus = [0, 0, 0]; this.shadowRange = 22;
    this.skyFx = [0, 0, 0, 0]; this.extra = []; this.models = new Map();
    this.setEnv({});
  }

  // ---------- environment ----------
  setEnv(def) {
    const sky = def.sky ?? {}, g = def.ground ?? {};
    const [el, az] = (sky.sun ?? [40, 200]).map(a => a * Math.PI / 180);
    const sunDir = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
    const sunCol = scale(hex(sky.sunColor ?? '#fff1e0'), (sky.sunPower ?? 3.2) * 1.25);
    const zen = scale(hex(sky.zenith ?? '#4a76a8'), 1.25), hor = scale(hex(sky.horizon ?? '#cfd8dc'), 1.25);
    const low = hex(g.low ?? '#8a7a60'), high = hex(g.high ?? '#9a8a70'), rock = hex(g.rock ?? '#7a6a5a'), dust = hex(g.dust ?? '#b8a890');
    this.env = { sunDir, sunCol, zen, hor, low, high, rock, dust, haze: sky.haze ?? 1, fog: (sky.fog ?? 0.00045) * (sky.haze ?? 1), clouds: sky.clouds ?? 0.4, exposure: sky.exposure ?? 1,
      ambient: sky.ambient ?? 0.75, bounce: scale(add(scale(low, 0.5), scale(sunCol, 0.06)), 1.6), tex: g.texture ?? 'desert', dark: 0 };
    this.post.fx.exposure = this.env.exposure; this.post.fx.rayCol = scale(sunCol, 0.25);
  }

  async setArena(arena, core) {
    this.clearArena();
    const G = this.G, gl = this.gl, def = arena.def, q = this.q;
    this.setEnv(def);
    const A = this.arena = { data: arena, core };
    const mk = g => G.mesh([{ loc: 0, data: g.pos, size: 3, dynamic: true }, { loc: 1, data: g.nrm, size: 3, dynamic: true }, { loc: 2, data: g.scorch, size: 1, dynamic: true }], g.idx);
    A.step = arena.n > 200 ? q.terrainStep : Math.max(1, q.terrainStep - 1);
    A.grid = terrainGrid(arena.n, arena.size, arena.heights, A.step); gridNormals(A.grid); A.mesh = mk(A.grid);
    A.far = farTerrain(arena.fn, arena.size, 7000, q.far, q.far > 40 ? 64 : q.far > 20 ? 40 : 20); A.farMesh = mk(A.far);
    const groundAt = (x, z) => this.groundAt(x, z);
    A.bases = arena.props.map(p => groundAt(p.x, p.z) + p.y);
    if (arena.props.length) {
      const pg = buildPropGeometry(arena.props, groundAt, def.palette, q.propDetail);
      A.props = G.mesh([{ loc: 0, data: pg.pos, size: 3 }, { loc: 1, data: pg.nrm, size: 3 }, { loc: 2, data: pg.col, size: 4 }, { loc: 3, data: pg.seg, size: 2 }], pg.index);
    }
    A.state = new Uint8Array(Math.max(1, arena.props.length) * 4).fill(255); for (let i = 0; i < A.state.length; i += 4) A.state[i + 1] = 0;
    A.stateTex = G.texture(A.state, { w: A.state.length / 4, h: 1, nearest: true, data: true });
    A.masks = arena.props.map(p => (1 << Math.min(8, p.segs)) - 1);
    const pl = def.ground?.plaza;
    A.plaza = pl ? [pl.x, pl.z, pl.half, 1] : [0, 0, 0, 0];
    const grassy = this.env.tex === 'grass' ? 1 : this.env.tex === 'scrub' ? 0.35 : 0;
    A.terr = [def.water ? def.water.level : -1e4, grassy, def.ground?.strata ?? (this.env.tex === 'grass' ? 0.2 : 0.7), 1];
    if (def.water) {
      const y = def.water.level, e = 7000;
      A.water = G.mesh([{ loc: 0, data: new Float32Array([-e, y, -e, -e, y, e, e, y, e, -e, y, -e, e, y, e, e, y, -e]), size: 3 }]);
      A.shallow = hex(def.water.color ?? '#3f8f78'); A.deep = hex(def.water.deep ?? '#123f3a');
    }
    // Traced light field covers the arena and the foothills around it.
    A.version = -1; A.traceT = -1; A.traceDirty = true;
    const res = q.trace || (def.water ? 128 : 0);
    if (res) {
      const size = Math.max(arena.radius * 2.6, 300);
      A.field = new LightField(G, { res, size, giRays: q.gi ?? 4, sunRays: q.gi >= 12 ? 3 : 1, adapter: q.trace ? this.adapter : null });
      if (q.trace) await A.field.init();
      if (this.arena !== A) { A.field.free(); return; }
      A.outer = new Float32Array(res * res);
      for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
        const x = ((i + 0.5) / res - 0.5) * size, z = ((j + 0.5) / res - 0.5) * size;
        A.outer[j * res + i] = Math.abs(x) < arena.size / 2 && Math.abs(z) < arena.size / 2 ? NaN : arena.fn(x, z);
      }
      A.trace = new Float32Array(res * res);
      const e = this.env;
      A.field.setLight({ sunDir: e.sunDir, sunCol: e.sunCol, sky: scale(add(e.zen, e.hor), 0.5 * e.ambient), ground: scale(e.low, 1.0) });
      this.retrace();
      if (A.field.pending) { await A.field.pending; A.field.flush(); }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  clearArena() {
    const A = this.arena; if (!A) return;
    for (const m of [A.mesh, A.farMesh, A.props, A.water]) m?.free();
    this.gl.deleteTexture(A.stateTex); A.field?.free(); this.arena = null;
    this.add.clear(); this.alpha.clear(); this.nDebris = 0;
  }
  get backend() { return this.arena?.field && this.q.trace ? this.arena.field.backend : 'off'; }

  groundAt(x, z) {
    const a = this.arena.data, n = a.n, h = this.arena.core ? this.arena.core.t.height : a.heights;
    const fx = Math.min(n - 1.001, Math.max(0, (x / a.size + 0.5) * (n - 1))), fz = Math.min(n - 1.001, Math.max(0, (z / a.size + 0.5) * (n - 1)));
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, k = j * n + i;
    return (h[k] * (1 - tx) + h[k + 1] * tx) * (1 - tz) + (h[k + n] * (1 - tx) + h[k + n + 1] * tx) * tz;
  }

  retrace() {
    const A = this.arena, F = A.field; if (!F || F.busy) return;
    const res = F.res, size = F.size;
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
      const k = j * res + i; let h = A.outer[k];
      if (h !== h) h = this.groundAt(((i + 0.5) / res - 0.5) * size, ((j + 0.5) / res - 0.5) * size);
      A.trace[k] = h;
    }
    // Stamp standing prop segments into the occluder field.
    const cell = size / res;
    A.data.props.forEach((p, pi) => {
      const mask = A.masks[pi]; if (!mask || p.kind === 'tree' && p.radius < 1) return;
      let s = 0; while (s < p.segs && mask & (1 << s)) s++;
      const top = A.bases[pi] + p.height * s / p.segs, R = Math.max(p.radius * (p.kind === 'tree' ? 2 : 1.0), cell * 1.1);
      const ci = (p.x / size + 0.5) * res, cj = (p.z / size + 0.5) * res, rc = Math.ceil(R / cell);
      for (let j = Math.floor(cj - rc); j <= cj + rc; j++) for (let i = Math.floor(ci - rc); i <= ci + rc; i++) {
        if (i < 0 || j < 0 || i >= res || j >= res) continue;
        const d = Math.hypot(i + 0.5 - ci, j + 0.5 - cj) * cell / R; if (d > 1) continue;
        const hh = p.kind === 'spire' && s === p.segs ? top - d * d * p.height * 0.45 : top - d * d * Math.min(2, p.height * 0.1);
        if (hh > A.trace[j * res + i]) A.trace[j * res + i] = hh;
      }
    });
    F.setHeights(A.trace);
    if (this.q.trace) F.update();
    A.traceDirty = false; A.traceT = this.time;
  }

  /** Pull terrain deformation, broken props and debris from the simulation. */
  sync(core) {
    const A = this.arena; if (!A || !core) return;
    A.core = core; const w = core.world, gl = this.gl;
    if (w.terrain_version !== A.version) {
      const g = A.grid, st = A.step, H = core.t.height, Sc = core.t.scorch;
      let x0 = 0, z0 = 0, x1 = g.m - 1, z1 = g.m - 1;
      if (A.version >= 0 && w.dirty_x0 >= 0) { x0 = Math.max(0, Math.floor(w.dirty_x0 / st) - 1); z0 = Math.max(0, Math.floor(w.dirty_z0 / st) - 1); x1 = Math.min(g.m - 1, Math.ceil(w.dirty_x1 / st) + 1); z1 = Math.min(g.m - 1, Math.ceil(w.dirty_z1 / st) + 1); }
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const k = j * g.m + i, s = g.map[k]; g.pos[k * 3 + 1] = H[s]; g.scorch[k] = Sc[s]; }
      gridNormals(g, x0, z0, x1, z1);
      const up = (ai, arr, c) => { gl.bindBuffer(gl.ARRAY_BUFFER, A.mesh.attrs[ai].buf); gl.bufferSubData(gl.ARRAY_BUFFER, z0 * g.m * c * 4, arr, z0 * g.m * c, (z1 - z0 + 1) * g.m * c); };
      up(0, g.pos, 3); up(1, g.nrm, 3); up(2, g.scorch, 1);
      A.version = w.terrain_version; core.cmd('clean'); A.traceDirty = true;
    }
    let changed = false;
    for (let i = 0; i < A.masks.length; i++) {
      const p = core.props[i], m = p.alive_mask | 0, sh = (p.shake * 255) | 0;
      if (m !== A.masks[i] || A.state[i * 4] !== m) { A.masks[i] = m; A.state[i * 4] = m; changed = true; A.traceDirty = true; }
      if (A.state[i * 4 + 1] !== sh) { A.state[i * 4 + 1] = sh; changed = true; }
    }
    if (changed) { gl.bindTexture(gl.TEXTURE_2D, A.stateTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, A.state.length / 4, 1, gl.RGBA, gl.UNSIGNED_BYTE, A.state); }
    const D = core.t.debris, life = core.rules.debrisLifeSec; let c = 0;
    for (let i = 0; i < core.limits.debris; i++) {
      const o = i * 10; if (!D[o]) continue;
      const b = c++ * 8, fade = Math.min(1, (life - D[o + 9]) / 1.5);
      for (let k = 0; k < 3; k++) { this.debrisBuf[b + k] = D[o + 1 + k]; this.debrisBuf[b + 4 + k] = D[o + 4 + k]; }
      const cd = Math.hypot(D[o + 1] - this.cam.pos[0], D[o + 2] - this.cam.pos[1], D[o + 3] - this.cam.pos[2]);
      this.debrisBuf[b + 3] = D[o + 7] * fade * Math.min(1, Math.max(0, (cd - D[o + 7] - 1) / 3)); this.debrisBuf[b + 7] = D[o + 8];
    }
    this.nDebris = c;
    if (c) { gl.bindBuffer(gl.ARRAY_BUFFER, this.debrisVbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.debrisBuf, 0, c * 8); }
  }

  // ---------- characters ----------
  uploadModel(key, build) {
    let m = this.models.get(key); if (m) return m;
    const ch = build(), g = ch.geo;
    const mesh = this.G.mesh([{ loc: 0, data: g.pos, size: 3 }, { loc: 1, data: g.nrm, size: 3 }, { loc: 2, data: g.uv, size: 2 }, { loc: 3, data: g.canon, size: 3 }, { loc: 4, data: g.col, size: 3 },
      { loc: 5, data: g.mat, size: 4 }, { loc: 6, data: g.joints, size: 4 }, { loc: 7, data: g.weights, size: 4 },
      { loc: 8, data: g.expr, size: 3, stride: 24 }, { loc: 9, data: g.expr, size: 3, stride: 24, offset: 12 }], g.index);
    m = { ch, mesh }; this.models.set(key, m); return m;
  }
  bones(mats) { const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.bubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, mats); }

  light(p, r, col, k = 1) { if (k > 0.01) this.lights.push([p[0], p[1], p[2], r, col[0] * k, col[1] * k, col[2] * k, k * r]); }

  resize(w, h) {
    const dpr = Math.min(globalThis.devicePixelRatio || 1, this.q.dpr ?? 1.5);
    let s = this.q.scale * this.dyn * dpr; const cap = this.q.maxPixels ?? 2560 * 1440; if (w * h * s * s > cap) s = Math.sqrt(cap / (w * h));
    const W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
    this.cssW = w; this.cssH = h;
    if (W === this.W && H === this.H) return;
    this.W = W; this.H = H; this.G.canvas.width = W; this.G.canvas.height = H; this.post.resize(W, H);
    const gl = this.gl;
    if (this.fxFb) gl.deleteFramebuffer(this.fxFb);
    this.fxFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fxFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.post.scene.tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** World -> css pixels. Returns [x, y, visible]. */
  project(p) {
    const m = this.vp, x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    const iw = 1 / Math.max(Math.abs(w), 1e-4);
    return [(x * iw * 0.5 + 0.5) * this.cssW, (0.5 - y * iw * 0.5) * this.cssH, w > 0, w];
  }
  updateCamera() {
    const c = this.cam;
    perspective(this.proj, c.fov * Math.PI / 180, this.W / this.H, c.near, c.far);
    if (c.shift) { this.proj[8] = c.shift[0]; this.proj[9] = c.shift[1]; }
    lookAt(this.view, c.pos, c.target, c.up); mul(this.vp, this.proj, this.view); invert(this.ivp, this.vp);
    this.ribbons.cam = c.pos;
  }

  /** Drop everything queued for this frame. */
  discard() { this.lights.length = 0; this.ghosts.length = 0; this.shells.list.length = 0; this.ribbons.n = 0; this.add.imm = 0; this.alpha.imm = 0; }

  render(dt) {
    const G = this.G, gl = this.gl, e = this.env, A = this.arena, c = this.cam;
    this.time += dt;
    if (A?.field) {
      A.field.flush();
      if (A.traceDirty && this.time - A.traceT > (this.q.trace > 200 ? 1.5 : 2.5)) this.retrace();
      else if (this.q.trace && !A.traceDirty) A.field.update();
    }
    this.updateCamera();

    // shadow frustum around the focus, snapped to texels
    if (this.shadow) {
      const R = this.shadowRange, L = e.sunDir, f = this.focus;
      const lv = lookAt(m4(), [0, 0, 0], scale(L, -1), Math.abs(L[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
      const tx = lv[0] * f[0] + lv[4] * f[1] + lv[8] * f[2], ty = lv[1] * f[0] + lv[5] * f[1] + lv[9] * f[2], tz = lv[2] * f[0] + lv[6] * f[1] + lv[10] * f[2];
      const px = 2 * R / this.q.shadow, sx = Math.round(tx / px) * px, sy = Math.round(ty / px) * px;
      mul(this.lvp, ortho(m4(), sx - R, sx + R, sy - R, sy + R, -tz - 160, -tz + 120), lv);
    }
    // frame uniforms
    const F = this.frame; F.set(this.vp, 0); F.set(this.view, 16); F.set(this.lvp, 32); F.set(this.ivp, 48);
    const dim = 1 - e.dark * 0.6;
    this.lights.sort((a, b) => b[7] - a[7]); const nl = Math.min(this.lights.length, this.q.lights);
    if (A?.field?.passes > 0) A.traced = true;
    const traced = A?.traced && this.q.trace;
    F.set([...c.pos, this.time % 1000, ...e.sunDir, 1 / (this.q.shadow || 1), ...scale(e.sunCol, dim), 1, ...scale(e.zen, dim), e.haze, ...scale(e.hor, dim), e.fog, ...e.bounce, e.ambient,
      nl, this.shadow ? 1 : 0, traced ? 1 : 0, 0, A?.field ? A.field.origin : 0, A?.field ? A.field.origin : 0, A?.field ? 1 / A.field.size : 0, 0], 64);
    let o = 64 + 32;
    for (let i = 0; i < S.MAX_LIGHTS; i++) { const l = this.lights[i]; if (i < nl) { F.set([l[0], l[1], l[2], l[3]], o + i * 4); F.set([l[4], l[5], l[6], 0], o + 32 + i * 4); } }
    o += 64; F.set([this.W, this.H, 1 / this.W, 1 / this.H], o);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, F);
    this.lights.length = 0;

    const fieldTex = traced ? A.field.tex : this.white;
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);

    if (this.custom) { this.post.scene.bind(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.custom(this); this.finish(); return; }

    // ---- shadow pass
    if (this.shadow) {
      this.shadow.bind(); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      this.pCharDepth.use().all({ uLightVP: this.lvp, uInflate: 0, tFieldV: this.white });
      for (const ch of this.chars) { if (ch.noShadow) continue; this.bones(ch.mats); this.pCharDepth.set('uExpr', ch.expr); (ch.shadowModel ?? ch.model).mesh.draw(); }
      if (A?.props) { this.pPropDepth.use().all({ uLightVP: this.lvp, tPropState: A.stateTex, uSway: 1 }); A.props.draw(); }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    const common = { tShadow: this.shadow ? this.shadow.depth : this.noShadow.depth, tField: fieldTex, tNoise: this.T.noise };

    this.post.scene.bind(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // ---- characters first so they fill the depth buffer early
    const avg = this.kit.body.pack.skinAvg, lum = (avg[0] * 0.3 + avg[1] * 0.59 + avg[2] * 0.11) ** 2.2;
    this.pChar.use().all({ ...common, tFieldV: fieldTex, tSkin: this.T.skin, tSkinN: this.T.skinN, tM1: this.T.m1, tM2: this.T.m2, uInflate: 0 });
    for (const ch of this.chars) {
      const k = ch.model.ch.skin; this.bones(ch.mats);
      this.pChar.all({ uExpr: ch.expr, uBrow: [...k.brow, k.brows], uLips: k.lips ? [...k.lips, 0.7] : [0, 0, 0, 0], uSkin2: [...k.col2, k.scalp], uFlash: ch.flash, uRim: ch.rim,
        uParams: [k.muscle, ch.dissolve || 0, lum, 0], uTint: ch.tint, uAnchor: ch.anchor });
      ch.model.mesh.draw();
    }

    if (A) {
      const grass = e.tex !== 'desert';
      const surf = { ...common, tRock: this.T.rock, tRockN: this.T.rockN, tDirt: grass ? this.T.grass : this.T.dirt, tDirtN: grass ? this.T.grassN : this.T.dirtN, uLow: e.low, uHigh: e.high, uRockC: e.rock, uDust: e.dust, uTerr: A.terr, uPlaza: A.plaza };
      if (A.props) { this.pProp.use().all({ ...surf, tPropState: A.stateTex, uSway: 1 }); A.props.draw(); }
      if (this.nDebris) { this.pDebris.use().all(surf); this.debris.draw(this.debris.count, 0, this.nDebris); }
      gl.enable(gl.CULL_FACE);
      this.pTerr.use().all(surf); A.mesh.draw(); A.farMesh.draw();
      gl.disable(gl.CULL_FACE);
    }
    for (const x of this.extra) x(this, 'opaque');
    gl.depthMask(false);
    this.pSky.use().all({ tNoise: this.T.noise, uCloud: [e.clouds, 1, e.dark * 0.5, 0], uSkyFx: this.skyFx }); G.fullscreen();

    if (A?.water) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.pWater.use().all({ ...common, tHeight: A.field.hTex, uTrace: [A.field.origin, 1 / A.field.size, A.field.maxH, 1], uShallow: A.shallow, uDeep: A.deep, uRockC: e.rock, uLow: e.low });
      A.water.draw();
    }
    this.drawFx();
    this.finish();
  }

  drawFx() {
    const gl = this.gl, c = this.cam, nf = [c.near, c.far];
    gl.enable(gl.BLEND); gl.depthMask(false);
    const soft = this.q.soft;
    if (soft) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fxFb); gl.disable(gl.DEPTH_TEST); }
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.alpha.draw(this.T.noise, soft ? this.post.scene.depth : null, nf);
    if (soft) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.post.scene.fb); gl.enable(gl.DEPTH_TEST); }
    gl.blendFunc(gl.ONE, gl.ONE);
    if (this.ghosts.length) {
      gl.enable(gl.CULL_FACE); this.pGhost.use().set('tFieldV', this.white).set('uExpr', [0, 0]);
      for (const g of this.ghosts) { this.bones(g.mats); this.pGhost.set('uColor', g.color).set('uInflate', g.inflate || 0).set('uSoft', g.soft ? 1 : 0); g.model.mesh.draw(); }
      gl.disable(gl.CULL_FACE); this.ghosts.length = 0;
    }
    this.shells.draw(this.T.noise);
    this.ribbons.cam = c.pos; this.ribbons.draw(this.T.noise);
    if (soft) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fxFb); gl.disable(gl.DEPTH_TEST); }
    this.add.draw(this.T.noise, soft ? this.post.scene.depth : null, nf);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  finish() {
    const f = this.post.fx, L = this.env.sunDir, p = this.project(add(this.cam.pos, scale(L, 1000)));
    f.sun = [p[0] / this.cssW, 1 - p[1] / this.cssH];
    const edge = Math.max(Math.abs(f.sun[0] - 0.5), Math.abs(f.sun[1] - 0.5));
    const keep = f.rays; f.rays = p[2] ? keep * Math.max(0, 1 - Math.max(0, edge - 0.5) * 2.5) : 0;
    this.post.render(this.time); f.rays = keep;
  }
}
