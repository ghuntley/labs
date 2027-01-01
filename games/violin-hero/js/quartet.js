// Rules of the live quartet, shared by the hub and by offline play with
// computer bandmates. The hub owns the setlist clock, capped standings, the
// shared Harmony meter that triggers Tutti, and lifts for struggling players.
// Each client judges its own notes.

// [id, length in ms] — must match songs.js (checked by the unit tests).
export const SETLIST = [['daybreak', 105000], ['tango', 100645], ['neon', 105000], ['reel', 99130], ['inferno', 103077]];
export const Q = {
  seats: 4, countMs: 5000, tailMs: 2500, podiumMs: 9000,
  maxPts: 400000, ptsPerSec: 4000, slack: 8000, parPts: 100000,
  harmonyPerSeat: 45, tuttiMs: 12000, tuttiBoost: 1.5, maxNotesPerMsg: 24,
  phraseHarmony: 12, liftCooldownMs: 8000, liftPts: 1500, maxRows: 8, carryMs: 20000,
};
export const F = { VIB: 1, CRESC: 2, WAVER: 4, PLAY: 8, DONE: 16 };
// r round, k song, s points, c combo, n notes hit, h clean phrases, l lane,
// f flags, d difficulty, a look, x lifts given (crescendos fired), e carry-in ms+100000 or 0
const KEYS = ['r', 'k', 's', 'c', 'n', 'h', 'l', 'f', 'd', 'a', 'x', 'e'];
const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;

export function validState(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!(int(s.r, 0, 1e9) && int(s.k, 0, SETLIST.length - 1) && int(s.s, 0, Q.maxPts) && int(s.c, 0, 5000) && int(s.n, 0, 5000) && int(s.h, 0, 100) &&
    int(s.l, 0, 3) && int(s.f, 0, 31) && int(s.d, 0, 3) && int(s.a, 0, 5) && int(s.x, 0, 100) && (s.e === 0 || int(s.e, 100000 - Q.countMs - 5000, 100000 + Q.carryMs)))) return false;
  if (!prev) return true;
  if (s.r < prev.r) return false;
  return s.r > prev.r || (s.s >= prev.s && s.n >= prev.n && s.h >= prev.h && s.x >= prev.x);
}

const songLen = k => SETLIST[k][1];
function open(w, k, start) {
  w.round += 1; w.song = ((k % SETLIST.length) + SETLIST.length) % SETLIST.length;
  w.start = start; w.end = start + songLen(w.song) + Q.tailMs; w.next = w.end + Q.podiumMs;
  w.rows = []; w.done = false; w.harm = 0; w.tutti = 0; w.tuttis = 0; w.lifts = []; w.liftN = 0;
}
export function initial(seed) {
  return { round: 0, song: (seed >>> 0) % SETLIST.length, start: 0, end: 0, next: 0, rows: [], done: false, fresh: true, harm: 0, need: needFor(1), tutti: 0, tuttis: 0, lifts: [], liftN: 0, crowns: [] };
}
export function needFor(seats) { return Q.harmonyPerSeat * Math.max(1, seats) + 20; }

export function presence(w, seats, now) {
  w.crowns = w.crowns.filter(c => seats.some(s => s.seatId === c.id));
  if (!w.round) open(w, w.song, now + Q.countMs);
  if (seats.length > 1) w.fresh = false;
  w.need = needFor(seats.filter(s => s.online).length);
  // Nobody from this performance is still here: start afresh for the newcomer.
  const here = id => seats.some(s => s.seatId === id && s.online);
  const anyone = seats.some(s => s.online);
  if (anyone && now > w.start && w.rows.length && !w.rows.some(r => here(r.id))) open(w, w.song, now + Q.countMs);
  else if (now > w.start + 5000 && !w.rows.length) open(w, w.song, now + Q.countMs);
  // Someone arriving at the podium gets a prompt encore.
  else if (w.done && seats.some(s => s.online && !w.rows.some(r => r.id === s.seatId))) w.next = Math.min(w.next, now + 1500);
}

function close(w) {
  w.done = true; w.tutti = 0;
  w.rows.sort((a, b) => b.s - a.s || a.id - b.id);
  const top = w.rows[0];
  if (top && top.s > 0 && w.rows.length > 1) {
    const c = w.crowns.find(c => c.id === top.id);
    if (c) c.n = Math.min(999, c.n + 1); else if (w.crowns.length < 8) w.crowns.push({ id: top.id, n: 1 });
  }
}
export function tick(w, now) {
  if (!w.round) return false;
  if (!w.done && w.tutti && now >= w.tutti) { w.tutti = 0; return true; }
  if (!w.done && now >= w.end) { close(w); w.fresh = false; return true; }
  if (w.done && now >= w.next) { open(w, w.song + 1, now + Q.countMs); return true; }
  return false;
}

function addHarmony(w, v, now) {
  if (w.tutti || v <= 0) return;
  w.harm = Math.min(w.need, w.harm + v);
  if (w.harm >= w.need && now < w.end - Q.tailMs - 4000) { w.harm = 0; w.tutti = now + Q.tuttiMs; w.tuttis = Math.min(99, w.tuttis + 1); }
}

export function reduce(w, s, prev, { seatId, now }) {
  // Whoever opens an empty room brings the song and clock they already started.
  if (w.fresh && s.e && !w.rows.length) {
    w.fresh = false; w.round -= 1;
    open(w, s.k, now - (s.e - 100000));
  }
  if (s.r !== w.round || s.k !== w.song || w.done) return w;
  w.fresh = false;
  const el = now - w.start;
  let row = w.rows.find(r => r.id === seatId);
  if (!row) {
    if (w.rows.length >= Q.maxRows) { const i = w.rows.findIndex(r => r.id !== seatId && now - r.seen > 30000); if (i < 0) return w; w.rows.splice(i, 1); }
    // Joining mid-song: earlier counters are a baseline, not fresh credit.
    row = { id: seatId, s: 0, n: s.n, h: s.h, x: s.x, a: s.a, d: s.d, w: 0, lift: 0, bonus: 0, seen: now, got: 0, f: 0, cr: 0, acc: 0 };
    w.rows.push(row);
  }
  row.seen = now; row.a = s.a; row.d = s.d;
  if (el < 0) { row.n = Math.max(row.n, s.n); return w; }
  const cap = Math.min(Q.maxPts, Math.floor(Q.slack + Math.min(el, songLen(w.song)) / 1000 * Q.ptsPerSec));
  const dn = Math.min(Q.maxNotesPerMsg, Math.max(0, s.n - row.n)), dh = Math.min(1, Math.max(0, s.h - row.h));
  // Harmony grows faster when several players are in a streak together.
  const inFlow = w.rows.filter(r => r.f && now - r.seen < 4000).length;
  // Credit is also bounded by the clock, whatever the counters claim.
  const room = Math.max(0, Math.floor(el / 1000 * 8) + 8 - row.cr);
  const credit = Math.min(dn, room); row.cr += credit;
  row.acc = (row.acc || 0) + credit * (s.c >= 10 ? 1 : 0.5) * (1 + 0.2 * Math.max(0, inFlow - 1));
  const whole = Math.floor(row.acc); row.acc = Math.round((row.acc - whole) * 100) / 100;
  addHarmony(w, whole + (dh && el > row.h * 4000 ? Q.phraseHarmony : 0), now);
  row.f = s.c >= 10 ? 1 : 0;
  row.w = s.f & F.WAVER ? 1 : 0;
  if (s.x > row.x && now - row.lift > Q.liftCooldownMs) {
    row.lift = now;
    const helped = w.rows.filter(r => r !== row && r.w && now - r.seen < 5000);
    for (const r of helped) { r.got = Math.min(999, r.got + 1); r.w = 0; }
    if (helped.length) {
      row.bonus = Math.min(20000, row.bonus + Q.liftPts * helped.length);
      w.lifts.push({ n: ++w.liftN, from: seatId, to: helped.map(r => r.id) });
      if (w.lifts.length > 4) w.lifts.shift();
    }
    addHarmony(w, Q.phraseHarmony, now);
  }
  row.n = Math.max(row.n, s.n); row.h = Math.max(row.h, s.h); row.x = Math.max(row.x, s.x);
  row.s = Math.max(row.s, Math.min(Q.maxPts, Math.min(cap, s.s) + row.bonus));
  return w;
}

// Points on one scale for every difficulty: a flawless run without
// crescendo is worth parPts, weighted a little toward harder parts.
export const LEVEL_WEIGHT = [0.7, 0.85, 1, 1.1];
export const points = (score, par, level) => Math.max(0, Math.min(Q.maxPts, Math.round(score / Math.max(1, par) * Q.parPts * LEVEL_WEIGHT[level])));
