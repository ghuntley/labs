// Fetching and decoding. Music and effects are decoded below the context rate to save memory.
import { BANK } from './bank.js';
import { T } from './tuning.js';
import { impulse } from './spaces.js';

const OAC = () => globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
let core;
async function fetchBytes(path) {
  if (typeof window !== 'undefined' || typeof importScripts === 'function') {
    core ||= await import('../core/assets.js');
    return core.bytes('audio/' + path);
  }
  const fs = await import(/* @vite-ignore */ 'node:' + 'fs/promises');
  const b = await fs.readFile(new URL('../../assets/audio/' + path, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

export const decode = (c, b) => new Promise((ok, no) => { const r = c.decodeAudioData(b, ok, no); if (r && r.then) r.then(ok, no); });

function pathOf(key) {
  if (key.startsWith('music:')) return 'music/' + key.slice(6);
  if (key.startsWith('radio:')) return 'music/' + key.slice(6);
  if (key.startsWith('loop:')) return BANK.loops[key.slice(5)].f;
  return BANK.banks[key].f;
}

// Browsers differ in how much encoder delay they leave at the head of an MP3.
// Each bank opens with a short tick at a known time; find it.
function syncOffset(buf, at) {
  const d = buf.getChannelData(0), sr = buf.sampleRate, n = Math.min(d.length, Math.floor((at + 0.15) * sr));
  let pk = 0, i0 = 0;
  for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > pk) { pk = a; i0 = i; } }
  if (pk < 0.05) return 0;
  const off = i0 / sr - at;
  return Math.abs(off) < 0.12 ? off : 0;
}

const irs = new Map();
const shared = new Map(); // compressed bytes survive between engines
const size = B => B.buf.length * B.buf.numberOfChannels * 4;

// Fetches the compressed file without decoding it; works before there is an audio context.
export function prefetch(key) {
  const path = pathOf(key);
  let bytes = shared.get(path);
  if (!bytes) { bytes = fetchBytes(path); shared.set(path, bytes); bytes.catch(() => shared.delete(path)); }
  return bytes;
}

export class Store {
  constructor(ctx, { low = false, keepAll = false } = {}) {
    this.ctx = ctx; this.low = low; this.keepAll = keepAll;
    this.bufs = new Map(); this.wait = new Map(); this.recent = []; this.failed = new Map(); this.dec = {};
    this.tick = 0; this.inUse = () => [];
  }
  decoder(key) {
    const music = key.startsWith('music:');
    let rate = music ? (this.low ? T.musicRateLowHz : T.musicRateHz) : (this.low ? T.sfxRateLowHz : T.sfxRateHz);
    if (BANK.banks[key]?.hz || (key.startsWith('loop:') && BANK.loops[key.slice(5)]?.hz)) rate = Math.min(rate, (BANK.banks[key] || BANK.loops[key.slice(5)]).hz);
    if (this.keepAll || rate >= this.ctx.sampleRate) return this.ctx;
    if (!(rate in this.dec)) { try { const C = OAC(); this.dec[rate] = C ? new C(2, 128, rate) : null; } catch { this.dec[rate] = null; } }
    return this.dec[rate] || this.ctx;
  }
  get(key) { const B = this.bufs.get(key); if (B) B.used = ++this.tick; return B; }
  has(key) { return this.bufs.has(key); }
  load(key) {
    if (this.bufs.has(key)) return Promise.resolve(this.get(key));
    if (this.wait.has(key)) return this.wait.get(key);
    if (this.dead) return Promise.resolve(null);
    const f = this.failed.get(key);
    if (f && Date.now() - f < T.retrySec * 1000) return Promise.resolve(null);
    const path = pathOf(key);
    const p = (async () => {
      try {
        const raw = await prefetch(key), d = this.decoder(key);
        let buf;
        try { buf = await decode(d, raw.slice(0)); } catch (e) { if (d === this.ctx) throw e; buf = await decode(this.ctx, raw.slice(0)); }
        const B = { buf, off: BANK.banks[key] ? syncOffset(buf, BANK.sync) : 0, used: ++this.tick };
        if (this.dead) return null;
        this.bufs.set(key, B); this.failed.delete(key);
        if (key.startsWith('music:')) this.evict(); else this.trim(key);
        return B;
      } catch (e) { this.failed.set(key, Date.now()); console.warn('audio:', path, e?.message || e); return null; }
      finally { this.wait.delete(key); }
    })();
    this.wait.set(key, p);
    return p;
  }
  touch(files) {
    const id = files[0]; this.recent = this.recent.filter(f => f[0] !== id); this.recent.push(files); this.evict();
  }
  evict() {
    if (this.keepAll) return;
    const keep = new Set(this.recent.slice(-T.musicCacheCount).flat());
    for (const k of this.bufs.keys()) if (k.startsWith('music:') && !keep.has(k)) this.bufs.delete(k);
  }
  // Drops the least recently used effects and loops once decoded audio passes the budget.
  trim(fresh) {
    if (this.keepAll) return;
    const max = (this.low ? T.effectsMBLow : T.effectsMB) * 1e6;
    let n = 0; const list = [];
    for (const [k, B] of this.bufs) if (!k.startsWith('music:')) { n += size(B); list.push([k, B]); }
    if (n <= max) return;
    const keep = new Set([fresh, 'core', ...this.inUse()]);
    list.sort((a, b) => a[1].used - b[1].used);
    for (const [k, B] of list) { if (n <= max) break; if (keep.has(k)) continue; this.bufs.delete(k); n -= size(B); }
  }
  ir(kind, rate, max) {
    const k = `${kind}${rate}${max}`; if (!irs.has(k)) irs.set(k, impulse(kind, rate, max)); return irs.get(k);
  }
  bytes() { let n = 0; for (const B of this.bufs.values()) n += size(B); return n; }
  clear() { this.dead = true; this.bufs.clear(); }
}
export { fetchBytes, pathOf };
