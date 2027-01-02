// Loading and decoding of the cast kit built by tests/dark-city/cast/art/build.py.
import * as THREE from '../vendor/three.js';
import * as assets from '../core/assets.js';

// Column-major first differences -> interleaved floats.
function undelta(a, n, k, s) {
  const out = new Float32Array(n * k);
  for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { v = ((v + a[c * n + i]) << 16) >> 16; out[i * k + c] = v * s; } }
  return out;
}
function unindex(a) { const out = new Uint16Array(a.length); let v = 0; for (let i = 0; i < a.length; i++) { v = ((v + a[i]) << 16) >> 16; out[i] = v; } return out; }
function inter(a, n, k, T = a.constructor, s = 1) { const out = new T(n * k); for (let c = 0; c < k; c++) for (let i = 0; i < n; i++) out[i * k + c] = a[c * n + i] * s; return out; }

function geometry(v, key, n) {
  const g = (s) => v[key ? `${key}.${s}` : s];
  const d = { n, pos: undelta(g('p'), n, 3, 1 / 12000), nor: inter(g('n'), n, 3, Float32Array, 1 / 127), uv: undelta(g('uv'), n, 2, 1 / 32000),
    j: inter(g('j'), n, 4), w: inter(g('w'), n, 4), idx: unindex(g('i')), lo: g('lo') ? unindex(g('lo')) : null };
  if (g('k') && key) { d.m = undelta(g('m'), n, 2, 1 / 4000); d.k = inter(g('k'), n, 3); }
  if (g('ao')) d.ao = g('ao');
  if (g('op')) d.op = g('op');
  if (g('tan')) d.tan = inter(g('tan'), n, 3, Float32Array, 1 / 127);
  return d;
}

function sparse(v, key, s) {
  const I = v[key + '.i']; if (!I) return null;
  const idx = new Uint16Array(I.length); let o = 0; for (let i = 0; i < I.length; i++) { o += I[i]; idx[i] = o; }
  return { idx, d: undelta(v[key + '.d'], I.length, 3, s) };
}

const load = (p) => assets.bytes('cast/' + p).then(assets.unpack);

export class Kit {
  constructor(R) { this.R = R; this.cache = new Map(); this.level = R.q?.level ?? 2; }
  async init() {
    const [k, a] = await Promise.all([assets.json('cast/kit.json'), load('anims.bin')]);
    Object.assign(this, k); this.wearInfo = k.wear; delete this.wear;
    this.B = Object.fromEntries(k.bones.map((b, i) => [b, i]));
    this.S = Object.fromEntries(k.shapes.map((b, i) => [b, i]));
    this.anim = decodeAnims(a);
    return this;
  }
  get(key, make) { let p = this.cache.get(key); if (!p) { p = make(); p.catch(() => this.cache.delete(key)); this.cache.set(key, p); } return p; }
  texMax(hero) { return [0, 512, hero ? 1024 : 512, 1024, 2048][this.level]; }

  head(fr) {
    return this.get('head:' + fr, async () => {
      const d = await load(`head_${fr}.bin`), g = geometry(d.v, '', d.nv);
      g.kind = d.v.k; g.lash = d.lash; g.eyes = d.eyes; g.shapes = d.shapes.map((s) => sparse(d.v, 's.' + s, 1 / 40000)); g.nshapes = d.shapes.map((s) => sparse(d.v, 'sn.' + s, 1 / 500));
      return g;
    });
  }
  face(id, hero) {
    return this.get('face:' + id, async () => {
      const meta = this.faces[id], max = this.texMax(hero);
      const [h, d, map, nrm] = await Promise.all([this.head(meta.fr), load(`f/${id}.bin`),
        max ? assets.texture(`cast/f/${id}.webp`, { flip: false, max }) : null, max ? assets.texture(`cast/f/${id}_n.webp`, { flip: false, srgb: false, max: max / 2 }) : null]);
      const dl = undelta(d.v.d, h.n, 3, 1 / 20000), pos = new Float32Array(h.n * 3);
      for (let i = 0; i < pos.length; i++) pos[i] = h.pos[i] + dl[i];
      return { id, meta, head: h, pos, nor: inter(d.v.n, h.n, 3, Float32Array, 1 / 127), map, nrm };
    });
  }
  wear(id) { return this.get('wear:' + id, async () => { const d = await load(`g/${id}.bin`); return Object.assign(geometry(d.v, 'g', d.nv), { id, meta: this.wearInfo[id] }); }); }
  hairGeo(id) {
    return this.get('hair:' + id, async () => {
      const [d, tex] = await Promise.all([load(`h/${id}.bin`), this.level > 0 ? this.shared(`h/${this.hair[id]}.webp`, { max: this.level < 2 ? 256 : this.level < 3 ? 512 : 1024 }) : null]);
      return Object.assign(geometry(d.v, 'h', d.nv), { id, tex });
    });
  }
  shared(name, o) { return this.get('tex:' + name, () => assets.texture('cast/' + name, { flip: false, srgb: false, ...o })); }

  drop(key) {
    const p = this.cache.get(key); if (!p) return; this.cache.delete(key);
    p.then((v) => { if (v?.isTexture) assets.release(v); else { assets.release(v?.map); assets.release(v?.nrm); } }).catch(() => {});
  }
  dispose() { for (const k of [...this.cache.keys()]) this.drop(k); }
}

function decodeAnims(a) {
  const nt = a.tracks.length, total = a.v.root.length / 3, rot = new Float32Array(total * nt * 4), root = new Float32Array(total * 3), grip = new Float32Array(total * 2);
  const Q = a.v.rot, Rt = a.v.root, G = a.v.grip;
  for (const name in a.clips) {
    const c = a.clips[name]; c.name = name; c.dur = (c.loop ? c.n : Math.max(1, c.n - 1)) / c.fps;
    for (let b = 0; b < nt; b++) for (let k = 0; k < 4; k++) {
      let v = 0; const o = c.s * nt * 4 + (b * 4 + k) * c.n;
      for (let f = 0; f < c.n; f++) { v += Q[o + f]; rot[((c.s + f) * nt + b) * 4 + k] = v / 2047; }
    }
    for (let k = 0; k < 3; k++) { let v = 0; for (let f = 0; f < c.n; f++) { v += Rt[(c.s + f) * 3 + k]; root[(c.s + f) * 3 + k] = v / 4000; } }
  }
  for (let i = 0; i < grip.length; i++) grip[i] = G[i] / 255;
  return { clips: a.clips, alias: a.alias || {}, rot, root, grip, nt, hip: a.hip, seat: a.seat };
}

// ------------------------------------------------------------------ shared atlas of garment maps
async function pixels(path) {
  const blob = new Blob([await assets.bytes('cast/' + path)], { type: 'image/webp' });
  let img;
  if (typeof createImageBitmap === 'function') {
    try { img = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { img = null; }
  }
  if (!img) { img = new Image(); const u = URL.createObjectURL(blob); img.src = u; try { await img.decode(); } finally { URL.revokeObjectURL(u); } }
  return img;
}

// Garment maps live side by side in two big textures, so that a whole outfit is one draw.
export class Atlas {
  constructor(R, size) {
    this.R = R; this.size = size; this.cell = size / 16; this.n = 16; this.used = new Uint8Array(256); this.slots = new Map(); this.tick = 0;
    const mk = () => {
      // storage on the GPU only
      const t = new THREE.DataTexture(null, size, size, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.anisotropy = 4; t.flipY = false; t.source.dataReady = false; t.needsUpdate = true; R.renderer.initTexture(t); return t;
    };
    this.a = mk(); this.b = mk();
    this.canvas = document.createElement('canvas'); this.ctx = this.canvas.getContext('2d');
  }
  find(c) {
    for (let y = 0; y + c <= this.n; y += 1) for (let x = 0; x + c <= this.n; x += 1) {
      if ((x % Math.min(c, 2)) || (y % Math.min(c, 2))) continue;
      let ok = true; for (let j = 0; j < c && ok; j++) for (let i = 0; i < c; i++) if (this.used[(y + j) * this.n + x + i]) { ok = false; break; }
      if (ok) return [x, y];
    }
    return null;
  }
  fill() { let n = 0; for (const s of this.slots.values()) if (s.refs > 0) n += s.c * s.c; return n / 256; }
  mark(s, v) { for (let j = 0; j < s.c; j++) for (let i = 0; i < s.c; i++) this.used[(s.y + j) * this.n + s.x + i] = v; }
  alloc(c) {
    for (; c >= 1; c >>= 1) {
      let p = this.find(c);
      while (!p) {
        const free = [...this.slots.values()].filter((s) => s.refs <= 0 && s.ready).sort((a, b) => a.t - b.t)[0];
        if (!free) break; this.mark(free, 0); this.slots.delete(free.id); p = this.find(c);
      }
      if (p) return { x: p[0], y: p[1], c };
    }
    return null;
  }
  // Resolves to a slot { u, v, s } in atlas uv, or null when there is no room.
  acquire(id, px) {
    let s = this.slots.get(id);
    if (s) { s.refs++; s.t = ++this.tick; return s.p; }
    const c = Math.max(1, Math.min(this.n / 2, Math.round(px / this.cell)));
    const at = this.alloc(c); if (!at) return Promise.resolve(null);
    s = { id, ...at, refs: 1, t: ++this.tick, ready: false, u: at.x / this.n, v: at.y / this.n, s: at.c / this.n };
    this.mark(s, 1); this.slots.set(id, s);
    const size = s.c * this.cell;
    s.p = Promise.all([pixels(`g/${id}.webp`), pixels(`g/${id}_n.webp`)]).then(([a, b]) => {
      if (this.dead) return null;
      this.put(this.a, a, s, size); this.put(this.b, b, s, size); a.close?.(); b.close?.(); s.ready = true; return s;
    }).catch((e) => { console.warn('cast: ' + e.message); this.mark(s, 0); this.slots.delete(id); return null; });
    return s.p;
  }
  put(dst, img, s, size) {
    if (img.width !== size) { const cv = this.canvas; cv.width = cv.height = size; this.ctx.imageSmoothingQuality = 'high'; this.ctx.drawImage(img, 0, 0, size, size); img = cv; }
    const src = new THREE.Texture(img); src.flipY = false;
    dst.generateMipmaps = false;
    this.R.renderer.copyTextureToTexture(src, dst, null, new THREE.Vector2(s.x * this.cell, s.y * this.cell));
    dst.generateMipmaps = true;
    if (!this.dirty) { this.dirty = true; queueMicrotask(() => this.flush()); }
  }
  // Mipmaps are rebuilt once for a batch of uploads.
  flush() {
    if (!this.dirty || this.dead) return; this.dirty = false;
    const r = this.R.renderer, gl = r.getContext();
    for (const t of [this.a, this.b]) { const g = r.properties.get(t).__webglTexture; if (g) { r.state.bindTexture(gl.TEXTURE_2D, g); gl.generateMipmap(gl.TEXTURE_2D); r.state.unbindTexture(); } }
  }
  release(id) { const s = this.slots.get(id); if (s) s.refs--; }
  dispose() { this.dead = true; this.a.dispose(); this.b.dispose(); this.slots.clear(); }
}
