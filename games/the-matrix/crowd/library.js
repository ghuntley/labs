// Loads motion, bodies and textures on demand and holds them while a chapter needs them.
import * as THREE from '../vendor/three.module.min.js';
import { unpack } from './pack.js';
import { decodeMotion } from './rig.js';
import { PEOPLE } from './manifest.js';

const ROOT = 'assets/crowd/';

function canvas(w, h) {
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(w, h);
  c.width = w; c.height = h; return c;
}

/** A texture array filled one layer at a time. Pixels stay on the GPU only. */
class Layers {
  constructor(gl, w, h, n, aniso) {
    this.gl = gl; this.w = w; this.h = h; this.n = n;
    const t = this.tex = new THREE.DataArrayTexture(null, w, h, n);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.source.dataReady = false; t.needsUpdate = true;
    gl.initTexture(t);
    this.cv = canvas(w, h); this.g = this.cv.getContext('2d', { willReadFrequently: true }); this.g.imageSmoothingQuality = 'high';
    this.src = new THREE.DataTexture(null, w, h); this.at = new THREE.Vector3();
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
  get bytes() { return this.w * this.h * this.n * 4 * 4 / 3; }
  dispose() { this.tex.dispose(); this.cv.width = this.cv.height = 1; }
}

export class Library {
  constructor(R, assets, tier) {
    this.R = R; this.assets = assets; this.tier = tier;
    this.gl = R?.renderer?.isWebGLRenderer ? R.renderer : null;
    this.bodies = new Map(); this.pending = new Set(); this.rigs = null; this.epoch = 0; this.version = 0;
    this.U = { tCol: { value: null }, tDat: { value: null }, tMask: { value: null } };
    this.layers = null; this.cap = 0; this.free = [];
    if (this.gl?.domElement?.addEventListener) {
      this.onRestore = () => this.restore();
      this.gl.domElement.addEventListener('webglcontextrestored', this.onRestore);
    }
  }
  track(p) { this.pending.add(p); const done = () => this.pending.delete(p); p.then(done, done); return p; }
  async settle() { while (this.pending.size) await Promise.allSettled([...this.pending]); }

  motion() {
    return this.motionP ||= this.track(this.assets.buffer(ROOT + 'motion.bin').then(unpack).then(c => (this.rigs = decodeMotion(c))).catch(e => { this.motionP = null; throw e; }));
  }

  /** Make room for n bodies. Growing reallocates, so ask for everything a chapter needs at once. */
  reserve(n) {
    if (!this.gl || n <= this.cap) return;
    const old = this.layers, u = this.tier.tex, aniso = Math.min(4, this.R.q?.aniso ?? 4), cap = Math.max(n, this.cap ? this.cap + 4 : n);
    const d = Math.max(16, Math.round(u / 2)), m = Math.max(12, Math.round(u * 0.375));
    this.layers = { col: new Layers(this.gl, 8 * u, 5 * u, cap, aniso), dat: this.tier.maps ? new Layers(this.gl, 8 * d, 5 * d, cap, aniso) : null, mask: new Layers(this.gl, 8 * m, 5 * m, cap, 1) };
    if (old) {
      for (const k in old) if (old[k]) { this.gl.copyTextureToTexture(old[k].tex, this.layers[k].tex, new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(old[k].w, old[k].h, this.cap)), new THREE.Vector3(0, 0, 0)); old[k].dispose(); this.layers[k].stale = true; this.layers[k].mips(); }
    }
    for (let i = cap - 1; i >= this.cap; i--) this.free.unshift(i);
    this.cap = cap;
    this.U.tCol.value = this.layers.col.tex; this.U.tDat.value = this.layers.dat?.tex || null; this.U.tMask.value = this.layers.mask.tex;
  }

  async image(path) {
    if (typeof Image === 'undefined' || !this.assets.url) return null;
    const im = new Image(); im.decoding = 'async'; im.src = this.assets.url(path); await im.decode(); return im;
  }
  images(id) { return Promise.all([this.image(`${ROOT}p/${id}.webp`), this.tier.maps ? this.image(`${ROOT}p/${id}_n.webp`) : null]); }
  upload(b, [im, nm]) {
    const W = im.width, H = W * 5 / 8, L = this.layers;
    L.col.put(b.layer, im, 0, 0, W, H);
    L.mask.put(b.layer, im, W / 2, H, W / 2, H / 2);
    if (L.dat && nm) {
      // normal x and y (doubled, stored side by side) and roughness share one layer
      const D = L.dat, w = nm.width / 2, h = nm.height, d = D.read(im, 0, H, W / 2, H / 2), x = D.read(nm, 0, 0, w, h), y = D.read(nm, w, 0, w, h);
      for (let i = 0; i < d.length; i += 4) { d[i] = x[i]; d[i + 1] = y[i]; }
      D.put(b.layer, d);
    }
    if (!this.mipQ) this.mipQ = Promise.resolve().then(() => { this.mipQ = null; if (this.layers) for (const k in this.layers) this.layers[k]?.mips(); });
  }

  /** Load several bodies; resolves when all are usable. */
  load(ids) {
    ids = [...new Set(ids)].filter(id => PEOPLE[id]);
    const need = ids.filter(id => !this.bodies.has(id)).length;
    if (need > this.free.length) { this.evict(need - this.free.length); if (need > this.free.length) this.reserve(this.cap + need - this.free.length); }
    return Promise.all([this.motion(), ...ids.map(id => this.body(id).ready)]);
  }
  body(id) {
    let b = this.bodies.get(id);
    if (b) { b.epoch = this.epoch; return b; }
    if (this.gl && !this.free.length) this.reserve(this.cap + 4);
    b = { id, meta: PEOPLE[id], sex: PEOPLE[id].sex, layer: this.gl ? this.free.pop() : 0, epoch: this.epoch, ok: false, users: 0, geo: null };
    this.bodies.set(id, b);
    b.ready = this.track(Promise.all([this.assets.buffer(`${ROOT}p/${id}.bin`).then(unpack), this.gl ? this.images(id) : null]).then(([c, im]) => {
      if (b.dead) return b;
      b.lods = c.meta.lods; b.vb = c.data.v; b.ib = new Uint16Array(c.data.i.buffer, c.data.i.byteOffset, c.data.i.byteLength / 2);
      if (im) this.upload(b, im);
      b.ok = true; this.version++;
      return b;
    }).catch(e => { console.warn('crowd: ' + id, e); b.failed = true; return b; }));
    return b;
  }
  restore() {
    if (!this.layers) return;
    const cap = this.cap; for (const k in this.layers) this.layers[k]?.dispose();
    this.layers = null; this.cap = 0; this.free = []; this.reserve(cap);
    this.free = this.free.filter(i => ![...this.bodies.values()].some(b => b.layer === i));
    for (const b of this.bodies.values()) if (b.ok) this.track(this.images(b.id).then(im => { if (!b.dead && im[0]) this.upload(b, im); }).catch(() => {}));
  }
  drop(b) {
    b.dead = true; b.ok = false; this.bodies.delete(b.id); b.onDrop?.(b);
    if (this.gl) this.free.push(b.layer);
    this.assets.release?.(`${ROOT}p/${b.id}.bin`);
    this.version++;
  }
  evict(n) {
    const idle = [...this.bodies.values()].filter(b => !b.users && b.epoch < this.epoch).sort((a, b) => a.epoch - b.epoch);
    for (const b of idle.slice(0, n)) this.drop(b);
  }
  /** Between chapters. */
  trim(keep = 1) {
    this.epoch++;
    for (const b of [...this.bodies.values()]) if (!b.users && this.epoch - b.epoch > keep) this.drop(b);
    if (!this.bodies.size && this.layers) this.release();
  }
  release() {
    if (this.layers) for (const k in this.layers) this.layers[k]?.dispose();
    this.layers = null; this.cap = 0; this.free = [];
    this.U.tCol.value = this.U.tDat.value = this.U.tMask.value = null;
  }
  get bytes() { let s = 0; if (this.layers) for (const k in this.layers) s += this.layers[k]?.bytes || 0; return s; }
  dispose() {
    for (const b of [...this.bodies.values()]) this.drop(b);
    this.release();
    if (this.onRestore) this.gl.domElement.removeEventListener('webglcontextrestored', this.onRestore);
  }
}
