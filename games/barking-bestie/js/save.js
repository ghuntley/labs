// Compact checkpoint codec shared by the browser and the realtime hub.
// The whole game packs into one base64url string that fits a 3 KiB slot.
import { E } from './tuning.js';
import * as C from './content.js';
import { BARS, ITEMS, COUNTERS, freshState } from './sim.js';

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const LOOK = new Int16Array(128).fill(-1);
for (let i = 0; i < 64; i++) LOOK[ALPHA.charCodeAt(i)] = i;
export const MAX_CODE = 2900;
const VERSION = 1;

function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    s += ALPHA[n >> 18] + ALPHA[(n >> 12) & 63];
    if (i + 1 < bytes.length) s += ALPHA[(n >> 6) & 63];
    if (i + 2 < bytes.length) s += ALPHA[n & 63];
  }
  return s;
}
function fromB64(s) {
  const out = []; let acc = 0, n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i), v = c < 128 ? LOOK[c] : -1;
    if (v < 0) return null;
    acc = ((acc << 6) | v) & 0xffff; n += 6;
    if (n >= 8) { n -= 8; out.push((acc >> n) & 255); }
  }
  return out;
}

class W {
  constructor() { this.b = []; }
  u8(v) { this.b.push(v & 255); }
  int(v) { v = Math.max(0, Math.floor(Number.isFinite(v) ? Math.min(v, 2 ** 48) : 0)); while (v >= 128) { this.b.push((v % 128) | 128); v = Math.floor(v / 128); } this.b.push(v); }
  // Non-negative float: small integers inline, otherwise 4 bytes in log space (~1e-6 relative precision).
  num(v) {
    if (!(v > 0)) return this.u8(0);
    if (Number.isInteger(v) && v < 2 ** 32) { if (v < 127) return this.u8(v); this.u8(127); return this.int(v); }
    const q = Math.min(2 ** 32 - 1, Math.max(1, Math.round((Math.log2(Math.min(v, E.maxNum)) + OFF) * SCALE)));
    this.u8(255); this.u8(q >>> 24); this.u8(q >>> 16); this.u8(q >>> 8); this.u8(q);
  }
}
const OFF = 20, SCALE = (2 ** 32 - 1) / 1020;
class R {
  constructor(b) { this.b = b; this.i = 0; }
  u8() { if (this.i >= this.b.length) throw 0; return this.b[this.i++]; }
  int(max = 2 ** 48) { let v = 0, m = 1; for (let k = 0; k < 8; k++) { const c = this.u8(); v += (c & 127) * m; if (c < 128) { if (v > max) throw 0; return v; } m *= 128; } throw 0; }
  num() {
    const c = this.u8(); if (c < 127) return c; if (c === 127) return this.int(2 ** 32); if (c !== 255) throw 0;
    const q = ((this.u8() * 16777216) + (this.u8() << 16) + (this.u8() << 8) + this.u8());
    return Math.min(E.maxNum, 2 ** (q / SCALE - OFF));
  }
}

// Schema: [key, kind, ...]. 'i' int(max), 's' signed small int (stored +1), 'n' float, 'f' fraction, 't' seconds.
const I = (k, max) => [k, 'i', max], N = k => [k, 'n'], A = (k, len, kind, max) => [k, 'a', len, kind, max];
const AUTO = ['train', 'pounce', 'skills', 'fiend', 'equip', 'frenzy'];
const BIG = 2 ** 48;
const SCHEMA = [
  I('breed', C.BREEDS.length - 1), I('time', BIG), I('savedAt', BIG), I('run', BIG), I('boss', E.maxBoss), N('woof'), I('prevBoss', E.maxBoss), N('prevTime'),
  N('kibble'), N('bestDrop'), N('drool'), A('res', 2, 'n'), A('spells', C.SPELLS.length, 'n'), I('tapeSel', C.TAPES.length - 1), I('holeN', 1e6), A('scruffT', C.SCRUFFS.length, 'n'),
  I('best', E.maxBoss), A('bestD', 3, 'i', E.maxBoss), I('diff', 2), I('maxDiff', 2), N('treats'), N('treatsAll'), N('woofBest'),
  A('caps', 12, 'i', 120), I('skills', 255), I('feat', 2 ** C.FEATURES.length - 1),
  A('shop', C.SHOP.length, 'i', 9999), A('perks', C.PERKS.length, 'i', 100), A('quirks', C.QUIRKS.length, 'i', 100),
  I('chew', BIG), I('tag', 9), A('daycare', 4, 's', ITEMS.length), I('dayT', 100),
  I('zone', C.ZONES.length - 1), A('fiendKills', C.FIENDS.length, 'i', 1e9), A('fiendCd', C.FIENDS.length, 'i', 1e5),
  I('holeCd', 1e5), I('tower', 5000), I('towerBest', 5000), N('claws'),
  ['chal', 's', C.CHALLENGES.length], I('chalT', BIG), A('chals', C.CHALLENGES.length, 'i', 5),
  I('seeds', BIG), A('fruitT', 6, 'i', 1e5), A('fruitTier', 6, 'i', 24), A('fruitN', 6, 'n'),
  A('dig', 8, 'i', 60), I('digOn', 255), I('scruffOn', 63), A('scruffP', 6, 'n'),
  N('qp'), I('majors', 5), I('majorT', 1000), I('mixT', 1000), A('mixB', C.MIX_STATS.length, 'n'),
  A('wish', C.WISHES.length, 'i', 10), I('wishSel', C.WISHES.length - 1), ['wishP', 'f'], I('ach', 2 ** C.ACH.length - 1), I('seen', 2 ** 30),
];
const lim = (v, max) => Math.max(0, Math.min(max, Math.floor(v) || 0));
function put(w, kind, v, max) { if (kind === 'n') w.num(v); else if (kind === 'f') w.u8(lim(v * 255, 255)); else if (kind === 's') w.int(lim(v + 1, max)); else w.int(lim(v, max)); }
function get(r, kind, max) { if (kind === 'n') return r.num(); if (kind === 'f') return r.u8() / 255; if (kind === 's') return r.int(max) - 1; return r.int(max); }

export function encode(s) {
  const w = new W(); w.u8(VERSION);
  for (const [k, kind, a, b, c] of SCHEMA) { if (kind === 'a') for (let i = 0; i < a; i++) put(w, b, s[k][i], c); else put(w, kind, s[k], a); }
  // bars, sparse
  const live = BARS.filter(b => s.alloc[b.id] > 0 || s.lv[b.id] > 0 || s.pr[b.id] > 0.004);
  w.int(live.length);
  for (const b of live) { w.u8(b.id); w.num(Math.floor(s.alloc[b.id])); w.num(s.lv[b.id]); put(w, 'f', s.pr[b.id]); }
  // items
  let last = 0; ITEMS.forEach((it, i) => { if (s.item[i] >= 0) last = i + 1; });
  w.int(last);
  for (let i = 0; i < last; i++) { w.u8(s.item[i] + 1); if (s.item[i] >= 0) w.u8(lim(s.polish[i] / 5, 20)); }
  for (const e of s.eq) w.u8(e + 1);
  for (const l of s.load) for (const e of l) w.u8(e + 1);
  w.int(s.quest.z); w.int(s.quest.need); w.int(lim(s.quest.got, 1000)); w.u8(s.quest.major ? 1 : 0);
  w.u8(s.deck.length); for (const c of s.deck) { w.u8(c.k); w.u8(c.r); w.u8(c.n); }
  for (const k of COUNTERS) w.int(lim(s.n[k], BIG));
  w.u8(AUTO.reduce((m, k, i) => m | (s.auto[k] ? 1 << i : 0), 0));
  return toB64(w.b);
}

export function decode(code) {
  try {
    if (typeof code !== 'string' || !code.length || code.length > MAX_CODE) return null;
    const bytes = fromB64(code); if (!bytes) return null;
    const r = new R(bytes); if (r.u8() !== VERSION) return null;
    const s = freshState();
    for (const [k, kind, a, b, c] of SCHEMA) { if (kind === 'a') s[k] = Array.from({ length: a }, () => get(r, b, c)); else s[k] = get(r, kind, a); }
    const nb = r.int(BARS.length); let prev = -1;
    for (let i = 0; i < nb; i++) { const id = r.u8(); if (id <= prev || id >= BARS.length) return null; prev = id; s.alloc[id] = Math.floor(r.num()); s.lv[id] = Math.round(r.num()); s.pr[id] = get(r, 'f'); }
    const ni = r.int(ITEMS.length);
    for (let i = 0; i < ni; i++) { const v = r.u8(); if (v > E.itemMax + 1) return null; s.item[i] = v - 1; if (v) { const p = r.u8(); if (p > 20) return null; s.polish[i] = p * 5; } }
    const slot = j => { const e = r.u8() - 1; if (e >= ITEMS.length || (e >= 0 && ITEMS[e].slot !== j)) throw 0; return e; };
    s.eq = s.eq.map((_, j) => { const e = slot(j); if (e >= 0 && s.item[e] < 0) throw 0; return e; });
    s.load = s.load.map(l => l.map((_, j) => slot(j)));
    s.quest = { z: r.int(C.ZONES.length - 1), need: r.int(1000), got: r.int(1000), major: r.int(1) };
    const nd = r.u8(); if (nd > 8) return null;
    s.deck = Array.from({ length: nd }, () => ({ k: r.int(C.MIX_STATS.length - 1), r: r.int(C.RARITY.length - 1), n: r.int(C.MIX_NAMES.length - 1) }));
    for (const k of COUNTERS) s.n[k] = r.int(BIG);
    const au = r.u8(); if (au > 63) return null; AUTO.forEach((k, i) => { s.auto[k] = (au >> i) & 1; });
    if (r.i !== bytes.length) return null;
    // cross-field sanity
    if (s.woof < 1 || s.diff > s.maxDiff || s.boss > s.best || s.quest.got > s.quest.need) return null;
    if (C.SHOP.some((d, i) => s.shop[i] > (d.max ?? 9999)) || C.PERKS.some((d, i) => s.perks[i] > d.max) || C.QUIRKS.some((d, i) => s.quirks[i] > d.max) || C.WISHES.some((d, i) => s.wish[i] > d.max)) return null;
    s.woofBest = Math.max(1, s.woofBest);
    return s;
  } catch { return null; }
}

// Checkpoint document stored in the `auto` slot.
export const EMPTY = Object.freeze({ best: 0, pups: 0, secs: 0, code: '' });
const isInt = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
export function pack(s) { return { best: lim(s.best, E.maxBoss), pups: lim(s.n.rebirths, 1e9), secs: lim(s.time, 1e10), code: encode(s) }; }
export function validSave(d) {
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return false;
  const keys = Object.keys(d); if (keys.length !== 4 || !['best', 'pups', 'secs', 'code'].every(k => Object.hasOwn(d, k))) return false;
  if (!isInt(d.best, 0, E.maxBoss) || !isInt(d.pups, 0, 1e9) || !isInt(d.secs, 0, 1e10)) return false;
  if (d.code === '') return d.best === 0 && d.pups === 0 && d.secs === 0;
  const s = decode(d.code);
  return !!s && s.best === d.best && Math.min(s.n.rebirths, 1e9) === d.pups;
}

// Leaderboard: difficulty tier then highest boss.
export const BOARD_MAX = 3 * 1000;
export const rank = s => { for (let d = 2; d >= 0; d--) if (s.bestD[d] > 0) return d * 1000 + s.bestD[d]; return 0; };
export const validRank = n => isInt(n, 1, 2000 + E.maxBoss) && n % 1000 >= 1 && n % 1000 <= E.maxBoss;
export const rankText = n => `${n >= 1000 ? C.DIFFS[Math.floor(n / 1000)].name + ' · ' : ''}Boss ${n % 1000}`;
