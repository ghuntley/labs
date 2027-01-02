// Psychohistorical projection: an ensemble of futures run forward from the present.
import { clone, step, measure, act, setDoctrine, resolveCrisis, advised, CRISES, FOUND } from './sim.js';
import { N_SECTORS as N } from './galaxy.js';
import { T } from './tuning.js';

export const SERIES = ['found', 'empire', 'other', 'know', 'dev', 'unrest', 'chaos'];

// what-if: { doctrine } | { act, at } | { crisis }
export function applyWhatIf(s, w) {
  if (!w) return;
  if (w.doctrine !== undefined) setDoctrine(s, w.doctrine);
  if (w.act !== undefined) act(s, w.act, w.at, -1);
  if (w.crisis !== undefined && s.pending >= 0) resolveCrisis(s, w.crisis);
  if (w.plan !== undefined && s.pending < 0) s.plan = w.plan;
}

export function horizonFor(year) { return Math.max(T.projHorizon, Math.ceil((year + 500) / 100) * 100); }

export function projector(state, { runs = T.projRuns, whatIf = null, seed = 1 } = {}) {
  const y0 = state.year, y1 = horizonFor(y0), dy = T.projSampleYears;
  const n = Math.floor((y1 - y0) / dy) + 1;
  const P = { y0, y1, dy, n, runs, done: 0, paths: [], whatIf, hold: new Float32Array(N), out: null };
  let cur = null, path = null;
  function begin() {
    cur = clone(state, seed * 7919 + P.done);
    applyWhatIf(cur, whatIf);
    if (cur.plan) cur.manual = true;
    path = { second: 0, sack: 0, crises: [], f: {} };
    for (const k of SERIES) path.f[k] = new Float32Array(n);
    sample(0); path.k = 1;
  }
  function sample(k) { const m = measure(cur); for (const key of SERIES) path.f[key][k] = m[key]; }
  // Advance by at most `budget` simulated years. Returns true when complete.
  P.work = (budget = 400) => {
    while (budget > 0 && P.done < runs) {
      if (!cur) begin();
      const stop = Math.min(budget, 200);
      for (let q = 0; q < stop && cur.year < y1 + 400; q++) {
        budget--;
        // Beyond the planning window, later generations are assumed to steer sensibly.
        if (cur.year - y0 >= T.projPlanYears && cur.year % 20 === 0) setDoctrine(cur, advised(cur));
        step(cur);
        if (cur.plan && cur.pending >= 0) resolveCrisis(cur, cur.plan.ci === cur.pending ? cur.plan.o : -1);
        if ((cur.year - y0) % dy === 0 && path.k < n) sample(path.k++);
        if (cur.year === y1) for (let i = 0; i < N; i++) if (cur.own[i] === FOUND) P.hold[i]++;
        if (cur.year >= y1 && (cur.second || cur.year >= y1 + 400)) break;
      }
      if (cur.year >= y1 && (cur.second || cur.year >= y1 + 400)) {
        path.second = cur.second; path.sack = cur.sack; path.crises = cur.results; path.outsider = cur.outsider > 0;
        P.paths.push(path); P.done++; cur = null;
        P.out = summarize(P, state);
      }
    }
    return P.done >= runs;
  };
  return P;
}

const q = (arr, p) => arr[Math.min(arr.length - 1, Math.max(0, Math.round(p * (arr.length - 1))))];

function summarize(P, state) {
  const m = P.paths.length, bands = {};
  const col = new Float32Array(m);
  for (const key of SERIES) {
    const b = { lo: new Float32Array(P.n), mid: new Float32Array(P.n), hi: new Float32Array(P.n), mean: new Float32Array(P.n) };
    for (let k = 0; k < P.n; k++) {
      let sum = 0;
      for (let i = 0; i < m; i++) { col[i] = P.paths[i].f[key][k]; sum += col[i]; }
      col.sort();
      b.lo[k] = q(col, 0.1); b.mid[k] = q(col, 0.5); b.hi[k] = q(col, 0.9); b.mean[k] = sum / m;
    }
    bands[key] = b;
  }
  const NEVER = 30000;
  // Futures that never converge inside the horizon are extrapolated toward the long night.
  const ends = P.paths.map(p => p.second || Math.round(Math.min(NEVER, P.y1 + 400 + (1 - p.f.found[P.n - 1] / 0.6) * 6000))).sort((a, b) => a - b);
  const within = lim => P.paths.filter(p => p.second && p.second <= lim).length / m;
  const crises = CRISES.map((c, ci) => {
    let seen = 0, won = 0, yr = 0;
    for (const p of P.paths) { const r = p.crises.find(r => r.ci === ci); if (r && !r.skip) { seen++; yr += r.y; if (r.ok) won++; } }
    const past = state.results.find(r => r.ci === ci);
    return { ci, name: c.name, p: seen / m, win: seen ? won / seen : 0, year: seen ? Math.round(yr / seen) : c.year, past: past || null };
  });
  const sacks = P.paths.filter(p => p.sack).map(p => p.sack).sort((a, b) => a - b);
  // Branch families for the river of futures.
  const fam = { swift: 0, plan: 0, late: 0, dark: 0 };
  for (const e of ends) fam[family(e)]++;
  for (const k in fam) fam[k] /= m;
  let dark = 0; for (let k = 0; k < P.n; k++) dark = Math.max(dark, 1 - bands.know.mid[k]);
  return { m, bands, median: q(ends, 0.5), early: q(ends, 0.1), late: q(ends, 0.9), by1000: within(1000), byH: within(P.y1), crises,
    sack: sacks.length / m, sackYear: sacks.length ? q(sacks, 0.5) : 0, outsider: P.paths.filter(p => p.outsider).length / m, fam, dark };
}
export const family = e => e < 900 ? 'swift' : e <= 1100 ? 'plan' : e <= 1500 ? 'late' : 'dark';
export const FAMILIES = { swift: ['Swift dawn', '#7ff0c8'], plan: ['Seldon\'s millennium', '#4fd8ff'], late: ['Long twilight', '#e8b45c'], dark: ['Endless night', '#ff5a6a'] };
