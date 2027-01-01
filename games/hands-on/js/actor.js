import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { T, FX } from './tuning.js';
import { L, BODY, TABLE_Y } from './layout.js';
import { MUG, BALL, PULL } from './shapes.js';
import { POSES, padFingers, loosen, alignFrame } from './grasps.js';
import { handFrame } from './grip.js';
import { newPose } from './rig.js';
import { Hand, wait, tween, all, arrive, clock } from './hands.js';
import { Drone } from './drone.js';
import { xf, xfAt, copyXf, mulXf, mixXf, mirrorXf, clamp, lerp, damp, minJerk, smooth, easeOut, easeIn, easeInOut, Spring, Spring3, wobble, rng, approach } from './motion.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
export const OBJECTS = ['pad', 'mug', 'ball', 'drawer', 'lamp'];
export const emptyInput = () => ({ lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 });

/** An object transform plus the secondary motion applied while it is held. */
class Prop {
  constructor(home) {
    this.home = home; this.base = xf(home.pos, home.quat); this.xf = xf(home.pos, home.quat);
    this.off = new Spring3(T.holdSpringHz, T.holdDamping); this.rot = new Spring3(T.holdSpringHz, T.holdDamping);
    this.held = 0; this.heldGoal = 0; this.seed = 0;
  }
  update(dt, time) {
    this.held = damp(this.held, this.heldGoal, 5, dt);
    const o = this.off.step(dt), r = this.rot.step(dt);
    copyXf(this.xf, this.base);
    this.xf.pos.add(o);
    let rx = r.x, ry = r.y, rz = r.z;
    if (this.held > 0.001 && FX.idle) {
      const w = time * T.swayHz * 6.283, h = this.held;
      this.xf.pos.x += wobble(w, this.seed) * T.swayM * 1.6 * h;
      this.xf.pos.y += (Math.sin(time * T.breathHz * 6.283) * T.breathM * 1.5 + wobble(w * 1.3, this.seed + 1) * T.swayM) * h;
      this.xf.pos.z += wobble(w * 0.7, this.seed + 2) * T.swayM * 1.4 * h;
      rx += wobble(w * 0.9, this.seed + 5) * 0.012 * h; rz += wobble(w * 1.1, this.seed + 6) * 0.012 * h;
    }
    if (rx || ry || rz) this.xf.quat.premultiply(_q.setFromEuler(_e.set(rx, ry, rz)));
  }
  kick(x, y, z) { if (FX.weight) this.off.kick(x, y, z); }
  twist(x, y, z) { if (FX.followThrough) this.rot.kick(x, y, z); }
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler();

function* carry(prop, to, dur, { arc = null, ease = minJerk, rotEase = ease } = {}) {
  const from = xf(prop.base.pos, prop.base.quat);
  yield* tween(dur, u => {
    const tgt = typeof to === 'function' ? to() : to, e = ease(u);
    prop.base.pos.lerpVectors(from.pos, tgt.pos, e);
    if (arc) prop.base.pos.addScaledVector(arc, Math.sin(Math.PI * clamp(e)));
    prop.base.quat.slerpQuaternions(from.quat, tgt.quat, clamp(rotEase(u)));
  });
}

export class Actor {
  constructor(grasps, opts = {}) { this.opts = opts; this.init(grasps, opts); }
  /** Back to a fresh table, keeping the same object for whoever holds it. */
  resetAll() {
    const keep = { pov: this.pov, mouth: this.mouth, rumbleScale: this.rumbleScale, assist: this.assist, noFidget: this.noFidget };
    const G = this.G;
    for (const k of Object.keys(this)) if (k !== 'opts') delete this[k];
    this.init(G, this.opts); Object.assign(this, keep);
  }
  init(grasps, { seed = 1, lane = 0, autoCatch = false }) {
    this.G = grasps; this.rand = rng(seed); this.time = this.rand() * 20; this.seed = seed;
    this.autoCatch = autoCatch;
    this.events = [];
    this.input = emptyInput(); this.pad = emptyInput();
    this.holding = null; this.task = null; this.queued = null; this.phase = 'idle';
    this.look = V(0, TABLE_Y, -0.45); this.lookW = 0; this.lean = V(); this.leanGoal = V();
    this.idleT = 0; this.nextFidget = T.fidgetAfterSec;

    // ---- props
    const y0 = TABLE_Y;
    this.padProp = new Prop(xfAt(L.pad.x, y0 + L.pad.y, L.pad.z, L.pad.pitch, L.pad.yaw));
    this.mug = new Prop(xfAt(L.mug.x, y0 + 0.006, L.mug.z, 0, L.mug.yaw));
    this.ball = new Prop(xfAt(L.ball.x, y0 + L.ball.dish + BALL.r, L.ball.z, 0, L.ball.yaw ?? 0.5));
    for (const [i, p] of [this.padProp, this.mug, this.ball].entries()) p.seed = seed * 3 + i;
    this.ballSpin = new THREE.Quaternion(); this.ballVel = V(); this.ballState = 'rest';
    this.coffee = T.sipsPerMug; this.coffeeShown = 1; this.refill = 0; this.slosh = new Spring3(2.2, 0.15);
    this.glow = 0;

    // drawer
    this.caddy = xfAt(L.caddy.x, y0, L.caddy.z, 0, L.caddy.yaw);
    this.drawer = 0; this.drawerOpen = false; this.drawerXf = xf(); this.drawerRattle = new Spring(9, 0.4);
    this.updateDrawer();
    // switch
    this.swXf = xfAt(L.sw.x, y0 + (L.sw.y || 0), L.sw.z, 0, L.sw.yaw);
    this.lampOn = false; this.lamp = 0; this.rocker = new Spring(14, 0.5, 0);

    this.drone = new Drone(seed, lane);
    this.btn = { id: -1, t: 0, reach: 0, press: 0, fired: false };
    this.liveR = newPose(); this.liveL = newPose();

    // ---- hands
    this.hands = {};
    for (const side of [1, -1]) {
      const f = handFrame([L.rest.x, y0 + L.rest.y, L.rest.z], [-0.28, -0.06, -1], [0.22, 1, 0.05]);
      const home = side > 0 ? f : mirrorXf(xf(), f);
      const h = new Hand(side, home, POSES.table);
      h.home = home; h.restXf = xf(home.pos, home.quat);
      h.follow(h.restXf);
      this.hands[side > 0 ? 'R' : 'L'] = h;
    }
    this.R = this.hands.R; this.L = this.hands.L;

    // grip frames in object space
    this.gripR = grasps.pad.frame; this.gripL = mirrorXf(xf(), grasps.pad.frame);
    this.catchQueued = -1; this.streak = 0; this.tossT = 0; this.tossHit = 0; this.verdict = null; this.locked = null;
    this.current = null; this.ready = false; this.release = false; this.want = null; this.sipK = 0; this.rumble = 0;
    this.stats = { rings: 0, sparks: 0, catches: 0, perfects: 0, sips: 0, flips: 0 };
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  side(name) { return L[name].hand === 'L' ? this.L : this.R; }
  gripFor(hand, frame) { return hand.side > 0 ? frame : mirrorXf(xf(), frame); }

  // ------------------------------------------------------------ commands
  /** use(obj): pick up / operate. Returns false if refused. */
  use(obj) {
    if (!OBJECTS.includes(obj) && obj !== 'wave' && obj !== 'cheer') return false;
    this.idleT = 0;
    if (this.task) {
      if (this.holding === obj && this.ready) return this.primary();
      this.queued = { cmd: 'use', obj, t: this.time };
      if (this.holding && this.ready) this.release = true;
      return true;
    }
    this.start(obj);
    return true;
  }
  primary() {
    this.idleT = 0;
    if (this.holding === 'ball' && this.ballState === 'air') { this.catchQueued = this.time; return true; }
    if (this.holding === 'ball' && this.phase === 'toss' && this.tossT === 0 && !this.isRemote) return false; // still winding up
    if (this.holding === 'pad' && this.ready) return this.press(2);
    if (!this.holding) {
      if (this.task) { if (this.queued?.cmd !== 'use') this.queued = { cmd: 'primary', t: this.time }; return true; }
      return false;
    }
    if (!this.ready) { if (this.queued?.cmd !== 'use') this.queued = { cmd: 'primary', t: this.time }; return true; }
    this.want = 'primary';
    return true;
  }
  putDown() {
    this.idleT = 0;
    if (!this.holding) return false;
    this.release = true; return true;
  }
  press(id) {
    if (this.holding !== 'pad' || !this.ready) return false;
    if (this.btn.id >= 0 && this.btn.t < T.buttonReachSec + T.buttonHoldSec) return false;
    this.btn = { id, t: 0, reach: this.btn.id >= 0 ? this.btn.reach : 0, press: 0, fired: false };
    return true;
  }
  start(obj) {
    this.ready = false; this.release = false; this.want = null; this.current = obj;
    const gen = { pad: this.doPad, mug: this.doMug, ball: this.doBall, drawer: this.doDrawer, lamp: this.doLamp, wave: this.doWave, cheer: this.doCheer }[obj];
    this.task = gen.call(this);
    this.emit('start', { obj });
  }

  // ------------------------------------------------------------ shared motion
  reachDur(hand, to) { return clamp(T.reachBaseSec + hand.base.pos.distanceTo(to.pos) * T.reachSecPerM, T.reachMinSec, T.reachMaxSec); }

  /** Reach, pre-shape, approach and close on a grip attached to `target()`. */
  *grab(hand, target, grip, { delay = 0, from = V(0, 0.03, 0.03), partial = null } = {}) {
    if (delay) yield* wait(delay);
    const pre = xf(), off = from.clone();
    const preFn = () => { copyXf(pre, target()); pre.pos.add(off); return pre; };
    const dur = this.reachDur(hand, preFn());
    hand.freeGoal = 0.25;
    hand.go(preFn, dur, { arc: V(hand.side * 0.01, T.reachArcM, 0), anticipate: T.anticipateM, rotEase: u => minJerk(u * 1.15) });
    this.emit('reach', { side: hand.side });
    if (FX.preshape) { yield* wait(dur * 0.12); hand.shape(grip.pre, dur * T.preshapeLead); }
    yield* arrive(hand);
    hand.freeGoal = 0;
    hand.go(target, T.approachSec, { ease: u => smooth(u) });
    yield* wait(T.approachSec * 0.45);
    hand.shape(partial || grip.pose, T.gripCloseSec + T.approachSec * 0.4, T.gripStaggerSec);
    yield* arrive(hand);
    yield* wait(T.gripCloseSec * 0.6 + T.gripSettleSec);
  }
  *letGo(hand, grip, { away = V(0, 0.04, 0.04), home = true, delay = 0 } = {}) {
    if (delay) yield* wait(delay);
    const at = xf(hand.base.pos, hand.base.quat);
    hand.follow(at);
    hand.shape(grip.pre, T.releaseSec, T.gripStaggerSec * 0.6);
    yield* wait(T.releaseSec * 0.5);
    const back = xf(at.pos.clone().add(away), at.quat);
    hand.freeGoal = 0.4;
    hand.go(back, 0.16, { ease: easeOut });
    yield* wait(0.12);
    if (home) yield* this.goHome(hand);
  }
  restFor(hand) {
    copyXf(hand.restXf, hand.home);
    // keep clear of an open drawer
    if (this.drawerOpen && hand === this.side('caddy')) { hand.restXf.pos.x -= hand.side * 0.035; hand.restXf.pos.z += 0.06; hand.restXf.pos.y += 0.0; }
    return hand.restXf;
  }
  *goHome(hand) {
    this.restFor(hand);
    hand.freeGoal = 1; hand.poleGoal.set(0.55, -1, 0.25); hand.liftGoal = 0;
    const dur = T.retractSec;
    hand.go(hand.restXf, dur, { arc: V(0, 0.025, 0) });
    hand.shape(POSES.table, dur * 0.9);
    yield* wait(dur * 0.55); // later commands may cut the recovery short
  }
  attached(prop, grip) { const o = xf(); return () => mulXf(o, prop.xf, grip); }

  /** Idle in a hold until the player acts. Returns via this.want / this.release. */
  *holdLoop(onPrimary) {
    this.ready = true; this.phase = 'hold';
    if (this.queued?.cmd === 'primary') { if (this.time - this.queued.t < T.actionBufferSec + 1.2) this.want = 'primary'; this.queued = null; }
    if (this.queued?.cmd === 'use') { if (this.queued.obj === this.holding) { this.want = 'primary'; this.queued = null; } else this.release = true; }
    if (this.holding === 'pad') this.want = null;
    while (!this.release) {
      if (this.want === 'primary') {
        this.want = null; this.ready = false;
        yield* onPrimary();
        this.ready = true; this.phase = 'hold';
        if (this.queued?.cmd === 'primary') { if (this.time - this.queued.t < T.actionBufferSec) this.want = 'primary'; this.queued = null; }
        continue;
      }
      yield;
    }
    this.ready = false; this.release = false;
  }

  // ------------------------------------------------------------ controller
  padHoldXf(o = xf()) {
    const h = L.padHold;
    o.pos.set(h.x, h.y, h.z); o.quat.setFromEuler(_e.set(h.pitch, 0, 0, 'YXZ')); return o;
  }
  *doPad() {
    const G = this.G.pad, P = this.padProp;
    this.holding = 'pad'; this.phase = 'reach';
    this.focus(P.xf.pos, 0.5);
    const tR = this.attached(P, this.gripR), tL = this.attached(P, this.gripL);
    // fingers can't pass under a controller lying on the table: close halfway, finish while lifting
    const half = loosen(G.pose, 0.3);
    for (let k = 0; k < 10; k++) half[k] = G.pose[k] + (G.pre[k] - G.pose[k]) * 0.15;
    yield* all(
      this.grab(this.R, tR, G, { from: V(0.035, 0.04, 0.02), partial: half }),
      this.grab(this.L, tL, G, { from: V(-0.035, 0.04, 0.02), partial: half, delay: T.handStaggerSec }),
    );
    this.emit('grab', { obj: 'pad' });
    this.phase = 'lift';
    // tilt one edge up first, then lift
    const tip = xf(P.base.pos, P.base.quat); tip.pos.y += 0.035; tip.pos.z += 0.01;
    tip.quat.premultiply(_q.setFromEuler(_e.set(0.35, 0, 0.06)));
    this.R.shape(G.pose, 0.2, 0.02); this.L.shape(G.pose, 0.22, 0.02);
    P.heldGoal = 1;
    yield* carry(P, tip, 0.16, { ease: easeIn });
    this.emit('lift', { obj: 'pad' });
    this.R.drive(padFingers(G, this.liveR, 0, 0, 0), 0.15); this.L.drive(padFingers(G, this.liveL, 0, 0, 0), 0.15);
    this.powered = true; this.emit('power');
    this.drone.launch();
    this.focus(null);
    const hold = this.padHoldXf();
    yield* carry(P, hold, T.padLiftSec, { ease: u => 1 - (1 - u) ** 2.2, arc: V(0, 0.02, -0.01) });
    P.kick(0, T.liftDipMps * 0.6, 0.05); P.twist(0.5, 0, 0);
    this.emit('held', { obj: 'pad' });
    yield* this.holdLoop(function* () {});
    // put down
    this.phase = 'lower'; this.btn.id = -1; this.btn.reach = this.btn.press = 0;
    this.drone.land(); this.powered = false; this.emit('unpower');
    Object.assign(this.input, emptyInput());
    this.R.shape(G.pose, 0.15); this.L.shape(G.pose, 0.15);
    P.rot.to(0, 0, 0); P.off.to(0, 0, 0); P.heldGoal = 0;
    this.focus(P.home.pos, 0.4);
    const above = xf(P.home.pos, P.home.quat); above.pos.y += 0.03; above.quat.premultiply(_q.setFromEuler(_e.set(0.3, 0, 0)));
    yield* carry(P, above, T.padLowerSec, { arc: V(0, 0.015, 0) });
    this.R.shape(half, 0.14); this.L.shape(half, 0.14);
    yield* carry(P, P.home, 0.16, { ease: u => u * u });
    this.emit('place', { obj: 'pad' });
    P.twist(-0.25, 0, 0);
    this.holding = null; this.focus(null);
    yield* all(this.letGo(this.R, G, { away: V(0.04, 0.04, 0.03) }), this.letGo(this.L, G, { away: V(-0.04, 0.04, 0.03), delay: 0.04 }));
  }

  updatePad(dt) {
    const live = this.holding === 'pad' && this.ready, I = this.input, S = this.pad;
    for (const k of ['lx', 'ly', 'rx', 'ry']) {
      const g = live ? I[k] : 0;
      S[k] = damp(S[k], g, Math.abs(g) > Math.abs(S[k]) ? T.stickRiseRate : T.stickFallRate, dt);
    }
    for (const k of ['lt', 'rt']) {
      const g = live ? I[k] : 0, before = S[k];
      S[k] = approach(S[k], g, (g > S[k] ? T.triggerRiseRate : T.triggerFallRate) * dt);
      if (before < 0.5 && S[k] >= 0.5) { this.emit('trigger', { k }); this.padProp.kick(0, -T.padTriggerKickMps, T.padTriggerKickMps); this.padProp.twist(0, 0, (k === 'rt' ? -1 : 1) * 0.3); }
    }
    const b = this.btn;
    if (b.id >= 0) {
      b.t += dt;
      const a = T.buttonReachSec, h = a + T.buttonHoldSec, e = h + T.buttonReturnSec;
      b.reach = b.t < a ? Math.max(b.reach, smooth(b.t / a)) : b.t < h + 0.05 ? 1 : 1 - smooth((b.t - h - 0.05) / T.buttonReturnSec);
      b.press = b.t < a ? smooth((b.t - a * 0.6) / (a * 0.4)) : b.t < h ? 1 : 1 - smooth((b.t - h) / 0.06);
      if (!b.fired && b.t >= a) {
        b.fired = true; this.emit('button', { id: b.id }); this.padProp.kick(0.004, -0.03, 0);
        if (this.drone.trick(b.id)) this.stats.flips++;
      }
      if (b.t > e + 0.05) { b.id = -1; b.reach = b.press = 0; }
    }
    if (this.holding === 'pad' && this.powered) {
      padFingers(this.G.pad, this.liveR, S.rx, S.ry, S.rt, b.id, b.reach, b.press);
      padFingers(this.G.pad, this.liveL, -S.lx, S.ly, S.lt);
      if (live) {
        const k = T.padTiltPerStickRad;
        this.padProp.rot.to(-S.ly * k * 0.6 - (S.rt + S.lt) * 0.02, -S.lx * k * 0.4, -S.lx * k - S.rx * k * 0.4);
        this.padProp.off.to(S.lx * 0.008, (S.rt - S.lt) * 0.006, -S.ly * 0.006);
      }
    }
    this.glow = damp(this.glow, this.powered ? 1 : 0, this.powered ? 6 : 4, dt);
  }

  // ------------------------------------------------------------ mug
  mugHoldXf() {
    const h = L.mugHold;
    return xfAt(h.x, h.y, h.z, 0, L.mug.holdYaw ?? -0.55);
  }
  *doMug() {
    const G = this.G.mug, P = this.mug, hand = this.R;
    this.holding = 'mug'; this.phase = 'reach'; this.focus(P.xf.pos, 0.5);
    if (this.coffee <= 0 && !this.isRemote) { this.coffee = T.sipsPerMug; this.refill = 0; this.emit('refill'); }
    const away = V(0.3, 0.5, 1).normalize().applyQuaternion(P.xf.quat).multiplyScalar(0.05);
    yield* this.grab(hand, this.attached(P, G.frame), G, { from: away });
    this.emit('grab', { obj: 'mug' });
    this.phase = 'lift';
    const up = xf(P.base.pos, P.base.quat); up.pos.y += 0.03;
    P.heldGoal = 1;
    yield* carry(P, up, 0.14, { ease: easeIn });
    this.emit('lift', { obj: 'mug' });
    this.focus(null);
    hand.poleGoal.set(0.8, -1, 0.1);
    yield* carry(P, this.mugHoldXf(), T.mugLiftSec, { ease: u => 1 - (1 - u) ** 2.4, arc: V(0.01, 0.03, 0) });
    P.kick(0, -T.liftDipMps * 0.5, 0.04); this.slosh.kick(0.6, 0, 1.2);
    this.emit('held', { obj: 'mug' });
    yield* this.holdLoop(() => this.sip());
    this.phase = 'lower'; P.heldGoal = 0; this.focus(P.home.pos, 0.4);
    hand.poleGoal.set(0.55, -1, 0.25);
    const above = xf(P.home.pos, P.home.quat); above.pos.y += 0.025;
    yield* carry(P, above, T.mugLiftSec, { arc: V(0, 0.03, 0) });
    yield* carry(P, P.home, 0.14, { ease: u => u * u });
    this.emit('place', { obj: 'mug' }); this.slosh.kick(0.8, 0, 0.5);
    this.holding = null; this.focus(null);
    if (this.coffee < T.sipsPerMug) this.refill = T.refillSec;
    yield* this.letGo(hand, G, { away });
  }
  sipXf(tilt) {
    // Place the near rim of the mug at the lips.
    const yaw = L.mug.sipYaw ?? -0.35;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ'));
    // rim point on the side facing the mouth (+z in seat space)
    const rimLocal = V(0, 0, MUG.r).applyAxisAngle(UP, -yaw); rimLocal.y = MUG.h;
    const mouth = this.mouth ? this.mouth.clone() : V(...BODY.mouth).add(this.lean);
    // first person: cheat the lips down and forward so the mug doesn't swallow the view
    if (this.pov) { mouth.y -= 0.04; mouth.z -= 0.1; mouth.x += 0.01; } else { mouth.z -= 0.012; mouth.y -= 0.004; }
    return xf(mouth.sub(rimLocal.applyQuaternion(q)), q);
  }
  *sip() {
    const P = this.mug;
    if (this.coffee <= 0) {
      this.emit('refuse', { obj: 'mug', why: 'empty' });
      // a doubtful little shake
      P.twist(0, 0, 2.2); yield* wait(0.12); P.twist(0, 0, -2.2); yield* wait(0.25);
      return;
    }
    this.phase = 'sip'; this.emit('sipStart');
    const empty = 1 - this.coffee / T.sipsPerMug;
    const tilt = (this.pov ? 0.42 : 0.6) + empty * 0.35;
    this.R.poleGoal.set(1, -0.7, -0.1);
    P.heldGoal = 0.3;
    this.sipK = 0;
    yield* all(carry(P, this.sipXf(0.25), T.sipRaiseSec, { arc: V(0, 0.01, -0.02) }), tween(T.sipRaiseSec, u => { this.sipK = smooth(u) * 0.5; }));
    yield* all(carry(P, this.sipXf(tilt), 0.3, { ease: smooth }), tween(0.3, u => { this.sipK = 0.5 + 0.5 * smooth(u); }));
    this.coffee--; this.stats.sips++;
    this.emit('sip', { left: this.coffee });
    yield* carry(P, this.sipXf(tilt + 0.12), T.sipHoldSec, { ease: smooth });
    this.R.poleGoal.set(0.8, -1, 0.1);
    P.heldGoal = 1;
    yield* all(carry(P, this.mugHoldXf(), T.sipLowerSec, { arc: V(0, 0, -0.02) }), tween(T.sipLowerSec, u => { this.sipK = 1 - smooth(u * 1.3); }));
    this.sipK = 0;
    P.kick(0, -0.06, 0); this.slosh.kick(0, 0, -1.5);
  }

  // ------------------------------------------------------------ ball
  ballHoldXf(dy = 0, dz = 0) {
    // palm up: roll the overhand pickup frame over
    const h = L.ballHold, s = this.ballHand.side;
    // first person tips the palm toward the eye so the fingers read; others hold it flatter
    const q = new THREE.Quaternion().setFromEuler(this.pov ? new THREE.Euler(0.2, s * 0.35, s * (Math.PI - 0.3), 'YXZ') : new THREE.Euler(-0.2, s * 0.45, s * (Math.PI - 0.2), 'YXZ'));
    return this.pov ? xf(V(h.x * s, h.y + dy, h.z + dz), q) : xf(V(0.1 * s, h.y - 0.02 + dy, h.z + 0.04 + dz), q);
  }
  *doBall() {
    const G = this.G.ball, P = this.ball, hand = (this.ballHand = this.side('ball')), s = hand.side;
    this.holding = 'ball'; this.phase = 'reach'; this.focus(P.xf.pos, 0.5);
    const grip = this.gripFor(hand, G.frame);
    this.ballGrip = grip;
    hand.poleGoal.set(0.35, -1, 0.4);
    yield* this.grab(hand, this.attached(P, grip), G, { from: V(0, 0.05, 0.02) });
    this.emit('grab', { obj: 'ball' }); this.ballState = 'held';
    this.phase = 'lift'; P.heldGoal = 1;
    const up = xf(P.base.pos, P.base.quat); up.pos.y += 0.05;
    yield* carry(P, up, 0.15, { ease: easeIn });
    this.emit('lift', { obj: 'ball' }); this.focus(null);
    hand.poleGoal.set(0.5, -1, 0.1);
    yield* carry(P, this.ballHoldXf(), 0.6, { ease: u => 1 - (1 - u) ** 2.2, rotEase: easeInOut, arc: V(s * 0.03, 0.04, 0) });
    P.kick(0, -0.06, 0);
    this.emit('held', { obj: 'ball' });
    this.streak = 0;
    yield* this.holdLoop(() => this.toss());
    this.phase = 'lower'; P.heldGoal = 0; this.focus(P.home.pos, 0.4);
    const above = xf(P.home.pos, P.home.quat); above.pos.y += 0.03;
    yield* carry(P, above, 0.55, { arc: V(s * 0.02, 0.04, 0) });
    yield* carry(P, P.home, 0.13, { ease: u => u * u });
    this.emit('place', { obj: 'ball' }); this.ballState = 'rest';
    this.holding = null; this.focus(null);
    yield* this.letGo(hand, G, { away: V(0, 0.05, 0.03) });
  }
  *toss() {
    const G = this.G.ball, P = this.ball, hand = this.ballHand;
    this.phase = 'toss';
    for (;;) {
      P.heldGoal = 0;
      this.catchQueued = -1; this.tossT = 0; this.locked = null; this.fumbled = false; if (!this.isRemote) this.verdict = null;
      this.emit('windup');
      yield* carry(P, this.ballHoldXf(-T.tossWindupM, 0.01), T.tossWindupSec, { ease: easeInOut });
      const g = (2 * T.tossHeightM) / (T.tossApexSec ** 2), v0 = g * T.tossApexSec;
      yield* carry(P, this.ballHoldXf(0.03, -0.01), T.tossDriveSec, { ease: u => u * u });

      // Release: from here the hand follows its own carrier and the ball flies free.
      const carrier = xf(P.xf.pos, P.xf.quat), start = xf(carrier.pos, carrier.quat), hT = xf();
      hand.follow(() => mulXf(hT, carrier, this.ballGrip));
      hand.shape(G.pre, 0.08);
      P.off.reset(); P.rot.reset(); copyXf(P.base, carrier); copyXf(P.xf, carrier);
      this.ballState = 'air';
      const drift = this.autoCatch || this.isRemote ? 0 : T.tossDriftM * Math.min(1, 0.4 + this.streak / 5);
      const land = this.ballHoldXf();
      land.pos.x += (this.rand() - 0.5) * 2 * drift; land.pos.z += (this.rand() - 0.5) * drift;
      const dy = land.pos.y - start.pos.y, tHit = (v0 + Math.sqrt(v0 * v0 - 2 * g * dy)) / g;
      this.ballVel.set((land.pos.x - start.pos.x) / tHit, v0, (land.pos.z - start.pos.z) / tHit);
      this.tossT = 0; this.tossHit = tHit;
      this.emit('toss', { flight: tHit });
      const follow = this.ballHoldXf(0.05, -0.015);
      let t = 0, verdict = null, opened = false;
      while (!verdict || t < tHit) {
        t += clock.dt; this.tossT = t;
        const hold = this.isRemote && !verdict && t > tHit; // wait in the palm for the owner's verdict
        if (!hold) {
          this.ballVel.y -= g * clock.dt;
          P.base.pos.addScaledVector(this.ballVel, clock.dt);
          this.ballSpin.premultiply(_q.setFromAxisAngle(SPIN_AXIS, 9 * clock.dt));
        }
        if (t < 0.12) mixXf(carrier, start, follow, easeOut(t / 0.12));
        else {
          if (!opened) { opened = true; hand.shape(G.cradle, 0.2); }
          mixXf(carrier, follow, land, minJerk((t - 0.12) / (tHit - 0.2)));
        }
        if (!verdict) {
          const toGo = tHit - t;
          if (this.isRemote) verdict = this.verdict || (toGo < -1.5 ? 'good' : null);
          else if (this.autoCatch || this.assist) { if (toGo <= 0) verdict = 'good'; }
          else {
            if (this.catchQueued >= 0) {
              this.catchQueued = -1;
              verdict = judgeCatch(toGo);
              if (!verdict) { this.fumbled = true; this.emit('early'); }
              else if (this.fumbled) verdict = 'good'; // mashing still catches, never perfectly
            }
            if (!verdict && toGo < -T.catchLateSec) verdict = 'miss';
            // after the ideal moment the ball sinks into the palm while a late press can still save it
            if (!verdict && toGo < 0) { P.base.pos.y = Math.max(P.base.pos.y, land.pos.y - 0.03); this.ballVel.multiplyScalar(0.8); }
          }
          if (verdict) { this.locked = verdict; this.emit('verdict', { grade: verdict }); if (verdict !== 'miss' && t < tHit) hand.shape(G.cradle, 0.05); }
        }
        if (!verdict || t < tHit) yield;
      }
      this.verdict = null;
      if (verdict === 'miss') { yield* this.dropBall(carrier, g); return; }

      // Absorb the catch, blending away any small gap left by a late press.
      copyXf(hand.base, mulXf(hT, carrier, this.ballGrip));
      hand.go(this.attached(P, this.ballGrip), 0.05, { ease: smooth });
      this.ballState = 'held';
      hand.shape(G.pose, 0.07, 0.015);
      this.streak++; this.stats.catches++; if (verdict === 'perfect') this.stats.perfects++;
      this.emit('catch', { grade: verdict, streak: this.streak });
      const low = this.ballHoldXf(-0.035, 0); low.pos.x = land.pos.x; low.pos.z = land.pos.z;
      yield* carry(P, low, 0.09, { ease: easeOut });
      P.heldGoal = 1;
      let again = false;
      const from = xf(P.base.pos, P.base.quat), home = this.ballHoldXf();
      for (let rt = 0; rt < 0.24; rt += clock.dt) {
        mixXf(P.base, from, home, easeInOut(rt / 0.24));
        if (this.queued?.cmd === 'primary' && !this.release) { this.queued = null; again = true; break; }
        yield;
      }
      if (!again) { copyXf(P.base, home); this.tossT = 0; return; }
    }
  }
  *dropBall(carrier, g) {
    const G = this.G.ball, P = this.ball, hand = this.ballHand;
    const lost = this.streak;
    this.streak = 0; this.ballState = 'loose'; this.phase = 'drop';
    this.emit('miss', { streak: lost });
    hand.shape(G.pose, 0.08);
    const fumble = xf(carrier.pos, carrier.quat); fumble.pos.y -= 0.03;
    const from = xf(carrier.pos, carrier.quat);
    // the ball glances off the fingers toward its dish
    const floor = TABLE_Y + BALL.r;
    let bounces = 0, t = 0;
    const target = P.home.pos;
    const aim = (tt) => { this.ballVel.x = (target.x - P.base.pos.x) / tt; this.ballVel.z = (target.z - P.base.pos.z) / tt; };
    P.base.pos.y = Math.max(P.base.pos.y, floor + 0.01);
    this.ballVel.y = 0.7;
    const tFall = (this.ballVel.y + Math.sqrt(this.ballVel.y ** 2 + 2 * g * Math.max(0.001, P.base.pos.y - floor))) / g;
    aim(tFall * 1.9);
    hand.shape(POSES.open, 0.25);
    while (t < 3) {
      t += clock.dt;
      mixXf(carrier, from, fumble, easeOut(t / 0.2));
      this.ballVel.y -= g * clock.dt; P.base.pos.addScaledVector(this.ballVel, clock.dt);
      if (P.base.pos.y < floor && this.ballVel.y < 0) {
        P.base.pos.y = floor; const sp = -this.ballVel.y;
        this.emit('bounce', { speed: sp });
        this.ballVel.y = sp * T.ballBounce; bounces++;
        if (bounces >= 3 || this.ballVel.y < 0.4) break;
        aim((2 * this.ballVel.y) / g * (bounces === 1 ? 1.6 : 1));
      }
      yield;
    }
    // roll home into the dish
    const a = P.base.pos.clone();
    yield* tween(0.35, u => { P.base.pos.lerpVectors(a, target, easeOut(u)); P.base.pos.y += Math.sin(Math.PI * u) * 0.02; });
    copyXf(P.base, P.home); this.ballState = 'rest';
    this.emit('place', { obj: 'ball', soft: true });
    this.holding = null; this.release = true;
    const at = xf(hand.base.pos, hand.base.quat); hand.follow(at);
    yield* this.goHome(hand);
  }

  // ------------------------------------------------------------ drawer
  updateDrawer() {
    const z = L.caddy.d / 2 + PULL.gap + this.drawer * T.drawerTravelM + this.drawerRattle.x;
    mulXf(this.drawerXf, this.caddy, xfAt(0, L.caddy.drawerY, z));
  }
  *doDrawer() {
    const G = this.G.pull, hand = this.side('caddy');
    const grip = this.gripFor(hand, G.frame), o = xf();
    const target = () => mulXf(o, this.drawerXf, grip);
    this.phase = 'reach'; this.focus(this.drawerXf.pos, 0.5);
    const fwd = V(0, 0, 1).applyQuaternion(this.caddy.quat);
    const away = fwd.clone().multiplyScalar(0.03).add(V(0, 0.05, 0));
    this.leanGoal.set(this.caddy.pos.x * 0.12, -0.01, -0.05);
    yield* this.grab(hand, target, G, { from: away });
    this.emit('grab', { obj: 'drawer' });
    const opening = !this.drawerOpen; this.phase = 'pull';
    this.emit(opening ? 'drawerOpen' : 'drawerClose');
    // a tiny tug against static friction, then the slide
    if (opening) {
      yield* tween(0.08, u => { this.drawer = 0.03 * u; });
      yield* tween(T.drawerPullSec, u => { this.drawer = lerp(0.03, 1, minJerk(u)); });
      this.drawerRattle.v = 0.12;
    } else {
      yield* tween(T.drawerPushSec, u => { this.drawer = 1 - (u < 1 ? u * u * (1.6 - 0.6 * u) : 1); });
      this.drawer = 0; this.drawerRattle.v = 0.25;
    }
    this.drawerOpen = opening;
    this.emit('drawerDone', { open: opening });
    hand.offset.kick(fwd.x * 0.05, 0, fwd.z * 0.05);
    yield* wait(opening ? 0.25 : 0.1);
    this.leanGoal.set(0, 0, 0); this.focus(null);
    yield* this.letGo(hand, G, { away });
  }

  // ------------------------------------------------------------ switch
  switchPoint(depth = 0) {
    // contact point and normal on the rocker
    const n = V(0, Math.cos(L.sw.tilt), Math.sin(L.sw.tilt));
    const along = V(0, Math.sin(L.sw.tilt), -Math.cos(L.sw.tilt)); // toward the top of the rocker
    const p = V(0, L.sw.h, 0).addScaledVector(along, this.lampOn ? -0.011 : 0.011).addScaledVector(n, 0.006 - depth);
    return { p: p.applyQuaternion(this.swXf.quat).add(this.swXf.pos), n: n.applyQuaternion(this.swXf.quat) };
  }
  *doLamp() {
    const G = this.G.press, hand = this.side('sw'), s = hand.side;
    const { p, n } = this.switchPoint();
    // come in along the forearm with a level wrist; the angled index finger does the pressing
    const fwd = V(p.x - BODY.shoulder[0] * s * 1.3, 0, p.z - BODY.shoulder[2]).normalize();
    fwd.lerp(V(-n.x, 0, -n.z).normalize(), 0.4).normalize(); fwd.y = 0.12; fwd.normalize();
    const upv = V(0.3 * s, 1, 0.1).normalize();
    const f = handFrame([0, 0, 0], fwd.toArray(), upv.toArray());
    const tip = G.tip.clone(); tip.x *= s;
    const at = (d, lift = 0) => xf(p.clone().addScaledVector(n, d).addScaledVector(fwd, -lift).sub(tip.clone().applyQuaternion(f.quat)), f.quat);
    this.phase = 'reach'; this.focus(p, 0.5);
    this.leanGoal.set(p.x * 0.15, 0.02, -0.09);
    const hover = at(0.03, 0.02);
    const dur = this.reachDur(hand, hover);
    hand.freeGoal = 0.2;
    hand.poleGoal.set(1, -0.35, 0.3); hand.liftGoal = 1;
    hand.go(hover, dur, { arc: V(0, T.reachArcM * 1.4, 0), anticipate: T.anticipateM });
    this.emit('reach', { side: s });
    yield* wait(dur * 0.15); hand.shape(G.hover, dur * 0.6);
    yield* arrive(hand);
    hand.freeGoal = 0;
    // cock the finger back a touch, then strike
    hand.go(at(0.045, 0.012), 0.08, { ease: easeOut }); yield* arrive(hand);
    this.phase = 'press';
    hand.go(at(0.0), T.pressSec, { ease: easeIn }); hand.shape(G.pose, T.pressSec);
    yield* arrive(hand);
    this.lampOn = !this.lampOn; this.rocker.target = this.lampOn ? 1 : 0;
    this.emit('switch', { on: this.lampOn });
    hand.go(at(-0.004), 0.03, { ease: easeOut }); hand.shape(G.pushed, 0.04);
    yield* wait(T.pressHoldSec);
    hand.go(at(0.04, 0.02), 0.16, { ease: easeOut }); hand.shape(G.hover, 0.12);
    yield* wait(0.14);
    this.leanGoal.set(0, 0, 0); this.focus(null);
    yield* this.goHome(hand);
  }

  // ------------------------------------------------------------ gestures
  *doWave() {
    const hand = this.R; this.phase = 'wave';
    const base = this.pov ? handFrame([0.15, 0.98, -0.46], [0.1, 1, -0.3], [0.2, 0.25, 1]) : handFrame([0.24, 1.1, -0.3], [0.15, 1, -0.1], [0.25, 0.1, 1]);
    const o = xf(base.pos, base.quat); let t = 0;
    const fn = () => { o.quat.copy(base.quat).premultiply(_q.setFromAxisAngle(_z, Math.sin(t * 11) * 0.32)); o.pos.copy(base.pos); o.pos.x -= Math.sin(t * 11) * 0.02; return o; };
    hand.freeGoal = 0.6; hand.poleGoal.set(1, -1, 0);
    hand.go(fn, 0.4, { arc: V(0.03, 0, 0) }); hand.shape(POSES.open, 0.3);
    this.emit('wave');
    yield* arrive(hand);
    yield* tween(1.15, (u, tt) => { t = tt; });
    yield* this.goHome(hand);
  }
  *doCheer() {
    const hand = this.R; this.phase = 'cheer';
    // stand the thumb upright with the knuckles turned three-quarters to the viewer
    const f = alignFrame([0, 0, -0.06], this.pov ? [0.13, 1.02, -0.44] : [0.14, 1.05, -0.36], this.G.thumbDir, [0, 1, -0.1], [0, 1, 0], [0.9, 0, 0.4]);
    hand.freeGoal = 0.6;
    hand.go(f, 0.38, { arc: V(0.02, 0.03, 0) }); hand.shape(POSES.thumbsUp, 0.3);
    this.emit('cheer');
    yield* arrive(hand);
    hand.offset.kick(0, 0.25, 0);
    yield* wait(0.9);
    yield* this.goHome(hand);
  }

  /** Jump straight to a resting table state (late joiners, resets). */
  setTable({ lamp = this.lampOn, drawer = this.drawerOpen, coffee = this.coffee } = {}) {
    this.lampOn = !!lamp; this.lamp = lamp ? 1 : 0; this.rocker.reset(lamp ? 1 : 0);
    this.drawerOpen = !!drawer; this.drawer = drawer ? 1 : 0; this.updateDrawer();
    this.coffee = coffee; this.coffeeShown = coffee / T.sipsPerMug; this.refill = 0;
    for (const h of [this.R, this.L]) { this.restFor(h); if (!this.task) { h.follow(h.restXf); copyXf(h.base, h.restXf); h.prev.copy(h.restXf.pos); } }
  }
  clearInput() { this.queued = null; this.want = null; this.catchQueued = -1; Object.assign(this.input, emptyInput()); }

  focus(p, w = 0.5) { if (p) { this.look.copy(p); this.lookW = w; } else this.lookW = 0; }

  // ------------------------------------------------------------ idle fidgets
  *fidget() {
    const kind = Math.floor(this.rand() * 3), hand = this.rand() < 0.5 ? this.R : this.L;
    this.fidgeting = hand;
    if (kind === 0) { // drum the fingers, pinky first
      for (let r = 0; r < 2; r++) yield* tween(0.7, u => {
        for (let d = 1; d < 5; d++) { const k = clamp((u * 1.6 - (4 - d) * 0.18) / 0.5); hand.extra[d] = -Math.sin(Math.PI * k) * 0.35; }
      });
    } else if (kind === 1) { // lift and stretch
      const up = xf(hand.home.pos, hand.home.quat); up.pos.y += 0.07; up.pos.z -= 0.03;
      up.quat.premultiply(_q.setFromEuler(_e.set(0.5, 0, -hand.side * 0.5)));
      hand.go(up, 0.6); hand.shape(POSES.spread, 0.6, 0.05);
      yield* wait(1.1);
      hand.shape(POSES.fist, 0.35, 0.04); yield* wait(0.6);
      hand.go(hand.restXf, 0.6); hand.shape(POSES.table, 0.5); yield* wait(0.6);
    } else { // turn the hand over and glance at the palm
      const up = xf(hand.home.pos, hand.home.quat); up.pos.y += 0.11; up.pos.x *= 0.7; up.pos.z -= 0.06;
      up.quat.premultiply(_q.setFromEuler(_e.set(0.5, 0, hand.side * 2.4, 'XYZ')));
      hand.go(up, 0.7, { arc: V(0, 0.02, 0) }); hand.shape(POSES.rest, 0.6);
      yield* wait(1.0);
      yield* tween(0.8, u => { for (let d = 1; d < 5; d++) hand.extra[d] = Math.sin(Math.PI * clamp(u * 1.5 - d * 0.12)) * 0.5; });
      yield* wait(0.3);
      hand.go(hand.restXf, 0.7); hand.shape(POSES.table, 0.6); yield* wait(0.7);
    }
  }
  stopFidget() {
    if (!this.fid) return;
    this.fid = null; const h = this.fidgeting; h.extra.fill(0);
    h.go(h.restXf, 0.4); h.shape(POSES.table, 0.35);
  }

  // ------------------------------------------------------------ step
  update(dt) {
    clock.dt = dt;
    this.time += dt;
    if (this.task) {
      if (this.fid) this.stopFidget();
      if (this.task.next().done) {
        this.task = null; this.current = null; this.phase = 'idle'; this.ready = false; this.holding = null; this.release = false;
        this.emit('idle');
        const q = this.queued; this.queued = null;
        if (q && q.cmd === 'use') this.start(q.obj);
      }
    } else if (FX.idle) {
      this.idleT += dt;
      if (this.fid) { if (this.fid.next().done) { this.fid = null; this.fidgeting.extra.fill(0); } }
      else if (this.idleT > this.nextFidget && !this.noFidget) { this.fid = this.fidget(); this.idleT = 0; this.nextFidget = T.fidgetEverySec * (0.7 + this.rand() * 0.6); }
    }
    this.updatePad(dt);
    this.drone.update(dt, this.pad);
    for (const e of this.drone.events) {
      if (e === 'ring') { this.stats.rings++; this.rumble = 0.25; }
      if (e === 'spark') { this.stats.sparks++; this.rumble = 0.12; }
      if (e === 'pulse') this.rumble = 0.2;
      this.emit(e);
    }
    this.drone.events.length = 0;
    if (this.rumble > 0) { this.rumble -= dt; }

    // props
    if (this.refill > 0 && this.holding !== 'mug' && !this.isRemote) { this.refill -= dt; if (this.refill <= 0) { this.refill = 0; this.coffee = T.sipsPerMug; this.emit('refill'); } }
    this.coffeeShown = damp(this.coffeeShown, this.coffee / T.sipsPerMug, 3, dt);
    this.slosh.step(dt);
    this.lamp = approach(this.lamp, this.lampOn ? 1 : 0, dt / T.lampFadeSec);
    this.rocker.step(dt); this.drawerRattle.step(dt); this.updateDrawer();
    this.lean.lerp(this.leanGoal, 1 - Math.exp(-4 * dt));
    for (const p of [this.padProp, this.mug, this.ball]) p.update(dt, this.time);
    if (this.rumble > 0 && this.holding === 'pad') this.padProp.xf.pos.y += Math.sin(this.time * 190) * T.rumbleM * (this.rumbleScale ?? 1);
    this.R.update(dt, this.time); this.L.update(dt, this.time);
  }
}
const _z = V(0, 0, 1), SPIN_AXIS = V(1, 0.3, 0.2).normalize();

/** Judge a catch press `toGo` seconds before the ball lands (negative = late). */
export function judgeCatch(toGo) {
  if (toGo > T.catchWindowSec || toGo < -T.catchLateSec) return null;
  return Math.abs(toGo) <= T.catchPerfectSec ? 'perfect' : 'good';
}
