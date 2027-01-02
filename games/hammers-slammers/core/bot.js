// A scripted commander. Drives attract mode, tests and trailer capture.
import { clamp, dist2, yawTo, wrap, rng } from './util.js';

export class Bot {
  constructor(sim, o = {}) { this.sim = sim; this.o = { skill: 1, range: 120, ...o }; this.t = 0; this.flip = false; this.side = 1; this.sideT = 0; this.lastP = null; this.stuckT = 0; this.revT = 0; this.rnd = rng(o.seed ?? 17); }

  update(dt) {
    const S = this.sim, P = S.player, I = S.input, st = S.st;
    this.t += dt; this.flip = !this.flip; this.sideT -= dt;
    I.fire = I.alt = I.jink = I.sweep = I.arty = false; I.target = null; I.rel = false; I.holdRepeat = true;
    if (!P.alive || !st || S.state !== 'play') { I.throttle = I.steer = 0; return; }
    const ob = S.objective();

    // pick a target
    let tgt = null, bs = 1e9;
    for (const u of S.units) {
      if (!u.alive || u.team !== 1 || u.hidden || u.ai.mode === 'rout') continue;
      const d = dist2(u, P); if (d > 480) continue;
      let sc = d + (u.optional ? 150 : 0) - (u.quarry ? 200 : 0) - (u.guns.some(g => g.tele > 0) ? 60 : 0);
      if (u === this.tgt) sc -= 50;
      if (sc < bs) { bs = sc; tgt = u; }
    }
    let shot = null;
    for (const s of S.shots) if (s.alive && s.team === 1 && s.kind === 'lob' && s.t > 1 && dist2(s, P) < 380) { shot = s; break; }
    if (this.losT === undefined || (this.losT -= dt) <= 0 || tgt !== this.tgt) { this.losT = 0.25; this.los = tgt ? S.world.los(P.x, P.y + P.h * 0.85, P.z, tgt.x, S.center(tgt), tgt.z) : false; }
    this.tgt = tgt;

    // where to drive
    let gx = ob.x, gz = ob.z, stop = 12, kite = false;
    const k = st.k, td = tgt ? dist2(tgt, P) : 1e9;
    const range = (P.def.mass > 100 ? this.o.range : this.o.range * 0.75);
    if (k === 'fight' || k === 'chase' || k === 'sweep' || (k === 'take' && S.foesLeft().length)) {
      const goal = (k === 'chase' && S.foesLeft()[0]) || tgt;
      if (k === 'sweep' && (!goal || td > 250)) { const h = S.nearest(S.foesLeft()); if (h) { gx = h.x; gz = h.z; stop = 10; } }
      else if (goal) { gx = goal.x; gz = goal.z; stop = k === 'chase' ? 50 : range; kite = this.los && td < range * 1.3 && k !== 'chase'; if (!this.los && goal === tgt) stop = 30; }
      else if (k === 'sweep') { const h = S.nearest(S.foesLeft()); if (h) { gx = h.x; gz = h.z; stop = 20; } }
    } else if (k === 'hold' || k === 'defend') { stop = 50; if (dist2(P, st.A) < 90 && tgt) { gx = st.A.x; gz = st.A.z; kite = td < 260; } }
    else if (k === 'escort') { stop = 45; if (tgt && td < 220 && this.los) kite = true; else if (tgt && td < 300) { gx = tgt.x; gz = tgt.z; stop = this.los ? 100 : 15; } }
    else if (k === 'sky') { if (tgt && tgt.def.drive !== 'air') { gx = tgt.x; gz = tgt.z; stop = range; kite = this.los && td < range * 1.3; } else { gx = P.x; gz = P.z; } }
    if (st.done) { gx = P.x; gz = P.z; }

    // follow the road when far from the goal
    let wx = gx, wz = gz; const gd = Math.hypot(gx - P.x, gz - P.z);
    if (!kite && gd > 140) {
      const ps = S.world.nearestS(P.x, P.z), gs = S.world.nearestS(gx, gz);
      if (Math.abs(gs - ps) > 120) { const q = S.world.at(ps + Math.sign(gs - ps) * 60); wx = q.x; wz = q.z; }
    }
    if (this.sideT <= 0) { this.sideT = 3 + this.rnd() * 3; this.side = -this.side; }
    let thr = 0, steer = 0;
    if (this.revT > 0) { this.revT -= dt; thr = -1; steer = this.side; }
    else if (kite && tgt) {
      const want = yawTo(tgt.x - P.x, tgt.z - P.z) + this.side * 0.9;
      if (k !== 'sky' && (k === 'hold' || k === 'defend') && dist2(P, st.A) > 80) { steer = clamp(wrap(yawTo(st.A.x - P.x, st.A.z - P.z) - P.yaw) * 2, -1, 1); thr = 0.7; }
      else { const want2 = td < range * 0.6 ? yawTo(tgt.x - P.x, tgt.z - P.z) : want; steer = clamp(wrap(want2 - P.yaw) * 2, -1, 1); thr = td < range * 0.6 ? -0.8 : 0.45; }
    } else if (gd > stop) {
      let want = yawTo(wx - P.x, wz - P.z);
      const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
      for (const o of S.world.near(P.x + fx * 20, P.z + fz * 20)) {
        if (!o.alive || (o.crush && P.def.mass > 100)) continue;
        const ox = o.x - P.x, oz = o.z - P.z, od = Math.hypot(ox, oz); if (od > o.rad + 28) continue;
        const rel = wrap(yawTo(ox, oz) - want), span = Math.atan2(Math.min(o.hw, o.hd) + P.r + 3, od);
        if (Math.abs(rel) < span && od < gd + o.rad) { want = yawTo(ox, oz) + (rel > 0 ? -1 : 1) * span; break; }
      }
      const diff = wrap(want - P.yaw); steer = clamp(diff * 2.5, -1, 1); thr = clamp(1.3 - Math.abs(diff) * 0.7, 0.2, 1);
      this.stuckT += dt;
      if (this.stuckT > 2) { if (this.lastP && Math.hypot(this.lastP.x - P.x, this.lastP.z - P.z) < 5) { this.revT = 1.3; this.side = -this.side; this.unstuck = (this.unstuck || 0) + 1; if (this.unstuck > 4 && this.o.warp !== false) { const q = S.world.at(S.world.nearestS(P.x, P.z) + 30); P.x = q.x; P.z = q.z; this.unstuck = 0; } } else this.unstuck = 0; this.lastP = { x: P.x, z: P.z }; this.stuckT = 0; }
    }
    I.throttle = thr; I.steer = steer;

    // gunnery
    const aimAt = shot && (!tgt || k === 'sky' || td > 200) ? shot : tgt;
    if (aimAt) {
      I.aim = { x: aimAt.x, y: aimAt.isShot ? aimAt.y : S.center(aimAt), z: aimAt.z }; I.target = aimAt;
      const vis = aimAt.isShot || this.los, d = dist2(aimAt, P);
      const car = P.main.w.kind === 'auto';
      if (vis && d < (car ? 380 : 600)) {
        const soft = aimAt.isShot || aimAt.def.soft || aimAt.def.drive === 'air';
        if (car) { I.fire = P.main.heat < 0.92 || this.o.reckless; if (P.main.lock > 0) I.fire = false; if (!soft && d < 380 && P.alt.cd <= 0) I.alt = this.flip; }
        else { if (!(soft && d < 300)) I.fire = this.flip; if (d < 340 && (soft || P.main.cd > 0.3) && P.alt.heat < 0.85) I.alt = true; }
      }
      if (!aimAt.isShot && P.artyCd <= 0 && d > 70 && d < 450 && aimAt.def.drive !== 'air' && !S.noArty && (aimAt.maxHp > 150 || S.foesLeft().length > 2)) I.arty = this.flip;
    } else { I.aim = { x: P.x - Math.sin(P.yaw) * 150, y: P.y + 3, z: P.z - Math.cos(P.yaw) * 150 }; }
    if (P.sweepCd <= 0 && ((k === 'sweep' && S.foesLeft().some(u => u.hidden && dist2(u, P) < 260)) || (tgt && td < 300 && this.rnd() < 0.01) || S.mines.some(m => m.alive && Math.hypot(m.x - P.x, m.z - P.z) < 200))) I.sweep = true;
    if (P.jinkCd <= 0) for (const u of S.units) if (u.alive && u.team === 1) for (const g of u.guns) if (g.tele > 0 && g.tele < 0.3 && g.tgt === P && g.w.kind !== 'missile') { if (g.botRoll === undefined || g.botAt !== g.tele0 + Math.floor(S.time / 3)) { g.botAt = g.tele0 + Math.floor(S.time / 3); g.botRoll = this.rnd() < 0.6 * this.o.skill; } if (g.botRoll) I.jink = true; }
  }
}
