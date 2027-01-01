// The rules of one course: walking, shifting, ripping, snacks and buzzkills.
// No rendering here; everything observable comes out as `events`.
import { T } from './tuning.js';
import { fits, passage, hidden2, dist2, rectDist } from './space.js';
import { hazardAt } from './level.js';
import { route, across, region } from './nav.js';
import { clamp, easeInOut, rng } from './util.js';

const S = T.stopU;

export class Traveller {
  constructor(run, o = {}) {
    this.run = run; this.n = run.n;
    this.id = o.id ?? 0; this.name = o.name ?? 'Gaz'; this.bot = !!o.bot; this.look = o.look ?? 0;
    this.p = run.level.start.slice();
    this.prev = this.p.slice();
    this.vx = 0; this.vy = 0; this.kx = 0; this.ky = 0;
    this.face = o.face ?? 0;
    this.input = { x: 0, y: 0, rip: false };
    this.speedMul = o.speedMul ?? 1;
    this.lift = o.lift ?? T.startLiftSec;
    this.charge = -1; // seconds inhaled, -1 when idle
    this.cool = 0; this.autoHold = 0; this.needRelease = false;
    this.clean = false; this.boost = 0; this.stun = 0; this.mercy = 0; this.cough = 0;
    this.shift = null; this.queued = null; this.chain = 0; this.refuseT = 0;
    this.focus = 2; this.manualFocus = -1;
    this.got = new Uint8Array(run.level.snacks.length); this.gotD = new Uint8Array(run.level.donuts.length);
    this.snacks = 0; this.donuts = 0; this.score = 0; this.combo = 0; this.comboT = 0;
    this.stats = { rips: 0, clean: 0, coughs: 0, shifts: 0, bonks: 0, shoves: 0, walked: 0, best: 0 };
    this.done = false; this.time = 0; this.drops = [];
    this.node = -1; this.left = run.total; this.idle = 0; this.bestLeft = run.total; this.sinceProgress = 0;
    this.assist = o.assist ?? {};
    this.dazzle = new Float32Array(run.hazards.length);
    this.lastShift = -9; this.inCloud = false;
    if (o.offset) this.nudgeStart(o.offset);
    this.track();
    const g = this.ahead();
    if (g) this.focus = g.axis;
  }
  nudgeStart([dx, dy]) {
    const s = this.run.space.slice(this.p);
    for (let f = 1; f > 0.1; f -= 0.15) if (fits(s, this.p[0] + dx * f, this.p[1] + dy * f)) { this.p[0] += dx * f; this.p[1] += dy * f; break; }
    this.prev = this.p.slice();
  }
  get lifted() { return this.lift > 0 || this.run.hotbox > 0 || !!this.assist.free; }
  get rest() { return this.shift ? this.shift.dest : this.p; }

  track() {
    const nav = this.run.level.nav, v = nav.nearest(this.rest, nav.field);
    if (v >= 0) { this.node = v; this.left = nav.field.dist[v]; }
  }
  get progress() { return this.done ? 1 : clamp(1 - this.left / this.run.total); }

  // The next shift on the shortest route: {axis, dir, count, at, steps}.
  ahead(field = this.run.level.nav.field, max = 400) {
    const nav = this.run.level.nav, key = this.node;
    if (field === nav.field && this._ak === key && this._ahead !== undefined) return this._ahead;
    const path = route(nav, this.node, max, field);
    let res = null;
    for (let i = 0; i < path.length - 1; i++) {
      const [k, dir] = nav.stepAxis(path[i], path[i + 1]);
      if (k < 2) continue;
      let j = i + 1;
      while (j < path.length - 1) { const [k2, d2] = nav.stepAxis(path[j], path[j + 1]); if (k2 !== k || d2 !== dir) break; j++; }
      res = { axis: k, dir, count: j - i, at: nav.at(path[i]), to: nav.at(path[j]), steps: i, node: path[i], end: path[j] };
      break;
    }
    if (field === nav.field) { this._ak = key; this._ahead = res; }
    return res;
  }
}

export class Run {
  constructor(level, o = {}) {
    this.level = level; this.n = level.n; this.space = level.space;
    this.t = 0; this.clock = o.clock ?? 0;
    this.events = []; this.travellers = []; this.clouds = [];
    this.hazards = o.calm ? [] : level.hazards.map(h => ({ ...h, p: h.c.slice() }));
    for (const h of this.hazards) hazardAt(h, this.clock, h.p);
    const s = level.nav.nearest(level.start);
    this.total = Math.max(1, level.nav.field.dist[s]);
    this.hotbox = 0; this.rand = rng(o.seed ?? 7);
    this.prize = o.prize ?? null; // contested pickup {p, taken}
    this.frozen = false;
    this.shared = !!o.shared;
  }
  add(o) { const t = new Traveller(this, { id: this.travellers.length, ...o }); this.travellers.push(t); return t; }
  emit(type, who, data) { this.events.push({ type, who, t: this.t, ...data }); }

  // ---------- queries ----------
  // Where a shift from p along axis k would land, or null.
  landing(p, k, dir) {
    const to = Math.round(p[k] / S) * S + dir * S;
    if (to < this.space.lo[k] - 1e-6 || to > this.space.hi[k] + 1e-6) return null;
    const q = p.slice(); q[k] = to;
    const dest = this.space.slice(q);
    if (!dest.g.length) return null;
    if (fits(dest, p[0], p[1]) && passage(this.space, p, k, to)) return q;
    if (!T.feel.snap) return null;
    const here = this.space.slice(p);
    for (let ring = 1; ring <= 4; ring++) {
      const d = T.shiftSnapU * ring / 4;
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6, x = p[0] + Math.cos(a) * d, y = p[1] + Math.sin(a) * d;
        if (fits(dest, x, y) && fits(here, x, y, 0.2) && passage(this.space, p, k, to, x, y)) { q[0] = x; q[1] = y; return q; }
      }
    }
    return null;
  }
  // A press rides on through stops that are mere passage: nowhere to walk
  // and nothing to do but carry on or go back.
  ride(p, k, dir, dest = this.landing(p, k, dir)) {
    if (!dest) return null;
    const nav = this.level.nav; let n = 1;
    while (n < T.expressMax) {
      const v = nav.nearest(dest); if (v < 0) break;
      const nx = across(nav, v, k, dir); if (nx < 0) break;
      if (!this.isPassage(v, k)) break;
      const d2 = this.landing(dest, k, dir); if (!d2) break;
      dest = d2; n++;
    }
    return { dest, n };
  }
  isPassage(v, k) {
    const c = this.passages ??= new Map(), key = v * 32 + k;
    if (c.has(key)) return c.get(key);
    const nav = this.level.nav, reg = region(nav, v);
    let pass = reg.size <= 4;
    if (pass) outer: for (const u of reg) {
      for (let e = nav.adjStart[u]; e < nav.adjStart[u + 1]; e++) { const a = nav.stepAxis(u, nav.adj[e])[0]; if (a >= 2 && a !== k) { pass = false; break outer; } }
      for (const q of [this.level.goal, ...this.level.donuts, ...(this.prize ? [this.prize.p] : [])]) if (nav.nearest(q) === u) { pass = false; break outer; }
    }
    c.set(key, pass); return pass;
  }
  // Open directions from p on every hidden axis.
  exits(p) {
    const out = [];
    for (let k = 2; k < this.n; k++) for (const dir of [1, -1]) if (this.landing(p, k, dir)) out.push({ axis: k, dir });
    return out;
  }

  // ---------- commands ----------
  refuse(tr, why, data) {
    if (tr.refuseT > 0 && tr.refuseWhy === why) return false;
    tr.refuseT = T.refuseGapSec; tr.refuseWhy = why;
    this.emit('refuse', tr, { why, ...data });
    return false;
  }
  canAct(tr) { return !tr.done && !this.frozen; }

  shiftBy(tr, k, dir) {
    if (!this.canAct(tr) || k < 2 || k >= this.n) return false;
    if (tr.shift || tr.stun > 0) {
      if (T.feel.buffer) tr.queued = { k, dir, t: T.shiftBufferSec + (tr.shift ? tr.shift.dur - tr.shift.t : 0) };
      return false;
    }
    const first = this.landing(tr.p, k, dir);
    if (!tr.lifted) return this.refuse(tr, 'sober', { axis: k, dir, open: !!first });
    if (!first) return this.refuse(tr, 'blocked', { axis: k, dir });
    const { dest, n } = this.ride(tr.p, k, dir, first);
    const chained = this.t - tr.lastShift < 0.25;
    tr.chain = chained ? tr.chain + 1 : 0;
    const dur = ((chained ? T.shiftSec * 0.8 : T.shiftSec) + (n - 1) * T.shiftChainSec) / clamp(tr.speedMul, 0.7, 1.3);
    tr.shift = { k, dir, from: tr.p.slice(), dest, t: 0, dur, n };
    if (!(this.hotbox > 0) && !tr.assist.free) {
      tr.lift = Math.max(0, tr.lift - (T.shiftCostSec + (n - 1) * T.shiftExtraCostSec) * (tr.assist.slowDrain ? 0.5 : 1));
      if (tr.lift === 0) { tr.clean = false; this.emit('sober', tr); }
    }
    tr.stats.shifts++; tr.idle = 0;
    tr.focus = k;
    this.emit('shift', tr, { axis: k, dir, chain: tr.chain, n });
    tr.track();
    return true;
  }

  setFocus(tr, k) {
    if (k < 2 || k >= this.n) return;
    tr.manualFocus = this.t;
    if (tr.focus !== k) { tr.focus = k; this.emit('focus', tr, { axis: k }); }
  }

  clearInput(tr) { tr.input.x = tr.input.y = 0; tr.input.rip = false; tr.queued = null; tr.charge = -1; tr.autoHold = 0; tr.needRelease = false; }

  // ---------- simulation ----------
  step(dt) {
    this.t += dt; this.clock += dt;
    if (this.hotbox > 0) this.hotbox = Math.max(0, this.hotbox - dt);
    for (const h of this.hazards) hazardAt(h, this.clock, h.p);
    for (const c of this.clouds) c.t -= dt;
    if (this.clouds.length && this.clouds[0].t <= 0) this.clouds = this.clouds.filter(c => c.t > 0);
    for (const tr of this.travellers) this.stepOne(tr, dt);
  }

  stepOne(tr, dt) {
    for (let k = 0; k < this.n; k++) tr.prev[k] = tr.p[k];
    tr.refuseT -= dt; tr.cool -= dt; tr.mercy -= dt; tr.boost -= dt; tr.cough -= dt;
    if (tr.comboT > 0 && (tr.comboT -= dt) <= 0) tr.combo = 0;
    for (let i = 0; i < tr.dazzle.length; i++) if (tr.dazzle[i] > 0) tr.dazzle[i] -= dt;
    if (tr.done) { tr.vx = tr.vy = 0; return; }
    if (this.frozen) return;
    tr.time += dt; tr.idle += dt; tr.sinceProgress += dt;

    // lift drains
    if (tr.lift > 0 && !(this.hotbox > 0)) {
      const before = tr.lift;
      if (tr.charge < 0) tr.lift = Math.max(0, tr.lift - dt * (tr.assist.slowDrain ? 0.5 : 1));
      if (before > T.liftWarnSec && tr.lift <= T.liftWarnSec) this.emit('fading', tr);
      if (tr.lift === 0) { tr.clean = false; this.emit('sober', tr); }
    }
    this.stepRip(tr, dt);

    if (tr.queued && (tr.queued.t -= dt) < 0) tr.queued = null;
    if (tr.stun > 0) tr.stun -= dt;

    if (tr.shift) {
      const s = tr.shift; s.t += dt;
      const e = easeInOut(s.t / s.dur);
      for (let k = 0; k < this.n; k++) tr.p[k] = s.from[k] + (s.dest[k] - s.from[k]) * e;
      tr.vx *= 0.8; tr.vy *= 0.8;
      if (s.t >= s.dur) {
        for (let k = 0; k < this.n; k++) tr.p[k] = s.dest[k];
        tr.shift = null; tr.lastShift = this.t;
        this.emit('land', tr, { axis: s.k, dir: s.dir });
        this.afterMove(tr);
      }
    } else {
      if (tr.queued && tr.stun <= 0) { const q = tr.queued; tr.queued = null; if (this.shiftBy(tr, q.k, q.dir)) return; }
      this.walk(tr, dt);
    }
    this.collide(tr, dt);
  }

  stepRip(tr, dt) {
    let held = tr.input.rip;
    if (tr.autoHold > 0) { tr.autoHold -= dt; held = tr.autoHold > 0; if (!held) tr.needRelease = tr.input.rip; }
    if (tr.needRelease) { if (!tr.input.rip) tr.needRelease = false; else if (tr.charge < 0) held = false; }
    if (tr.charge < 0) {
      if (held && tr.cool <= 0 && tr.stun <= 0) {
        tr.charge = 0; tr.idle = 0;
        if (tr.assist.tapRip) tr.autoHold = (T.ripCleanFromSec + T.ripCleanToSec) / 2;
        this.emit('inhale', tr);
      }
      return;
    }
    if (tr.stun > 0) { tr.charge = -1; tr.autoHold = 0; tr.needRelease = tr.input.rip; this.emit('fizzle', tr); return; }
    // Even the briefest tap draws a minimum breath.
    if (held || tr.charge < T.ripMinSec) {
      const before = tr.charge;
      tr.charge += dt;
      if (before < T.ripCleanFromSec && tr.charge >= T.ripCleanFromSec) this.emit('sweet', tr);
      if (tr.charge >= T.ripCoughSec) { tr.needRelease = true; this.exhale(tr, 'cough'); }
      return;
    }
    const c = tr.charge;
    this.exhale(tr, c >= T.ripCleanFromSec && c <= T.ripCleanToSec ? 'clean' : c >= T.ripCleanFromSec ? 'full' : 'puff');
  }

  exhale(tr, grade) {
    const c = tr.charge;
    tr.charge = -1; tr.autoHold = 0; tr.cool = T.ripCooldownSec;
    const amt = grade === 'clean' ? T.liftCleanSec : grade === 'full' ? T.liftFullSec : grade === 'cough' ? T.liftCoughSec
      : T.liftPuffSec + (T.liftFullSec - T.liftPuffSec) * clamp(c / T.ripCleanFromSec) * 0.8;
    // A fresh rip tops up; whatever was left is kept in part.
    tr.lift = Math.min(T.liftMaxSec, Math.max(tr.lift, amt + tr.lift * 0.35));
    tr.stats.rips++;
    tr.clean = grade === 'clean' || (tr.clean && grade !== 'cough');
    if (grade === 'clean') { tr.stats.clean++; tr.boost = T.boostSec; if (!tr.assist.tapRip && tr.stats.clean <= 10) tr.score += T.cleanPts; }
    if (grade === 'cough') {
      tr.stats.coughs++; tr.stun = T.coughStunSec; tr.cough = T.coughStunSec;
      tr.kx = -Math.cos(tr.face) * T.coughRecoilU; tr.ky = -Math.sin(tr.face) * T.coughRecoilU;
    }
    const power = grade === 'clean' ? 1 : grade === 'cough' ? 0.8 : grade === 'full' ? 0.8 : 0.3 + 0.4 * clamp(c / T.ripFullSec);
    this.emit('exhale', tr, { grade, power, p: tr.p.slice() });
    if (T.feel.shove) {
      const R = grade === 'cough' ? T.coughPushU : T.exhalePushU * (0.5 + power * 0.6);
      this.hazards.forEach((h, i) => {
        if (tr.dazzle[i] <= 0 && hidden2(h.p, tr.p) < 9 && Math.hypot(h.p[0] - tr.p[0], h.p[1] - tr.p[1]) < R + h.r) {
          tr.dazzle[i] = T.shoveSec * (grade === 'cough' ? 1.6 : 1); tr.stats.shoves++;
          this.emit('shove', tr, { i });
        }
      });
    }
    if (this.shared) this.addCloud(tr.rest, tr.id, power);
    this.refocus(tr, true);
  }

  addCloud(p, owner, power = 1) {
    this.clouds.push({ p: Array.from(p), owner, t: T.cloudSec, r: T.cloudU * (0.7 + 0.4 * power) });
    if (this.clouds.length > 16) this.clouds.shift();
  }

  // Keeps the trail's next dimension in focus unless one was picked by hand.
  refocus(tr, force) {
    if (!T.feel.autoFocus || tr.assist.noAuto || tr.bot || tr.node < 0) return;
    if (!force && tr.manualFocus >= 0 && (this.t - tr.manualFocus < 5 || this.exitsAt(tr.node).some(x => x[0] === tr.focus))) return;
    const g = tr.ahead();
    if (g && g.axis !== tr.focus) { tr.focus = g.axis; tr.manualFocus = -1; this.emit('focus', tr, { axis: g.axis, auto: true }); }
  }
  exitsAt(v) {
    const nav = this.level.nav, out = [];
    if (v >= 0) for (let e = nav.adjStart[v]; e < nav.adjStart[v + 1]; e++) { const [k, d] = nav.stepAxis(v, nav.adj[e]); if (k >= 2) out.push([k, d]); }
    return out;
  }
  // The pad underfoot, if the focused axis is a dead end here and that pad
  // serves exactly one other axis in the wanted direction.
  padAxis(tr, dir) {
    if (tr.shift || tr.assist.noAuto || this.landing(tr.p, tr.focus, dir)) return tr.focus;
    const g = tr.ahead();
    if (g && g.axis === tr.focus && g.steps <= 2) return tr.focus;
    const opts = this.space.slice(tr.p).g.filter(b => b.role === 'shaft' && b.axis !== tr.focus && rectDist(b, tr.p[0], tr.p[1]) < 0);
    const ks = [...new Set(opts.map(b => b.axis))].filter(k => this.landing(tr.p, k, dir));
    return ks.length === 1 ? ks[0] : tr.focus;
  }

  afterMove(tr) {
    tr.track();
    if (tr.left < tr.bestLeft) { tr.bestLeft = tr.left; tr.sinceProgress = 0; }
    if (!tr.queued) this.refocus(tr, false);
  }

  walk(tr, dt) {
    let ix = tr.input.x, iy = tr.input.y;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) { ix /= mag; iy /= mag; }
    if (tr.stun > 0) ix = iy = 0;
    let sp = T.walkU * tr.speedMul;
    if (tr.charge >= 0) sp *= T.inhaleMoveMul;
    if (tr.boost > 0) sp *= T.boostMul;
    if (this.hotbox > 0) sp *= T.hotboxMul;
    const tx = ix * sp, ty = iy * sp;
    const moving = mag > 0.05 && tr.stun <= 0;
    let rate = T.walkU / (moving ? T.accelSec : T.stopSec);
    if (moving && ix * tr.vx + iy * tr.vy < 0) rate *= T.turnBoost;
    const dx = tx - tr.vx, dy = ty - tr.vy, dl = Math.hypot(dx, dy), mx = rate * dt * Math.max(1, tr.speedMul);
    if (dl <= mx) { tr.vx = tx; tr.vy = ty; } else { tr.vx += dx / dl * mx; tr.vy += dy / dl * mx; }
    if (moving) {
      tr.idle = 0;
      const want = Math.atan2(iy, ix);
      let d = want - tr.face; d = Math.atan2(Math.sin(d), Math.cos(d));
      tr.face += d * (1 - Math.exp(-18 * dt));
    }
    const kd = Math.exp(-9 * dt); tr.kx *= kd; tr.ky *= kd;
    const sx = (tr.vx + tr.kx) * dt, sy = (tr.vy + tr.ky) * dt;
    if (Math.abs(sx) + Math.abs(sy) < 1e-6) return;
    const s = this.space.slice(tr.p), x = tr.p[0], y = tr.p[1];
    if (fits(s, x + sx, y + sy)) { tr.p[0] += sx; tr.p[1] += sy; }
    else this.slide(tr, s, sx, sy);
    tr.stats.walked += Math.hypot(tr.p[0] - x, tr.p[1] - y);
    const before = tr.node;
    tr.track();
    if (tr.node !== before) {
      if (tr.left < tr.bestLeft) { tr.bestLeft = tr.left; tr.sinceProgress = 0; }
      this.refocus(tr, false);
    }
  }

  // Glance off edges: keep the best allowed fraction of the motion.
  slide(tr, s, sx, sy) {
    const x = tr.p[0], y = tr.p[1], len = Math.hypot(sx, sy), a0 = Math.atan2(sy, sx);
    for (const off of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.3, -1.3]) {
      const a = a0 + off, l = len * Math.cos(off);
      const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l;
      if (fits(s, nx, ny)) { tr.p[0] = nx; tr.p[1] = ny; return; }
    }
    if (Math.abs(sx) > 1e-5 && fits(s, x + sx, y)) { tr.p[0] += sx; tr.vy = 0; return; }
    if (Math.abs(sy) > 1e-5 && fits(s, x, y + sy)) { tr.p[1] += sy; tr.vx = 0; return; }
    // Head-on into a corner: ease sideways if a way opens just beside us.
    if (T.feel.nudge && len > 1e-4) {
      const ux = sx / len, uy = sy / len;
      for (let d = 0.1; d <= T.cornerNudgeU + 1e-6; d += 0.1) for (const sg of [1, -1]) {
        const ox = -uy * d * sg, oy = ux * d * sg;
        if (fits(s, x + ox + ux * 0.3, y + oy + uy * 0.3) && fits(s, x + ox, y + oy)) {
          const m = Math.min(len, d);
          if (fits(s, x - uy * m * sg, y + ux * m * sg)) { tr.p[0] -= uy * m * sg; tr.p[1] += ux * m * sg; }
          return;
        }
      }
    }
    tr.vx *= 0.5; tr.vy *= 0.5;
  }

  collide(tr, dt) {
    const L = this.level, p = tr.p;
    const reach2 = T.snackU * T.snackU * (T.feel.magnet ? 1.7 : 1);
    for (let i = 0; i < L.snacks.length; i++) {
      if (tr.got[i]) continue;
      const q = L.snacks[i];
      if (Math.abs(q[0] - p[0]) > 2 || Math.abs(q[1] - p[1]) > 2) continue;
      if (dist2(p, q) < reach2) {
        tr.got[i] = 1; tr.snacks++;
        tr.combo = Math.min(T.comboMax, tr.combo + 1); tr.comboT = T.comboSec;
        tr.stats.best = Math.max(tr.stats.best, tr.combo);
        const pts = T.snackPts + (tr.combo - 1) * 5;
        tr.score += pts;
        if (tr.lift > 0) tr.lift = Math.min(T.liftMaxSec, tr.lift + T.snackLiftSec);
        this.emit('snack', tr, { i, pts, combo: tr.combo });
      }
    }
    for (let i = 0; i < L.donuts.length; i++) {
      if (!tr.gotD[i] && dist2(p, L.donuts[i]) < 2.2 * 2.2 * 0.8) {
        tr.gotD[i] = 1; tr.donuts++; tr.score += T.donutPts;
        tr.lift = Math.min(T.liftMaxSec, tr.lift + T.donutLiftSec);
        this.emit('donut', tr, { i, pts: T.donutPts });
      }
    }
    if (this.prize && !this.prize.taken && !this.prize.claimed?.has(tr.id) && dist2(p, this.prize.p) < 4) {
      (this.prize.claimed ??= new Set()).add(tr.id);
      this.emit('prize', tr);
    }
    for (const d of tr.drops) {
      d.t -= dt;
      if (d.t < T.dropLifeSec - 0.6 && !d.got && dist2(p, d.p) < reach2) { d.got = true; tr.snacks++; tr.score += T.snackPts; this.emit('regain', tr, { p: d.p }); }
    }
    if (tr.drops.length) tr.drops = tr.drops.filter(d => d.t > 0 && !d.got);

    // Someone else's smoke.
    let inCloud = false;
    for (const c of this.clouds) if (c.owner !== tr.id && cloudHas(c, p)) {
      inCloud = true;
      tr.lift = Math.min(T.liftMaxSec, tr.lift + T.cloudLiftPerSec * dt);
      if (!c.used?.has(tr.id)) { (c.used ??= new Set()).add(tr.id); this.emit('contact', tr, { owner: c.owner }); this.refocus(tr, true); }
    }
    tr.inCloud = inCloud;

    if (tr.mercy <= 0 && !tr.assist.ghost) for (let i = 0; i < this.hazards.length; i++) {
      if (tr.dazzle[i] > 0) continue;
      if (hazardHits(this.hazards[i], p)) { this.bonk(tr, i); break; }
    }

    if (!tr.shift && dist2(p, L.goal) < T.goalU * T.goalU * 1.3) this.arrive(tr);
  }

  bonk(tr, i) {
    const h = this.hazards[i];
    let dx = tr.p[0] - h.p[0], dy = tr.p[1] - h.p[1], d = Math.hypot(dx, dy);
    if (d < 0.05) { dx = -Math.cos(tr.face); dy = -Math.sin(tr.face); d = 1; }
    tr.kx = dx / d * T.bonkPushU; tr.ky = dy / d * T.bonkPushU;
    tr.stun = T.bonkStunSec; tr.mercy = T.mercySec; tr.queued = null; tr.boost = 0;
    tr.lift = Math.max(Math.min(tr.lift, 1.5), tr.lift - T.bonkLiftLossSec);
    tr.stats.bonks++; tr.combo = 0;
    const lose = Math.min(tr.snacks, T.bonkDrop);
    tr.snacks -= lose; tr.score = Math.max(0, tr.score - lose * T.snackPts);
    const s = this.space.slice(tr.rest);
    for (let n = 0; n < lose; n++) {
      for (let tries = 0; tries < 8; tries++) {
        const a = this.rand() * 6.283, r = 1.5 + this.rand() * 2, q = tr.rest.slice();
        q[0] += Math.cos(a) * r; q[1] += Math.sin(a) * r;
        if (fits(s, q[0], q[1], 0.3)) { tr.drops.push({ p: q, t: T.dropLifeSec }); break; }
      }
    }
    this.emit('bonk', tr, { i, dx: dx / d, dy: dy / d, lost: lose });
  }

  arrive(tr) {
    if (tr.done) return;
    tr.done = true; tr.charge = -1; tr.left = 0; tr.vx = tr.vy = 0; tr.queued = null;
    const under = clamp(this.level.par - tr.time, -20, T.timePtsCapSec);
    tr.bonus = { arrive: T.arrivePts + (this.n - 4) * 100, time: Math.max(0, Math.round((under + 20) * T.parPtsPerSec)) };
    tr.score += tr.bonus.arrive + tr.bonus.time;
    this.emit('arrive', tr, { time: tr.time });
  }
}

export function hazardHits(h, p) {
  const g = (h.p[0] - p[0]) ** 2 + (h.p[1] - p[1]) ** 2, R = h.r * 0.8 + T.hurtU;
  if (g > R * R) return false;
  return g / (R * R) + hidden2(h.p, p) / (h.rh * h.rh * 0.6) < 1;
}
// Radius of the hazard's cross-section in the slice through p.
export function hazardSlice(h, p) {
  const d = hidden2(h.p, p) / (h.rh * h.rh);
  return d >= 1 ? 0 : h.r * Math.sqrt(1 - d);
}
export function cloudHas(c, p) {
  return ((c.p[0] - p[0]) ** 2 + (c.p[1] - p[1]) ** 2) / (c.r * c.r) + hidden2(c.p, p) / 25 < 1;
}

// Stars for a finished course: arrived, under par, most donuts or a tidy run.
export function rate(tr) {
  const L = tr.run.level;
  const goals = [
    { id: 'arrive', ok: tr.done, text: 'Made it to B' },
    { id: 'par', ok: tr.done && tr.time <= L.par, text: `Under ${fmt(L.par)}` },
    { id: 'donuts', ok: tr.donuts >= Math.min(2, L.donuts.length), text: `${Math.min(2, L.donuts.length)} golden donuts` },
  ];
  return { goals, stars: goals.filter(g => g.ok).length };
}
export const fmt = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
