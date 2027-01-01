// Lifetime records. Mirrors auto/1 in services/realtime/enterprise-hell.mjs.
// `crowns` has one bit per department that reached the C-suite; `starts` one per background played to the end.
export const LIMITS = { best: 200000, runs: 1000000, wins: 1000000, promos: 10000000, rank: 5, shipped: 10000000, crowns: 31, starts: 31, assists: 10000000, fired: 1000000 };
const KEYS = Object.keys(LIMITS);
export const blank = () => Object.fromEntries(KEYS.map(k => [k, 0]));
export const validRecord = d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === KEYS.length && KEYS.every(k => Object.hasOwn(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= LIMITS[k]);
export function bank(rec, s, ranked = true) {
  const n = { ...blank(), ...rec }, r = s.result;
  n.runs++; n.promos += r.promos; n.shipped += s.stats.shipped; n.assists += s.stats.assists ?? 0; n.rank = Math.max(n.rank, r.rank);
  n.starts |= 1 << s.start;
  if (ranked) n.best = Math.max(n.best, r.score);
  if (r.how === 'won') { n.wins++; n.crowns |= 1 << s.dept; }
  if (r.how === 'fired') n.fired++;
  for (const k of KEYS) n[k] = Math.max(0, Math.min(LIMITS[k], Math.round(n[k])));
  return n;
}
export const bits = m => { let c = 0; for (; m; m >>= 1) c += m & 1; return c; };
export const describe = d => `Best ${d.best.toLocaleString('en-US')} · ${d.promos} promotion${d.promos === 1 ? '' : 's'} · C-suite in ${bits(d.crowns)}/5 departments`;

// A career in progress stays on this device.
export function checkRun(s) {
  try {
    if (!s || s.v !== 1 || !['play', 'night'].includes(s.phase)) return null;
    const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
    if (!int(s.dept, 0, 4) || !int(s.start, 0, 4) || !int(s.day, 0, 9) || !int(s.rank, 0, 4) || !Number.isFinite(s.t) || !Number.isFinite(s.score)) return null;
    for (const k of ['npcs', 'topics', 'tasks', 'cal', 'timeline', 'plan', 'perks', 'news', 'history', 'pages']) if (!Array.isArray(s[k])) return null;
    if (!s.p || !s.stats || !s.today || s.topics.length !== 30 || s.timeline.length !== 10) return null;
    return s;
  } catch { return null; }
}
