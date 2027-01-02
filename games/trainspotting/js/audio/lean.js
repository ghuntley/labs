// Keeping less decoded audio in memory on phones.
import { SAMPLES, CUTS } from './tracks.js';
import { A } from './tuning.js';

const KNOWN = new Set(SAMPLES);
// Effects every scene may need at once. The rest are decoded when a scene calls for them.
export const CORE = new Set('ui back next deny tick count good bad perfect goal fail done pickup whoosh thud freeze heartbeat step stepout'.split(' ').filter(n => KNOWN.has(n)));

export function isLean(nav = globalThis.navigator, win = globalThis) {
  if (!nav) return false;
  if (/[?&]lean\b/.test(win.location?.search || '')) return true;
  const ios = /iPhone|iPad|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  return ios || !!win.matchMedia?.('(pointer: coarse)').matches || (nav.deviceMemory || 8) <= 4;
}

export const lengthOf = n => { const c = CUTS[n]?.at(-1); return c ? c[0] + c[1] : 1; };

function named(src, out) {
  for (const m of src.matchAll(/['"`]([a-z]+)['"`]/g)) if (KNOWN.has(m[1])) out.add(m[1]);
  return out;
}
// Effects a game's code mentions.
export function effectsOf(C, out = new Set()) {
  for (let c = C; typeof c === 'function' && c !== Function.prototype; c = Object.getPrototypeOf(c)) {
    if (c.name === 'Play' || c.name === 'Game') break;
    named(String(c), out);
  }
  return out;
}
// Effects a scene's script mentions, with those of the games it starts.
export function effectsIn(sc, games = {}) {
  const src = String(sc?.run || ''), out = named(src, new Set());
  for (const m of src.matchAll(/play\(\s*(?:['"](\w+)['"]|([A-Z]\w*))/g)) {
    const C = m[1] ? games[m[1]] : Object.values(games).find(c => c?.name === m[2]);
    if (C) effectsOf(C, out);
  }
  return out;
}

// Holds the compressed effects and decodes them as they are wanted, dropping the least recently used.
export class Shelf {
  constructor(samples, get, decode, budget = A.leanEffectsSec) {
    this.samples = samples; this.get = get; this.decode = decode; this.budget = budget;
    this.raw = new Map(); this.busy = new Map(); this.used = new Map();
  }
  fetch(n) {
    if (!this.raw.has(n)) this.raw.set(n, Promise.resolve().then(() => this.get(n)).catch(() => { this.raw.delete(n); return null; }));
    return this.raw.get(n);
  }
  touch(n) { if (this.used.has(n)) { const s = this.used.get(n); this.used.delete(n); this.used.set(n, s); } }
  want(n) {
    if (this.samples[n]) { this.touch(n); return Promise.resolve(this.samples[n]); }
    if (!KNOWN.has(n)) return Promise.resolve(null);
    if (!this.busy.has(n)) this.busy.set(n, this.fetch(n).then(b => b && this.decode(b.slice(0))).then(b => {
      this.busy.delete(n); if (!b) return null;
      this.samples[n] = b;
      if (!CORE.has(n)) { this.used.set(n, b.duration || lengthOf(n)); this.trim(n); }
      return b;
    }).catch(() => { this.busy.delete(n); return null; }));
    return this.busy.get(n);
  }
  get held() { let s = 0; for (const v of this.used.values()) s += v; return s; }
  trim(keep) {
    let s = this.held;
    for (const [n, v] of this.used) { if (s <= this.budget) break; if (n === keep) continue; this.used.delete(n); delete this.samples[n]; s -= v; }
  }
}
