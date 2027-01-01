// Turns one fighter's simulation state into a pose every frame.
import { Pose, Skeleton, TI, LOWER } from './anim.js';
import { ST } from './consts.js';
import { FEEL } from './tuning.js';
import { POSES } from './poses.js';
import { qaxis, qmul, qrot, qslerp, mix3, add, scale, sub } from './math.js';
import { clamp, damp, lerp, smooth } from './noise.js';

const D2R = Math.PI / 180;
const REACTS = ['hitHead', 'hitBody', 'hitSpin', 'stagger', 'hitUp', 'hitDown'];
const HELD = ['stand', 'kneel', 'tense', 'lie', 'dash', 'hover', 'crossed', 'strike', 'hitDown'];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class Animator {
  constructor(book, model, height, seed = 0) {
    this.book = book; this.lib = book.lib; this.seed = seed;
    this.cur = new Pose(); this.from = new Pose(); this.tgt = new Pose(); this.tmp = new Pose(); this.base = new Pose();
    this.key = ''; this.fade = 1; this.fadeDur = 0.1; this.clock = seed * 1.37; this.gait = 0;
    this.yaw = 0; this.lean = 0; this.bank = 0; this.tilt = 0; this.spin = 0; this.lookYaw = 0; this.lookPitch = 0;
    this.q = [0, 0, 0, 1]; this.pos = [0, 0, 0]; this.expr = [0, 0]; this.first = true; this.serial = -1; this.move = null; this.airW = 0;
    this.override = null; this.groundT = 0; this.flinch = 0; this.limb = 'handR'; this.striking = 0;
    this.setModel(model, height);
  }
  setModel(model, height) {
    this.model = model; this.sk = new Skeleton(model.ch); this.height = height;
    this.scale = height / model.ch.height;
  }

  go(key, dur = FEEL.blendSec) {
    if (key === this.key) return false;
    this.key = key;
    if (this.first) { this.fade = 1; return true; }
    this.from.copy(this.cur); this.fade = 0; this.fadeDur = Math.max(0.001, dur);
    return true;
  }

  idle(air, calm, out) {
    const b = this.book, w = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
    if (air) { out.copy(b.pose(calm ? 'hoverCalm' : 'hover')); if (!calm) out.blend(b.pose('float'), w * 0.8); }
    else if (calm) { if (this.lib.has('idle') && b.defs.stand === POSES.stand) { this.lib.sample('idle', this.clock, out); out.fist[0] = out.fist[1] = 0.5; } else out.copy(b.pose('stand')); }
    else if (this.lib.has('stance') && b.defs.ready === POSES.ready) this.lib.sample('stance', this.clock, out);
    else out.copy(b.pose('ready'));
    return out;
  }

  /** Replace standing legs with hanging ones while airborne. */
  airLegs(out, w = 1) {
    if (w <= 0) return;
    const keep = [out.fist[0], out.fist[1], out.point];
    out.blend(this.book.pose(this.seed % 2 ? 'float' : 'hover'), w, LOWER);
    out.root[1] = lerp(out.root[1], 1, w);
    out.fist[0] = keep[0]; out.fist[1] = keep[1]; out.point = keep[2];
  }

  moveFor(f, content, air) {
    const mv = content.moveList[f.mv];
    const name = (air && mv?.airAnim) || mv?.anim || content.names.anim[f.anim] || 'jab';
    let m = this.book.pick(name, f.serial, air);
    if (m.alt && f.serial & 1 && this.book.mdefs[m.name + 'L']) m = this.book.move(m.name + 'L');
    return { m, mv };
  }

  /** f: fighter view; pos: interpolated centre; ctx: {content, calm, lookAt} */
  update(f, pos, dt, ctx) {
    const b = this.book, out = this.tgt, st = f.state, t = f.t;
    const frozen = f.frozen > 0;
    const adt = frozen ? 0 : dt;
    this.clock += adt;
    const hs = Math.hypot(f.vx, f.vz), sp = Math.hypot(f.vx, f.vy, f.vz);
    const air = f.flying > 0 || (!f.grounded && st !== ST.down && st !== ST.getup && ctx.alt > 0.6);
    if (this.first) { this.yaw = f.yaw; this.airW = air ? 1 : 0; }
    this.airW += ((air ? 1 : 0) - this.airW) * damp(10, dt);
    const fresh = f.serial !== this.serial; this.serial = f.serial;

    let lean = 0, bank = 0, tilt = 0, shout = 0, grit = 0.25, look = 0, wantYaw = f.yaw, turnK = 18, jitter = 0;
    this.striking = 0;
    const rel = wrap(Math.atan2(f.vx, f.vz) - this.yaw);
    const fwd = Math.cos(rel), side = Math.sin(rel);

    if (fresh && (st === ST.strike || st === ST.lunge || st === ST.windup || st === ST.cast || st === ST.beamCharge || st === ST.beam || st === ST.finisher || st === ST.rush)) {
      this.fromLunge = this.prev === ST.lunge; this.fromWind = this.prev === ST.windup;
      const keep = this.move && this.moveMv === f.mv && (this.prev === ST.lunge || this.prev === ST.windup || this.prev === ST.beamCharge);
      if (!keep) { const r = this.moveFor(f, ctx.content, air); this.move = r.m; this.mv = r.mv; this.moveMv = f.mv; }
      this.limb = this.move.limb;
    }
    const M = this.move ?? b.move('punch'), mv = this.mv ?? { startup: 0.1, active: 0.1, recover: 0.3, ticks: 1, kind: 'melee' };
    const legsFree = !(M.limb || '').startsWith('foot') && !(M.limb || '').startsWith('shin') && !M.airborne;

    const cycle = (time, endAt) => {
      if (M.end && endAt !== undefined && time > endAt - 0.16) {
        const k = clamp((time - (endAt - 0.16)) / 0.16, 0, 1.6);
        b.sampleMove(M.end, k < 1 ? -1 + k : (k - 1), out); this.limb = M.end.limb; return;
      }
      const c = time * M.rate, i = Math.floor(c), ph = c - i, cm = M.cycle[i % M.cycle.length];
      this.limb = cm.limb;
      b.sampleMove(cm, ph < 0.5 ? -1 + ph * 2 : (ph - 0.5) * 0.4, out);
      if (ph > 0.6) out.blend(M.cycle[(i + 1) % M.cycle.length].wind, (ph - 0.6) / 0.4);
    };

    switch (this.override ? -1 : st) {
      case -1: this.go('o' + this.override, 0.25); out.copy(b.pose(this.override)); break;
      case ST.free: case ST.flee: case ST.spawn: {
        look = 1;
        if (air || st === ST.spawn) {
          const fast = smooth(14, 34, sp) * (st === ST.free ? smooth(-0.2, 0.6, fwd) + (Math.abs(f.vy) > hs ? 1 : 0) : 1);
          const k = clamp(fast, 0, 1);
          this.go('air', 0.2);
          this.idle(true, ctx.calm, out);
          const drift = smooth(2, 10, sp);
          if (drift > 0) out.blend(b.pose(fwd < -0.3 ? 'driftBack' : f.vy > hs * 1.2 ? 'rise' : 'drift'), drift * 0.85);
          if (k > 0) { out.blend(b.pose(f.boost > 0.5 || st !== ST.free ? 'flyFast' : 'fly'), k); look = 1 - k; }
          lean = k * (Math.PI / 2 - Math.asin(clamp(f.vy / Math.max(sp, 1), -1, 1))) * 0.92 + (1 - k) * drift * fwd * 0.3;
          bank = (1 - k * 0.5) * drift * -side * 0.35 * (hs > 2 ? 1 : 0);
          if (k > 0.3 && hs > 3) wantYaw = Math.atan2(f.vx, f.vz);
          turnK = 10;
        } else {
          const run = smooth(0.8, 3, hs);
          this.go('ground', 0.18);
          this.idle(false, ctx.calm, out);
          if (run > 0) {
            const sprint = hs > 6.5, clip = sprint ? 'run' : hs > 2.5 ? 'jog' : 'walk';
            const back = fwd < -0.4 && hs < 6;
            this.gait += adt * (back ? -1 : 1) * clamp(hs / (sprint ? 8 : clip === 'jog' ? 4.5 : 1.8), 0.6, 1.7) / Math.sqrt(this.scale);
            this.lib.sample(clip, this.gait, this.tmp);
            out.blend(this.tmp, run);
            if (!back && hs > 2.5) { wantYaw = Math.atan2(f.vx, f.vz); look = 0.4; }
            lean = sprint ? 0.12 * smooth(8, 25, hs) : 0;
          }
          turnK = 12;
        }
        break;
      }
      case ST.lunge: {
        const k = clamp(t / Math.max(f.dur, 0.01), 0, 1);
        this.go('l' + f.serial, FEEL.blendFastSec);
        if (f.phase === 2 || (f.dur > 0.25 && k < 0.6 && air)) { out.copy(b.pose('dash')); lean = air ? (Math.PI / 2 - f.pitch) * 0.8 : 0.4; }
        else {
          b.sampleMove(M, -1 + 0.5 * k * k, out);
          if (air && legsFree) this.airLegs(out);
          lean = air ? 0.35 - f.pitch * 0.6 : 0.2;
        }
        grit = 0.8; turnK = 30; break;
      }
      case ST.rush: this.go('r' + f.serial, 0.06); out.copy(M.hit ?? b.pose('dash')); lean = (Math.PI / 2 - Math.asin(clamp(f.vy / Math.max(sp, 1), -1, 1))) * 0.85; shout = 0.7; break;
      case ST.windup: {
        const k = clamp(t / Math.max(f.dur, 0.01), 0, 1);
        this.go('w' + f.serial, 0.15);
        if (M.clip) b.sampleMove(M, -1 + 0.15 * k, out); else b.sampleMove(M, -1, out);
        if (air && legsFree) this.airLegs(out);
        out.pre('chest', qaxis(1, 0, 0, -0.12 * k));
        grit = 1; look = 0.6; jitter = k > 0.6 ? 0.006 : 0; break;
      }
      case ST.strike: case ST.cast: {
        this.go('s' + f.serial, this.fromLunge || this.fromWind ? 0.04 : FEEL.blendFastSec);
        const su = Math.max(mv.startup, 0.02), hold = FEEL.contactHoldSec;
        const multi = M.cycle && (mv.ticks > 1 || mv.count > 1);
        if (t < su) b.sampleMove(M, -1 + (this.fromLunge ? 0.5 + 0.5 * t / su : t / su), out);
        else if (multi && t < su + mv.active) cycle(t - su);
        else {
          const after = t - su - (multi ? mv.active : 0), rec = clamp((after - hold) / Math.max(0.05, (multi ? 0 : mv.active) + mv.recover - hold), 0, 1);
          b.sampleMove(M, rec, out);
          if (!M.clip && rec > 0.35) out.blend(this.idle(air, false, this.tmp), smooth(0.35, 1, rec));
          this.striking = after < 0.12 ? 1 : 0;
        }
        if (t < su) this.striking = 0.5;
        if (air && legsFree) this.airLegs(out);
        if (air) tilt = -clamp(f.pitch, -0.9, 0.9) * 0.55;
        grit = 1; shout = mv.kind !== 'melee' || mv.damage > 14 ? 0.5 : 0.15; turnK = 40; break;
      }
      case ST.finisher: {
        this.go('f' + f.serial, 0.06);
        const end = mv.active * (1 - 1 / Math.max(1, mv.ticks));
        if (t < mv.startup) b.sampleMove(M, -1 + t / mv.startup, out);
        else if (M.cycle) cycle(t - mv.startup, end);
        else b.sampleMove(M, clamp((t - mv.startup) / mv.active, 0, 1), out);
        if (air) this.airLegs(out, 0.8);
        this.striking = 1; shout = 0.9; grit = 1; turnK = 40; break;
      }
      case ST.beamCharge: {
        this.go('bc' + f.serial, 0.15);
        b.sampleMove(M, -1, out); if (air) this.airLegs(out);
        if (air) tilt = -clamp(f.pitch, -1.1, 1.1) * 0.4;
        jitter = 0.008 * f.charge; grit = 1; shout = f.charge * 0.4; break;
      }
      case ST.beam: {
        this.go('b' + f.serial, 0.05);
        b.sampleMove(M, 0.2, out); if (air) this.airLegs(out);
        tilt = -clamp(f.pitch, -1.2, 1.2) * (air ? 0.75 : 0.3);
        jitter = 0.012; shout = 1; grit = 1; break;
      }
      case ST.charge: {
        this.go('charge', 0.15);
        out.copy(b.pose('power')).blend(b.pose('power2'), 0.5 + 0.5 * Math.sin(this.clock * 9));
        if (air) this.airLegs(out, 0.7);
        jitter = 0.01; shout = 0.8; grit = 1; break;
      }
      case ST.transform: {
        const k = t / Math.max(f.dur, 0.1);
        if (k < 0.6) { this.go('tg', 0.2); out.copy(b.pose('gather')); jitter = 0.02 * k; grit = 1; shout = k; }
        else { this.go('tr', 0.08); out.copy(b.pose('roar')); jitter = 0.012; shout = 1; grit = 1; }
        if (air) this.airLegs(out, 0.6);
        break;
      }
      case ST.hitstun: case ST.victim: {
        if (fresh || !this.react) { this.reactT = 0; this.react = REACTS[f.react] ?? 'hitHead'; if (f.react === 0 && f.serial & 1) this.react = 'hitHead2'; this.reactKey = 'h' + f.serial; }
        this.reactT += adt;
        this.go(this.reactKey, 0.04);
        out.copy(b.pose(this.react));
        if (st === ST.hitstun) out.blend(this.idle(air, false, this.tmp), smooth(0.45, 1, t / Math.max(f.dur, 0.1)) * 0.8);
        if (air) this.airLegs(out, 0.7);
        shout = 0.5 * (1 - smooth(0, 0.4, this.reactT)); grit = 1; turnK = 25; break;
      }
      case ST.stun: this.go('stun', 0.1); out.copy(b.pose('dazed')).blend(b.pose('dazed2'), 0.5 + 0.5 * Math.sin(this.clock * 5)); if (air) this.airLegs(out, 0.8); shout = 0.3; break;
      case ST.launch: case ST.dead: {
        if (st === ST.dead && f.grounded) {
          this.groundT += adt; this.go('lie', 0.12); out.copy(b.pose('lie')); grit = 0; shout = 0.2;
        } else {
          this.groundT = 0;
          if (this.go('tumble' + f.serial, 0.05)) this.spin = 0;
          out.copy(b.pose('tumble')).blend(b.pose('tumble2'), 0.5 + 0.5 * Math.sin(this.clock * 7));
          const down = f.vy < -15 && -f.vy > hs;
          this.spin += adt * (f.react === 2 ? 14 : 3) * smooth(5, 30, sp);
          tilt = down ? 0.9 : -clamp(sp / 30, 0.3, 1.1);
          if (hs > 4) wantYaw = Math.atan2(-f.vx, -f.vz);
          shout = 0.8; grit = 1;
        }
        break;
      }
      case ST.down: this.go('lie', 0.08); out.copy(b.pose('lie')); shout = 0.3; grit = 0.8; break;
      case ST.getup: {
        const k = clamp(t / Math.max(f.dur, 0.1), 0, 1); this.go('getup', 0.12);
        out.copy(b.pose('crouch')).blend(this.idle(false, false, this.tmp), smooth(0.3, 1, k)); break;
      }
      case ST.evade: {
        this.go('e' + f.serial, 0.05);
        out.copy(b.pose(air ? 'evade' : 'slip'));
        if (sp > 3) { bank = -side * 0.5; lean = fwd * 0.4; }
        grit = 0.6; look = 1; break;
      }
      case ST.guard: case ST.whiff: this.go('g', 0.06); out.copy(b.pose('guard')); if (air) this.airLegs(out); grit = 0.8; break;
      case ST.held: {
        const name = HELD[f.hold_pose] ?? 'stand';
        this.go('held' + name + (air ? 'a' : ''), name === 'strike' || name === 'hitDown' ? 0.05 : name === 'tense' ? 0.6 : 0.2);
        if (name === 'strike') { const m = b.move(ctx.heldMove ?? 'punch'); out.copy(m.hit); if (air) this.airLegs(out); shout = 0.8; grit = 1; }
        else if (name === 'stand') this.idle(air, false, out);
        else out.copy(b.pose(name));
        if (name === 'dash') { lean = (Math.PI / 2 - f.pitch) * 0.85; grit = 1; }
        if (name === 'hitDown') { tilt = 0.6; shout = 0.8; }
        if (name === 'kneel') { out.pre('chest', qaxis(1, 0, 0, Math.sin(this.clock * 5) * 0.04)); shout = 0.3; }
        if (name === 'tense') { grit = 1; look = 1; }
        if (name === 'crossed') look = 1;
        if (air && (name === 'crossed' || name === 'tense')) this.airLegs(out);
        break;
      }
      default: this.go('x'); this.idle(air, false, out);
    }
    this.prev = st;
    if (st !== ST.hitstun && st !== ST.victim) this.react = null;

    // cross-fade
    this.fade = Math.min(1, this.fade + dt / this.fadeDur);
    if (this.fade < 1) this.cur.copy(this.from).blend(out, this.fade * this.fade * (3 - 2 * this.fade)); else this.cur.copy(out);
    this.first = false;
    const P = this.base.copy(this.cur);

    // breathing and look-at
    P.pre('upperChest', qaxis(1, 0, 0, Math.sin(this.clock * 2.2) * 0.015));
    let ly = 0, lp = 0;
    if (look > 0 && FEEL.on.lookAt && f.target >= 0) {
      const d = [f.look_x - pos[0], f.look_y - pos[1], f.look_z - pos[2]], h = Math.hypot(d[0], d[2]);
      if (h > 0.5) { const mx = FEEL.lookMaxDeg * D2R; ly = clamp(wrap(Math.atan2(d[0], d[2]) - this.yaw), -mx, mx) * look; lp = clamp(-Math.atan2(d[1], h), -0.6, 0.6) * look; }
    }
    this.lookYaw += (ly - this.lookYaw) * damp(8, dt); this.lookPitch += (lp - this.lookPitch) * damp(8, dt);
    if (Math.abs(this.lookYaw) + Math.abs(this.lookPitch) > 0.01) {
      // aim relative to where the chest already points
      const cf = qrot(P.world(TI.head), [0, 0, 1]), have = Math.atan2(cf[0], cf[2]);
      const dyaw = clamp(wrap(this.lookYaw - have), -1.1, 1.1) * 0.7;
      const hw = qmul(qmul(qaxis(0, 1, 0, dyaw), P.world(TI.head)), qaxis(1, 0, 0, this.lookPitch * 0.7));
      P.setWorld(TI.neck, qslerp(P.world(TI.neck), hw, 0.4)); P.setWorld(TI.head, hw);
    }
    if (this.flinch > 0) { P.pre('chest', qaxis(1, 0, 0, -0.15 * this.flinch)); this.flinch = Math.max(0, this.flinch - dt * 6); }

    // body placement
    const dyaw = wrap(wantYaw - this.yaw);
    this.yaw = wrap(this.yaw + dyaw * damp(turnK, dt));
    const lk = damp(st === ST.free ? FEEL.leanK : 14, dt);
    this.lean += (lean - this.lean) * lk; this.tilt += (tilt - this.tilt) * damp(12, dt);
    this.bank += (bank - clamp(dyaw * 0.8, -0.5, 0.5) * smooth(10, 30, sp) * (air ? 1 : 0) - this.bank) * damp(6, dt);
    let q = qmul(qaxis(0, 1, 0, this.yaw), qmul(qaxis(0, 0, 1, this.bank), qaxis(1, 0, 0, this.lean + this.tilt)));
    if ((st === ST.launch || (st === ST.dead && !f.grounded)) && f.react === 2) q = qmul(q, qaxis(0, 1, 0, this.spin));
    this.q = q;

    const half = this.height / 2, s = this.scale;
    // Pivot about the body centre so leaning in flight stays centred on the hit volume.
    let c = [pos[0], pos[1], pos[2]];
    c[1] += Math.sin(this.clock * FEEL.hoverBobHz * 6.283) * FEEL.hoverBobM * this.airW * (st === ST.free || st === ST.held ? 1 : 0);
    if (frozen && (st === ST.hitstun || st === ST.launch || st === ST.stun || st === ST.dead)) { this.shakeT = (this.shakeT ?? 0) + dt; c[0] += Math.sin(this.shakeT * 90) * 0.03; }
    if (jitter) { c[0] += Math.sin(this.clock * 71) * jitter; c[1] += Math.sin(this.clock * 83) * jitter; }
    // On the ground keep the feet planted; lean pivots near the feet there.
    const pivot = st === ST.launch || (st === ST.dead && !f.grounded) ? half : lerp(0, half, this.airW);
    const foot = [c[0], c[1] - half + pivot, c[2]];
    const root = sub(foot, qrot(this.q, [0, pivot, 0]));
    this.sk.solve(P, root, this.q, s);
    this.sk.simulate(adt, this.clock, ctx.ground ?? -1e9, FEEL.on.secondary && ctx.secondary !== false);
    this.pos = c;
    this.expr[0] += (shout - this.expr[0]) * damp(14, dt); this.expr[1] += (grit - this.expr[1]) * damp(10, dt);
    return this.sk.pack();
  }

  /** World position of the limb delivering the current move. */
  effector(limb = this.limb) {
    const sk = this.sk;
    if (limb === 'both') return mix3(sk.at('handL'), sk.at('handR'), 0.5);
    if (limb === 'head') return add(sk.at('head'), scale(qrot(sk.wq[sk.bi.head], [0, 0.05, 1]), 0.15 * this.scale));
    return [...(sk.at(limb) ?? sk.at('handR'))];
  }
  head() { return add(this.sk.at('head'), [0, 0.1 * this.scale, 0]); }
}
