// Autopilot for the menu backdrop, tests and capture.
import { T } from './tuning.js';
import { CIV, EDGE } from './road.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class Autopilot {
  constructor({ skill = 1, aggro = 0.7, weave = 0, feints = false } = {}) { this.feints = feints; this.skill = skill; this.aggro = aggro; this.weave = weave; this.tx = 0; this.hold = 0; this.t = 0; this.cool = 0; }

  input(g, dt) {
    const p = g.p; this.t += dt; this.cool -= dt; this.hold -= dt;
    const out = { steer: 0, surge: false, brake: false, vanish: false };
    if (!p.alive) return out;
    const look = 1.5;
    const obs = [];
    for (const c of g.cars) if (!c.hit && !c.skip && p.riftT <= 0) { const D = CIV[c.kind]; obs.push({ s: c.s, x: c.x, hw: D.hw, hl: D.hl, v: T.trafficMps }); }
    for (const b of g.blocks) if (!b.hit && b.kind !== 'fence') obs.push({ s: b.s, x: b.x, hw: b.hw, hl: b.hl, v: 0, sealed: b.sealed, block: true });
    for (const c of g.cops) if (!c.dead) {
      if (c.state === 'windup' || c.state === 'strike') {
        if (c.move === 'side') obs.push({ s: p.s + 5, x: (c.x + c.lockX) / 2 - c.side * 0.5, hw: Math.abs(c.x - c.lockX) / 2 + 2.2, hl: 8, v: p.v - 20, soft: true });
        else if (c.move !== 'drop') obs.push({ s: p.s + 10, x: c.lockX, hw: 1.6, hl: 10, v: p.v - 30 });
      } else if (c.s > p.s - 3) obs.push({ s: c.s, x: c.x, hw: c.hw, hl: c.hl, v: Math.min(c.v, p.v - 8), cop: c });
    }
    for (const z of g.snares) if (!z.done) obs.push({ s: p.s + 8, x: z.x, hw: z.kind === 'mine' ? 2 : T.snareRadiusM, hl: 6, v: p.v - 20 });

    let goal = null, goalW = 0;
    const rift = g.rifts.find(r => !r.used && r.s > p.s && r.s - p.s < 260);
    if (rift && this.aggro > 0.3) { goal = rift.x; goalW = 6; }
    const rel = g.relics.find(r => !r.got && r.s > p.s && r.s - p.s < 200);
    if (rel) { goal = rel.x; goalW = 5; }
    const E = g.enforcer;
    let hunt = false;
    if (E && !E.dead && E.off < 40 && E.s - p.s < 80 && E.s > p.s - 5) {
      if (g.powered || p.spirit > 22 || p.charges >= 1) { goal = E.x; goalW = 8; hunt = true; }
      else obs.push({ s: E.s, x: E.x, hw: E.hw, hl: E.hl, v: p.v - 10 });
    }
    if (goal === null) {
      const w = g.wisps.find(w => !w.got && w.s > p.s + 10 && w.s < p.s + 90);
      if (w) { goal = w.x; goalW = 1.5; }
      const m = g.blockMeta?.find(m => !m.done && m.gapX !== null && m.s - p.s < 260 && m.s > p.s);
      if (m) { goal = m.gapX; goalW = 6; }
    }
    if (g.powered && goal === null) {
      const c = g.cops.find(c => !c.dead && c.s > p.s - 2 && c.s - p.s < 60);
      if (c) { goal = c.x; goalW = 5; }
    }
    if (goal === null) { goal = Math.sin(this.t * 0.5) * 4 * (0.5 + this.weave); goalW = 0.4; }

    const safe = g.powered || p.vanishT > 0.3;
    let best = this.tx, bc = 1e9, hereCost = 0;
    const cost = x => {
      let c = Math.abs(x - p.x) * 0.12 + Math.abs(x - this.tx) * 0.15 + Math.abs(x - goal) * goalW * 0.25;
      for (const o of obs) {
        const rv = p.v - o.v, gap = o.s - p.s;
        if (gap < -o.hl - 2.5) continue;
        const t = rv > 0.5 ? Math.max(0, gap - o.hl) / rv : (gap < o.hl + 3 ? 0 : 9);
        if (t > look + (o.block ? 1.2 : 0)) continue;
        if (safe && !o.sealed) continue;
        const clear = Math.abs(o.x - x) - o.hw - 1.0;
        const w = 1 / (0.25 + t);
        if (clear < 0.5) c += 30 * w + (o.block ? 20 : 0);
        else if (clear < 1.2) c -= 0.6 * this.aggro;
        // crossing an obstacle alongside
        if (t < 0.25 && (o.x - p.x) * (o.x - x) < 0) c += 40;
      }
      return c;
    };
    for (let x = -EDGE + 1.4; x <= EDGE - 1.4; x += 0.8) { const c = cost(x); if (c < bc) { bc = c; best = x; } }
    hereCost = cost(p.x);
    this.tx = best;
    out.steer = clamp((best - p.x) * 0.55 - p.vx * 0.04, -1, 1);

    // abilities
    const th = g.threatAhead(0.6);
    if (g.fence && !g.fence.done && g.fence.s - p.s < p.v * 0.45 && g.fence.s > p.s) out.vanish = true;
    else if (this.cool <= 0 && p.charges >= 1 && p.vanishT <= 0 && p.riftT <= 0) {
      if (th && th.t < 0.22 * this.skill + 0.02 && !(g.powered && !th.what.sealed && th.what.kind !== 'flare' && th.what.kind !== 'mine')) { out.vanish = true; this.cool = 0.8; }
      else if (hunt && E && E.s - p.s < 30 && E.s > p.s - 4 && !g.powered && p.spirit < 22) { out.vanish = true; this.cool = 1; }
      else if (g.mode === 'pack' && p.charges >= 2 && this.aggro > 0.5 && g.coverTarget() && Math.sin(this.t) > 0.95) { out.vanish = true; this.cool = 3; }
    }
    if (p.surge) out.surge = this.hold > 0 || p.spirit > 55 || (hunt && p.spirit > 2);
    else if (p.spirit > 100 - 55 * this.aggro || (hunt && p.spirit > 22) || (hereCost > 60 && p.spirit > 20 && p.charges < 1)) {
      if (!(g.fence && g.fence.s - p.s < 500)) { out.surge = true; this.hold = 1.6; }
    }
    // an occasional feint
    if (this.feints && !hunt) {
      if (this.feinting) { if (p.feintArmed && p.brakeT > T.feintArmSec + 0.25 || p.brakeT > 1.6 || g.powered) { this.feinting = false; this.feintT = 14; } else { out.brake = true; out.surge = false; out.steer *= 0.3; } }
      else if ((this.feintT = (this.feintT ?? 8) - dt) <= 0 && p.feintCool <= 0 && !g.powered && g.chasers().length && hereCost < 20) this.feinting = true;
    }
    return out;
  }
}
