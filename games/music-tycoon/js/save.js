// Compact career checkpoints (under 3 KiB) shared by the browser and the hub validator.
// Only numbers and indices into fixed tables are stored: no names, no free text.
import { T } from './tuning.js';
import { GENRES, THEMES, FORMATS, RESEARCH, STUDIOS, ROLES, TRAITS, ACT_NAMES, FIRST, LAST, LOOKS, GEAR, START_GENRES, START_THEMES } from './data.js';
import { EVENTS } from './content.js';

export const MAX_LEGACY = 999999;
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const REV = Object.fromEntries([...ALPHA].map((c, i) => [c, i]));
const MAX_LEN = 2800;

// Each char carries 5 bits plus a continuation bit.
class Writer {
  constructor() { this.out = ''; }
  u(v) { v = Math.max(0, Math.floor(v)); do { const b = v % 32; v = Math.floor(v / 32); this.out += ALPHA[b + (v > 0 ? 32 : 0)]; } while (v > 0); return this; }
  i(v) { v = Math.round(v); return this.u(v < 0 ? -2 * v - 1 : 2 * v); }
  list(a, f) { this.u(a.length); for (const x of a) f(x); return this; }
}
class Reader {
  constructor(s) { this.s = s; this.p = 0; this.bad = false; }
  u(max, min = 0) {
    let v = 0, mul = 1;
    for (let k = 0; k < 10; k++) {
      const c = REV[this.s[this.p++]];
      if (c === undefined) { this.bad = true; return min; }
      v += (c & 31) * mul; mul *= 32;
      if (c < 32) { if (v > max || v < min) { this.bad = true; return min; } return v; }
    }
    this.bad = true; return min;
  }
  i(max) { const v = this.u(max * 2 + 1); const n = v % 2 ? -(v + 1) / 2 : v / 2; if (Math.abs(n) > max) { this.bad = true; return 0; } return n; }
  list(max, f) { const n = this.u(max), a = []; for (let k = 0; k < n && !this.bad; k++) a.push(f()); return a; }
}

const STAT_KEYS = ['releases', 'ones', 'top10', 'gold', 'plat', 'diamond', 'awards', 'earned', 'units', 'best', 'tens', 'gigs', 'tours', 'collabs', 'fests', 'crowns', 'hypes', 'perfects', 'scoreSum', 'legacy'];
const BIG = 9e12, TICK = 99999, G = GENRES.length - 1, TH = THEMES.length - 1, F = FORMATS.length - 1, R = RESEARCH.length - 1;
const c = (v, max, min = 0) => Math.min(max, Math.max(min, Math.round(Number.isFinite(v) ? v : min)));

function wMember(w, m) {
  w.u(m.first).u(m.last).u(m.look).u(m.role).u(m.trait);
  for (const v of m.st) w.u(c(v, T.statCap));
  w.u(c(m.xp, 1000)).u(c(m.lvl, 99)).u(c(m.en, 100)).u(c(m.away, 20)).u(m.awayStat).u(c(m.pay, 1e8));
}
function rMember(r, boss) {
  return { first: r.u(FIRST.length - 1), last: r.u(LAST.length - 1), look: r.u(LOOKS - 1), role: r.u(ROLES.length - 1), trait: r.u(TRAITS.length - 1),
    st: [0, 1, 2, 3].map(() => r.u(T.statCap)), xp: r.u(1000), lvl: r.u(99), en: r.u(100), away: r.u(20), awayStat: r.u(3), pay: r.u(1e8), boss };
}
const wDeal = (w, d) => { w.u(d ? 1 : 0); if (d) w.u(d.label).u(d.g).u(c(d.adv, 1e10)).u(c(d.bonus, 1e10)).u(d.min).u(Math.round(d.cut * 10)).u(c(d.until, TICK)); };
const rDeal = r => (r.u(1) ? { label: r.u(7), g: r.u(G), adv: r.u(1e10), bonus: r.u(1e10), min: r.u(100), cut: r.u(9) / 10, until: r.u(TICK) } : null);
const wSl = (w, sl) => { for (let k = 0; k < 9; k++) w.u(c(sl[k], 10)); };
const rSl = r => Array.from({ length: 9 }, () => r.u(10));
const JOBS = ['rec', 'gig', 'tour', 'rest'], WHAT = ['tech', 'genre', 'theme'];

export function encode(s, keep = 24) {
  const w = new Writer();
  w.u(s.seed).u(s.rng).u(s.tick).i(c(s.cash, T.cashCap, -T.cashCap)).u(c(s.fans, T.fansCap)).u(c(s.muse, T.museCap)).u(c(s.hype, 100)).u(s.tier).u(s.act);
  w.list(s.crew, m => wMember(w, m));
  w.list(s.cands, m => wMember(w, m));
  const mask = (arr, n) => { for (let k = 0; k < n; k += 15) { let b = 0; for (let j = 0; j < 15; j++) if (arr.includes(k + j)) b |= 1 << j; w.u(b); } };
  mask(s.genres, GENRES.length); mask(s.themes, THEMES.length); mask(s.tech, RESEARCH.length); mask(s.licences, FORMATS.length);
  mask(Object.keys(s.known).map(Number), GENRES.length * 32);
  for (let g = 0; g <= G; g++) w.u(s.insight[g] ?? 0);
  const slk = Object.keys(s.sliders).map(Number).slice(-14);
  w.list(slk, g => { w.u(g); wSl(w, s.sliders[g]); });

  const songs = s.songs.slice(-keep);
  w.u(c(s.nextId, 1e6));
  w.list(songs, x => {
    w.u(x.id).u(x.g).u(x.g2 + 1).u(x.t).u(x.f).u(x.size).u(x.n).u(x.seed).u(c(x.score, 100)).u(x.at).u(x.mix).u(x.fx).u(x.tier);
    w.u(c(x.total, BIG)).u(c(x.sold, BIG)).u(c(x.rev, BIG)).u(c(x.price * 100, 100000)).u(x.peak).u(x.cert).u(x.award);
    w.u((x.live ? 1 : 0) | (x.seq ? 2 : 0) | (x.isSeq ? 4 : 0) | (x.epic ? 8 : 0)).u(x.feat + 1);
    if (x.live) w.u(c(x.left, BIG)).u(c(x.wk, BIG)).u(x.pos);
  });
  const j = s.job;
  w.u(j ? JOBS.indexOf(j.kind) + 1 : 0);
  if (j?.kind === 'rec') {
    w.u(j.g).u(j.g2 + 1).u(j.t).u(j.f).u(j.size).u(j.gear.reduce((a, g) => a + 2 ** GEAR.indexOf(g), 0)).u(j.epic ? 1 : 0).u(j.aud).u(j.n).u(j.seed);
    w.u(c(j.cost, 1e11)).u(j.stage).u(c(j.p, 1000)).u(c(j.len, 1000)); wSl(w, j.sl);
    w.u(c(j.soul, 1e7)).u(c(j.craft, 1e7)).u(c(j.flub, 9999)).u(c(j.sparks, 9999)).u(j.wait ? 1 : 0).u(j.ready ? 1 : 0).u(j.seq).u(c(j.seqBoost * 100, 300)).u(j.feat ? j.feat.name + 1 : 0);
  } else if (j) {
    w.u(c(j.t, 1000)).u(c(j.len, 1000));
    if (j.kind === 'gig') w.u(j.n).u(j.tier).u(c(j.pay, 1e10)).u(c(j.need, 1e7)).u(j.stat).u(c(j.got, 1e8));
    if (j.kind === 'tour') w.u(c(j.pay, 1e11)).u(c(j.got, 1e11));
  }
  w.u(s.lab ? 1 : 0); if (s.lab) w.u(WHAT.indexOf(s.lab.what)).u(s.lab.i).u(c(s.lab.t, 2000)).u(c(s.lab.len, 2000));
  wDeal(w, s.deal); wDeal(w, s.offer);
  w.list(s.gigs, g => w.u(g.n).u(g.tier).u(c(g.pay, 1e10)).u(c(g.need, 1e7)).u(g.stat));
  w.u(s.trend + 1).u(c(s.trendAt, TICK)).u(c(s.eventAt, TICK)).u(c(s.offerAt, TICK)).u(c((s.touredAt ?? -1) + 1, TICK));
  w.list(s.lastEvents, e => w.u(e));
  const p = s.pending;
  if (p?.kind === 'event') w.u(1).u(p.i); else if (p?.kind === 'debt') w.u(2).u(p.n); else w.u(0);
  w.u(c(s.par, 1e7)).u(c(s.flops, 999)).u(c(s.bailouts, 99)).u((s.retired ? 1 : 0) | (s.endless ? 2 : 0) | (s.complete ? 4 : 0) | (s.assisted ? 8 : 0));
  const lc = s.lastCombo ? s.lastCombo.split(',').map(Number) : null;
  w.u(lc ? lc[0] * 32 + lc[1] + 1 : 0).u(s.news).u(c(s.catalog, 1e9));
  for (const k of STAT_KEYS) w.u(c(s.stats[k], BIG));
  for (const v of s.eraBest) w.u(c(v, 100));
  if (w.out.length > MAX_LEN && keep > 2) return encode(s, keep - 3);
  return w.out;
}

export function decode(str) {
  if (typeof str !== 'string' || !str.length || str.length > MAX_LEN || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
  const r = new Reader(str);
  const s = { seed: r.u(0xffffffff), rng: r.u(0xffffffff), tick: r.u(9999), cash: r.i(T.cashCap), fans: r.u(T.fansCap), muse: r.u(T.museCap), hype: r.u(100), tier: r.u(3), act: r.u(ACT_NAMES.length - 1) };
  let k = 0;
  s.crew = r.list(STUDIOS[s.tier].seats, () => rMember(r, k++ === 0));
  if (!s.crew.length) return null;
  s.cands = r.list(3, () => rMember(r, false));
  const mask = n => { const a = []; for (let b0 = 0; b0 < n; b0 += 15) { const b = r.u(32767); for (let j = 0; j < 15; j++) if (b & (1 << j)) { if (b0 + j >= n) r.bad = true; else a.push(b0 + j); } } return a; };
  s.genres = mask(GENRES.length); s.themes = mask(THEMES.length); s.tech = mask(RESEARCH.length); s.licences = mask(FORMATS.length);
  if (!START_GENRES.every(g => s.genres.includes(g)) || !START_THEMES.every(t => s.themes.includes(t))) return null;
  s.known = {}; for (const v of mask(GENRES.length * 32)) { if (v % 32 > TH) return null; s.known[v] = 1; }
  s.insight = {}; for (let g = 0; g <= G; g++) { const v = r.u(511); if (v) s.insight[g] = v; }
  s.sliders = {}; r.list(14, () => { const g = r.u(G); s.sliders[g] = rSl(r); });
  s.nextId = r.u(1e6);
  const FX = 2 ** GEAR.length - 1;
  s.songs = r.list(24, () => {
    const x = { id: r.u(1e6), g: r.u(G), g2: r.u(G + 1) - 1, t: r.u(TH), f: r.u(F), size: r.u(2), n: r.u(5), seed: r.u(65535), score: r.u(100), at: r.u(9999), mix: r.u(255), fx: r.u(FX), tier: r.u(3),
      total: r.u(BIG), sold: r.u(BIG), rev: r.u(BIG), price: r.u(100000) / 100, peak: r.u(T.chartSize), cert: r.u(3), award: r.u(3) };
    const fl = r.u(15);
    Object.assign(x, { live: fl & 1, seq: fl & 2 ? 1 : 0, isSeq: fl & 4 ? 1 : 0, epic: fl & 8 ? 1 : 0, feat: r.u(ACT_NAMES.length) - 1, left: 0, wk: 0, pos: 0, hist: [] });
    if (x.live) { x.left = r.u(BIG); x.wk = r.u(BIG); x.pos = r.u(T.chartSize); }
    return x;
  });
  const jk = r.u(4);
  s.job = null;
  if (jk === 1) {
    const j = { kind: 'rec', g: r.u(G), g2: r.u(G + 1) - 1, t: r.u(TH), f: r.u(F), size: r.u(2) };
    const gm = r.u(FX); j.gear = GEAR.filter((_, i) => Math.floor(gm / 2 ** i) % 2);
    Object.assign(j, { epic: !!r.u(1), aud: r.u(2), n: r.u(5), seed: r.u(65535), cost: r.u(1e11), stage: r.u(3), p: r.u(1000), len: r.u(1000, 1), sl: rSl(r),
      soul: r.u(1e7), craft: r.u(1e7), flub: r.u(9999), sparks: r.u(9999), wait: !!r.u(1), seq: 0 });
    const ready = !!r.u(1); if (ready) j.ready = true;
    j.seq = r.u(1e6); j.seqBoost = r.u(300) / 100;
    const ft = r.u(ACT_NAMES.length); j.feat = ft ? { name: ft - 1, id: 0 } : null;
    s.job = j;
  } else if (jk > 1) {
    const j = { kind: JOBS[jk - 1], t: r.u(1000), len: r.u(1000, 1) };
    if (j.kind === 'gig') Object.assign(j, { n: r.u(5), tier: r.u(3), pay: r.u(1e10), need: r.u(1e7), stat: r.u(1), got: r.u(1e8) });
    if (j.kind === 'tour') Object.assign(j, { pay: r.u(1e11), got: r.u(1e11) });
    s.job = j;
  }
  s.lab = r.u(1) ? { what: WHAT[r.u(2)], i: r.u(R), t: r.u(2000), len: r.u(2000, 1) } : null;
  if (s.lab && ((s.lab.what === 'genre' && s.lab.i > G) || (s.lab.what === 'theme' && s.lab.i > TH))) return null;
  s.deal = rDeal(r); s.offer = rDeal(r);
  s.gigs = r.list(3, () => ({ n: r.u(5), tier: r.u(3), pay: r.u(1e10), need: r.u(1e7), stat: r.u(1) }));
  s.trend = r.u(G + 1) - 1; s.trendAt = r.u(TICK); s.eventAt = r.u(TICK); s.offerAt = r.u(TICK);
  const ta = r.u(TICK); if (ta) s.touredAt = ta - 1;
  s.lastEvents = r.list(10, () => r.u(63));
  const pk = r.u(2);
  s.pending = pk === 1 ? { kind: 'event', i: r.u(EVENTS.length - 1) } : pk === 2 ? { kind: 'debt', n: r.u(99) } : null;
  s.par = r.u(1e7); s.flops = r.u(999); s.bailouts = r.u(99);
  const fl = r.u(15); s.retired = !!(fl & 1); s.endless = !!(fl & 2); s.complete = !!(fl & 4); s.assisted = !!(fl & 8);
  const lc = r.u(G * 32 + 32); s.lastCombo = lc ? `${(lc - 1) >> 5},${(lc - 1) & 31}` : '';
  s.news = r.u(200); s.catalog = r.u(1e9);
  s.stats = {}; for (const key of STAT_KEYS) s.stats[key] = r.u(BIG);
  s.eraBest = Array.from({ length: 6 }, () => r.u(100));
  if (r.bad || r.p !== str.length) return null;
  return s;
}

// The stored document: a few readable totals plus the packed career.
export const EMPTY = { best: 0, careers: 0, run: '' };
export function validSave(d) {
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return false;
  const keys = Object.keys(d);
  if (keys.length !== 3 || !['best', 'careers', 'run'].every(k => Object.hasOwn(d, k))) return false;
  if (!Number.isSafeInteger(d.best) || d.best < 0 || d.best > MAX_LEGACY) return false;
  if (!Number.isSafeInteger(d.careers) || d.careers < 0 || d.careers > 1e6) return false;
  return d.run === '' || decode(d.run) !== null;
}
