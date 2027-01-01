// Expedition rules shared by solo play and the live hub.
// Pure, bounded and deterministic. No imports: the hub loads this file alone.

export const R = {
  sites: 24,
  gates: 10,
  roundMs: 120000, // longest a round stays open once someone sets off
  joinMs: 60000, // late pilots may still join this long after the first launch
  graceMs: 80000, // time a late pilot is always given
  lingerMs: 12000, // pause after the crew has landed
  stragglerMs: 30000, // longer when someone present never set off
  gatePts: 100,
  perfectPts: 50,
  chainPts: 10,
  firstPts: 30,
  capturePts: 300,
  framePts: 200, // up to, by framing quality
  timePts: 400,
  crewPts: 200,
  parMs: 28000,
  slowMs: 48000,
  maxScore: 5000,
};
// Activity codes on the wire.
export const A = { free: 0, fly: 1, approach: 2, done: 3, next: 4 };
export const ALL = (1 << R.gates) - 1;

export const bits = (m) => { let c = 0; while (m) { c += m & 1; m >>>= 1; } return c; };
export const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;

// Longest run of consecutive gates and the chain points it earns.
export function chainScore(mask) {
  let run = 0, pts = 0, best = 0;
  for (let i = 0; i < R.gates; i++) {
    if (mask & (1 << i)) { run++; pts += (run - 1) * R.chainPts; if (run > best) best = run; } else run = 0;
  }
  return { pts, best };
}
export const timeScore = (ms) => Math.round(R.timePts * Math.min(1, Math.max(0, (R.slowMs - ms) / (R.slowMs - R.parMs))) / 10) * 10;
export const frameScore = (q) => Math.round((R.framePts * q) / 100 / 10) * 10;

// Score for one descent. q: framing 0..100 (0 = not captured). firsts: gates charted first.
export function scoreOf({ g, p, q, ms }, firsts = 0, crew = false) {
  return bits(g) * R.gatePts + bits(p & g) * R.perfectPts + chainScore(g).pts + bits(firsts & g) * R.firstPts +
    (q > 0 ? R.capturePts + frameScore(q) + timeScore(ms) + (crew ? R.crewPts : 0) : 0);
}
export const MAX_SCORE = scoreOf({ g: ALL, p: ALL, q: 100, ms: 0 }, ALL, true);
export const medal = (score) => (score >= 2650 ? 3 : score >= 1950 ? 2 : score > 0 ? 1 : 0);

export function mix(a, b) {
  let h = Math.imul((a ^ 0x9e3779b9) >>> 0, 0x85ebca6b) ^ Math.imul((b + 0x7f4a7c15) >>> 0, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return h >>> 0;
}
// Walk every site once per cycle in a shuffled order.
export function siteFor(seed, round) {
  const cycle = Math.floor(round / R.sites), k = round % R.sites;
  const order = Array.from({ length: R.sites }, (_, i) => i);
  for (let i = R.sites - 1; i > 0; i--) { const j = mix(seed + cycle, i) % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  return order[k];
}

// ---- Shared expedition ---------------------------------------------------
// crew entries: [seat, gates, perfect, quality, ms, firsts, active, crewBonus]
// A round idles (go = 0) until the first pilot sets off. It closes a little
// after the last pilot lands, or at once when a landed pilot asks to go on.
export function newWorld(seed, now = 0, site = -1) {
  const w = { seed: seed >>> 0, round: 0, site: 0, course: 0, go: 0, end: 0, closing: 0, goal: 1, crewDone: 0, charted: 0, fresh: 1, crew: [], present: [] };
  open(w, 0, site);
  return w;
}
function open(w, round, site = -1) {
  w.round = round;
  w.site = site >= 0 ? site : siteFor(w.seed, round);
  w.course = mix(w.seed, round + 101);
  w.go = 0; w.end = 0; w.closing = 0;
  w.goal = 1; w.crewDone = 0;
  w.crew = [];
}
export const nextRound = (w) => (w.round + 1) % 100000;
export const goalFor = (n) => Math.max(1, Math.min(4, Math.ceil(n * 0.67)));
export const captured = (w) => w.crew.filter((c) => c[3] > 0).length;
// Survey progress 0..1 for the whole crew.
export function survey(w) {
  let v = 0;
  for (const c of w.crew) v += (bits(c[1]) / R.gates) * 0.6 + (c[3] > 0 ? 0.4 : 0);
  return Math.min(1, v / w.goal);
}
export const entry = (w, seat) => w.crew.find((c) => c[0] === seat);
export const entryScore = (w, c) => scoreOf({ g: c[1], p: c[2], q: c[3], ms: c[4] }, c[5], !!c[7]);
// Pilots pulling their weight: landed, or at least halfway down the course.
export const contributing = (g, q) => q > 0 || bits(g) >= R.gates / 2;
export const flying = (w, except = null) => w.crew.some((c) => c[6] && c[0] !== except && w.present.includes(c[0]));
// Whether `seat` may set off in this round now.
export function joinable(w, seat, now) {
  const c = entry(w, seat);
  if (c && c[3] > 0) return false;
  return !w.go || now - w.go <= R.joinMs || (!!c && !!c[6]);
}
// Whether `seat` may move the crew on to the next round.
export const canAdvance = (w, seat, now) => !joinable(w, seat, now) && !flying(w, seat);
// Crew bonus, latched at capture so a shown result never changes.
export function crewBonus(w, seat, g) {
  const n = 1 + w.crew.filter((o) => o[0] !== seat && contributing(o[1], o[3])).length;
  return n >= Math.max(2, w.goal) || (w.goal === 1 && bits(g) >= R.gates - 2);
}

export function presence(w, seats, now) {
  w.present = seats.filter((s) => s.online).map((s) => s.seatId).slice(0, 8);
  const keep = new Set(seats.map((s) => s.seatId));
  w.crew = w.crew.filter((c) => keep.has(c[0]));
  if (w.go && !w.crew.length) { w.go = 0; w.end = 0; w.closing = 0; w.crewDone = 0; }
  regoal(w);
}
// The goal counts pilots who set off, not those exploring elsewhere.
function regoal(w) {
  if (w.crewDone) return;
  const n = w.crew.filter((c) => c[3] > 0 || (c[6] && w.present.includes(c[0]))).length;
  w.goal = goalFor(n);
  if (w.crew.length && captured(w) >= w.goal) { w.crewDone = 1; w.charted = Math.min(w.charted + 1, 9999); }
}

// Fold one pilot report. Reports are cumulative, so repeats change nothing.
export function report(w, seat, s, now) {
  if (s.r !== w.round) return w;
  if (s.a === A.next) {
    if (canAdvance(w, seat, now)) open(w, nextRound(w));
    return w;
  }
  let c = entry(w, seat);
  const going = s.a === A.fly || s.a === A.approach;
  if (!c) {
    if (!going && !s.g && !s.q) return w;
    if (w.crew.length >= 8) return w;
    // The first pilot in a new sky chooses where it begins.
    if (w.fresh && int(s.s, 0, R.sites - 1)) w.site = s.s;
    w.fresh = 0;
    if (!w.go) { w.go = now; w.end = now + R.roundMs; }
    else if (!w.closing) w.end = Math.max(w.end, Math.min(now + R.graceMs, w.go + R.joinMs + R.graceMs));
    c = [seat, 0, 0, 0, 0, 0, 1, 0];
    w.crew.push(c);
    regoal(w);
  }
  if (c[3] > 0) { c[6] = 0; return w; } // a finished descent is final
  let taken = 0;
  for (const o of w.crew) taken |= o[1];
  const fresh = s.g & ~c[1];
  c[5] |= fresh & ~taken;
  c[1] |= s.g; c[2] |= s.p & s.g;
  if (s.q > 0) {
    c[6] = 1; regoal(w);
    c[7] = crewBonus(w, seat, c[1]) ? 1 : 0;
    c[3] = s.q; c[4] = Math.max(s.ms, 15000); c[6] = 0;
    regoal(w);
  } else if (c[6] !== (going ? 1 : 0)) { c[6] = going ? 1 : 0; regoal(w); }
  return w;
}

export function tick(w, now) {
  if (!w.go) return false;
  const live = w.crew.filter((c) => w.present.includes(c[0]));
  const busy = flying(w);
  if (!busy && (captured(w) > 0 || now - w.go > R.joinMs)) {
    if (!w.closing) {
      const wait = live.length >= w.present.length ? R.lingerMs : R.stragglerMs;
      w.end = Math.min(w.end, now + wait); w.closing = 1;
      return true;
    }
  } else if (w.closing && busy) { w.closing = 0; w.end = Math.max(w.end, w.go + R.roundMs); return true; }
  if (now >= w.end) { open(w, nextRound(w)); return true; }
  return false;
}
// Solo only, and prediction on the client: move on without waiting.
export function skip(w, now, site = -1) { open(w, nextRound(w), site); w.fresh = 0; return w; }

// ---- Wire format ---------------------------------------------------------
// Position in decimetres, heading and pitch in 1e-4 rad, s a proposed site.
const KEYS = ['x', 'y', 'z', 'h', 't', 'r', 'g', 'p', 'q', 'ms', 'a', 's'];
const LIM = 800000000;
export function validState(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length) return false;
  for (const k of KEYS) if (!Object.prototype.hasOwnProperty.call(s, k)) return false;
  return int(s.x, -LIM, LIM) && int(s.y, -LIM, LIM) && int(s.z, -LIM, LIM) && int(s.h, -31416, 31416) && int(s.t, -16000, 16000) &&
    int(s.r, -1, 99999) && int(s.g, 0, ALL) && int(s.p, 0, ALL) && (s.p & ~s.g) === 0 && int(s.q, 0, 100) && int(s.ms, 0, 600000) && int(s.a, 0, 4) && int(s.s, -1, R.sites - 1);
}
// k: 0 ping at a place, 1 wave, 2 cheer
export function validEvent(e, prev) {
  if (!e || typeof e !== 'object' || Array.isArray(e) || Object.keys(e).length !== 5) return false;
  return ['n', 'k', 'la', 'lo', 'd'].every((k) => Object.prototype.hasOwnProperty.call(e, k)) && int(e.n, (prev ? prev.n : 0) + 1, 99999999) && int(e.k, 0, 2) && int(e.la, -9000000, 9000000) && int(e.lo, -18000000, 18000000) && int(e.d, 0, 2000);
}

// ---- Saved atlas ---------------------------------------------------------
// One digit per site: 0 unseen, 1 visited, 2-4 bronze to gold.
export const records = {
  initial: { best: 0, runs: 0, atlas: '0'.repeat(R.sites) },
  legacy: () => null,
  valid: (d) => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 3 &&
    int(d.best, 0, R.maxScore) && int(d.runs, 0, 1000000) && typeof d.atlas === 'string' && /^[0-4]{24}$/.test(d.atlas),
  describe: (d) => `${[...d.atlas].filter((c) => c !== '0').length} of ${R.sites} sites · best ${d.best} · ${d.runs} descents`,
};
export function stamp(d, site, level, score = null) {
  const a = d.atlas.split('');
  a[site] = String(Math.max(+a[site], level));
  return { best: score === null ? d.best : Math.max(d.best, Math.min(R.maxScore, score)), runs: score === null ? d.runs : Math.min(1000000, d.runs + 1), atlas: a.join('') };
}
