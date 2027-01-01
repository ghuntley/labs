// Leapfrog Rally live rooms. Traffic is never sent: every client derives it
// from the shared course seed and clock. The hub owns that seed and clock,
// seat colours, contested golden dragonflies, gate crowns and sprint results.
// Poses and scores stay casual client reports, bounded and rate-checked.

export const STAGE_ROWS = 46;
export const MAX_ROW = 99_999;
export const MAX_SCORE = 9_999_999;
export const SPRINT = { warmMs: 4000, runMs: 45_000, restMs: 15_000, maxRowsPerSec: 14, slackRows: 8, lateRows: 8 };
const KEEP = 24; // remembered claims

const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, keys) => v !== null && typeof v === 'object' && !Array.isArray(v) &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));

// r run · x lateral (centi-tiles) · y row (centi-tiles) · m furthest row
// p rows earned this run · f facing · a action · k skin · h hearts · s score
// g golden dragonfly stage claimed (-1 none) · c course seed · e course clock ms
const FIELDS = {
  r: [1, 1_000_000], x: [-700, 700], y: [-500, MAX_ROW * 100], m: [0, MAX_ROW], p: [0, MAX_ROW],
  f: [0, 3], a: [0, 15], k: [0, 15], h: [0, 9], s: [0, MAX_SCORE], g: [-1, Math.floor(MAX_ROW / STAGE_ROWS)],
  c: [0, 2 ** 32 - 1], e: [0, 2 ** 31],
};
const KEYS = Object.keys(FIELDS);

export function validPose(s, prev) {
  if (!exact(s, KEYS)) return false;
  for (const k of KEYS) if (!integer(s[k], FIELDS[k][0], FIELDS[k][1])) return false;
  if (s.y > s.m * 100 + 600) return false;
  if (!prev) return true;
  if (s.r !== prev.r) return s.r > prev.r;
  // Switching onto the shared course may move a frog to an earlier row.
  return s.p >= prev.p && s.s >= prev.s && (s.c !== prev.c || s.m >= prev.m);
}
// 1 tongue flick, 2 croak emote, 3 leapfrogged over seat `to`, 4 near miss.
export function validEvent(e, prev) {
  return exact(e, ['n', 'k', 'x', 'y', 'to']) && integer(e.n, (prev?.n ?? 0) + 1, 10_000_000) &&
    integer(e.k, 1, 4) && integer(e.x, -1200, 1200) && integer(e.y, -500, MAX_ROW * 100) && integer(e.to, 0, 1_000_000_000);
}

const racing = p => p.online && p.live;

function packRow(w) {
  const rows = w.seats.filter(racing).map(p => p.row).sort((a, b) => a - b);
  return rows.length ? rows[Math.floor((rows.length - 1) / 2)] : 0;
}
function remember(list, entry) {
  list.push(entry);
  if (list.length > KEEP) list.shift();
}

function presence(w, seats, now) {
  w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
  for (const { seatId, online } of seats) {
    let p = w.seats.find(q => q.seatId === seatId);
    if (!p) {
      let color = 0;
      while (w.seats.some(q => q.color === color)) color++;
      p = { seatId, color, online, live: false, run: 0, row: 0, from: 0, base: -1, carry: 0, gain: 0, at: 0, wins: 0, crowns: 0 };
      w.seats.push(p);
    }
    p.online = online;
  }
  schedule(w, now);
}

function schedule(w, now) {
  const n = w.seats.filter(racing).length;
  const sp = w.sprint;
  if (sp.phase === 'idle' && n >= 2) {
    startWarm(w, now);
    return true;
  }
  if ((sp.phase === 'warm' || sp.phase === 'rest') && n < 2) {
    w.sprint = { n: sp.n, phase: 'idle', startsAt: 0, endsAt: 0, pack: 0, winner: 0, rows: 0 };
    return true;
  }
  return false;
}
function startWarm(w, now) {
  w.sprint = { n: w.sprint.n + 1, phase: 'warm', startsAt: now + SPRINT.warmMs, endsAt: now + SPRINT.warmMs + SPRINT.runMs,
    pack: packRow(w), winner: 0, rows: 0 };
  for (const p of w.seats) { p.base = -1; p.carry = 0; p.gain = 0; p.at = 0; }
}

function tick(w, now) {
  const sp = w.sprint;
  if (sp.phase === 'warm' && now >= sp.startsAt) {
    sp.phase = 'run';
    for (const p of w.seats) { p.base = racing(p) ? p.prog : -1; p.carry = 0; p.gain = 0; p.at = now; p.since = now; }
    return true;
  }
  if (sp.phase === 'run' && (now >= sp.endsAt || !w.seats.some(p => racing(p) && p.base >= 0))) {
    let best = null;
    for (const p of w.seats) {
      if (p.base < 0 || p.gain <= 0) continue;
      if (!best || p.gain > best.gain || (p.gain === best.gain && p.at < best.at)) best = p;
    }
    if (best) best.wins = Math.min(9999, best.wins + 1);
    sp.phase = 'rest';
    sp.winner = best?.seatId ?? 0;
    sp.rows = best?.gain ?? 0;
    sp.endsAt = now;
    sp.startsAt = now + SPRINT.restMs;
    return true;
  }
  if (sp.phase === 'rest' && now >= sp.startsAt) {
    if (w.seats.filter(racing).length >= 2) startWarm(w, now);
    else w.sprint = { n: sp.n, phase: 'idle', startsAt: 0, endsAt: 0, pack: 0, winner: 0, rows: 0 };
    return true;
  }
  return false;
}

function reduce(w, s, prev, { seatId, now }) {
  const p = w.seats.find(q => q.seatId === seatId);
  if (!p) return w;
  // The first frog on the course brings its own seed and clock, so a run
  // that began before the socket opened carries on without a jump. A course
  // everyone has finished is retired the same way.
  const others = w.seats.some(q => q !== p && racing(q));
  if (s.h > 0 && (!w.claimed || (!others && s.r !== p.run && s.c !== w.seed))) {
    w.seed = s.c;
    w.epoch = now - s.e;
    w.claimed = true;
    w.gen++;
    w.gold = [];
    w.gates = [];
  }
  if (s.c !== w.seed) return w; // still switching courses
  const fresh = s.r !== p.run || prev?.c !== s.c;
  if (fresh) {
    p.run = s.r;
    p.from = s.m;
    p.row = s.m;
    // A rematch mid-sprint keeps the rows already gained.
    if (p.base >= 0 && w.sprint.phase === 'run') { p.base = s.p; p.carry = p.gain; }
  }
  const before = p.row;
  p.live = s.h > 0;
  p.row = s.m;
  p.prog = s.p;

  // Gate crowns go to the first frog through that raced (nearly) the whole stage.
  if (!fresh && s.m > before) {
    const stage = Math.floor((s.m + 1) / STAGE_ROWS) - 1;
    const line = (stage + 1) * STAGE_ROWS - 1;
    if (stage >= 0 && before < line && p.from <= stage * STAGE_ROWS + SPRINT.lateRows && s.m - before < STAGE_ROWS &&
        !w.gates.some(g => g[0] === stage)) {
      remember(w.gates, [stage, seatId]);
      if (others) p.crowns = Math.min(9999, p.crowns + 1);
    }
  }
  if (s.g >= 0 && Math.abs(s.g - Math.floor(s.m / STAGE_ROWS)) <= 1 && !w.gold.some(g => g[0] === s.g)) {
    remember(w.gold, [s.g, seatId]);
  }

  const sp = w.sprint;
  if (sp.phase === 'run' && p.live) {
    if (p.base < 0) { p.base = s.p; p.carry = 0; p.since = now; p.at = now; }
    const cap = Math.floor(((now - p.since) / 1000) * SPRINT.maxRowsPerSec) + SPRINT.slackRows;
    const gain = Math.min(cap, Math.max(0, p.carry + s.p - p.base));
    if (gain > p.gain) { p.gain = gain; p.at = now; }
  }
  schedule(w, now);
  return w;
}

export function rallyRoom() {
  return {
    max: 8,
    validate: validPose,
    validateEvent: validEvent,
    shared: {
      initial: seed => ({
        seed: seed >>> 0, epoch: 0, claimed: false, gen: 0, seats: [], gold: [], gates: [],
        sprint: { n: 0, phase: 'idle', startsAt: 0, endsAt: 0, pack: 0, winner: 0, rows: 0 },
      }),
      presence, tick, reduce,
    },
  };
}

// Closed checkpoint. Mirrors src/meta.js in the client.
export const validSave = d => exact(d, ['best', 'far', 'chain', 'flies', 'runs', 'done', 'wins', 'missions']) &&
  integer(d.best, 0, MAX_SCORE) && integer(d.far, 0, MAX_ROW) && integer(d.chain, 0, 9999) &&
  integer(d.flies, 0, 10_000_000) && integer(d.runs, 0, 10_000_000) && integer(d.done, 0, 1_000_000) &&
  integer(d.wins, 0, 1_000_000) && Array.isArray(d.missions) && d.missions.length === 3 &&
  d.missions.every(m => Array.isArray(m) && m.length === 2 && integer(m[0], 0, 1_000_000) && integer(m[1], 0, 1_000_000));

export const validScore = ({ score, stats }) => integer(score, 1, MAX_SCORE) && exact(stats, []);
