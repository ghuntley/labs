// Orbital Joyride co-op yard. The hub runs the same deterministic factory
// simulation as the browser and is the only authority on layout, stock and
// progress. Clients send bounded, sequenced build orders, never world state.
import { Sim, encodeLayout } from '../../games/rocket-factory/js/sim.js';
import { decodeOp, snapshot } from '../../games/rocket-factory/js/save.js';
import { rules as T } from '../../games/rocket-factory/js/tuning.js';
import { SITES, SIZE } from '../../games/rocket-factory/js/data.js';

export const MAX_SEATS = 4;
export const MAX_OPS = 8;
const PUBLISH_MS = 500;
const OPS_PER_SEC = 20, OPS_BURST = 60;
const DEL_PER_SEC = 6, DEL_BURST = 80; // slows down anyone flattening a stranger's factory

const sims = new WeakMap();
const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (o, ...keys) => o !== null && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));

function fresh(seed) {
  const sim = new Sim(seed % SITES);
  sim.rebuild();
  return sim;
}
function publish(w, st) {
  const { sim } = st;
  if (st.rev !== sim.rev) { st.rev = sim.rev; w.map = encodeLayout(sim); }
  Object.assign(w, snapshot(sim));
  w.crew = [...st.crew.values()].map((c) => [c.seat, c.color, c.built]);
}

export function validState(s, prev) {
  const ack = prev?.n ?? 0;
  return exact(s, 'x', 'z', 'k', 'e', 'n', 'q') &&
    int(s.x, 0, SIZE * 8) && int(s.z, 0, SIZE * 8) && int(s.k, 0, 31) && int(s.e, 0, 1e6) &&
    Array.isArray(s.q) && s.q.length <= MAX_OPS &&
    int(s.n, Math.max(ack, s.q.length), Math.min(99_999_999, ack + s.q.length)) &&
    s.q.every((op) => op === 'reset' || decodeOp(op) !== null);
}

export function rocketRoom() {
  return {
    max: MAX_SEATS,
    validate: validState,
    // Map pings and cheers: transient only.
    validateEvent: (e, prev) => exact(e, 'n', 'k', 'x', 'z') && int(e.n, (prev?.n ?? 0) + 1, 99_999_999) &&
      int(e.k, 0, 5) && int(e.x, 0, SIZE * 8) && int(e.z, 0, SIZE * 8),
    shared: {
      initial(seed) {
        const w = { e: 0, site: seed % SITES };
        const st = { sim: fresh(seed), crew: new Map(), rev: -1, clock: null, sent: 0, seed };
        sims.set(w, st);
        publish(w, st);
        return w;
      },
      presence(w, seats, now) {
        const st = sims.get(w);
        for (const id of st.crew.keys()) if (!seats.some((s) => s.seatId === id)) st.crew.delete(id);
        for (const { seatId, online } of seats) {
          let c = st.crew.get(seatId);
          if (!c) {
            const used = new Set([...st.crew.values()].map((o) => o.color));
            const color = [0, 1, 2, 3].find((i) => !used.has(i)) ?? 0;
            st.crew.set(seatId, (c = { seat: seatId, color, built: 0, ops: OPS_BURST, del: DEL_BURST, at: now }));
          }
          c.online = online;
        }
        st.clock ??= now;
        publish(w, st);
      },
      tick(w, now) {
        const st = sims.get(w);
        st.clock ??= now;
        const n = Math.floor((now - st.clock) / T.tickMs);
        if (n <= 0) return false;
        st.clock += n * T.tickMs;
        if (![...st.crew.values()].some((c) => c.online)) return false;
        const { sim } = st, before = `${sim.phase}${sim.ready}${sim.launchAt}`;
        sim.run(Math.min(n, 20));
        if (now - st.sent < PUBLISH_MS && before === `${sim.phase}${sim.ready}${sim.launchAt}`) return false;
        st.sent = now;
        publish(w, st);
        return true;
      },
      reduce(w, s, prev, { seatId, now }) {
        const st = sims.get(w), c = st.crew.get(seatId);
        const count = s.n - (prev?.n ?? 0);
        if (!c || count <= 0) return w;
        const dt = Math.max(0, now - c.at) / 1000;
        c.at = now;
        c.ops = Math.min(OPS_BURST, c.ops + dt * OPS_PER_SEC);
        c.del = Math.min(DEL_BURST, c.del + dt * DEL_PER_SEC);
        // Orders aimed at an earlier yard are acknowledged and dropped.
        if (s.e === w.e) for (const code of s.q.slice(s.q.length - count)) {
          if (c.ops < 1) break;
          c.ops--;
          if (code === 'reset') {
            const alone = [...st.crew.values()].filter((o) => o.online).length <= 1;
            if (alone || (st.sim.launches > 0 && st.sim.launchAt < 0)) {
              w.e++;
              st.seed++;
              st.sim = fresh(st.seed);
              w.site = st.sim.seed;
              st.rev = -1;
              for (const o of st.crew.values()) o.built = 0;
              break;
            }
            continue;
          }
          const op = decodeOp(code);
          if (op.t === 'del') {
            const cost = op.cells.reduce((a, cell) => a + (st.sim.occ[cell] ? 8 : 1), 0);
            const shared = [...st.crew.values()].filter((o) => o.online).length > 1;
            if (shared && c.del < cost) continue;
            if (shared) c.del -= cost;
          }
          if (!st.sim.apply(op) && (op.t === 'put' || op.t === 'belt')) c.built = Math.min(99999, c.built + 1);
        }
        publish(w, st);
        return w;
      },
    },
  };
}
