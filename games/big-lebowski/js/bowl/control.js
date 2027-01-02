// The player's hands on the ball: meters for keys and pads, swipes for touch and mouse. Pure logic.
import { BT } from './tuning.js';
import { trace } from './physics.js';
import { aimAt, quant, hookTo, speedOf, lineFor } from './aim.js';

const cl = (v, a, b) => (v < a ? a : v > b ? b : v);

// Reads a swipe. pts: [[x, y, t]] in screen heights, y down.
// Returns null, { slide } for a sideways drag, or { aim (-1..1 rad-ish), power 0..1, hook -1..1 }.
export function readSwipe(pts) {
  if (pts.length < 2) return null;
  const a = pts[0], b = pts[pts.length - 1], dx = b[0] - a[0], dy = a[1] - b[1], len = Math.hypot(dx, dy), dur = Math.max(1 / 60, b[2] - a[2]);
  if (dy < BT.swipeMinLen || dy < Math.abs(dx) * 0.8) return Math.abs(dx) > 0.02 && Math.abs(dx) > Math.abs(dy) ? { slide: dx * BT.slideMPerScreen } : null;
  // speed over the last part of the stroke, where the throw happens
  let k = pts.length - 1; while (k > 0 && b[2] - pts[k][2] < 0.12) k--;
  const q = pts[k], tail = Math.hypot(b[0] - q[0], b[1] - q[1]) / Math.max(1 / 60, b[2] - q[2]);
  const sp = Math.max(len / dur, tail * 0.85);
  const power = cl((sp - BT.swipeSlowPerSec) / (BT.swipeFastPerSec - BT.swipeSlowPerSec), 0, 1);
  // bulge of the stroke away from its chord: bowing right then finishing left is a right-hander's hook
  const nx = dy / len, ny = dx / len; // right-hand normal of the chord (dx, -dy) in y-down space
  let bulge = 0, sum = 0, n = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const px = pts[i][0] - a[0], py = pts[i][1] - a[1], off = px * nx + py * ny;
    if (Math.abs(off) > Math.abs(bulge)) bulge = off; sum += off; n++;
  }
  const curve = n ? (bulge * 0.5 + (sum / n) * 0.75) / len : 0;
  let hook = cl(curve * BT.swipeCurveGain, -1, 1);
  if (Math.abs(hook) < 0.12) hook = 0;
  const ang = Math.atan2(dx, dy);
  return { ang, power, hook, len };
}

// Builds the throw for an intended line.
export function lineThrow(I, over = {}) {
  const v = speedOf(over.power ?? I.power), hook = over.hook ?? I.hook;
  return aimAt(I.target, { x: I.from, v, ...hookTo(hook) }, I.at);
}

export function intentFor(rack, prev) {
  const l = lineFor(rack);
  const I = { from: l.from, target: l.x, at: l.at, hook: l.hook, power: BT.powerSweet, ideal: l.x };
  if (prev && rack.length === 10 && prev.full) Object.assign(I, { from: prev.from, target: prev.target });
  I.full = rack.length === 10;
  return I;
}

// Applies execution error. eP, eH in -1..1 are signed misses on the two meters.
export function execute(I, eP, eH, { help = 0 } = {}) {
  const plan = lineThrow(I);
  const dz = e => (Math.abs(e) < BT.perfectErr ? 0 : e - Math.sign(e) * BT.perfectErr);
  eP = dz(eP) * (1 - help); eH = dz(eH) * (1 - help);
  const power = cl(I.power + eP * 0.9, 0, 1), hook = cl(I.hook + eH * BT.hookErrGain * (I.hook < 0 ? -1 : 1), -1, 1);
  // keep the planned launch angle; changed speed and revs carry the ball off line, topped up to a readable miss
  const raw = { ...plan, v: speedOf(power), ...hookTo(hook) };
  const side = I.hook < 0 ? -1 : 1;
  const want = I.target + side * (eP * BT.powerErrM - eH * BT.hookErrM);
  const got = trace(raw, { to: I.at });
  const L = Math.abs(want - I.target) < 1e-6 ? plan : aimAt(cl(want * 0.75 + (got.gutter ? want : got.x) * 0.25, -0.62, 0.62), raw, I.at);
  return quant(L);
}

// Turns a read swipe into a throw.
export function swipeThrow(I, s, { magnet = BT.swipeMagnet } = {}) {
  let ang = Math.abs(s.ang) < BT.swipeDeadRad ? 0 : s.ang - Math.sign(s.ang) * BT.swipeDeadRad;
  let target = I.target + ang * BT.swipeAimMPerRad;
  const off = target - I.ideal, R = BT.swipeMagnetM * (0.6 + magnet);
  if (Math.abs(off) < R * 2) target -= off * magnet * (1 - Math.abs(off) / (R * 2));
  // a straight swipe on a full rack still carries a gentle house-ball curve
  let hook = s.hook;
  if (hook === 0 && I.full) hook = 0.18;
  const from = I.from;
  return quant(aimAt(cl(target, -0.7, 0.7), { x: from, v: speedOf(0.25 + s.power * 0.7), ...hookTo(hook) }, I.at));
}

const tri = u => { const f = u - Math.floor(u); return f < 0.5 ? f * 2 : 2 - f * 2; };

// The aiming sequence. step(dt, inp) returns a launch when the player lets go.
export class Control {
  constructor(rack, o = {}) {
    this.rack = rack; this.o = o; this.I = intentFor(rack, o.prev);
    if (o.hook !== undefined) this.I.hook = o.hook;
    this.easy = !!o.easy; this.win = o.win || 1; this.phase = this.easy ? 'easy' : 'aim'; this.t = 0; this.held = 0; this.feet = false;
    this.eP = 0; this.eH = 0; this.m = 0; this.stroke = null; this.dirty = true; this.grade = 0; this.lock = o.only || null;
  }
  get zoneP() { return BT.powerZone * this.win; }
  get zoneH() { return BT.hookZone * this.win; }
  preview() {
    if (this.dirty) { this.dirty = false; this.plan = lineThrow(this.I); this.path = trace(this.plan, { every: 8, to: this.I.at }); }
    return this.path;
  }
  go(p) { this.phase = p; this.t = 0; this.o.onPhase?.(p); }

  step(dt, inp, aspect = 16 / 9) {
    this.t += dt; const I = this.I;
    // pointer strokes
    if (this.phase === 'aim' || this.phase === 'easy') {
      if (inp.ppress) this.stroke = { pts: [[inp.px * aspect, inp.py, 0]], t: 0, from: I.from, sliding: false };
      const S = this.stroke;
      if (S) {
        S.t += dt; const x = inp.px * aspect, y = inp.py, l = S.pts[S.pts.length - 1];
        if (x !== l[0] || y !== l[1]) S.pts.push([x, y, S.t]);
        const dx = x - S.pts[0][0], dy = S.pts[0][1] - y;
        if (!S.sliding && !this.easy && this.lock !== 'roll' && Math.abs(dx) > 0.035 && Math.abs(dx) > Math.abs(dy) * 1.8) S.sliding = true;
        if (S.sliding) { I.from = cl(S.from + dx * BT.slideMPerScreen, -BT.slideRangeM, BT.slideRangeM); this.dirty = true; }
        if (inp.prelease || (!inp.pdown && !inp.ppress)) {
          this.stroke = null;
          if (!S.sliding) {
            // drop a stationary lead-in
            let i0 = 0; while (i0 < S.pts.length - 2 && S.pts[i0 + 1][2] - S.pts[i0][2] > 0.15) i0++;
            const s = S.t < BT.swipeMaxSec * 2 ? readSwipe(S.pts.slice(i0)) : null;
            if (s && s.power !== undefined) {
              if (this.easy) return this.finishEasy(0.1);
              if (this.lock === 'hook' && Math.abs(s.hook) < 0.4) s.hook = 0.7;
              this.swiped = s; this.grade = 1;
              return swipeThrow(I, s, { magnet: this.o.magnet ?? BT.swipeMagnet });
            }
            if (!s && S.t < 0.35 && this.easy) return this.finishEasy(this.easyErr());
            if (!s && S.t < 0.35 && this.o.tapStarts !== false && !inp.thumb) { this.go(this.nextPhase()); return null; }
            this.o.onRefuse?.();
          }
        }
        return null;
      }
    }
    const press = inp.press && this.t > BT.pressGuardSec;
    switch (this.phase) {
      case 'easy': {
        this.m = tri(this.t / (BT.easySweepSec * 2) / Math.sqrt(this.win) + 0.05);
        if (press) return this.finishEasy(this.easyErr());
        return null;
      }
      case 'aim': {
        if (inp.alt) { this.feet = !this.feet; this.o.onPhase?.('aim'); }
        const x = inp.x || 0, y = inp.y || 0;
        if (x || y) {
          this.held += dt; const ramp = BT.aimFineMul + (1 - BT.aimFineMul) * cl(this.held / BT.aimRampSec, 0, 1);
          const mv = (this.feet ? x : 0) + y, am = this.feet ? 0 : x;
          if (mv) I.from = cl(I.from + mv * BT.slideMps * dt, -BT.slideRangeM, BT.slideRangeM);
          if (am) I.target = cl(I.target + am * BT.aimMps * ramp * dt * (inp.run ? 0.4 : 1), -BT.aimRangeM, BT.aimRangeM);
          this.dirty = true;
        } else this.held = 0;
        if (press) this.go(this.nextPhase());
        return null;
      }
      case 'power': {
        const u = this.t / (BT.powerSweepSec * 2 * Math.sqrt(this.win)); this.m = tri(u);
        if (press || u > BT.meterTimeoutSweeps / 2) {
          this.eP = cl((this.m - BT.powerSweet) / this.zoneP, -3, 3) * 0.25; this.powerAt = this.m;
          this.o.onLock?.('power', Math.abs(this.eP));
          if (this.lock === 'power') return this.finish();
          this.go('hook');
        }
        return null;
      }
      case 'hook': {
        const u = this.t / (BT.hookSweepSec * 2 * Math.sqrt(this.win)); this.m = tri(u + 0.1);
        if (press || u > BT.meterTimeoutSweeps / 2) {
          this.eH = cl((this.m - this.hookSweet) / this.zoneH, -3, 3) * 0.25;
          this.o.onLock?.('hook', Math.abs(this.eH));
          return this.finish();
        }
        return null;
      }
    }
    return null;
  }
  get hookSweet() { return 0.5; }
  nextPhase() { return this.lock === 'hook' ? 'hook' : 'power'; }
  easyErr() { return (this.m - 0.5) * 2; }
  finishEasy(e) {
    const z = BT.easyZone * this.win, k = Math.abs(e) < z * 0.5 ? 0 : (e - Math.sign(e) * z * 0.5);
    this.grade = Math.abs(e) < z * 0.5 ? 2 : Math.abs(e) < z ? 1 : 0;
    const I = { ...this.I, target: this.I.ideal + k * BT.easyErrM * 1.6 };
    return quant(lineThrow(I));
  }
  finish() {
    const worst = Math.max(Math.abs(this.eP) / 0.25, Math.abs(this.eH) / 0.25);
    this.grade = worst < 0.4 ? 2 : worst <= 1 ? 1 : 0;
    return execute(this.I, this.eP, this.eH, { help: this.o.help || 0 });
  }
  // What the autopilot presses.
  auto(wait = 0.5) {
    if (this.phase === 'aim') return { press: this.t > wait };
    if (this.t < 0.2) return {};
    const goal = this.phase === 'power' ? BT.powerSweet : 0.5;
    return { press: Math.abs(this.m - goal) < 0.035 };
  }
}
