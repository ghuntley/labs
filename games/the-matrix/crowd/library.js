// Loads motion, bodies, heads and textures on demand and holds them while a chapter needs them.
import * as THREE from '../vendor/three.module.min.js';
import { unpack } from './pack.js';
import { decodeMotion } from './rig.js';
import { PEOPLE, HEADS } from './manifest.js';

const ROOT = 'assets/crowd/';

function canvas(w, h) {
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(w, h);
  c.width = w; c.height = h; return c;
}

/** A texture array filled one layer at a time. Pixels stay on the GPU only. */
class Layers {
  constructor(gl, w, h, n, aniso, ch = 4) {
    this.gl = gl; this.w = w; this.h = h; this.n = n; this.ch = ch;
    const t = this.tex = new THREE.DataArrayTexture(null, w, h, n);
    t.format = ch === 2 ? THREE.RGFormat : THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.source.dataReady = false; t.needsUpdate = true;
    gl.initTexture(t);
    this.cv = canvas(w, h); this.g = this.cv.getContext('2d', { willReadFrequently: true }); this.g.imageSmoothingQuality = 'high';
    this.src = new THREE.DataTexture(null, w, h, t.format); this.src.unpackAlignment = 1; this.at = new THREE.Vector3();
  }
  read(img, sx, sy, sw, sh) {
    this.g.drawImage(img, sx, sy, sw, sh, 0, 0, this.w, this.h);
    const d = this.g.getImageData(0, 0, this.w, this.h).data;
    return new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  }
  put(i, ...a) { this.send(i, a.length === 1 ? a[0] : this.read(...a)); }
  send(i, d) {
    this.src.image.data = d;
    this.tex.generateMipmaps = false;
    this.gl.copyTextureToTexture(this.src, this.tex, null, this.at.set(0, 0, i));
    this.tex.generateMipmaps = true; this.src.image.data = null; this.stale = true;
  }
  mips() {
    if (!this.stale) return; this.stale = false;
    const gl = this.gl.getContext(), t = this.gl.properties.get(this.tex).__webglTexture;
    if (!t) return;
    this.gl.state.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); this.gl.state.unbindTexture();
  }
  get bytes() { return this.w * this.h * this.n * this.ch * 4 / 3; }
  dispose() { this.tex.dispose(); this.cv.width = this.cv.height = 1; }
}

/** A pool of layers in one or more texture arrays of equal count. */
class Pool {
  constructor(lib, make) { this.lib = lib; this.make = make; this.layers = null; this.cap = 0; this.free = []; }
  reserve(n) {
    const gl = this.lib.gl; if (!gl || n <= this.cap) return;
    const old = this.layers, cap = Math.max(n, this.cap ? this.cap + 4 : n);
    this.layers = this.make(cap);
    if (old) for (const k in old) if (old[k]) { gl.copyTextureToTexture(old[k].tex, this.layers[k].tex, new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(old[k].w, old[k].h, this.cap)), new THREE.Vector3(0, 0, 0)); old[k].dispose(); this.layers[k].stale = true; this.layers[k].mips(); }
    for (let i = cap - 1; i >= this.cap; i--) this.free.unshift(i);
    this.cap = cap; this.lib.bind();
  }
  take() { if (!this.lib.gl) return 0; if (!this.free.length) this.reserve(this.cap + 4); return this.free.pop(); }
  give(i) { if (this.lib.gl) this.free.push(i); }
  mips() { if (this.layers) for (const k in this.layers) this.layers[k]?.mips(); }
  tex(k) { return this.layers?.[k]?.tex || null; }
  get bytes() { let s = 0; if (this.layers) for (const k in this.layers) s += this.layers[k]?.bytes || 0; return s; }
  release() { if (this.layers) for (const k in this.layers) this.layers[k]?.dispose(); this.layers = null; this.cap = 0; this.free = []; }
}

export class Library {
  constructor(R, assets, tier) {
    this.R = R; this.assets = assets; this.tier = tier;
    this.gl = R?.renderer?.isWebGLRenderer ? R.renderer : null;
    this.bodies = new Map(); this.heads = new Map(); this.pending = new Set(); this.rigs = null; this.epoch = 0; this.version = 0;
    this.U = { tCol: { value: null }, tDat: { value: null }, tMask: { value: null } };
    this.CU = { tCol: { value: null } };
    const aniso = Math.min(tier.detail >= 3 ? 8 : 4, this.R.q?.aniso ?? 4), S = tier.tex;
    // bodies and heads share one set of square layers; hair cards have their own
    this.pool = new Pool(this, n => ({ col: new Layers(this.gl, S, S, n, aniso), dat: tier.maps ? new Layers(this.gl, S / 2, S / 2, n, aniso) : null, mask: new Layers(this.gl, S / 4 * (tier.detail >= 3 ? 1.5 : 1), S / 4 * (tier.detail >= 3 ? 1.5 : 1), n, 1) }));
    this.cards = new Pool(this, n => ({ col: new Layers(this.gl, tier.card, tier.card, n, Math.min(aniso, 4), 2) }));
    if (this.gl?.domElement?.addEventListener) {
      this.onRestore = () => this.restore();
      this.gl.domElement.addEventListener('webglcontextrestored', this.onRestore);
    }
  }
  bind() { this.U.tCol.value = this.pool.tex('col'); this.U.tDat.value = this.pool.tex('dat'); this.U.tMask.value = this.pool.tex('mask'); this.CU.tCol.value = this.cards.tex('col'); }
  track(p) { this.pending.add(p); const done = () => this.pending.delete(p); p.then(done, done); return p; }
  async settle() { while (this.pending.size) await Promise.allSettled([...this.pending]); }

  motion() {
    return this.motionP ||= this.track(this.assets.buffer(ROOT + 'motion.bin').then(unpack).then(c => (this.rigs = decodeMotion(c))).catch(e => { this.motionP = null; throw e; }));
  }

  async image(path) {
    if (typeof Image === 'undefined' || !this.assets.url) return null;
    const im = new Image(); im.decoding = 'async'; im.src = this.assets.url(path); await im.decode(); return im;
  }
  images(b) { const f = ROOT + b.path; return Promise.all([this.image(f + '.webp'), this.tier.maps ? this.image(f + '_n.webp') : null, b.card >= 0 ? this.image(f + '_c.webp') : null]); }
  upload(b, [im, nm, cm]) {
    const W = im.width, L = this.pool.layers;
    L.col.put(b.layer, im, 0, 0, W, W);
    L.mask.put(b.layer, im, W / 2, W, W / 2, W / 2);
    if (L.dat && nm) {
      // normal x and y (doubled, stored side by side) and roughness share one layer
      const D = L.dat, w = nm.width / 2, h = nm.height, d = D.read(im, 0, W, W / 2, W / 2), x = D.read(nm, 0, 0, w, h), y = D.read(nm, w, 0, w, h);
      for (let i = 0; i < d.length; i += 4) { d[i] = x[i]; d[i + 1] = y[i]; }
      D.put(b.layer, d);
    }
    if (cm && this.cards.layers) {
      const C = this.cards.layers.col, w = cm.width / 2, s = C.read(cm, 0, 0, w, cm.height), a = C.read(cm, w, 0, w, cm.height), o = new Uint8Array(C.w * C.h * 2);
      for (let i = 0, j = 0; i < o.length; i += 2, j += 4) { o[i] = s[j]; o[i + 1] = a[j]; }
      C.put(b.card, o);
    }
    if (!this.mipQ) this.mipQ = Promise.resolve().then(() => { this.mipQ = null; this.pool.mips(); this.cards.mips(); });
  }

  /** Load bodies and heads; resolves when all are usable. Without `heads`, each body brings its own. */
  load(ids, heads = ids) {
    ids = [...new Set(ids)].filter(id => PEOPLE[id]); heads = [...new Set(heads)].filter(id => HEADS[id]);
    const nh = heads.filter(id => !this.heads.has(id));
    const need = ids.filter(id => !this.bodies.has(id)).length + nh.length;
    if (this.gl) {
      if (need > this.pool.free.length) { this.evict(need - this.pool.free.length); if (need > this.pool.free.length) this.pool.reserve(this.pool.cap + need - this.pool.free.length); }
      const nc = nh.filter(id => HEADS[id].has.includes('c')).length;
      if (nc > this.cards.free.length) this.cards.reserve(this.cards.cap + nc - this.cards.free.length);
    }
    return Promise.all([this.motion(), ...ids.map(id => this.body(id).ready), ...heads.map(id => this.head(id).ready)]);
  }
  body(id) { return this.get(this.bodies, id, PEOPLE[id], 'p/'); }
  head(id) { return this.get(this.heads, id, HEADS[id], 'h/'); }
  get(map, id, meta, dir) {
    let b = map.get(id);
    if (b) { b.epoch = this.epoch; return b; }
    b = { id, meta, sex: meta.sex, path: dir + id, map, layer: this.pool.take(), card: dir === 'h/' && meta.has.includes('c') ? this.cards.take() : -1, epoch: this.epoch, ok: false, users: 0 };
    map.set(id, b);
    b.ready = this.track(Promise.all([this.assets.buffer(`${ROOT}${b.path}.bin`).then(unpack), this.gl ? this.images(b) : null]).then(([c, im]) => {
      if (b.dead) return b;
      b.lods = c.meta.lods; b.vb = c.data.v; b.fb = c.data.f || null; b.ib = new Uint16Array(c.data.i.buffer, c.data.i.byteOffset, c.data.i.byteLength / 2);
      if (im) this.upload(b, im);
      b.ok = true; this.version++;
      return b;
    }).catch(e => { console.warn('crowd: ' + b.path, e); b.failed = true; return b; }));
    return b;
  }
  all() { return [...this.bodies.values(), ...this.heads.values()]; }
  restore() {
    if (!this.pool.layers) return;
    for (const [P, k] of [[this.pool, 'layer'], [this.cards, 'card']]) {
      const cap = P.cap; if (!cap) continue; P.release(); P.reserve(cap);
      const used = new Set(this.all().map(b => b[k])); P.free = P.free.filter(i => !used.has(i));
    }
    for (const b of this.all()) if (b.ok) this.track(this.images(b).then(im => { if (!b.dead && im[0]) this.upload(b, im); }).catch(() => {}));
  }
  drop(b) {
    b.dead = true; b.ok = false; b.map.delete(b.id); b.onDrop?.(b);
    this.pool.give(b.layer); if (b.card >= 0) this.cards.give(b.card);
    this.assets.release?.(`${ROOT}${b.path}.bin`);
    this.version++;
  }
  evict(n) {
    const idle = this.all().filter(b => !b.users && b.epoch < this.epoch).sort((a, b) => a.epoch - b.epoch);
    for (const b of idle.slice(0, n)) this.drop(b);
  }
  /** Between chapters. */
  trim(keep = 1) {
    this.epoch++;
    for (const b of this.all()) if (!b.users && this.epoch - b.epoch > keep) this.drop(b);
    if (!this.bodies.size && !this.heads.size && this.pool.layers) this.release();
  }
  release() { this.pool.release(); this.cards.release(); this.bind(); }
  get bytes() { return this.pool.bytes + this.cards.bytes; }
  dispose() {
    for (const b of this.all()) this.drop(b);
    this.release();
    if (this.onRestore) this.gl.domElement.removeEventListener('webglcontextrestored', this.onRestore);
  }
}
