// Computer skater: steers a Skater along nav paths and throws tricks.
import { noInput } from './skater.js';
import { getNav } from './nav.js';
import { clamp, wrap } from './util.js';

export class Pilot {
  constructor(sk, r, o = {}) {
    this.s = sk; this.r = r; this.nav = getNav(sk.w);
    this.inp = noInput(); this.goal = null; this.path = []; this.pi = 0; this.repath = 0;
    this.tricks = o.tricks ?? 0.5; this.pace = o.pace ?? 1; this.boost = o.boost ?? false;
    this.nextTrick = r.range(0.5, 2); this.hold = 0; this.grabHold = 0; this.stuck = 0; this.unstick = 0; this.direct = false;
    this.want = null; this.arrive = 2.5; this.cars = null;
  }
  go(x, z, direct = false) {
    if (this.goal && Math.hypot(this.goal.x - x, this.goal.z - z) < 3 && this.direct === direct) { this.goal.x = x; this.goal.z = z; return; }
    this.goal = { x, z }; this.direct = direct; this.repath = 0;
  }
  stop() { this.goal = null; this.path = []; }
  get arrived() { return !this.goal || Math.hypot(this.goal.x - this.s.x, this.goal.z - this.s.z) < this.arrive; }

  update(dt) {
    const s = this.s, I = this.inp;
    I.jumpP = I.flipP = I.grabP = I.boostP = I.actP = I.manualP = I.poseP = false;
    I.x = 0; I.y = 0; I.boost = false;
    this.hold -= dt; this.grabHold -= dt;
    I.jump = this.hold > 0; I.grab = this.grabHold > 0;

    if (this.goal) {
      const dx = this.goal.x - s.x, dz = this.goal.z - s.z, d = Math.hypot(dx, dz);
      let tx = this.goal.x, tz = this.goal.z;
      if (!this.direct) {
        this.repath -= dt;
        if (this.repath <= 0) { this.repath = 1.5 + this.r(); this.path = this.nav.line(s.x, s.z, tx, tz) ? [] : this.nav.path(s.x, s.z, tx, tz); this.pi = 0; }
        if (this.path.length) {
          while (this.pi < this.path.length - 1 && Math.hypot(this.path[this.pi][0] - s.x, this.path[this.pi][1] - s.z) < 3.5) this.pi++;
          let k = this.pi;
          for (let j = Math.min(this.path.length - 1, this.pi + 6); j > this.pi; j--) if (this.nav.line(s.x, s.z, this.path[j][0], this.path[j][1])) { k = j; break; }
          this.pi = Math.max(this.pi, k - 1);
          [tx, tz] = this.path[k];
        }
      }
      if (d > this.arrive) {
        const diff = wrap(Math.atan2(tx - s.x, tz - s.z) - s.yaw);
        I.x = clamp(-diff * 2.6, -1, 1);
        I.y = this.pace;
        const ad = Math.abs(diff);
        if (ad > 1.0 && s.speed > 5) I.y = -1;
        else if (ad > 0.9 && s.speed <= 5) I.y = s.speed > 2.5 ? -1 : 0;
        else if (this.careful && d < 9 && s.speed > 5) I.y = -0.5;
        if (this.cars && s.mode === 'ride' && !this.noAvoid) {
          const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
          for (const c of this.cars) {
            const rx = c.x - s.x, rz = c.z - s.z, f = rx * fx + rz * fz;
            if (f < 0 || f > 9 + c.hl) continue;
            const l = rx * fz - rz * fx; // +left
            if (Math.abs(l) < c.hw + 1.6) { I.x = clamp(I.x + (l > 0 ? 1 : -1) * 1.2, -1, 1); break; }
          }
        }
        if (this.boost && d > 30 && Math.abs(diff) < 0.2 && s.fizz > 20) { I.boost = true; }
        // unstick
        if (s.mode === 'ride' && s.speed < 2.6 && I.y > 0) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 0.5);
        if (this.stuck > 1.2) { this.stuck = 0; this.unstick = 0.8; this.side = this.r() < 0.5 ? -1 : 1; this.repath = 0; this.stuckN = (this.stuckN || 0) + 1; I.jumpP = true; this.hold = 0.3; }
        if (this.unstick > 0) { this.unstick -= dt; I.x = this.side; I.y = 1; }
      } else if (s.speed > 2) I.y = -1;
    } else if (s.speed > 2 && !this.coast) I.y = -1;
    if (this.coast && !this.goal) I.y = this.pace;

    // tricks
    this.nextTrick -= dt;
    if (s.mode === 'ride') {
      const w = this.want;
      if (w === 'jump' || w === 'flip' || w === 'grab' || (!w && this.tricks > 0 && this.nextTrick <= 0 && s.speed > 5 && Math.abs(I.x) < 0.5)) {
        const kind = w || (this.r() < 0.75 ? 'flip' : 'grab');
        this.nextTrick = this.r.range(1.2, 3.5) / Math.max(0.2, this.tricks);
        if (kind === 'flip') I.flipP = true;
        else { I.jumpP = true; I.jump = true; this.hold = 0.35; if (kind === 'grab') { I.grabP = true; I.grab = true; this.grabHold = 0.4; } }
        if (w) this.want = null;
        I.x = 0;
      } else if (w === 'manual') { if (!s.manual) I.manualP = true; this.want = null; }
      else if (w === 'boost') { I.boostP = true; I.boost = true; this.want = null; }
      else if (w === 'pose') { I.poseP = true; this.want = null; }
    } else if (s.mode === 'air') {
      if (s.bigAir) {
        I.x = this.spinDir && s.airT < 0.75 ? this.spinDir : 0;
        if (!s.flip && !s.grab && s.airT > 0.08 && this.tricks > 0 && s.timeToLand() > 0.6) {
          if (s.airTricks === 0 && this.r() < 0.5 || this.airKind === 'flip') I.flipP = true;
          else { I.grabP = true; I.grab = true; this.grabHold = Math.min(0.7, s.timeToLand() - 0.3); }
        }
      }
    } else if (s.mode === 'grind') { I.x = 0; I.y = 0; }
    else if (s.mode === 'skitch') { I.x = 0; I.y = 0; }
    if (this.forceBoost) I.boost = true;
    return I;
  }
}

// Run-ups for gaps the story asks for: [startX, startZ, endX, endZ, jumpWhen]
const RUNS = {
  'Town Hall Fifteen': { a: [70, 40], b: [70, 18], jump: s => s.z < 31 },
  'Bus Jump': { a: [-115, -58], b: [-115, 0], boost: true },
};
const GRINDS = [{ a: [-92, 30.1], b: [-68, 30.1], jump: s => s.x > -87 }];

// Plays the current story step. Used by tests, the attract loop and capture.
export class Autoplay extends Pilot {
  constructor(game) { super(game.player, game.r, { tricks: 0, boost: true }); this.g = game; this.cars = game.traffic.cars; this.run = null; this.leg = 0; this.cool = 0; }
  follow(run) {
    const s = this.s;
    if (this.run !== run) { this.run = run; this.leg = 0; this.jumped = false; }
    const yaw = Math.atan2(run.b[0] - run.a[0], run.b[1] - run.a[1]);
    if (this.leg === 0) {
      this.go(run.a[0], run.a[1]); this.arrive = 2; this.careful = true;
      if (this.arrived) { this.leg = 2; this.legT = 0; }
    } else if (this.leg === 2) {
      this.stop(); this.face = yaw;
      if ((Math.abs(wrap(yaw - s.yaw)) < 0.08 && s.speed < 1.5) || this.legT > 4) { this.leg = 1; this.jumped = false; this.legT = 0; this.face = null; }
    } else {
      // aim at a point a little ahead on the line
      const ux = Math.sin(yaw), uz = Math.cos(yaw), len = Math.hypot(run.b[0] - run.a[0], run.b[1] - run.a[1]);
      const t = (s.x - run.a[0]) * ux + (s.z - run.a[1]) * uz, ahead = Math.min(len, Math.max(0, t) + 7);
      this.go(run.a[0] + ux * ahead, run.a[1] + uz * ahead, true); this.arrive = 0.5; this.forceBoost = !!run.boost;
      if (t > len - 2 || this.legT > 9) { this.leg = 0; this.forceBoost = false; }
    }
  }
  update(dt) {
    const g = this.g, m = g.mission, s = this.s, st = m && m.step;
    this.cool -= dt; this.legT = (this.legT || 0) + dt;
    let act = false, pre = null;
    this.tricks = 0; this.arrive = 2; this.boost = true; this.careful = false; this.face = null; this.noAvoid = !!st && (st.t === 'skitch' || st.t === 'gap');
    if (st !== this.step) { this.step = st; this.run = null; this.forceBoost = false; this.roam = null; }
    if (st) {
      const tgt = g.missionTarget();
      switch (st.t) {
        case 'goto': this.go(st.x, st.z); break;
        case 'do':
          if (st.what === 'grind') { this.boost = false; this.follow(GRINDS[0]); }
          else {
            this.wander(-60, 0, 30);
            if (this.cool <= 0 && s.mode === 'ride' && s.speed > 4) { this.want = st.what === 'ollie' ? 'jump' : st.what; this.cool = 0.9; }
          }
          break;
        case 'combo': case 'score': {
          this.boost = false;
          const z = st.zone || { x: s.x, z: s.z, r: 20 };
          if (!this.home || this.homeStep !== st) { this.home = st.zone ? { x: 70, z: 18 } : { x: s.x, z: s.z }; this.homeStep = st; }
          this.wander(this.home.x, this.home.z, Math.min(14, z.r));
          if (this.cool <= 0 && s.mode === 'ride' && s.speed > 4 && s.combo.list.length < 6) { this.nth = (this.nth || 0) + 1; this.want = ['flip', 'grab', 'manual', 'flip'][this.nth % 4]; this.cool = this.want === 'manual' ? 0.8 : 0.3; }
          break;
        }
        case 'smash': if (tgt) { this.go(tgt.x, tgt.z); this.arrive = 0.1; } break;
        case 'skitch':
          if (tgt && tgt.hl) {
            const fx = Math.sin(tgt.yaw), fz = Math.cos(tgt.yaw), d = Math.hypot(tgt.x - s.x, tgt.z - s.z);
            const back = tgt.hl + (d > 12 ? 3 : 1.2);
            this.go(tgt.x - fx * back, tgt.z - fz * back, d < 14); this.arrive = 0.1;
            if (g.skitchTarget() === tgt || (st.any && g.skitchTarget())) act = true;
          }
          break;
        case 'evade': {
          if (!this.roam || this.arrived || Math.hypot(this.roam[0] - s.x, this.roam[1] - s.z) < 8) {
            const opts = [[-130, 40], [-60, 60], [150, 45], [0, -115], [140, -45], [-40, -50], [40, 180], [70, -30]];
            let best = opts[0], bs = -1e9;
            for (const o of opts) {
              const d = Math.hypot(o[0] - s.x, o[1] - s.z); if (d < 60) continue;
              let near = 200; for (const u of g.heat.units) near = Math.min(near, Math.hypot(u.x - (s.x + o[0]) / 2, u.z - (s.z + o[1]) / 2));
              const sc = near - d * 0.2 + this.r() * 20; if (sc > bs) { bs = sc; best = o; }
            }
            this.roam = best;
          }
          this.go(this.roam[0], this.roam[1]);
          break;
        }
        case 'gap': this.boost = false; this.follow(RUNS[st.gap]); break;
      }
    } else if (this.free) { this.tricks = 0.8; if (!this.goal || this.arrived) this.wander(this.free.x, this.free.z, this.free.r); }
    if (this.run && this.leg === 1 && this.run.jump && !this.jumped && s.mode === 'ride' && this.run.jump(s)) { this.jumped = true; pre = 'jump'; }
    if (pre) this.want = pre;
    const keepX = this.run && this.leg === 1;
    const I = super.update(dt);
    if (keepX && s.mode === 'air') I.x = 0;
    if (this.face !== null && this.face !== undefined) { I.y = s.speed > 1.2 ? -1 : 0; I.x = s.speed > 1.2 ? 0 : clamp(-wrap(this.face - s.yaw) * 4, -1, 1); }
    if (act) I.actP = true;
    return I;
  }
  wander(x, z, r) {
    if (this.goal && !this.arrived && Math.hypot(this.goal.x - x, this.goal.z - z) < r * 2.5) return;
    for (let i = 0; i < 12; i++) {
      const a = this.r() * 6.283, d = r * (0.6 + this.r() * 0.6), tx = x + Math.sin(a) * d, tz = z + Math.cos(a) * d;
      if (this.nav.ok(tx, tz) && Math.hypot(tx - this.s.x, tz - this.s.z) > 10) { this.go(tx, tz); return; }
    }
  }
}
