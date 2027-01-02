// Choosing throws: for computer bowlers and for scripted outcomes.
import { ALLPINS, maskOf, pinsOf } from './lane.js';
import { simulate, Sim, Recording } from './physics.js';
import { TABLE } from './table.js';
import { aimAt, quant, unpack, hookTo, lineFor, throwFor } from './aim.js';
import { cl } from './dmath.js';

let book = null;
export function entries() {
  if (book) return book;
  book = [];
  for (let i = 0; i < TABLE.length; i += 6) { const left = pinsOf(TABLE[i + 5]); book.push({ q: TABLE.slice(i, i + 5), mask: TABLE[i + 5], left, count: 10 - left.length }); }
  return book;
}
const gauss = r => (r() + r() + r() - 1.5) * 1.4;

// What `force` asks for: { left } exact leave, { count } pinfall, or { gutter }.
export function wanted(f, rack) {
  if (f === undefined || f === null || f === false) return null;
  if (f === 'strike' || f === 'spare') return { left: [] };
  if (f === 'gutter') return { gutter: true, left: rack.slice() };
  if (Array.isArray(f)) return { left: rack.filter(p => f.includes(p)) };
  if (typeof f === 'number') { const n = cl(Math.round(f), 0, rack.length); return n === rack.length ? { left: [] } : n === 0 ? { gutter: true, left: rack.slice() } : { count: n }; }
  return null;
}

export function gutterBall(r = Math.random, side) {
  const s = side || (r() < 0.7 ? 1 : -1);
  return quant({ x: s * (0.15 + r() * 0.15), a: s * (0.035 + r() * 0.02), v: 7 + r() * 1.5, rev: 200, rot: s * 10 });
}

// Styles of computer bowlers.
export const STYLES = {
  steady: { v: 8.0, hook: 0.62, spread: 1 },
  showboat: { v: 9.0, hook: 0.95, spread: 0.9 },
  sloppy: { v: 7.2, hook: 0.3, spread: 1.35 },
  power: { v: 9.4, hook: 0.7, spread: 1.1 },
  straight: { v: 7.6, hook: 0.12, spread: 1 },
};

// A throw by a bowler of the given skill.
export function cpuThrow(rack, skill = 0.7, r = Math.random, style = 'steady') {
  const S = STYLES[style] || STYLES.steady, k = cl(skill, 0, 1), full = rack.length === 10;
  const err = (0.05 + (1 - k) * 0.3) * S.spread;
  if (r() < (1 - k) * (1 - k) * 0.12) return gutterBall(r);
  const l = lineFor(rack), hook = full ? S.hook * (0.85 + r() * 0.3) : Math.min(l.hook, S.hook);
  const from = full ? cl(l.from + (0.6 - S.hook) * 0.25, -0.3, 0.3) : l.from;
  return throwFor(rack, { v: S.v + gauss(r) * 0.3, hook, from, dx: cl(gauss(r) * err * (full ? 1 : 1.5) + (full ? 0.03 * (1 - k) : 0), -0.4, 0.4) });
}

// A job that finds a throw producing the wanted outcome. Call work(n) until it returns a result.
// `near` is a throw to stay close to, such as the one the player made.
export class Search {
  constructor(w, rack, { r = Math.random, near = null, style, tries = 14 } = {}) {
    this.w = w; this.rack = rack; this.r = r; this.cands = []; this.best = null; this.res = null; this.i = 0;
    const full = rack.length === 10;
    if (w.gutter) { this.cands.push(gutterBall(r, near ? (near.x + near.a * 10 >= 0 ? 1 : -1) : 0)); return; }
    const goal = w.left ? rack.length - w.left.length : w.count;
    this.goal = goal;
    if (near) this.cands.push(near);
    if (full) {
      const E = entries(), exact = E.filter(e => (w.left ? e.mask === maskOf(w.left) : e.count === goal));
      const S = STYLES[style];
      const cost = e => { const L = unpack(e.q); let c = r() * 0.5; if (near) c += Math.abs(L.x - near.x) * 3 + Math.abs(L.rot - near.rot) / 40 + Math.abs(L.v - near.v) / 3; else { if (L.rot < 15) c += 1; if (S) c += Math.abs(L.v - S.v) / 2; } return c; };
      const ranked = exact.map(e => [cost(e), e]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(e => unpack(e[1].q));
      this.cands.push(...ranked);
      if (!ranked.length) {
        const dist = e => (w.left ? bitcount(e.mask ^ maskOf(w.left)) : Math.abs(e.count - goal)) + r() * 0.5;
        this.cands.push(...E.map(e => [dist(e), e]).sort((a, b) => a[0] - b[0]).slice(0, 4).map(e => unpack(e[1].q)));
      }
    } else {
      const l = lineFor(rack), offs = [0, 0.03, -0.03, 0.06, -0.06, 0.1, -0.1, 0.015, -0.015, 0.13, -0.13, 0.045, -0.045, 0.08];
      // aim at the pins meant to fall
      const fall = w.left ? rack.filter(p => !w.left.includes(p)) : rack, base = fall.length && fall.length < rack.length ? lineFor(fall) : l;
      for (const o of offs.slice(0, tries)) this.cands.push(() => quant(aimAt(cl(base.x + o, -0.5, 0.5), { x: base.from, v: 7.6 + r(), ...hookTo(base.hook) }, base.at)));
    }
    if (full) for (let i = 0; i < 4; i++) this.cands.push(() => throwFor(rack, { v: 7.4 + r() * 1.6, dx: goal > 7 ? gauss(r) * 0.05 : (r() < 0.5 ? -1 : 1) * (0.1 + (10 - goal) * 0.035) }));
  }
  score(left) { const w = this.w; return w.left ? bitcount(maskOf(w.left) ^ maskOf(left)) : Math.abs(this.rack.length - left.length - this.goal); }
  // Runs about `n` candidate throws (each a few milliseconds).
  work(n = 1e9) {
    while (!this.res && n-- > 0) {
      if (this.i < this.cands.length) {
        let L = this.cands[this.i++]; if (typeof L === 'function') L = L();
        const out = simulate(L, this.rack);
        if (this.w.gutter) { this.res = out; break; }
        const s = this.score(out.left) + (out.gutter ? 5 : 0);
        if (s === 0) { this.res = out; break; }
        if (!this.best || s < this.best.s) this.best = { s, out };
        continue;
      }
      this.res = coerced(this.best.out, this.w, this.rack);
    }
    return this.res;
  }
}
const bitcount = m => { let c = 0; for (; m; m &= m - 1) c++; return c; };

// Replays a throw with unseen help so that exactly the wanted pins remain.
export function coerced(out, w, rack) {
  let left = w.left;
  if (!left) {
    const keepN = rack.length - w.count;
    // prefer pins that survived anyway, then those furthest back and out
    const order = rack.slice().sort((a, b) => (out.left.includes(b) - out.left.includes(a)) || b - a);
    left = order.slice(0, keepN).sort((a, b) => a - b);
  }
  const res = simulate(out.launch, rack, { keep: left, fell: rack.filter(p => !left.includes(p)) });
  res.helped = true; return res;
}

export function forced(f, rack = ALLPINS, o = {}) { const w = wanted(f, rack); return w ? new Search(w, rack, o).work() : null; }

// Replays someone else's throw. Should this machine disagree about what fell, the reported pins win.
export class Echo {
  constructor(L, rack, left) { this.exact = true; this.L = L; this.rack = rack; this.left = left; this.rec = new Recording(new Sim({ launch: L, pins: rack })); this.res = null; }
  work(n = 1e9) {
    if (this.res || !this.rec.work(n)) return this.res;
    const out = this.rec.res;
    this.res = maskOf(out.left) === maskOf(this.left) ? out : coerced(out, { left: this.left }, this.rack);
    return this.res;
  }
}
