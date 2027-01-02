// Ender's Game: three live worlds.
//   school-v1   up to eight cadets share the campaign. Each plays their own scene; the hub owns the
//               shared readiness meter, the rate limit on rallies and the surprise drills everyone answers.
//   skirmish-v1 two armies in the Battle Room. The hub assigns sides, keeps the score and runs the rounds.
//   jeesh-v1    up to four commanders hold off waves together. The hub assigns squadrons and the host
//               whose simulation the others follow, and records the waves held.
// Keep these numbers in step with games/enders-game/js/net.js.

export const SEATS = 8;
export const MAX_SCENE = 119;
export const LIM = 99_999; // decimetres
export const GOAL = 30;
export const GLOW_MS = 12_000;
export const GIFT_MS = 10_000;
export const DRILL_EVERY_MS = 90_000;
export const DRILL_MS = 15_000;

export const MATCH_SEATS = 8;
export const MATCH_MS = 150_000;
export const BREAK_MS = 10_000;
export const TO_WIN = 25;
export const LAYOUTS = 4;
export const BOTS = 8;
export const SCORE_GAP_MS = 800;

export const JEESH_SEATS = 4;
export const WAVES = 5;
export const GROUPS = 6;
export const WAVE_GAP_MS = 4000;

const MAX_COUNT = 1_000_000;
const MAX_SEAT = 1_000_000_000;
const PACK = 2 ** 48;
const KEYS = ['s', 'x', 'y', 'z', 'r', 'a', 'g', 'd', 'c', 'k', 'o'];
const bump = (v, n = 1) => Math.min(MAX_COUNT, v + n);
const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
const safe = s => ({ initial: s.initial, presence: guard(s.presence, () => undefined), tick: guard(s.tick, () => false), reduce: guard(s.reduce, w => w) });
const hostOf = seats => seats.reduce((h, p) => (p.on && (!h || p.seatId < h) ? p.seatId : h), 0);

export function endersGame(exact, integer) {
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);
  const packed = (a, max) => Array.isArray(a) && a.length <= max && a.every(v => integer(v, 0, PACK));

  // ------------------------------------------------------------ the campaign
  // s scene, x y z decimetres, r heading, a activity, g progress %, d deeds, c scenes finished, k rallies, o drill answered
  const validate = (s, prev) => exact(s, ...KEYS) && integer(s.s, 0, MAX_SCENE) &&
    integer(s.x, -LIM, LIM) && integer(s.y, -LIM, LIM) && integer(s.z, -LIM, LIM) &&
    integer(s.r, 0, 628) && integer(s.a, 0, 3) && integer(s.g, 0, 100) &&
    count(s, prev, 'd') && count(s, prev, 'c') && count(s, prev, 'k') && integer(s.o, 0, MAX_COUNT);

  function credit(w, n, now) {
    if (w.until > now) return;
    w.light = Math.min(GOAL, w.light + n);
    if (w.light >= GOAL) { w.wins = bump(w.wins); w.until = now + GLOW_MS; }
  }
  function settle(w, now, held) {
    w.drill = { n: w.drill.n, live: false, end: 0, need: 0, by: [], held };
    if (held) { w.held = bump(w.held); credit(w, 8, now); }
    w.next = now + DRILL_EVERY_MS;
  }
  const school = safe({
    initial: () => ({ seats: [], light: 0, wins: 0, until: 0, gifts: 0, giftBy: 0, cleared: 0, held: 0, next: 0, drill: { n: 0, live: false, end: 0, need: 0, by: [], held: false } }),
    presence(w, seats, now) {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, gift: 0 });
      }
      if (!w.next) w.next = now + DRILL_EVERY_MS / 2;
    },
    tick(w, now) {
      let changed = false;
      if (w.until && now >= w.until) { w.until = 0; w.light = 0; changed = true; }
      if (w.drill.live && now >= w.drill.end) { settle(w, now, w.drill.by.length >= w.drill.need); changed = true; }
      else if (!w.drill.live && w.next && now >= w.next) {
        const n = w.seats.filter(p => p.on).length;
        if (n >= 2) { w.drill = { n: bump(w.drill.n), live: true, end: now + DRILL_MS, need: Math.ceil(n / 2), by: [], held: false }; changed = true; }
        else w.next = now + DRILL_EVERY_MS / 3;
      }
      return changed;
    },
    reduce(w, s, prev, { seatId, now }) {
      const me = w.seats.find(p => p.seatId === seatId);
      // The first sample from a seat is only a baseline.
      if (prev && me) {
        if (s.d > prev.d) credit(w, Math.min(4, s.d - prev.d), now);
        if (s.c > prev.c) { w.cleared = bump(w.cleared); credit(w, 6, now); }
        if (s.k > prev.k && now >= me.gift) { me.gift = now + GIFT_MS; w.gifts = bump(w.gifts); w.giftBy = seatId; credit(w, 2, now); }
      }
      if (me && w.drill.live && s.o === w.drill.n && !w.drill.by.includes(seatId) && w.drill.by.length < SEATS) {
        w.drill.by.push(seatId);
        if (w.drill.by.length >= w.drill.need) settle(w, now, true);
      }
      return w;
    },
  });

  // ------------------------------------------------------------ skirmish
  // m round, x y z decimetres, r yaw, p pitch, h freeze %, f flags, t target (seat, or negative for a bot),
  // d times frozen, b seat that froze this player (0 for a bot),
  // i and j bots frozen by the host for side 0 and side 1, c seat credited with the latest, o packed bots (host only).
  const MKEYS = ['m', 'x', 'y', 'z', 'r', 'p', 'h', 'f', 't', 'd', 'b', 'i', 'j', 'c', 'o'];
  const validateMatch = (s, prev) => exact(s, ...MKEYS) && integer(s.m, 0, MAX_COUNT) &&
    integer(s.x, -400, 400) && integer(s.y, -400, 400) && integer(s.z, -400, 400) &&
    integer(s.r, 0, 628) && integer(s.p, -160, 160) && integer(s.h, 0, 100) && integer(s.f, 0, 15) && integer(s.t, -BOTS, MAX_SEAT) &&
    count(s, prev, 'd') && integer(s.b, 0, MAX_SEAT) && count(s, prev, 'i') && count(s, prev, 'j') && integer(s.c, 0, MAX_SEAT) && packed(s.o, BOTS);

  function endRound(w, now) { w.over = now + BREAK_MS; w.wins = bump(w.wins); }
  function point(w, side, by, now) {
    if (w.over) return;
    w.score[side] = Math.min(99, w.score[side] + 1);
    const p = w.seats.find(q => q.seatId === by);
    if (p && p.side === side) p.kills = Math.min(99, p.kills + 1);
    if (w.score[side] >= TO_WIN) endRound(w, now);
  }
  const skirmish = safe({
    initial: (seed = 0) => ({ seats: [], host: 0, round: 1, layout: seed % LAYOUTS, end: 0, over: 0, score: [0, 0], wins: 0 }),
    presence(w, seats, now) {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = online;
        else if (w.seats.length < MATCH_SEATS) {
          const n = [0, 0]; for (const q of w.seats) if (q.on) n[q.side]++;
          w.seats.push({ seatId, on: online, side: n[1] < n[0] ? 1 : 0, kills: 0, at: 0 });
        }
      }
      w.host = hostOf(w.seats);
      if (!w.end) w.end = now + MATCH_MS;
    },
    tick(w, now) {
      if (!w.over && w.end && now >= w.end) { endRound(w, now); return true; }
      if (w.over && now >= w.over) {
        w.round = bump(w.round); w.layout = (w.layout + 1) % LAYOUTS; w.end = now + MATCH_MS; w.over = 0; w.score = [0, 0];
        for (const p of w.seats) { p.kills = 0; p.at = 0; }
        return true;
      }
      return false;
    },
    reduce(w, s, prev, { seatId, now }) {
      const me = w.seats.find(p => p.seatId === seatId);
      if (!prev || !me || s.m !== w.round || prev.m !== w.round || w.over) return w;
      // The frozen player reports who froze them.
      if (s.d > prev.d && now - me.at >= SCORE_GAP_MS) { me.at = now; point(w, 1 - me.side, s.b, now); }
      if (seatId === w.host) {
        for (let n = 0; n < Math.min(2, s.i - prev.i); n++) point(w, 0, s.c, now);
        for (let n = 0; n < Math.min(2, s.j - prev.j); n++) point(w, 1, s.c, now);
      }
      return w;
    },
  });

  // ------------------------------------------------------------ the jeesh
  // m round, q squadron, x z goal, t target group, n order counter, f s d ability counters (focus, scatter, doctor),
  // u v doctor target. Host only: w wave, e outcome (0 playing, 1 won, 2 lost), o packed squadrons and groups.
  const JKEYS = ['m', 'q', 'x', 'z', 't', 'n', 'f', 's', 'd', 'u', 'v', 'w', 'e', 'o'];
  const validateJeesh = (s, prev) => exact(s, ...JKEYS) && integer(s.m, 0, MAX_COUNT) && integer(s.q, 0, 3) &&
    integer(s.x, -700, 700) && integer(s.z, -700, 700) && integer(s.t, 0, 255) &&
    count(s, prev, 'n') && count(s, prev, 'f') && count(s, prev, 's') && count(s, prev, 'd') &&
    integer(s.u, -700, 700) && integer(s.v, -700, 700) && integer(s.w, 0, WAVES + 1) && integer(s.e, 0, 2) && packed(s.o, 4 + GROUPS);

  const jeesh = safe({
    initial: (seed = 0) => ({ seats: [], host: 0, round: 1, seed: seed % 100_000, wave: 0, at: 0, over: 0, won: false, best: 0 }),
    presence(w, seats) {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = online;
        else if (w.seats.length < JEESH_SEATS) w.seats.push({ seatId, on: online, q: [0, 1, 2, 3].find(i => !w.seats.some(q => q.q === i)) });
      }
      w.host = hostOf(w.seats);
    },
    tick(w, now) {
      if (w.over && now >= w.over) { w.round = bump(w.round); w.seed = (w.seed * 31 + 17) % 100_000; w.wave = 0; w.at = 0; w.over = 0; w.won = false; return true; }
      return false;
    },
    reduce(w, s, prev, { seatId, now }) {
      if (seatId !== w.host || s.m !== w.round || w.over) return w;
      if (s.w === w.wave + 1 && (!w.wave || now - w.at >= WAVE_GAP_MS)) { w.wave = s.w; w.at = now; }
      const held = Math.max(0, w.wave - 1);
      w.best = Math.max(w.best, held);
      if ((s.e === 1 && w.wave > WAVES) || (s.e === 2 && w.wave > 0)) { w.won = s.e === 1; w.over = now + BREAK_MS; }
      return w;
    },
  });

  // at, step, spots and line: the place in the story to resume from.
  const fields = { at: 119, step: 31, spots: 1023, line: 255, best: 20_000, total: 10_000_000, secrets: 1_000_000, stars: 10_000_000 };
  const board = ({ score, stats }) => integer(score, 0, 20_000) && exact(stats);
  return {
    liveModes: {
      'school-v1': {
        max: SEATS, validate, shared: school,
        // Small successes shared with cadets in the same scene.
        validateEvent: (e, prev) => exact(e, 'n', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 1),
      },
      'skirmish-v1': { max: MATCH_SEATS, validate: validateMatch, shared: skirmish },
      'jeesh-v1': { max: JEESH_SEATS, validate: validateJeesh, shared: jeesh },
    },
    boards: { 'school-v1': board, 'skirmish-v1': board, 'jeesh-v1': board },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'done') &&
      Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) &&
      Array.isArray(d.done) && d.done.length === 4 && d.done.every(v => integer(v, 0, 2 ** 30 - 1)) } },
  };
}
