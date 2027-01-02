// League night for The Big Lebowski: up to four bowlers on neighbouring lanes, sharing rounds and a scoreboard.
// Each bowler reports their whole card, so a dropped sample or a fresh seat after a pause loses nothing.
// The hub checks that every card is legal and only ever grows, keeps the round's clock and decides when it ends.
// Keep in step with games/big-lebowski/js/bowl/net.js.
export const SEATS = 4, FORMATS = [3, 5, 10], CHARS = 8, EMOTES = 4;
export const IDLE_MS = 75000, GRACE_MS = 120000, FRAME_MS = 60000, BREAK_MS = 20000, GAP_MS = 400;
export const LIMITS = [[-480, 480], [-900, 900], [450, 1150], [0, 600], [-90, 90]];
const MAXG = 1e6;

export const decode = r => Array.from(r, ch => (ch === 'a' ? 10 : ch.charCodeAt(0) - 48));
const bits = m => { let c = 0; for (; m; m &= m - 1) c++; return c; };

// Where a card stands, or null if no legal game produces it.
export function standing(rolls, count) {
  let i = 0;
  for (let f = 0; f < count; f++) {
    const a = rolls[i], b = rolls[i + 1], c = rolls[i + 2];
    if (a === undefined) return { frame: f, up: 10, done: false };
    if (f === 9) {
      if (rolls.length > i + 3) return null;
      if (b === undefined) return { frame: f, up: a === 10 ? 10 : 10 - a, done: false };
      if (a < 10 && a + b > 10) return null;
      if (a < 10 && a + b < 10) return c === undefined ? { frame: f, up: 0, done: true } : null;
      const up = a === 10 && b < 10 ? 10 - b : 10;
      if (c === undefined) return { frame: f, up, done: false };
      return c > up ? null : { frame: f, up: 0, done: true };
    }
    if (a === 10) { i++; continue; }
    if (b === undefined) return { frame: f, up: 10 - a, done: false };
    if (a + b > 10) return null;
    i += 2;
  }
  return i === rolls.length ? { frame: count, up: 0, done: true } : null;
}

export function score(rolls, count) {
  let s = 0, i = 0;
  for (let f = 0; f < count && i < rolls.length; f++) {
    const a = rolls[i], b = rolls[i + 1] ?? 0, c = rolls[i + 2] ?? 0;
    if (count < 10) { if (a === 10) { s += 20; i++; } else { s += a + b + (a + b === 10 ? 5 : 0); i += 2; } continue; }
    if (f === 9) { s += a + b + c; break; }
    if (a === 10) { s += 10 + b + c; i++; } else { s += a + b + (a + b === 10 ? c : 0); i += 2; }
  }
  return s;
}

export function league(exact, integer) {
  const guard = (fn, fb) => (w, ...r) => { try { return fn(w, ...r); } catch { return fb(w); } };
  // g round, f format, r card, t latest throw, m pins before it, k pins after it, c bowler, x stance in cm, s status
  const validate = (s, prev) => {
    try {
      return exact(s, 'g', 'f', 'r', 't', 'm', 'k', 'c', 'x', 's') && integer(s.g, 0, MAXG) && integer(s.f, 0, FORMATS.length - 1) &&
        typeof s.r === 'string' && /^[0-9a]{0,21}$/.test(s.r) &&
        Array.isArray(s.t) && (s.t.length === 0 || (s.t.length === 5 && LIMITS.every(([lo, hi], i) => integer(s.t[i], lo, hi)))) &&
        integer(s.m, 0, 1023) && integer(s.k, 0, 1023) && (s.k & ~s.m) === 0 &&
        integer(s.c, 0, CHARS - 1) && integer(s.x, -50, 50) && integer(s.s, 0, 3) && !!standing(decode(s.r), FORMATS[s.f]);
    } catch { return false; }
  };
  const validateEvent = (e, prev) => { try { return exact(e, 'n', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, EMOTES - 1); } catch { return false; } };

  const clear = p => { p.r = ''; p.t = []; p.m = 1023; p.k = 1023; p.pts = 0; p.done = false; p.in = false; };
  const next = (w, now) => { w.g = w.g >= MAXG ? 1 : w.g + 1; w.ph = 0; w.by = 0; w.t0 = 0; w.end = 0; w.first = 0; w.win = 0; for (const p of w.seats) { clear(p); p.at = now; } };
  const close = (w, now) => {
    w.ph = 2; w.end = now + BREAK_MS;
    let best = null; for (const p of w.seats) if (p.r && (!best || p.pts > best.pts)) best = p;
    w.win = best ? best.seatId : 0;
  };
  // Ends the round once nobody present is still bowling.
  const check = (w, now) => {
    if (w.ph !== 1) return false;
    const here = w.seats.filter(p => p.on);
    const going = here.filter(p => p.in && !p.done && now - p.at < IDLE_MS);
    const anyDone = w.seats.some(p => p.done);
    if ((anyDone && !going.length) || now >= w.end || (w.first && now >= w.first + GRACE_MS + (FORMATS[w.f] - 3) * 15000)) { close(w, now); return true; }
    return false;
  };

  const shared = {
    // ph: 0 open, 1 under way, 2 over
    initial: () => ({ g: 1, f: 1, by: 0, ph: 0, t0: 0, end: 0, first: 0, win: 0, seats: [] }),
    presence: guard((w, seats, now = 0) => {
      // a newcomer to a room everyone else has dropped out of gets a fresh round
      if (w.ph && w.seats.length && !w.seats.some(p => p.on) && seats.some(s => s.online && !w.seats.some(p => p.seatId === s.seatId))) next(w, now);
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        let p = w.seats.find(q => q.seatId === seatId);
        if (p) { if (online && !p.on) p.at = Math.max(p.at, now - IDLE_MS / 2); p.on = !!online; continue; }
        if (w.seats.length >= SEATS) continue;
        let lane = 0; while (w.seats.some(q => q.lane === lane)) lane++;
        p = { seatId, on: !!online, lane, c: 0, at: now, last: 0, ready: false }; clear(p); w.seats.push(p);
      }
      for (const p of w.seats) if (w.ph !== 2) p.ready = false;
      if (!w.seats.some(p => p.r) && w.ph === 1) { w.ph = 0; w.t0 = w.end = w.first = 0; }
      if (w.ph === 0 && !w.seats.some(p => p.seatId === w.by)) w.by = 0;
      check(w, now);
    }, () => undefined),
    tick: guard((w, now) => {
      if (w.ph === 2 && now >= w.end) { next(w, now); for (const p of w.seats) p.ready = false; return true; }
      return check(w, now);
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      if (!me) return w;
      me.c = s.c;
      if (s.g !== w.g) return w;
      if (w.ph === 2) {
        // everyone asking for another game cuts the break short
        if (s.s === 3) me.ready = true;
        if (me.ready && w.seats.every(p => !p.on || p.ready)) { next(w, now); for (const p of w.seats) p.ready = false; }
        return w;
      }
      if (s.s === 0) { if (w.ph === 0 && w.by === seatId) { w.by = 0; me.in = false; } return w; }
      // the first to choose sets the length of the round
      if (w.ph === 0 && (!w.by || w.by === seatId)) { w.f = s.f; w.by = seatId; }
      if (s.f !== w.f) return w;
      if (!me.in) { me.in = true; me.at = now; }
      if (s.r.length <= me.r.length || !s.r.startsWith(me.r)) return w;
      const rolls = decode(s.r), count = FORMATS[w.f], st = standing(rolls, count);
      if (!st) return w;
      // balls come one at a time; a returning bowler may bring a card along
      if (me.r.length && now - me.last < GAP_MS) return w;
      let t = [], m = 1023, k = 1023;
      const before = standing(rolls.slice(0, -1), count);
      if (s.t.length === 5 && bits(s.m) === before.up && bits(s.m) - bits(s.k) === rolls[rolls.length - 1]) { t = s.t.slice(); m = s.m; k = s.k; }
      else { m = 0; k = 0; }
      Object.assign(me, { r: s.r, t, m, k, pts: score(rolls, count), done: st.done, at: now, last: now });
      if (w.ph === 0) { w.ph = 1; w.t0 = now; w.end = now + count * FRAME_MS + 60000; }
      if (st.done && !w.first) w.first = now;
      check(w, now);
      return w;
    }, w => w),
  };
  return { liveModes: { 'league-v1': { max: SEATS, validate, validateEvent, shared } }, boards: { 'league-v1': ({ score, stats }) => integer(score, 0, 300) && exact(stats) } };
}
