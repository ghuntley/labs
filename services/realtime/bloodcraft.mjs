// World of Bloodcraft: the live Vale of Carmora. The hub runs the same realm
// simulation as offline play and owns mobs, threat, the boss, parties and
// companions. Clients report a pose and a short, sequenced command queue.
import * as R from '../../games/bloodcraft/src/realm.js';

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));

const POSE = ['p', 'n', 'q'];
// p: [x dm, z dm, yaw 0..255, cls|lvl, hp 0..1000, target, flags, look, name, act]
const ID_MAX = 10_000_000;
const MOBS = R.SPAWNS.length;

function validCmd(c) {
  if (!Array.isArray(c) || c.length !== 4 || !c.every((v) => int(v, 0, 2 ** 31))) return false;
  const [op, a, b, k] = c;
  switch (op) {
    case R.OP.HIT: return a >> 4 < MOBS && int(b, 0, 60000) && int(k, 0, 5);
    case R.OP.HEAL: case R.OP.WARD: return int(a, 1, ID_MAX) && int(b, 1, 600) && k === 0;
    case R.OP.JOIN: case R.OP.INVITE: return int(a, 1, ID_MAX) && b === 0 && k === 0;
    case R.OP.LEAVE: case R.OP.MUSTER: case R.OP.PACT: case R.OP.DISMISS: return a === 0 && b === 0 && k === 0;
    default: return false;
  }
}

export function validPose(s, prev) {
  if (!exact(s, POSE) || !Array.isArray(s.p) || s.p.length !== 10 || !Array.isArray(s.q) || s.q.length > 6) return false;
  const [x, z, yaw, cl, hp, tgt, flags, look, name, act] = s.p;
  const ack = prev?.n ?? 0;
  return int(x, R.BOUNDS.minX * 10, R.BOUNDS.maxX * 10) && int(z, R.BOUNDS.minZ * 10, R.BOUNDS.maxZ * 10) &&
    int(yaw, 0, 255) && int(cl, 0, 63) && int(cl >> 2, 1, 10) && int(hp, 0, 1000) && int(tgt, -1, MOBS - 1) &&
    int(flags, 0, 15) && int(look, 0, 31) && int(name, 0, 63) && int(act, 0, 511) &&
    int(s.n, Math.max(ack, s.q.length), Math.min(99_999_999, ack + s.q.length)) && s.q.every(validCmd);
}

const sims = new WeakMap();
function publish(w) {
  const sim = sims.get(w);
  const next = R.encode(sim.r);
  for (const k of Object.keys(next)) w[k] = next[k];
  return w;
}

export function bloodcraftRealm() {
  return {
    max: 8,
    validate: validPose,
    // Canned emotes only; there is no free text.
    validateEvent: (e, prev) => exact(e, ['n', 'e']) && int(e.n, (prev?.n ?? 0) + 1, 99_999_999) && int(e.e, 0, 5),
    shared: {
      initial(seed) {
        const w = {};
        sims.set(w, { r: R.createRealm(seed, { localDodge: true }), last: 0, seats: new Map(), social: new Map() });
        return publish(w);
      },
      presence(w, seats) {
        const sim = sims.get(w);
        for (const id of [...sim.seats.keys()]) if (!seats.some((s) => s.seatId === id)) {
          R.removeHero(sim.r, id); sim.seats.delete(id); sim.social.delete(id);
        }
        for (const s of seats) {
          sim.seats.set(s.seatId, s.online);
          const h = sim.r.heroes.get(s.seatId);
          if (h) h.online = s.online;
        }
        publish(w);
      },
      tick(w, now) {
        const sim = sims.get(w);
        if (!sim.last) sim.last = now;
        const steps = Math.min(5, Math.floor((now - sim.last) / 100));
        if (steps <= 0) return false;
        sim.last = steps === 5 ? now : sim.last + steps * 100;
        for (let i = 0; i < steps; i++) R.step(sim.r, R.TICK);
        publish(w);
        return true;
      },
      reduce(w, s, prev, { seatId }) {
        const sim = sims.get(w), r = sim.r;
        if (seatId >= R.BOT_BASE) return w;
        const [x, z, yaw, cl, hp, target, flags, look] = s.p;
        if (!r.heroes.has(seatId)) R.addHero(r, seatId);
        R.setPose(r, seatId, { x: x / 10, z: z / 10, yaw: (yaw / 256) * Math.PI * 2, cls: cl & 3, lvl: cl >> 2, hp, target, flags, look });
        const fresh = s.n - (prev?.n ?? 0);
        for (const [op, a, b, k] of s.q.slice(s.q.length - fresh)) {
          if (op !== R.OP.HIT) {
            // Social and support commands get their own small allowance.
            const bucket = sim.social.get(seatId) || { v: 12, t: r.t };
            bucket.v = Math.min(12, bucket.v + (r.t - bucket.t) * 3); bucket.t = r.t;
            sim.social.set(seatId, bucket);
            if (bucket.v < 1) continue;
            bucket.v--;
          }
          R.command(r, seatId, op, a, b, k);
        }
        return publish(w);
      },
    },
  };
}

// Mirrors games/bloodcraft/src/hero.js; tests keep the two identical.
const HERO_KEYS = ['c', 'n', 'l', 'x', 'i', 'k', 'b', 't', 'w', 's', 'g', 'p', 'q'];
function validItem(n) {
  if (!int(n, 0, (1 << 20) - 1)) return false;
  if (!n) return true;
  const slot = n & 7, rarity = (n >> 3) & 7, ilvl = (n >> 6) & 15, inf = (n >> 10) & 3, rank = (n >> 12) & 3;
  return slot < 5 && rarity < 5 && ilvl >= 1 && ilvl <= 12 && (inf === 0) === (rank === 0);
}
const validHero = (d) => exact(d, HERO_KEYS) && int(d.c, 0, 3) && int(d.n, 0, 63) && int(d.l, 1, 10) && int(d.x, 0, 9999) &&
  int(d.i, 0, 99999) && int(d.k, 0, 999999) && int(d.b, 0, 99999) && int(d.t, 0, 99999) && int(d.w, 0, 7) && int(d.s, 0, 255) &&
  Array.isArray(d.g) && d.g.length === 5 && d.g.every((g, i) => validItem(g) && (!g || (g & 7) === i)) &&
  Array.isArray(d.p) && d.p.length <= 12 && d.p.every((g) => g !== 0 && validItem(g)) &&
  Array.isArray(d.q) && d.q.length <= 32 && d.q.every((v) => int(v, 0, 99));
export const validRoster = (d) => exact(d, ['last', 'h']) && int(d.last, 0, 3) && Array.isArray(d.h) && d.h.length <= 4 &&
  d.h.every(validHero) && new Set(d.h.map((h) => h.c)).size === d.h.length;
