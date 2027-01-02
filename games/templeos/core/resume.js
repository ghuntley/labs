// Where the player left off. Simulations are deterministic and step at a fixed rate,
// so a run in progress is kept as its seed and the inputs that drove it.
import { blankInput } from './sim.js';
import { byId } from './catalog.js';
import { hashStr } from './util.js';

const NUM = ['x', 'y', 'strafe', 'lx', 'ly', 'px', 'py', 'gx', 'gy', 'gz', 'wheel'];
const BIT = ['a', 'b', 'c', 'pa', 'pb', 'pc', 'ra', 'down', 'rdown', 'click', 'rclick', 'up', 'moved', 'has', 'touch', 'tap', 'k1', 'k2'];
const STR = ['key', 'cmd'];
const Q = 1000;
export const MAX_STEPS = 60 * 60 * 10, MAX_CHARS = 1_000_000;

const fresh = () => ({ ...blankInput(), strafe: 0, tap: false, k1: false, k2: false });

/** Records inputs as runs of [steps, changes...]. */
export class Recorder {
  constructor() { this.prev = fresh(); this.log = []; this.steps = 0; this.size = 0; this.full = false; }
  /** Quantise an input in place and remember it. Feed the same record to the simulation. */
  add(I) {
    const P = this.prev, ch = [];
    for (let i = 0; i < NUM.length; i++) { const k = NUM[i], v = Math.round((+I[k] || 0) * Q) / Q || 0; I[k] = v; if (v !== P[k]) { ch.push(i, Math.round(v * Q)); P[k] = v; } }
    for (let i = 0; i < BIT.length; i++) { const k = BIT[i], v = !!I[k]; I[k] = v; if (v !== P[k]) { ch.push(20 + i, v ? 1 : 0); P[k] = v; } }
    for (let i = 0; i < STR.length; i++) { const k = STR[i], v = I[k] ? String(I[k]) : ''; I[k] = v; if (v !== P[k]) { ch.push(60 + i, v); P[k] = v; } }
    this.steps++;
    if (this.full) return I;
    if (!ch.length && this.log.length) this.log[this.log.length - 1][0]++;
    else { this.log.push([1, ...ch]); this.size += 6 + ch.length * 4; }
    if (this.steps > MAX_STEPS || this.size > MAX_CHARS) { this.full = true; this.log = []; }
    return I;
  }
}

/** Yields the recorded inputs one step at a time. */
export function* inputs(log) {
  const I = fresh();
  for (const run of log) {
    for (let i = 1; i < run.length; i += 2) {
      const f = run[i], v = run[i + 1];
      if (f < 20 && NUM[f]) I[NUM[f]] = v / Q; else if (f >= 20 && BIT[f - 20]) I[BIT[f - 20]] = !!v; else if (f >= 60 && STR[f - 60]) I[STR[f - 60]] = String(v);
    }
    for (let n = 0; n < run[0]; n++) yield { ...I };
  }
}

/** A short fingerprint of a simulation's state, to prove a replay arrived at the same place. */
export function print(s) {
  const p = s.pose(), r = v => Math.round((v || 0) * 100);
  return hashStr([s.state, s.score, r(s.t), r(s.progress), r(s.hp), r(p.x), r(p.y), r(p.z), s.ents.length, s.ui?.title || '', s.banner].join('|')).toString(36);
}

/** Replay a recorded run in slices. Yields progress and returns null when the result differs from what was saved. */
export function* replaying(C, run, step = 1 / 60) {
  try {
    const s = new C({ ...run.opts }), rec = new Recorder(), total = run.log.reduce((a, r) => a + r[0], 0);
    for (const I of inputs(run.log)) {
      rec.add(I); s.tick(step, I); s.events.length = 0;
      if (s.state !== 'play') return null;
      if (rec.steps % 120 === 0) yield rec.steps / total;
    }
    return print(s) === run.print ? { sim: s, rec } : null;
  } catch { return null; }
}
export function replay(C, run, step) { const it = replaying(C, run, step); for (;;) { const r = it.next(); if (r.done) return r.value; } }
export const blankPlace = () => ({ v: 1, net: true, at: null, prog: '', apps: {}, shell: { hist: [], mine: '' }, egypt: null, run: null, fire: 0 });

const num = v => typeof v === 'number' && Number.isFinite(v);
const str = (v, n = 200) => typeof v === 'string' && v.length <= n;
const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const validLog = l => Array.isArray(l) && l.every(r => Array.isArray(r) && Number.isInteger(r[0]) && r[0] > 0 && r[0] <= MAX_STEPS && r.length % 2 === 1) && l.reduce((a, r) => a + r[0], 0) <= MAX_STEPS;

/** Accept a stored place only when every part of it is sound. */
export function validPlace(d) {
  if (!obj(d) || d.v !== 1) return null;
  const out = { ...blankPlace(), net: !!d.net, fire: num(d.fire) ? Math.max(0, Math.min(59, d.fire)) : 0 };
  if (Array.isArray(d.at) && d.at.length === 3 && d.at.every(num) && Math.abs(d.at[0]) < 200 && Math.abs(d.at[1]) < 200) out.at = d.at;
  if (str(d.prog) && byId[d.prog]) out.prog = d.prog;
  if (obj(d.shell)) out.shell = { hist: Array.isArray(d.shell.hist) ? d.shell.hist.filter(c => str(c, 2000)).slice(-50) : [], mine: str(d.shell.mine, 20000) ? d.shell.mine : '' };
  if (obj(d.apps)) for (const [k, v] of Object.entries(d.apps)) if (byId[k]?.app && str(v)) out.apps[k] = v;
  const e = d.egypt;
  if (obj(e) && num(e.day) && num(e.people) && num(e.score) && num(e.t) && num(e.comic)) out.egypt = { day: Math.max(1, Math.min(9999, e.day | 0)), people: Math.max(20, Math.min(1024, e.people | 0)), score: Math.max(0, Math.min(1e6, e.score | 0)), t: Math.max(0, e.t), comic: Math.max(0, e.comic | 0) };
  const r = d.run;
  if (obj(r) && byId[r.id]?.mod && r.id !== 'egypt' && obj(r.opts) && num(r.opts.seed) && str(r.print) && validLog(r.log))
    out.run = { id: r.id, opts: { seed: r.opts.seed >>> 0, assist: !!r.opts.assist, skipIntro: !!r.opts.skipIntro }, log: r.log, print: r.print, pct: num(r.pct) ? r.pct : 0 };
  return out;
}
