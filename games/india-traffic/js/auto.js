// A stand-in player. Drives the attract screen, ?demo=1, tests and trailer capture.
import { makePilot, pilot } from './pilot.js';
import { dist } from './util.js';
import { route, canSee, city, sameYard, inYard } from './city.js';

export class Autopilot {
  constructor(g, o = {}) { this.g = g; this.P = makePilot({ aggr: 0.7, lane: o.lane ?? 0 }); this.o = o; this.t = 0; this.cool = 0; this.roam = null; this.walk = null; this.inp = { x: 0, y: 0, gas: 0, steer: 0, camYaw: 0, hand: false, boost: false, jump: false, run: false }; }

  goal() {
    const g = this.g, p = g.player, M = g.missions;
    if (this.o.goal) return this.o.goal;
    const ms = M.markers();
    const s = M.step_;
    if (M.cur) {
      if (s.t === 'foot') return { exit: true };
      if ((s.t === 'car' && !ms.length) || (M.cur.st.wrong && !ms.length)) return { anyCar: true };
      if (s.t === 'escape') return this.roamGoal(true);
      if (s.t === 'style') return this.roamGoal(false);
      if (s.t === 'fight') { const f = ms.slice().sort((a, b) => dist(a, p) - dist(b, p))[0]; return f ? { ...f, fight: true } : { wait: true }; }
      const m = (s.t === 'jumps' ? ms[0] : ms.find((k) => k.gps)) || ms[0];
      if (!m) return { wait: true };
      if (s.t === 'lead') return { ...m, foot: true, lead: M.cur.cow };
      if (s.t === 'talk') return { ...m, foot: true, use: true };
      if (m.kind === 'car' && !m.chase) return { ...m, board: true };
      if (m.ax !== undefined) { // line up with the ramp
        const r = M.cur.st.left[0], along = (p.x - r.x) * r.fx + (p.z - r.z) * r.fz, lat = Math.abs((p.x - r.x) * r.fz - (p.z - r.z) * r.fx);
        const facing = Math.cos(p.a - r.a);
        const back = inYard(r.x, r.z) ? 28 : 38;
        if (this.lined !== r && along < -14 && along > -70 && lat < 4 + (-along) * 0.3 && facing > 0.4) this.lined = r;
        if (this.lined === r && (along > 6 || (lat > 5 && along > -14))) this.lined = null;
        if (this.lined === r) { const f = Math.min(along + 14, 20); return { x: r.x + r.fx * f, z: r.z + r.fz * f, rush: true }; }
        return { x: r.x - r.fx * back, z: r.z - r.fz * back, near: dist(p, r) < 60 && sameYard(p, r) && inYard(r.x, r.z) };
      }
      return { ...m, stop: s.stop || s.t === 'pickup' ? 3 : 0 };
    }
    if (this.o.manual) {
      // drive up to the job and wait for a real key press
      const ctx = M.context();
      if (ctx && (ctx.job !== undefined || ctx.short === 'Retry')) return { wait: true };
      if (g.save.done) return { wait: true };
    }
    if (this.o.jobs !== false) {
      const ctx = M.context();
      if (ctx && (ctx.job !== undefined || ctx.short === 'Retry')) return { use: true, x: p.x, z: p.z, here: true };
    }
    const ev = g.street.markers();
    if (this.o.events !== false && g.street.live) {
      const m = ev.find((k) => k.gps || k.main) || ev[0];
      if (m && (this.o.events === 'always' || dist(m, p) < 260 || g.street.joined)) return p.car ? m : { anyCar: true };
    }
    if (this.o.jobs !== false && ms.length) { const m = ms.slice().sort((a, b) => dist(a, p) - dist(b, p))[0]; return p.car || dist(m, p) < 40 ? { ...m, stop: 2 } : { anyCar: true }; }
    return p.car ? this.roamGoal(false) : { anyCar: true };
  }
  roamGoal(fast) {
    const p = this.g.player;
    if (!this.roam || dist(this.roam, p) < 25) {
      const far = city.nodes.filter((n) => !n.chowk && dist(n, p) > 150 && dist(n, p) < 400);
      const n = this.g.R.pick(far.length ? far : city.nodes); this.roam = { x: n.x, z: n.z };
    }
    return { ...this.roam, rush: fast };
  }

  step(dt) {
    const g = this.g, p = g.player, I = this.inp;
    I.x = I.y = I.gas = I.steer = 0; I.hand = I.boost = I.jump = I.run = false;
    this.t += dt; this.cool -= dt;
    if (p.down) return I;
    const press = (a, cd = 0.4) => { if (this.cool <= 0) { this.cool = cd; g.press(a); } };
    const goal = this.goal();
    if (goal.wait || (goal.anyCar && p.car)) { if (p.car && Math.abs(p.car.v) > 1) I.gas = -Math.sign(p.car.v); return I; }
    if (goal.here) { if (p.car && Math.abs(p.car.v) > 2) I.gas = -Math.sign(p.car.v); press('use', 1); return I; }
    if (p.car) {
      const c = p.car;
      if (goal.exit || goal.foot || goal.board || (goal.fight && dist(goal, p) < 30)) {
        if (Math.abs(c.v) > 3) I.gas = -Math.sign(c.v); else press('enter');
        return I;
      }
      let tx = goal.x, tz = goal.z;
      const opts = { stop: goal.stop || 0, boost: !!goal.rush || this.o.boost, direct: goal.rush && this.lined ? 80 : goal.near ? 70 : undefined };
      if (goal.chase) {
        const t = g.missions.cur?.target || g.street.target;
        if (t) { tx = t.x + t.vx * 0.3; tz = t.z + t.vz * 0.3; Object.assign(opts, { ram: true, ignore: t, boost: dist(t, c) > 15, direct: 18 }); }
      }
      if (this.o.cruise) opts.speed = this.o.cruise;
      const r = pilot(g, c, this.P, tx, tz, dt, opts);
      Object.assign(I, { gas: r.gas, steer: r.steer, hand: r.hand, boost: r.boost && g.boost > 0.3 });
      I.camYaw = c.a;
      if (this.P.pick !== 0 && !this.o.mute && g.R() < 0.02) g.press('horn');
      if (Math.abs(c.v) < 1) this.idle = (this.idle || 0) + dt; else this.idle = 0;
      if (this.idle > 1.5 && !this.o.mute) { g.press('horn'); }
      return I;
    }
    // on foot
    let tx = goal.x, tz = goal.z;
    if (goal.anyCar) {
      let best = null, bd = 80;
      for (const c of g.traffic.cars) { if (c.wrecked || c.locked || c.spec.noSteal || c.ghost || c.cop || Math.abs(c.v) > 6) continue; const d = dist(c, p) - (c.mine ? 20 : 0); if (d < bd) { bd = d; best = c; } }
      if (!best) { if (this.o.cheatCar !== false && (this.noCar = (this.noCar || 0) + dt) > 3) { this.noCar = 0; const c = g.spawnCar('auto', p.x + 2, p.z, p.a); c.mine = true; g.enter(c); } return I; }
      tx = best.x; tz = best.z; goal.board = true;
    }
    const d = Math.hypot(tx - p.x, tz - p.z);
    if (goal.board && d < 6 && g.nearestCar()) { const want = g.missions.cur && (g.missions.cur.st.car || g.missions.needCar); if (!want || want === 'any' || g.nearestCar() === want) { press('enter'); return I; } if (d < 3.5) { g.enter(want); return I; } }
    if (goal.use && g.context()) { press('use'); return I; }
    if (goal.lead && dist(goal.lead, p) > 9) return I;
    if (goal.fight) {
      const f = g.foes.filter((q) => q.hp > 0).sort((a, b) => dist(a, p) - dist(b, p))[0];
      if (!f) return I;
      const fd = dist(f, p);
      I.camYaw = Math.atan2(f.x - p.x, f.z - p.z);
      if (f.state === 'windup' && !f.F.ranged && fd < 3.5 && f.poseT > 0.6 && this.o.dodge !== false && (f.id + Math.floor(this.t)) % 2) { I.x = 1; press('roll', 0.5); return I; }
      if (fd < 2.4) { press('attack', 0.24); I.y = 0.2; return I; }
      if (fd > 7 && fd < 20 && f.F.ranged) press('attack', 0.7);
    }
    // steer around blocks
    let ax = tx, az = tz;
    if (!sameYard(p, { x: tx, z: tz }) || (d > 12 && !canSee(p, { x: tx, z: tz }))) {
      this.wt = (this.wt || 0) - dt;
      if (!this.walk || this.wt <= 0) { this.walk = route(p.x, p.z, tx, tz); this.wt = 2; this.wi = 0; }
      while (this.wi < this.walk.length - 1 && dist(this.walk[this.wi], p) < 4) this.wi++;
      ax = this.walk[this.wi].x; az = this.walk[this.wi].z;
    }
    I.camYaw = Math.atan2(ax - p.x, az - p.z);
    I.y = 1; I.run = d > 10 && !goal.lead;
    // sidestep whatever we're leaning on
    if (Math.hypot(p.vx, p.vz) < 1 || (this.lastD !== undefined && Math.abs(this.lastD - d) < 0.01)) this.blk = (this.blk || 0) + dt; else this.blk = Math.max(0, (this.blk || 0) - dt * 0.5);
    this.lastD = d;
    if (this.blk > 0.5) { this.sideT = 0.8; this.blk = 0; this.flip = -(this.flip || 1); }
    if (this.sideT > 0) { this.sideT -= dt; I.x = this.flip; I.y = 0.3; }
    if (goal.stop && d < 1.5) I.y = 0;
    return I;
  }
}
