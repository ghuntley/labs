// Swoopy Boi: live races on a shared seeded street.
// The hub owns the round clock and seed for the public flock and keeps each
// racer's best-known score. Flight itself is simulated and reported by clients.
import { randomInt } from 'node:crypto';

const SEATS = 8;
const COUNTDOWN_MS = 3000;
const RACE_MS = 90_000;          // three 28 s legs and two 3 s flights
const BREAK_MS = 5000;
const MAX_SCORE = 500_000;
const MAX_RUN = 9_999_990;
const ADOPT_MS = 60_000;         // how far into a solo start the hub will adopt

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (v, ...keys) => v !== null && typeof v === 'object' && !Array.isArray(v) &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));

// r round, x/y centimetres, f flags (1 right, 2 swooping, 4 grounded, 8 done),
// s score, h hit counter, k last target id, c plumage
const pose = s => int(s.x, -3000, 3000) && int(s.y, -500, 2000) && int(s.f, 0, 15) &&
  int(s.s, 0, MAX_SCORE) && s.s % 10 === 0 && int(s.h, 0, 5000) && int(s.k, 0, 5000) && int(s.c, 0, 7);
const KEYS = ['r', 'x', 'y', 'f', 's', 'h', 'k', 'c'];

// Generous ceiling on how fast points can plausibly pile up.
const ceiling = (w, now) => 20_000 + Math.floor(Math.max(0, now - w.startAt) / 5) * 10;

function open(w, now, seed = randomInt(2 ** 32), startAt = now + COUNTDOWN_MS) {
  w.round++;
  w.seed = seed;
  w.startAt = startAt;
  w.endAt = startAt + RACE_MS;
  w.scores = {};
  w.keen = {};
}

export function swoopyRules() {
  const flock = {
    max: SEATS,
    // Round 0 proposes the sender's own seed `o` and elapsed ms `e`.
    validate: (s, prev) => exact(s, ...KEYS, 'o', 'e') && pose(s) && int(s.r, 0, 1e9) &&
      int(s.o, 0, 2 ** 32 - 1) && int(s.e, -COUNTDOWN_MS, RACE_MS) &&
      (!prev || s.r !== prev.r || s.r === 0 || (s.s >= prev.s && s.h >= prev.h)),
    shared: {
      // scores: seat -> points for everyone entered in this round.
      // keen: seats still racing or waiting for the next round.
      initial: seed => ({ round: 0, seed, startAt: 0, endAt: 0, scores: {}, keen: {} }),
      presence(w, seats) {
        for (const m of [w.scores, w.keen]) for (const id of Object.keys(m)) if (!seats.some(s => String(s.seatId) === id)) delete m[id];
      },
      tick(w, now) {
        if (!w.round || now < w.endAt + BREAK_MS) return false;
        const keen = w.keen;
        open(w, now);
        w.keen = keen;
        return true;
      },
      reduce(w, s, prev, { seatId, now }) {
        if (s.r === 0) {
          // Adopt a newcomer's start when the street is empty or stale, so a
          // lone player never has their run reset under them.
          const empty = !Object.keys(w.keen).some(id => id !== String(seatId));
          // A seat that dropped out and came back keeps its own round.
          const resumed = w.round && s.o === w.seed && Math.abs(now - s.e - w.startAt) < 2500 && now < w.endAt;
          const stale = !resumed && (!w.round || (empty && now > w.startAt + 3000));
          if (resumed) w.scores[seatId] = Math.max(w.scores[seatId] ?? 0, Math.min(s.s, ceiling(w, now)));
          else if (stale) {
            if (s.e <= ADOPT_MS) { open(w, now, s.o, now - s.e); w.scores[seatId] = Math.min(s.s, ceiling(w, now)); }
            else open(w, now);
          } else if (!(seatId in w.scores) && now < w.endAt) w.scores[seatId] = 0;
          w.keen[seatId] = 1;
          return w;
        }
        if (s.r !== w.round) return w;
        if (s.f & 8) delete w.keen[seatId]; else w.keen[seatId] = 1;
        if (now > w.endAt + 2000) return w;
        const had = w.scores[seatId] ?? 0;
        if (now < w.startAt) { w.scores[seatId] = had; return w; }
        w.scores[seatId] = Math.max(had, Math.min(s.s, ceiling(w, now)));
        return w;
      },
    },
  };
  return {
    liveModes: { 'flock-v1': flock },
    modes: {
      'mates-v1': {
        min: 2, max: SEATS, durationMs: RACE_MS + 4000,
        validate: (s, prev) => exact(s, ...KEYS) && pose(s) && s.r === 1 && (!prev || (s.s >= prev.s && s.h >= prev.h)),
      },
    },
    boards: {
      'score-v1': ({ score, stats }) => int(score, 10, MAX_RUN) && score % 10 === 0 && exact(stats),
      'race-v1': ({ score, stats }) => int(score, 10, MAX_SCORE) && score % 10 === 0 && exact(stats),
    },
    slots: { auto: { 1: d => exact(d, 'best', 'race', 'swoops', 'chain', 'runs', 'wins') &&
      int(d.best, 0, MAX_RUN) && int(d.race, 0, MAX_SCORE) && int(d.swoops, 0, 10_000_000) &&
      int(d.chain, 0, 99) && int(d.runs, 0, 10_000_000) && int(d.wins, 0, d.runs) } },
  };
}
