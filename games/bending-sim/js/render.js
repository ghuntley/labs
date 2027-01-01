// WebGL2 diorama renderer.
import { compile, texture, target, m4, perspective, lookAt, mul, invert, xform } from './gl.js';
import * as SH from './shaders.js';
import { buildModels } from './models.js';
import { W, H, N, M, AW, AH, AN, AD } from './sim.js';
import { Rng, clamp, fbm, vnoise, hashf } from './util.js';

const c3 = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
const sc = (c, k) => c.map(v => v * k);

// Sky, light and ground palette per valley.
export const LOOKS = [
  { name: 'morning', sun: [-0.75, 0.52, 0.3], sunCol: [2.5, 2.05, 1.5], sky: [0.24, 0.33, 0.50], gnd: [0.16, 0.13, 0.10], top: [0.05, 0.15, 0.42], fog: [0.46, 0.60, 0.78], abyss: [0.03, 0.09, 0.2],
    grass: 0x48703a, grass2: 0x7a8c44, soil: 0x77593f, rock: 0x857b72, sand: 0xc4ae86, shallow: 0x3a9c98, deep: 0x0d3762, trees: ['oak', 'oak', 'blossom', 'pine'], expo: 1.0 },
  { name: 'autumn', sun: [-0.8, 0.45, 0.25], sunCol: [2.7, 1.8, 1.1], sky: [0.26, 0.27, 0.44], gnd: [0.2, 0.12, 0.08], top: [0.10, 0.12, 0.32], fog: [0.74, 0.48, 0.38], abyss: [0.10, 0.07, 0.13],
    grass: 0x56603a, grass2: 0x766e3c, soil: 0x74523a, rock: 0x80705f, sand: 0xbca27c, shallow: 0x468c88, deep: 0x143654, trees: ['maple', 'autumn', 'maple', 'oak', 'pine'], expo: 1.05 },
  { name: 'winter', sun: [0.7, 0.42, 0.4], sunCol: [1.9, 1.7, 1.55], sky: [0.24, 0.33, 0.55], gnd: [0.18, 0.22, 0.32], top: [0.05, 0.11, 0.32], fog: [0.42, 0.55, 0.78], abyss: [0.04, 0.08, 0.2],
    grass: 0x56684c, grass2: 0x70785a, soil: 0x5e544c, rock: 0x646c7e, sand: 0xa8a49c, shallow: 0x4a90b8, deep: 0x0e2c56, trees: ['snowpine', 'snowpine', 'pine'], expo: 0.95 },
  { name: 'desert', sun: [-0.75, 0.5, 0.2], sunCol: [2.5, 1.95, 1.4], sky: [0.28, 0.31, 0.46], gnd: [0.28, 0.17, 0.10], top: [0.08, 0.22, 0.46], fog: [0.86, 0.66, 0.50], abyss: [0.28, 0.16, 0.11],
    grass: 0x62803a, grass2: 0x8e8a44, soil: 0x8e6444, rock: 0xa05a3c, sand: 0xc89a62, shallow: 0x34a49e, deep: 0x0c486e, trees: ['palm', 'palm', 'palm'], expo: 0.95 },
  { name: 'dusk', sun: [0.75, 0.45, 0.35], sunCol: [2.0, 1.25, 0.95], sky: [0.24, 0.28, 0.52], gnd: [0.16, 0.11, 0.12], top: [0.04, 0.06, 0.18], fog: [0.46, 0.28, 0.36], abyss: [0.06, 0.05, 0.11],
    grass: 0x3c6440, grass2: 0x5c6e44, soil: 0x5c4a40, rock: 0x5e5862, sand: 0x8e8478, shallow: 0x3aa0b0, deep: 0x18407a, trees: ['pine', 'maple', 'pine', 'oak'], expo: 1.25 },
  { name: 'golden', sun: [-0.7, 0.5, 0.42], sunCol: [2.6, 2.0, 1.4], sky: [0.24, 0.31, 0.50], gnd: [0.18, 0.14, 0.10], top: [0.06, 0.13, 0.38], fog: [0.70, 0.60, 0.58], abyss: [0.05, 0.09, 0.22],
    grass: 0x466e3c, grass2: 0x808a42, soil: 0x77593f, rock: 0x857a70, sand: 0xc6a87c, shallow: 0x369e9e, deep: 0x0d3866, trees: ['oak', 'blossom', 'maple', 'pine', 'autumn'], expo: 1.0 },
];

function noiseTexture(gl) {
  const S = 256, d = new Uint8Array(S * S * 4);
  // tileable value noise
  const tn = (x, y, per, seed) => {
    const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const k = (a, b) => hashf(((a % per + per) % per) + ((b % per + per) % per) * 257, seed);
    const a = k(ix, iy), b = k(ix + 1, iy), c = k(ix, iy + 1), e = k(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 4; c++) {
    let v = 0, amp = 0.5, per = c === 2 ? 16 : c === 3 ? 8 : 4, tot = 0;
    for (let o = 0; o < 5; o++) { v += amp * tn(x / S * per, y / S * per, per, c * 10 + o); tot += amp; amp *= 0.5; per *= 2; }
    v = clamp((v / tot - 0.5) * 1.9 + 0.5, 0, 1);
    d[(y * S + x) * 4 + c] = v * 255;
  }
  return texture(gl, S, S, { data: d, wrap: gl.REPEAT, mips: true });
}

const MAXI = 4096, MAXP = 9000;

export class Renderer {
  constructor(canvas, { quality = 2, preserve = false } = {}) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, stencil: false, preserveDrawingBuffer: preserve, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.quality = quality;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    this.P = {
      terrain: compile(gl, SH.TERRAIN_VS, SH.TERRAIN_FS, quality ? '' : '#define LOW'), water: compile(gl, SH.WATER_VS, SH.WATER_FS, quality ? '' : '#define LOW'),
      skirt: compile(gl, SH.SKIRT_VS, SH.SKIRT_FS), model: compile(gl, SH.MODEL_VS, SH.MODEL_FS),
      part: compile(gl, SH.PART_VS, SH.PART_FS), sky: compile(gl, SH.SKY_VS, SH.SKY_FS),
      bright: compile(gl, SH.SKY_VS, SH.BRIGHT_FS), blur: compile(gl, SH.SKY_VS, SH.BLUR_FS), post: compile(gl, SH.SKY_VS, SH.POST_FS),
    };
    this.texN = noiseTexture(gl);
    const mk = hdr => texture(gl, W, H, hdr ? { internal: gl.RGBA16F, type: gl.FLOAT } : {});
    this.tex = { uH: mk(true), // RGBA16F is always sampleable in WebGL 2
      uC: mk(), uS: mk(), uF: mk(), uL: mk(), uA: texture(gl, AW, AH), uWind: texture(gl, AW, AH), uN: this.texN };
    this.dH = new Float32Array(N * 4); this.dC = new Uint8Array(N * 4); this.dS = new Uint8Array(N * 4); this.dF = new Uint8Array(N * 4); this.dL = new Uint8Array(N * 4);
    this.dA = new Uint8Array(AN * 4); this.dW = new Uint8Array(AN * 4);
    this.top = new Float32Array(N); this.shadow = new Float32Array(N); this.emit = new Float32Array(N); this.emit2 = new Float32Array(N);
    this.vis = new Float32Array(N); this.foam = new Float32Array(N);
    this.grain = new Float32Array(N); this.grain2 = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; this.grain[i] = fbm(x / 14, y / 14, 5, 3); this.grain2[i] = vnoise(x / 3, y / 3, 9); }
    this.buildGrid(quality >= 2 ? 2 : 1);
    this.buildSkirt();
    this.empty = gl.createVertexArray();
    // models
    this.models = {};
    const data = buildModels();
    this.inst = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, MAXI * 64, gl.DYNAMIC_DRAW);
    for (const [k, v] of Object.entries(data)) this.models[k] = this.makeModel(v);
    this.batch = {}; this.ibuf = new Float32Array(MAXI * 16);
    // particles
    this.pbuf = new Float32Array(MAXP * 16); this.np = 0;
    this.pvao = gl.createVertexArray(); gl.bindVertexArray(this.pvao);
    const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.pgl = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.pgl); gl.bufferData(gl.ARRAY_BUFFER, MAXP * 64, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(1 + i, 1); }
    gl.bindVertexArray(null);

    this.proj = m4(); this.view = m4(); this.vp = m4(); this.inv = m4();
    this.cam = { x: W / 2, z: H / 2, y: 6, dist: 150, yaw: 0, pitch: 0.9, fov: 0.6, roll: 0, sx: 0, sy: 0, shiftX: 0, shiftY: 0 };
    this.eye = [0, 100, 100]; this.right = [1, 0, 0]; this.up = [0, 1, 0];
    this.cursor = [0, 0, 1, 0]; this.cursorCol = [1, 1, 1, 1];
    this.marks = new Float32Array(24); this.markCol = new Float32Array(24);
    this.post = { fade: 1, hurt: 0, ascend: 0, over: [0, 0, 0, 0], flash: 1, tilt: 0.3, bloom: 0.4, sat: 1.0, expo: 0.95 };
    this.time = 0; this.scale = 1; this.w = 1; this.h = 1;
    this.look = LOOKS[0]; this.statics = [];
    this.frame = 0;
  }

  buildGrid(sub) {
    const gl = this.gl, nx = W * sub, ny = H * sub;
    const v = new Float32Array((nx + 1) * (ny + 1) * 2); let k = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { v[k++] = i / sub; v[k++] = j / sub; }
    const id = new Uint32Array(nx * ny * 6); k = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      id[k++] = a; id[k++] = c; id[k++] = b; id[k++] = b; id[k++] = c; id[k++] = d;
    }
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    const mk = (data, usage) => {
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, usage);
      gl.bindVertexArray(null);
      return { vao, ib, n: id.length, sub };
    };
    this.grid = mk(id, gl.STATIC_DRAW);
    // Water shares the grid but only indexes the quads that are wet.
    this.wet = mk(new Uint32Array(id.length), gl.DYNAMIC_DRAW); this.wet.n = 0;
    this.wetIdx = new Uint32Array(id.length); this.wetMask = new Uint8Array(W * H); this.wetCells = new Uint8Array(W * H);
  }
  indexWater(full) {
    const w = this.sim.w, mask = this.wetMask, cells = this.wetCells;
    mask.fill(0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (w[y * W + x] < 0.005) continue;
      // quads touching this cell's neighbourhood (quad i spans x = i..i+1)
      for (let qy = Math.max(0, y - 2); qy <= Math.min(H - 1, y + 1); qy++) for (let qx = Math.max(0, x - 2); qx <= Math.min(W - 1, x + 1); qx++) mask[qy * W + qx] = 1;
    }
    let same = !full;
    if (same) for (let i = 0; i < W * H; i++) if (mask[i] !== cells[i]) { same = false; break; }
    if (same) return;
    cells.set(mask);
    const { sub } = this.wet, nx = W * sub, id = this.wetIdx; let k = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!mask[y * W + x]) continue;
      for (let j = 0; j < sub; j++) for (let i = 0; i < sub; i++) {
        const a = (y * sub + j) * (nx + 1) + x * sub + i, b = a + 1, c = a + nx + 1, d = c + 1;
        id[k++] = a; id[k++] = c; id[k++] = b; id[k++] = b; id[k++] = c; id[k++] = d;
      }
    }
    this.wet.n = k;
    const gl = this.gl;
    gl.bindVertexArray(this.wet.vao); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, id, 0, k); gl.bindVertexArray(null);
  }
  buildSkirt() {
    const gl = this.gl, v = [];
    const eY = (x, z) => -2.5 - vnoise(x / 9 + z / 7, z / 9, 4) * 3.5;
    const edgeY = (x, z) => { const x0 = Math.floor(x / 4) * 4, z0 = Math.floor(z / 4) * 4; return x !== x0 ? eY(x0, z) + (eY(x0 + 4, z) - eY(x0, z)) * (x - x0) / 4 : eY(x, z0) + (eY(x, z0 + 4) - eY(x, z0)) * (z - z0) / 4; };
    const P = (x, z, m, s) => v.push(x, z, m, s, edgeY(x, z), 0, 0, 0);
    const side = (x0, z0, x1, z1, n, s) => {
      for (let i = 0; i < n; i++) {
        const ax = x0 + (x1 - x0) * i / n, az = z0 + (z1 - z0) * i / n, bx = x0 + (x1 - x0) * (i + 1) / n, bz = z0 + (z1 - z0) * (i + 1) / n;
        for (const [lo, hi] of [[0, 1], [1, 2]]) { P(ax, az, lo, s); P(bx, bz, lo, s); P(bx, bz, hi, s); P(ax, az, lo, s); P(bx, bz, hi, s); P(ax, az, hi, s); }
      }
    };
    side(0, H, W, H, W, 0); side(W, H, W, 0, H, 1); side(W, 0, 0, 0, W, 2); side(0, 0, 0, H, H, 3);
    // keel: rings shrinking toward a ragged point
    const ring = [], per = [];
    for (let i = 0; i < 32; i++) per.push([i * 4, H]); for (let i = 0; i < 20; i++) per.push([W, H - i * 4]);
    for (let i = 0; i < 32; i++) per.push([W - i * 4, 0]); for (let i = 0; i < 20; i++) per.push([0, i * 4]);
    const rng = new Rng(12), K = 6;
    for (let k = 0; k <= K; k++) ring.push(per.map(([x, z], i) => {
      if (k === 0) return [x, edgeY(x, z), z];
      const t = k / K, sh = Math.pow(1 - t, 0.8) * (0.9 + rng.next() * 0.16) ;
      const j = k === K ? 0 : 1;
      return [W / 2 + (x - W / 2) * sh * j + 6 * t, -4 - t * 34 - rng.next() * 5 * (1 - t * 0.5) - (k === K ? 6 : 0), H / 2 + (z - H / 2) * sh * j];
    }));
    const T = (a, b, c) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      const ox = (a[0] + b[0] + c[0]) / 3 - W / 2, oz = (a[2] + b[2] + c[2]) / 3 - H / 2;
      if (nx * ox + nz * oz - ny * 5 < 0) { nx = -nx; ny = -ny; nz = -nz; }
      for (const p of [a, b, c]) v.push(p[0], p[2], -1, 0, p[1], nx, ny, nz);
    };
    for (let k = 0; k < K; k++) for (let i = 0; i < per.length; i++) {
      const j = (i + 1) % per.length;
      T(ring[k][i], ring[k][j], ring[k + 1][j]); if (k < K - 1) T(ring[k][i], ring[k + 1][j], ring[k + 1][i]);
    }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
    gl.bindVertexArray(null);
    this.skirt = { vao, n: v.length / 8 };
  }
  makeModel(v) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 2, 36]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 44, o); });
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribDivisor(4 + i, 1); }
    gl.bindVertexArray(null);
    return { vao, vb, n: v.length / 11, data: v };
  }
  bindInst(buf, off) {
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let i = 0; i < 4; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 64, off + i * 16);
  }

  resize(w, h, scale = 1) {
    const cw = Math.max(2, Math.round(w * scale)), ch = Math.max(2, Math.round(h * scale));
    this.cssW = w; this.cssH = h;
    if (cw === this.w && ch === this.h && this.rt) return;
    this.w = this.canvas.width = cw; this.h = this.canvas.height = ch;
    if (this.rt) Object.values(this.rt).forEach(t => t.free());
    const gl = this.gl, hdr = this.hdr, q = (d, o = {}) => target(gl, Math.max(1, cw / d | 0), Math.max(1, ch / d | 0), { hdr, ...o });
    this.rt = { main: q(1, { depth: true }), b1: q(4), b1t: q(4), b2: q(8), b2t: q(8), dof: q(4), doft: q(4) };
    if (this.msaa) { gl.deleteFramebuffer(this.msaa.fb); this.msaa.rb.forEach(r => gl.deleteRenderbuffer(r)); this.msaa = null; }
    if (this.quality >= 2) {
      const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
      const c = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, hdr ? gl.RGBA16F : gl.RGBA8, cw, ch);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
      const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, cw, ch);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) this.msaa = { fb, rb: [c, d] };
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  // ------------------------------------------------------------ world setup
  setWorld(sim, lookIdx, seed = 1) {
    const gl = this.gl;
    this.sim = sim; this.look = LOOKS[lookIdx % LOOKS.length];
    const L = this.look, l = Math.hypot(...L.sun);
    this.sun = L.sun.map(v => v / l);
    this.pal = { grass: c3(L.grass), grass2: c3(L.grass2), soil: c3(L.soil), rock: c3(L.rock), sand: c3(L.sand) };
    for (const s of this.statics) { gl.deleteBuffer(s.buf); gl.deleteVertexArray(s.vao); }
    this.statics = [];
    const rng = new Rng(seed * 31 + 7), groups = {};
    const add = (k, ...a) => (groups[k] ||= []).push(...a);
    const dens = this.sparse ? 0.15 : this.quality === 0 ? 0.45 : this.quality === 1 ? 0.75 : 1;
    const step = 1.55 / Math.sqrt(dens);
    for (let y = 1.5; y < H - 1.5; y += step) for (let x = 1.5; x < W - 1.5; x += step) {
      const px = x + (rng.next() - 0.5) * step * 0.9, pz = y + (rng.next() - 0.5) * step * 0.9;
      const i = (pz | 0) * W + (px | 0);
      if (sim.lock[i]) continue;
      const region = fbm(px / 22, pz / 22, seed + 3, 2), pick = rng.next();
      let ti = Math.floor(clamp((region - 0.3) / 0.4, 0, 0.999) * L.trees.length);
      if (pick < 0.15) ti = rng.int(L.trees.length);
      let kind = L.trees[ti];
      if (sim.chill[i] > 12 || (sim.snow[i] > 0.3)) kind = 'snowpine';
      else if (sim.h[i] > 11 && L.trees.includes('pine')) kind = 'pine';
      const s = (0.6 + rng.next() * 0.75) * (0.8 + sim.veg[i] * 0.4), tint = 0.72 + rng.next() * 0.4, th = 0.42 + rng.next() * 0.3;
      const r = rng.next() * 6.28;
      // Only sow trees where forest is plausible, plus a sparse scatter for regrowth.
      {
        if (sim.veg[i] > 0.3 && (sim.veg[i] > th - 0.05 || sim.veg[i] > 0.45)) {
          add(kind, px, 0, pz, s * (kind === 'palm' ? 1.15 : 1.05), r, Math.min(th, Math.max(0.36, sim.veg[i] - 0.2 + rng.next() * 0.1)) , 0, 0, tint, tint * (0.95 + rng.next() * 0.1), tint, 0, 0, 0, 0, 0);
          if (rng.next() < 0.5) add('dead', px, 0, pz, s, r, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 2);
        }
      }
      if (this.quality > 0 && rng.next() < 0.55) add('tuft', px + 0.7, 0, pz + 0.4, 0.8 + rng.next() * 0.8, r, 0.12 + rng.next() * 0.1, 0, 0, tint * this.pal.grass[0] * 1.6, tint * this.pal.grass[1] * 1.6, tint * this.pal.grass[2] * 1.5, 0, 0, 0, 0, 0);
      const m = sim.mat[i];
      if ((m === M.ROCK && rng.next() < 0.07) || (m === M.BASALT && rng.next() < 0.035) || (m === M.SOIL && rng.next() < 0.006) || (m === M.SAND && rng.next() < 0.008)) {
        if (sim.w[i] < 0.5 && sim.lava[i] <= 0) { const rc = m === M.BASALT ? [0.5, 0.47, 0.52] : this.pal.rock.map(v => v * 1.9); add(rng.next() < 0.5 ? 'rock' : 'rock2', px, sim.h[i] + sim.ice[i], pz, 0.5 + rng.next() * rng.next() * 1.8, r, 0, 0, 0, ...rc, 0, 0, 0, 0, 1); }
      }
    }
    // backdrop: ranks of karst peaks standing in the cloud sea
    const back = {};
    for (let i = 0; i < 70; i++) {
      const a = i / 70 * Math.PI * 2 + rng.next() * 0.08, d = 260 + rng.next() * 330;
      const x = W / 2 + Math.cos(a) * d * 1.2, z = H / 2 + Math.sin(a) * d;
      const hgt = 80 + rng.next() * 60 + (d - 260) * 0.3;
      (back['spire' + (i % 3)] ||= []).push(x, -70, z, hgt, rng.next() * 6, 0, 0, 0, 1, 1, 1, 0, 0, clamp(0.5 + (d - 260) / 450, 0, 0.92), 0, 0);
    }
    const mkStatic = (g, mode) => {
      for (const [k, arr] of Object.entries(g)) {
        const src = this.models[k], vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, src.vb);
        [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 2, 36]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 44, o); });
        const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
        for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribDivisor(4 + i, 1); }
        this.bindInst(buf, 0);
        gl.bindVertexArray(null);
        this.statics.push({ vao, buf, n: src.n, count: arr.length / 16, mode });
      }
    };
    mkStatic(groups, 1); mkStatic(back, 2);
    this.foam.fill(0);
    this.bake(true);
  }

  // ------------------------------------------------------------ copy sim -> textures
  bake(full = false) {
    const s = this.sim, gl = this.gl, { dH, dC, dS, dF, dL, top, pal } = this;
    const { h, w, ice, lava, t, veg, fire, moist, snow, mat, scorch } = s;
    for (let i = 0, k = 0; i < N; i++, k += 4) {
      const I = ice[i], Lv = lava[i], tp = h[i] + I + Lv;
      top[i] = tp;
      dH[k] = tp; dH[k + 1] = w[i]; dH[k + 2] = I; dH[k + 3] = Lv;
      const m = mat[i], g = this.grain[i], g2 = this.grain2[i], v = veg[i], mo = moist[i];
      let r, gg, b, gloss = 0;
      switch (m) {
        case M.SOIL: case M.ASH: {
          if (m === M.ASH) { const q = 0.75 + g2 * 0.6; r = 0.24 * q; gg = 0.215 * q; b = 0.2 * q; }
          else { const q = 0.85 + g2 * 0.3; r = pal.soil[0] * q; gg = pal.soil[1] * q; b = pal.soil[2] * q; }
          if (v > 0.02) {
            const c = clamp(v * 5, 0, 1), mixk = clamp((g - 0.35) * 2.5, 0, 1), dark = 1 - clamp(v - 0.4, 0, 0.6) * 0.6;
            const dry = s.ambient > 22 && mo < 0.15 ? 0.35 : 0;
            const mk = clamp(mixk + dry, 0, 1);
            r += ((pal.grass[0] + (pal.grass2[0] - pal.grass[0]) * mk) * dark - r) * c;
            gg += ((pal.grass[1] + (pal.grass2[1] - pal.grass[1]) * mk) * dark - gg) * c;
            b += ((pal.grass[2] + (pal.grass2[2] - pal.grass[2]) * mk) * dark - b) * c;
          }
          if (mo > 0.45) { // mud
            const c = clamp((mo - 0.45) * 3.5, 0, 1) * (v > 0.3 ? 0.6 : 1);
            r += (0.30 - r) * c; gg += (0.21 - gg) * c; b += (0.14 - b) * c; gloss = c * 0.45;
          }
          break;
        }
        case M.SAND: { const q = 0.92 + g * 0.16; r = pal.sand[0] * q; gg = pal.sand[1] * q; b = pal.sand[2] * q; if (mo > 0.5) { r *= 0.75; gg *= 0.72; b *= 0.7; } break; }
        case M.ROCK: { const q = 0.82 + g * 0.3 + (h[i] - s.base[i] > 0.7 ? 0.08 : 0); r = pal.rock[0] * q; gg = pal.rock[1] * q; b = pal.rock[2] * q; break; }
        case M.BASALT: { const q = 0.8 + g2 * 0.4; r = 0.2 * q; gg = 0.19 * q; b = 0.21 * q; gloss = 0.15; break; }
        case M.OBSIDIAN: r = 0.13; gg = 0.11; b = 0.19 + g2 * 0.06; gloss = 1; break;
        case M.BRICK: { const q = ((i + ((i / W) | 0)) & 1) ? 1 : 0.9; r = 0.72 * q; gg = 0.38 * q; b = 0.25 * q; gloss = 0.2; break; }
        case M.GLASS: r = 0.55; gg = 0.85; b = 0.82; gloss = 1; break;
        default: r = 0.5; gg = 0.5; b = 0.5;
      }
      const sc_ = scorch[i];
      if (sc_ > 0 && m !== M.ASH) { const c = 1 - sc_ * 0.7; r *= c; gg *= c; b *= c; }
      let sn = snow[i] > 0.02 ? clamp(snow[i] * 1.8, 0, 1) : 0;
      if (sn > 0) { r += (0.93 - r) * sn; gg += (0.95 - gg) * sn; b += (1.0 - b) * sn; gloss = Math.max(gloss, 0.12 * sn); }
      else if (t[i] < -12 && w[i] <= 0 && I <= 0) { const c = clamp((-t[i] - 12) / 40, 0, 0.6); r += (0.75 - r) * c; gg += (0.88 - gg) * c; b += (1 - b) * c; gloss = Math.max(gloss, c); }
      dC[k] = r * 255; dC[k + 1] = gg * 255; dC[k + 2] = b * 255; dC[k + 3] = gloss * 255;
      const T = t[i];
      dS[k] = fire[i] > 0 ? Math.min(255, 90 + fire[i] * 165) : 0;
      dS[k + 1] = Lv > 0 ? clamp((T - 600) / 600, 0.05, 1) * 255 : (T > 180 && fire[i] <= 0 && w[i] < 0.1 ? clamp((T - 180) / 600, 0, 1) * 255 : 0);
      dS[k + 2] = v * 255; dS[k + 3] = sn * 255;
      const vx = s.vx[i], vy = s.vy[i], sp = Math.abs(vx) + Math.abs(vy);
      dF[k] = clamp(128 + vx * 12, 0, 255); dF[k + 1] = clamp(128 + vy * 12, 0, 255);
      const fo = w[i] > 0.03 ? clamp((sp - 7) / 16, 0, 0.6) : 0;
      this.foam[i] += (fo - this.foam[i]) * (fo > this.foam[i] ? 0.5 : 0.08);
      dF[k + 2] = this.foam[i] * 255;
      dF[k + 3] = w[i] > 0.02 ? 255 : (m <= M.SAND || m === M.ASH ? clamp((mo - 0.3) * 2, 0, 1) * 200 : 0);
      this.emit[i] = (fire[i] > 0 ? 0.5 + fire[i] * 0.6 : 0) + (Lv > 0 ? 0.9 : 0);
    }
    // emissive light: separable blur
    const E = this.emit, E2 = this.emit2;
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < H; y++) { let acc = 0; const o = y * W; for (let x = 0; x < W; x++) { acc += (E[o + x] - acc) * 0.3; E2[o + x] = acc; } acc = 0; for (let x = W - 1; x >= 0; x--) { acc += (E[o + x] - acc) * 0.3; E2[o + x] = (E2[o + x] + acc); } }
      for (let x = 0; x < W; x++) { let acc = 0; for (let y = 0; y < H; y++) { const i = y * W + x; acc += (E2[i] - acc) * 0.3; E[i] = acc; } acc = 0; for (let y = H - 1; y >= 0; y--) { const i = y * W + x; acc += (E2[i] - acc) * 0.3; E[i] += acc; } }
    }
    this.bakeN = (this.bakeN || 0) + 1;
    if (full || this.bakeN % 3 === 0) this.bakeShadow();
    for (let i = 0, k = 0; i < N; i++, k += 4) {
      dL[k] = this.shadow[i] * 255; dL[k + 1] = this.vis[i] * 255;
      dL[k + 2] = Math.min(255, E[i] * 420); dL[k + 3] = Math.max(scorch[i], mat[i] === M.ASH ? 1 : 0) * 255;
    }
    for (let a = 0, k = 0; a < AN; a++, k += 4) {
      this.dA[k] = Math.min(255, s.steam[a] * 80); this.dA[k + 1] = Math.min(255, s.smoke[a] * 120); this.dA[k + 2] = Math.min(255, s.cloud[a] * 100); this.dA[k + 3] = Math.min(255, s.dust[a] * 120);
      this.dW[k] = clamp(128 + s.wu[a] / 24 * 127, 0, 255); this.dW[k + 1] = clamp(128 + s.wv[a] / 24 * 127, 0, 255);
    }
    const up = (tx, d, w_ = W, h_ = H, type = gl.UNSIGNED_BYTE) => { gl.bindTexture(gl.TEXTURE_2D, tx); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w_, h_, gl.RGBA, type, d); };
    up(this.tex.uH, dH, W, H, gl.FLOAT); up(this.tex.uC, dC); up(this.tex.uS, dS); up(this.tex.uF, dF); up(this.tex.uL, dL);
    up(this.tex.uA, this.dA, AW, AH); up(this.tex.uWind, this.dW, AW, AH);
    this.indexWater(full);
  }

  bakeShadow() {
    const { top, shadow, vis, sim } = this, [sx, sy, sz] = this.sun;
    const hl = Math.hypot(sx, sz), dx = sx / hl, dz = sz / hl, rise = sy / hl;
    const occ = this.occ ||= new Float32Array(N);
    for (let i = 0; i < N; i++) occ[i] = top[i] + (sim.veg[i] > 0.5 ? (sim.veg[i] - 0.3) * 4.5 : 0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, h0 = top[i] + 0.15;
      let v = 1, px = x, pz = y, ray = h0, st = 1;
      for (let n = 0; n < 22; n++) {
        px += dx * st; pz += dz * st; ray += rise * st;
        const ix = px | 0, iz = pz | 0;
        if (px < 0 || pz < 0 || ix >= W || iz >= H || ray > 30) break;
        const j = iz * W + ix, d = (n < 2 ? top[j] : occ[j]) - ray;
        if (d > -0.6) { const q = clamp(0.5 - d / (0.5 + n * 0.12), 0, 1) ; const qq = n >= 2 && top[j] < ray ? Math.max(q, 0.35) : q; if (qq < v) v = qq; if (v <= 0.01) break; }
        if (n > 8) st = 1.6;
      }
      // cloud shadow
      const a = ((y / AD) | 0) * AW + ((x / AD) | 0);
      v *= 1 - clamp(sim.cloud[a] * 0.35 + sim.smoke[a] * 0.3, 0, 0.6);
      shadow[i] = v;
      let acc = 0;
      const r = 3, xl = x >= r ? i - r : i, xr = x < W - r ? i + r : i, yu = y >= r ? i - r * W : i, yd = y < H - r ? i + r * W : i;
      acc = (top[xl] + top[xr] + top[yu] + top[yd]) * 0.25 - top[i];
      vis[i] = clamp(1 - acc * 0.22, 0.45, 1.1) * (sim.veg[i] > 0.5 ? 0.85 : 1);
      if (vis[i] > 1) vis[i] = 1;
    }
  }

  // ------------------------------------------------------------ camera
  updateCamera() {
    const c = this.cam, asp = this.w / this.h;
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const tx = c.x + c.sx, tz = c.z + c.sy, ty = c.y;
    this.eye = [tx + Math.sin(c.yaw) * cp * c.dist, ty + sp * c.dist, tz + Math.cos(c.yaw) * cp * c.dist];
    perspective(this.proj, c.fov, asp, Math.max(1, c.dist * 0.08), 2500);
    this.proj[8] = c.shiftX; this.proj[9] = c.shiftY;
    lookAt(this.view, this.eye, [tx, ty, tz], [Math.sin(c.roll) * Math.cos(c.yaw), 1, -Math.sin(c.roll) * Math.sin(c.yaw)]);
    mul(this.vp, this.proj, this.view); invert(this.inv, this.vp);
    const v = this.view; this.right = [v[0], v[4], v[8]]; this.up = [v[1], v[5], v[9]];
  }
  // world -> css pixels
  project(x, y, z, out = [0, 0, 0]) {
    const p = xform(this.vp, x, y, z, this._p ||= [0, 0, 0, 0]);
    out[0] = (p[0] / p[3] * 0.5 + 0.5) * this.cssW; out[1] = (0.5 - p[1] / p[3] * 0.5) * this.cssH; out[2] = p[3];
    return out;
  }
  heightAt(x, z) {
    const s = this.sim; if (!s) return 0;
    const fx = clamp(x - 0.5, 0, W - 1.001), fz = clamp(z - 0.5, 0, H - 1.001), ix = fx | 0, iz = fz | 0, i = iz * W + ix, u = fx - ix, v = fz - iz;
    const g = j => this.top[j] + s.w[j];
    return (g(i) * (1 - u) + g(i + 1) * u) * (1 - v) + (g(i + W) * (1 - u) + g(i + W + 1) * u) * v;
  }
  groundAt(x, z) {
    const fx = clamp(x - 0.5, 0, W - 1.001), fz = clamp(z - 0.5, 0, H - 1.001), ix = fx | 0, iz = fz | 0, i = iz * W + ix, u = fx - ix, v = fz - iz, t = this.top;
    return (t[i] * (1 - u) + t[i + 1] * u) * (1 - v) + (t[i + W] * (1 - u) + t[i + W + 1] * u) * v;
  }
  // css pixels -> point on the terrain
  pick(mx, my) {
    const nx = mx / this.cssW * 2 - 1, ny = 1 - my / this.cssH * 2;
    const f = xform(this.inv, nx, ny, 1), e = this.eye;
    let dx = f[0] / f[3] - e[0], dy = f[1] / f[3] - e[1], dz = f[2] / f[3] - e[2];
    const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    if (dy > -0.01) return null;
    let t = Math.max(0, (30 - e[1]) / dy), prev = t;
    const inside = (x, z) => x >= 0 && z >= 0 && x <= W && z <= H;
    for (let n = 0; n < 400; n++) {
      const x = e[0] + dx * t, y = e[1] + dy * t, z = e[2] + dz * t;
      if (y < -2) break;
      if (inside(x, z) && y <= this.heightAt(x, z)) {
        let a = prev, b = t;
        for (let k = 0; k < 8; k++) { const m = (a + b) / 2; if (e[1] + dy * m <= this.heightAt(e[0] + dx * m, e[2] + dz * m)) b = m; else a = m; }
        return { x: e[0] + dx * b, z: e[2] + dz * b, hit: true };
      }
      prev = t; t += 0.75;
    }
    const tp = (this.cam.y - e[1]) / dy;
    return { x: e[0] + dx * tp, z: e[2] + dz * tp, hit: false };
  }

  // ------------------------------------------------------------ per-frame submission
  begin() { for (const k in this.batch) this.batch[k].n = 0; this.np = 0; this.marks.fill(0); this.nm = 0; }
  model(k, x, y, z, s, ry = 0, tilt = 0, ph = 0, amp = 0, r = 1, g = 1, b = 1, flash = 0, burn = 0, frozen = 0, squash = 0, extra = 0) {
    const B = this.batch[k] ||= { n: 0, d: new Float32Array(16 * 256) };
    if (B.n >= 256) return;
    const d = B.d; let o = B.n++ * 16;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = s; d[o + 4] = ry; d[o + 5] = tilt; d[o + 6] = ph; d[o + 7] = amp;
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = flash; d[o + 12] = burn; d[o + 13] = frozen; d[o + 14] = squash; d[o + 15] = extra;
  }
  mark(x, z, r, kind, cr, cg, cb, a) {
    if (this.nm >= 6) return; const o = this.nm++ * 4;
    this.marks[o] = x; this.marks[o + 1] = z; this.marks[o + 2] = r; this.marks[o + 3] = kind;
    this.markCol[o] = cr; this.markCol[o + 1] = cg; this.markCol[o + 2] = cb; this.markCol[o + 3] = a;
  }
  // alpha < 0: additive with that intensity
  sprite(x, y, z, s, r, g, b, a, kind = 0, rot = 0, seed = 0, ero = 0, lit = 0) {
    if (this.np >= MAXP) return; const d = this.pbuf, o = this.np++ * 16;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = s; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a;
    d[o + 8] = rot; d[o + 9] = 0; d[o + 10] = 0; d[o + 11] = kind; d[o + 12] = 0; d[o + 13] = seed; d[o + 14] = ero; d[o + 15] = lit;
  }
  streak(x, y, z, s, vx, vy, vz, len, r, g, b, a, kind = 6, lit = 0, seed = 0.5) {
    if (this.np >= MAXP) return; const d = this.pbuf, o = this.np++ * 16;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = s; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a;
    d[o + 8] = vx; d[o + 9] = vy; d[o + 10] = vz; d[o + 11] = kind; d[o + 12] = len; d[o + 13] = seed; d[o + 14] = 0; d[o + 15] = lit;
  }

  use(p) {
    const gl = this.gl, u = p.u, L = this.look;
    gl.useProgram(p.p);
    let unit = 0;
    for (const k in this.tex) { if (u[k] !== undefined) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, this.tex[k]); gl.uniform1i(u[k], unit); } unit++; }
    const f3 = (n, v) => u[n] && gl.uniform3f(u[n], v[0], v[1], v[2]);
    const f1 = (n, v) => u[n] && gl.uniform1f(u[n], v);
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, this.vp);
    if (u.uInv) gl.uniformMatrix4fv(u.uInv, false, this.inv);
    if (u.uSize) gl.uniform2f(u.uSize, W, H);
    f1('uTime', this.time); f3('uSun', this.sun); f3('uSunCol', L.sunCol); f3('uSkyCol', L.sky); f3('uGndCol', L.gnd);
    f3('uEye', this.eye); f3('uFogCol', L.fog); f3('uSkyTop', L.top); f3('uAbyss', L.abyss);
    f3('uRockCol', this.pal.rock); f3('uSoilCol', sc(this.pal.soil, 0.85)); f3('uShallow', c3(L.shallow)); f3('uDeep', c3(L.deep));
    f3('uRight', this.right); f3('uUp', this.up); f1('uFlash', this.post.flash);
    if (u.uCursor) { gl.uniform4fv(u.uCursor, this.cursor); gl.uniform4fv(u.uCursorCol, this.cursorCol); }
    if (u.uMarks) { gl.uniform4fv(u.uMarks, this.marks); gl.uniform4fv(u.uMarkCol, this.markCol); }
    return u;
  }

  draw() {
    const gl = this.gl, rt = this.rt;
    if (!rt || !this.sim) return;
    this.updateCamera();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaa ? this.msaa.fb : rt.main.fb);
    gl.viewport(0, 0, this.w, this.h);
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);

    let u = this.use(this.P.model);
    gl.uniform1i(u.uMode, 2);
    for (const s of this.statics) if (s.mode === 2) { gl.bindVertexArray(s.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, s.n, s.count); }

    this.use(this.P.terrain); gl.bindVertexArray(this.grid.vao); gl.drawElements(gl.TRIANGLES, this.grid.n, gl.UNSIGNED_INT, 0);
    this.use(this.P.skirt); gl.bindVertexArray(this.skirt.vao); gl.drawArrays(gl.TRIANGLES, 0, this.skirt.n);

    u = this.use(this.P.model);
    gl.uniform1i(u.uMode, 1);
    for (const s of this.statics) if (s.mode === 1) { gl.bindVertexArray(s.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, s.n, s.count); }
    gl.uniform1i(u.uMode, 0);
    let tot = 0; const offs = [];
    for (const k in this.batch) { const B = this.batch[k]; if (!B.n || tot + B.n > MAXI) continue; this.ibuf.set(B.d.subarray(0, B.n * 16), tot * 16); offs.push([k, tot, B.n]); tot += B.n; }
    if (tot) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ibuf, 0, tot * 16);
      for (const [k, o, n] of offs) { const m = this.models[k]; gl.bindVertexArray(m.vao); this.bindInst(this.inst, o * 64); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, n); }
    }

    // sky last, only where nothing was drawn
    gl.depthMask(false);
    this.use(this.P.sky); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (this.wet.n) { this.use(this.P.water); gl.bindVertexArray(this.wet.vao); gl.drawElements(gl.TRIANGLES, this.wet.n, gl.UNSIGNED_INT, 0); }

    if (this.np) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.use(this.P.part); gl.bindVertexArray(this.pvao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pgl); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pbuf, 0, this.np * 16);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.np);
    }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    if (this.msaa) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaa.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, rt.main.fb);
      gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    gl.bindVertexArray(this.empty);
    const pass = (p, dst, src, set) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null); gl.viewport(0, 0, dst ? dst.w : this.w, dst ? dst.h : this.h);
      gl.useProgram(p.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.tex); gl.uniform1i(p.u.uT, 0);
      set?.(p.u); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const blur = (a, b, k = 1) => { pass(this.P.blur, b, a, u => gl.uniform2f(u.uDir, k / a.w, 0)); pass(this.P.blur, a, b, u => gl.uniform2f(u.uDir, 0, k / a.h)); };
    const fancy = this.quality > 0;
    if (fancy) {
      pass(this.P.bright, rt.b1, rt.main, u => { gl.uniform2f(u.uPx, 1 / this.w, 1 / this.h); gl.uniform1f(u.uThr, this.hdr ? 1.1 : 0.8); });
      blur(rt.b1, rt.b1t);
      pass(this.P.bright, rt.b2, rt.b1, u => { gl.uniform2f(u.uPx, 1 / rt.b1.w, 1 / rt.b1.h); gl.uniform1f(u.uThr, 0); });
      blur(rt.b2, rt.b2t, 1.5); blur(rt.b2, rt.b2t, 2.5);
      if (this.post.tilt > 0) { pass(this.P.bright, rt.dof, rt.main, u => { gl.uniform2f(u.uPx, 1 / this.w, 1 / this.h); gl.uniform1f(u.uThr, 0); }); blur(rt.dof, rt.doft); }
    }
    const P = this.post;
    pass(this.P.post, null, rt.main, u => {
      [['uB1', rt.b1], ['uB2', rt.b2], ['uDof', rt.dof]].forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniform1i(u[n], i + 1); });
      gl.uniform1f(u.uTime, this.time); gl.uniform1f(u.uBloom, fancy ? P.bloom : 0); gl.uniform1f(u.uTilt, fancy ? P.tilt : 0);
      gl.uniform1f(u.uFade, P.fade); gl.uniform1f(u.uHurt, P.hurt); gl.uniform1f(u.uAscend, P.ascend);
      gl.uniform1f(u.uExpo, this.look.expo * P.expo); gl.uniform1f(u.uSat, P.sat);
      gl.uniform3f(u.uTint, 1, 1, 1); gl.uniform4fv(u.uOver, P.over);
    });
  }
}
