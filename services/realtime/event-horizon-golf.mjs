import { randomInt } from 'node:crypto';
import { LIVE, validState, createRound, addPlayer, removePlayer, advance, apply } from '../../games/event-horizon-golf/js/round.js';

// Event Horizon Golf. The hub owns the shared clock, hole order, fed mass,
// the golden comet and the points table. Ball flight stays on each client;
// peers replay one another's shots from the launch parameters.

const pub = w => ({
  round: w.round, idx: w.idx, hole: w.hole, phase: w.phase, t0: w.t0, ends: w.ends,
  mass: w.mass, comet: w.comet, first: w.first, limit: w.limit, adopted: w.adopted,
  players: w.players.map(({ id, col, on, in: playing, s, done, sunk, pts, total, played, card }) =>
    ({ id, col, on, in: playing, s, done, sunk, pts, total, played, card })),
});

// `shared` is serialized straight into snapshots, so keep internals beside it.
const inner = new WeakMap();
function publish(view) {
  const w = inner.get(view);
  Object.assign(view, pub(w));
  return view;
}

export function openCourse() {
  return {
    max: LIVE.seats,
    validate: validState,
    // Emotes only: a fixed palette, rate limited by a forward counter.
    validateEvent: (e, prev) => e !== null && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 2 &&
      Number.isSafeInteger(e.n) && e.n > (prev?.n ?? 0) && e.n <= 100000 && Number.isSafeInteger(e.k) && e.k >= 0 && e.k < 6,
    shared: {
      initial(seed) {
        const view = {};
        inner.set(view, createRound(seed, Date.now()));
        inner.get(view).fresh = true;
        return publish(view);
      },
      presence(view, seats, now) {
        const w = inner.get(view);
        if (w.fresh) { // align with the hub clock on first contact
          w.fresh = false;
          const again = createRound(w.seed, now);
          Object.assign(w, again);
        }
        for (const p of [...w.players]) if (!seats.some(s => s.seatId === p.id)) removePlayer(w, p.id);
        for (const s of seats) addPlayer(w, s.seatId, now).on = s.online;
        advance(w, now);
        publish(view);
      },
      tick(view, now) {
        if (!advance(inner.get(view), now)) return false;
        publish(view);
        return true;
      },
      reduce(view, s, prev, { seatId, now }) {
        apply(inner.get(view), seatId, s, now);
        return publish(view);
      },
    },
  };
}

// Private five-hole match refereed by the same reducer. Refereed rooms have
// no timer of their own, so any command (including idle pings) moves the clock.
export function privateMatch() {
  return {
    min: 2, max: LIVE.seats, durationMs: 15 * 60_000,
    validate: s => validState(s),
    match: {
      initial(players) {
        return { seed: randomInt(2 ** 32), w: null, seat: new Map(players.map((id, i) => [id, i + 1])), states: {}, gone: new Set(), dead: false };
      },
      act(m, id, s, now) {
        const seat = m.seat.get(id);
        if (!seat) return;
        if (m.dead) return;
        if (!m.w) {
          m.w = createRound(m.seed, now, { limit: LIVE.matchHoles });
          for (const [pid, k] of m.seat) if (!m.gone.has(pid)) addPlayer(m.w, k, now);
        }
        const last = m.states[seat];
        if (last && s.n < last.n) { advance(m.w, now); return; }
        m.states[seat] = s;
        apply(m.w, seat, s, now);
      },
      view(m, id) {
        return { me: m.seat.get(id), seats: Object.fromEntries([...m.seat].map(([pid, k]) => [pid, k])), world: m.w ? pub(m.w) : null, states: m.states, dead: m.dead };
      },
      forfeit(m, id) {
        const seat = m.seat.get(id);
        if (m.w?.phase === 'over') return;
        m.gone.add(id);
        if (m.w) removePlayer(m.w, seat);
        delete m.states[seat];
        if (m.seat.size - m.gone.size < 2) m.dead = true;
      },
      finished: m => m.dead || m.w?.phase === 'over',
    },
  };
}
