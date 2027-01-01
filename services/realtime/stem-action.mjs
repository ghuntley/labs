// Eureka Rush: a four-seat co-op squad. The hub runs the same arena rules as
// solo play and owns foes, number cores, waves, revives and score. Players
// move and judge incoming hits locally. Player-written code never leaves the
// browser; only its bounded effects arrive here as ordinary hit commands.
import * as W from '../../games/stem-action/js/world.js';
import { MODE, SEATS, validPacket, decodeCmd, decodePose, encodeWorld } from '../../games/stem-action/js/wire.js';

const STEP = 50, MAX_CATCHUP = 5;
const sims = new WeakMap();
const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));

function publish(out, sim) { Object.assign(out, encodeWorld(sim.w)); return out; }
// A fault in one arena must never disturb the shared hub: rebuild that arena.
function guard(fn, fallback) {
  return (out, ...args) => {
    const sim = sims.get(out);
    try { return fn(out, sim, ...args); } catch {
      const stage = sim.w.stage, ids = [...sim.w.players.values()].filter(p => !p.bot).map(p => p.id);
      sim.w = W.createWorld({ seed: sim.seed, stage, squad: true });
      for (const id of ids) W.addPlayer(sim.w, id);
      W.syncAlly(sim.w, ids.length === 1);
      publish(out, sim);
      return fallback(out);
    }
  };
}

export function stemRoom() {
  return {
    max: SEATS,
    validate: validPacket,
    shared: {
      initial(seed) { const out = {}; const sim = { seed, w: W.createWorld({ seed, stage: 0, squad: true }), last: 0 }; sims.set(out, sim); return publish(out, sim); },
      presence: guard((out, sim, seats) => {
        const w = sim.w, live = new Set(seats.filter(s => s.online && s.seatId < W.ALLY_ID).map(s => s.seatId));
        for (const p of [...w.players.values()]) if (!p.bot && !live.has(p.id)) { if (seats.some(s => s.seatId === p.id)) sim.saved = { ...(sim.saved || {}), [p.id]: p }; W.removePlayer(w, p.id); }
        for (const id of live) if (!w.players.has(id)) {
          const old = sim.saved?.[id];
          const p = W.addPlayer(w, id);
          if (old) { Object.assign(p, { score: old.score, solves: old.solves, tags: old.tags, revives: old.revives, kos: old.kos, perfect: old.perfect, dn: old.dn, up: old.dn }); }
        }
        if (sim.saved) for (const id of Object.keys(sim.saved)) if (live.has(+id) || !seats.some(s => s.seatId === +id)) delete sim.saved[id];
        W.syncAlly(w, live.size === 1);
        publish(out, sim);
      }, () => undefined),
      tick: guard((out, sim, now) => {
        if (!sim.last) sim.last = now;
        const n = Math.min(MAX_CATCHUP, Math.floor((now - sim.last) / STEP));
        if (n <= 0) return false;
        sim.last = n === MAX_CATCHUP ? now : sim.last + n * STEP;
        for (let i = 0; i < n; i++) W.stepWorld(sim.w, STEP / 1000);
        publish(out, sim);
        return true;
      }, () => true),
      reduce: guard((out, sim, s, prev, { seatId }) => {
        const w = sim.w, p = w.players.get(seatId);
        if (!p || p.bot) return out;
        const pose = decodePose(s.p);
        p.x = pose.x; p.z = pose.z; p.face = pose.face; p.tgt = pose.tgt;
        if (!p.down) p.hp = pose.hp;
        // Each knockdown is numbered, so a stale "still down" can't undo a revive.
        if (pose.downs > (p.dn || 0)) { p.dn = pose.downs; W.setDown(w, seatId, true); }
        const fresh = s.n - (prev ? prev.n : 0);
        for (const c of s.q.slice(s.q.length - fresh)) W.command(w, seatId, decodeCmd(c));
        return out; // the next tick publishes
      }, out => out),
    },
  };
}

const SAVE = { best: 9_999_999, squad: 9_999_999, solves: 100_000_000, runs: 10_000_000, bosses: 10_000_000 };
export const validSave = d => exact(d, [...Object.keys(SAVE), 'stars']) && Object.entries(SAVE).every(([k, m]) => int(d[k], 0, m)) &&
  typeof d.stars === 'string' && /^[0-7]{12}$/.test(d.stars);

export function stemAction() {
  const board = ({ score, stats }) => int(score, 0, 9_999_999) && exact(stats, []);
  return { liveModes: { [MODE]: stemRoom() }, boards: { 'stage-v1': board, 'squad-v1': board }, slots: { auto: { 1: validSave } } };
}
