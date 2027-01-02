// Compact wire and save form of a simulated Galaxy.
import { create, MAXF } from './sim.js';
import { N_SECTORS as N } from './galaxy.js';

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const IX = Object.fromEntries([...A].map((c, i) => [c, i]));
const FIELDS = ['tech', 'dev', 'unrest', 'infl', 'fort'];
const SCALARS = ['seed', 'year', 'doctrine', 'coh', 'vigor', 'decay', 'crisis', 'pending', 'pendingT', 'second', 'sack', 'sackAt', 'outsider', 'outsiderEnd', 'fallen', 'ev', 'era', 'nameIx', 'crisisAt', 'waitYears'];
const r3 = v => Math.round(v * 1000) / 1000;

export function pack(s, hist = false) {
  let own = ''; for (let i = 0; i < N; i++) own += A[s.own[i]];
  const o = { own, g: Object.values(s.g).map(v => Math.round(v * 10) / 10), j: s.jitter,
    f: s.f.map(f => f.on || f.born ? [f.on ? 1 : 0, f.cap, r3(f.aggr), r3(f.str), f.born, f.name] : 0),
    r: s.results.map(r => [r.ci, r.o, r.ok ? (r.skip ? 2 : 1) : 0, r.y]),
    e: [...s.embargo].map((v, i) => v > s.year ? [i, v] : null).filter(Boolean),
    k: SCALARS.map(k => r3(s[k])) };
  o.k[0] = s.seed;
  for (const k of FIELDS) { let t = ''; for (let i = 0; i < N; i++) t += A[Math.max(0, Math.min(63, Math.round(s[k][i] * 63)))]; o[k[0] + k[1]] = t; }
  if (hist) o.h = s.hist.filter((_, i, a) => i % Math.ceil(a.length / 80) === 0).map(h => [h.y, ...['found', 'empire', 'other', 'know', 'dev', 'unrest'].map(k => Math.round(h[k] * 100)), Math.round(h.chaos), h.states]);
  return o;
}

export function unpack(o) {
  const s = create(1, { quiet: true });
  SCALARS.forEach((k, i) => { s[k] = o.k[i]; });
  s.quiet = false;
  for (let i = 0; i < N; i++) s.own[i] = Math.min(MAXF - 1, IX[o.own[i]] ?? 0);
  for (const k of FIELDS) { const t = o[k[0] + k[1]]; for (let i = 0; i < N; i++) s[k][i] = (IX[t[i]] ?? 0) / 63; }
  Object.keys(s.g).forEach((k, i) => { s.g[k] = o.g[i]; });
  s.jitter = o.j.slice();
  o.f.forEach((f, i) => { const F = s.f[i]; if (!f) { F.on = false; return; } [F.on, F.cap, F.aggr, F.str, F.born, F.name] = [!!f[0], f[1], f[2], f[3], f[4], f[5]]; });
  s.results = o.r.map(([ci, op, ok, y]) => ({ ci, o: op, ok: ok > 0, y, ...(ok === 2 ? { skip: true } : {}) }));
  for (const [i, v] of o.e) s.embargo[i] = v;
  for (const f of s.f) { f.n = 0; f.pw = 0; }
  for (let i = 0; i < N; i++) { const f = s.f[s.own[i]]; f.n++; f.pw += 0.3 + s.dev[i] + s.tech[i]; }
  s.hist = (o.h || []).map(([y, found, empire, other, know, dev, unrest, chaos, states]) => ({ y, found: found / 100, empire: empire / 100, other: other / 100, know: know / 100, dev: dev / 100, unrest: unrest / 100, chaos, states }));
  return s;
}
