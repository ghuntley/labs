// Turns one fighter's simulation state into a pose every frame.
import { Pose, Skeleton, TI, LOWER, UPPER } from './anim.js';
import { ST, CTRL } from './consts.js';
import { FEEL } from './tuning.js';
import { POSES } from './poses.js';
import { Rig, LIMBS, REF_H } from './rig.js';
import { sample, flipName, pointOn, boneOf, reachOf, AIM } from './clips.js';
import { qaxis, qmul, qrot, qinv, qslerp, mix3, add, scale, sub, madd, norm, dist } from './math.js';
import { clamp, damp, lerp, smooth } from './noise.js';

const D2R = Math.PI / 180;
// The six classic reactions, as keyed clips.
const REACTS = [['snapBack', 'fallBack'], ['fold', 'fallFold'], ['snapSide', 'fallSpin'], ['reel', 'fallBack'], ['lift', 'fallUp'], ['crush', 'fallDown']];
const HELD = ['stand', 'kneel', 'tense', 'lie', 'dash', 'hover', 'crossed', 'strike', 'hitDown'];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const rigs = new WeakMap();
const rigFor = ch => { let r = rigs.get(ch); if (!r) rigs.set(ch, r = new Rig(ch)); return r; };

/** Map seconds before contact onto a clip's authored wind-up. */
export function leadTime(clip, clock, lead) {
  if (clock >= 0) return clock;
  const A = Math.max(0.05, -clip.start), L = Math.max(0.05, lead || A);
  // Stretch or squeeze the wind-up to fill the approach; very long approaches hold the first pose.
  return clock * clamp(A / L, 0.55, 3);
}

export class Animator {
  constructor(book, model, height, seed = 0) {
    this.book = book; this.lib = book.lib; this.K = book.choreo; this.seed = seed;
    this.cur = new Pose(); this.from = new Pose(); this.tgt = new Pose(); this.tmp = new Pose(); this.base = new Pose(); this.rest = new Pose();
    this.key = ''; this.fade = 1; this.fadeDur = 0.1; this.clock = seed * 1.37; this.gait = 0;
    this.yaw = 0; this.lean = 0; this.bank = 0; this.tilt = 0; this.spin = 0; this.lookYaw = 0; this.lookPitch = 0;
    this.q = [0, 0, 0, 1]; this.pos = [0, 0, 0]; this.root = [0, 0, 0]; this.expr = [0, 0]; this.first = true; this.serial = -1; this.move = null; this.airW = 0;
    this.override = null; this.groundT = 0; this.flinch = 0; this.limb = 'handR'; this.striking = 0;
    this.clip = null; this.act = -1; this.linger = 0; this.lie = 'lieBack'; this.lieFlip = false; this.duckW = 0; this.braceW = 0; this.pairClip = null; this.pairT = 0;
    this.style = null;
    this.setModel(model, height);
  }
  setModel(model, height) {
    this.model = model; this.sk = new Skeleton(model.ch); this.height = height;
    this.scale = height / model.ch.height;
    this.rig = rigFor(model.ch); this.unit = height / REF_H;
  }

  go(key, dur = FEEL.blendSec) {
    if (key === this.key) return false;
    this.key = key;
    if (this.first) { this.fade = 1; return true; }
    this.from.copy(this.cur); this.fade = 0; this.fadeDur = Math.max(0.001, dur);
    return true;
  }

  stance(n) { return this.rig.solve(this.K.stance(n)); }
  play(clip, t, out = this.tgt) { return sample(clip.tr, clip.loop ? ((t % clip.end) + clip.end) % clip.end : t, this.rig, out); }

  idle(air, calm, out) {
    const b = this.book, w = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
    if (air) { out.copy(b.pose(calm ? 'hoverCalm' : 'hover')); if (!calm) out.blend(b.pose('float'), w * 0.8); }
    else if (calm) { if (this.lib.has('idle') && b.defs.stand === POSES.stand) { this.lib.sample('idle', this.clock, out); out.fist[0] = out.fist[1] = 0.5; } else out.copy(b.pose('stand')); }
    else if (b.defs.ready !== POSES.ready) out.copy(b.pose('ready'));
    else if (!FEEL.on.keyed && this.lib.has('stance')) this.lib.sample('stance', this.clock, out);
    else {
      const s = this.style ?? 'guard', s2 = this.K.poses[s + '2'] ? s + '2' : s;
      out.copy(this.stance(s)).blend(this.stance(s2), 0.5 + 0.5 * Math.sin(this.clock * (s === 'guard' ? 3.2 : 2.2)));
    }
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
    const melee = !mv || mv.kind === 'melee' || mv.kind === 'counter' || mv.kind === 'finisher';
    let clip = melee && (FEEL.on.keyed || mv?.paired) ? this.book.keyed(name, f.act) : null;
    if (clip && mv?.ticks > 1 && !clip.pair) clip = null;
    if (clip) {
      if (f.mirror && clip.alt) clip = this.K.get(flipName(clip.name));
      return { m: this.book.stand(clip), mv, clip };
    }
    let m = this.book.pick(name, f.serial, air);
    if (m.alt && f.serial & 1 && this.book.mdefs[m.name + 'L']) m = this.book.move(m.name + 'L');
    return { m, mv, clip: null };
  }

  /** The reaction and knockdown clips for a fighter's `react` code. */
  reaction(f, content) {
    const code = content.names.react?.[f.react] ?? 'head';
    let [r, fall] = code.split('|');
    const classic = ['head', 'body', 'spin', 'stagger', 'up', 'down'].indexOf(r);
    if (classic >= 0) { [r, fall] = [REACTS[classic][0], fall || REACTS[classic][1]]; if (classic === 0 && f.serial & 1) r = 'snapSide'; }
    if (f.mirror) { r = flipName(r); if (fall) fall = flipName(fall); }
    return [this.K.get(r) ?? this.K.get('snapBack'), this.K.get(fall || 'fallBack') ?? this.K.get('fallBack')];
  }

  /** f: fighter view; pos: interpolated centre; ctx: {content, calm, lookAt, other(i)} */
  update(f, pos, dt, ctx) {
    const b = this.book, K = this.K, out = this.tgt, st = f.state, t = f.t;
    const frozen = f.frozen > 0;
    const adt = frozen ? 0 : dt;
    this.clock += adt;
    const hs = Math.hypot(f.vx, f.vz), sp = Math.hypot(f.vx, f.vy, f.vz);
    const hero = f.ctrl === CTRL.player || f.ctrl === CTRL.auto;
    const grounded = st === ST.lunge || (st === ST.evade && f.phase === 2) || f.pair > 0 || f.toss >= 0;
    const air = f.flying > 0 || (!f.grounded && !grounded && st !== ST.down && st !== ST.getup && ctx.alt > 0.6) || (f.toss >= 0 && (f.flags & 1024) !== 0);
    if (this.first) { this.yaw = f.yaw; this.airW = air ? 1 : 0; }
    this.airW += ((air ? 1 : 0) - this.airW) * damp(10, dt);
    const fresh = f.serial !== this.serial; this.serial = f.serial;
    if (!this.style) { const info = ctx.content.fighters?.[f.def]; this.style = info?.stance && K.poses[info.stance] ? info.stance : hero || info?.playable || info?.hero || f.ctrl === CTRL.remote || f.ctrl === CTRL.duelist ? 'guard' : (info?.stats?.mass ?? 1) > 1.6 || info?.ai?.role === 'brute' ? 'brute' : 'thug'; }

    let lean = 0, bank = 0, tilt = 0, shout = 0, grit = 0.25, look = 0, wantYaw = f.yaw, turnK = 18, jitter = 0, ik = 0, exact = false;
    this.striking = 0;
    const rel = wrap(Math.atan2(f.vx, f.vz) - this.yaw);
    const fwd = Math.cos(rel), side = Math.sin(rel);

    const acting = st === ST.strike || st === ST.lunge || st === ST.windup || st === ST.cast || st === ST.beamCharge || st === ST.beam || st === ST.finisher || st === ST.rush;
    if (fresh && acting) {
      this.fromLunge = this.prev === ST.lunge; this.fromWind = this.prev === ST.windup;
      const keep = this.move && this.moveMv === f.mv && (this.act === f.act || this.prev === ST.lunge || this.prev === ST.windup || this.prev === ST.beamCharge);
      if (!keep) { const r = this.moveFor(f, ctx.content, air); this.move = r.m; this.mv = r.mv; this.clip = r.clip; this.moveMv = f.mv; this.act = f.act; }
      this.limb = boneOf(this.clip ? this.clip.limb : this.move.limb);
    }
    const M = this.move ?? b.move('punch'), mv = this.mv ?? { startup: 0.1, active: 0.1, recover: 0.3, ticks: 1, kind: 'melee' };
    const C = acting ? this.clip : null;
    const legsFree = !(M.limb || '').startsWith('foot') && !(M.limb || '').startsWith('shin') && !M.airborne;
    const wasPair = this.pairClip; this.pairClip = null; let hold = 0;
    if (st !== ST.free) { this.linger = 0; this.settled = false; }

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
    const keyedAir = () => { if (air && !C.air) this.airLegs(out, legsFree ? 1 : 0); };

    // ---- paired choreography overrides the per-state choice
    let pair = null;
    if (!this.override && f.pair > 0) {
      const pm = ctx.content.moveList[f.pair_mv], pc = pm && K.get(pm.anim);
      if (pc?.pair) pair = { pc: f.pair === 2 && f.pair_side < 0 ? K.get(flipName(pc.name)) : pc, pm };
    }

    if (pair) {
      const { pc } = pair, u = f.pair_u;
      let pt = u < 0 ? u : u <= 1 ? u * pc.dur : pc.dur + (u - 1);
      // A mirrored victim keeps time with whoever holds them.
      if (f.pair === 2 && f.ctrl === CTRL.remote) { const o = ctx.other?.(f.partner); if (o?.pairClip && o.pairRole === 1) pt = o.pairT; }
      this.pairClip = pc; this.pairT = pt; this.pairRole = f.pair; this.partner = f.partner;
      if (f.pair === 1) {
        this.go(this.key === 'k' + this.act ? this.key : 'p' + this.act, 0.1);
        sample(pc.a, pt < 0 ? Math.max(pt, -0.3) : pt, this.rig, out);
        this.limb = boneOf(pc.limb);
        this.striking = pt > -0.1 && pt < pc.dur + 0.1 && (pc.hits.some(h => Math.abs(h - pt) < 0.1) || Math.abs(pc.dur - pt) < 0.12) ? 1 : 0;
        if (air && !pc.air) this.airLegs(out, 0.8);
        grit = 1; shout = 0.5; this.settled = true;
      } else {
        this.go('v' + f.serial, 0.08);
        sample(pc.v, Math.max(0, pt), this.rig, out);
        if (air && !pc.air && pt < pc.dur * 0.5) this.airLegs(out, 0.6);
        grit = 1; shout = 0.6;
        this.lie = pc.lie ?? 'lieBack'; this.lieFlip = false; this.fallClip = K.get(pc.fall || 'fallBack'); this.fromPair = true;
      }
      exact = u >= 0; turnK = 30;
    } else switch (this.override ? -1 : st) {
      case -1: this.go('o' + this.override, 0.25); out.copy(b.pose(this.override)); break;
      case ST.free: case ST.flee: case ST.spawn: {
        look = 1;
        if (fresh && (this.prev === ST.strike || this.prev === ST.finisher || this.prev === ST.evade) && !air && this.settled) { this.linger = FEEL.settleHoldSec; this.rest.copy(this.cur); }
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
        } else if (this.linger > 0 && hs < 1.5 && !ctx.calm) {
          // Hold the pose a move ended in before rising.
          this.linger -= adt; this.key = 'linger'; this.fade = 1;
          out.copy(this.rest); look = 0.7;
        } else {
          this.linger = 0;
          const run = smooth(0.5, 2.6, hs);
          this.go('ground', this.key === 'linger' ? 0.35 : 0.18);
          this.idle(false, ctx.calm, out);
          if (run > 0) {
            const sprint = hs > 6.5, clip = sprint ? 'run' : hs > 2.5 ? 'jog' : 'walk';
            const back = fwd < -0.4 && hs < 6, strafe = !back && Math.abs(fwd) < 0.6 && hs < 3;
            this.gait += adt * (back ? -1 : 1) * clamp(hs / (sprint ? 8 : clip === 'jog' ? 4.5 : 1.6), 0.6, 1.7) / Math.sqrt(this.scale);
            this.lib.sample(clip, this.gait, this.tmp);
            if (hs < 3 && !ctx.calm) {
              // Shuffle in stance: the legs step, the guard stays up.
              out.blend(this.tmp, run * (strafe ? 0.55 : 0.8), LOWER);
              if (strafe) wantYaw = f.yaw + clamp(rel, -0.6, 0.6) * 0.6;
            } else out.blend(this.tmp, run);
            if (!back && hs > 2.5) { wantYaw = Math.atan2(f.vx, f.vz); look = 0.4; }
            lean = sprint ? 0.12 * smooth(8, 25, hs) : 0;
          }
          turnK = 12;
        }
        // Brace for an incoming blow; duck under a vault.
        this.braceW += ((f.mark >= 0 ? 1 : 0) - this.braceW) * damp(14, adt);
        this.duckW += ((f.flags & 256 ? 1 : 0) - this.duckW) * damp(12, adt);
        if (this.braceW > 0.01) out.blend(this.stance('brace'), this.braceW * 0.7, air ? UPPER : undefined);
        if (this.duckW > 0.01) { out.blend(this.stance('duck'), this.duckW, air ? UPPER : undefined); look = 0; }
        break;
      }
      case ST.lunge: {
        const k = clamp(t / Math.max(f.dur, 0.01), 0, 1);
        if (C && f.phase !== 2) {
          this.go('k' + this.act, FEEL.blendFastSec);
          const ct = this.fromWind ? f.clock - mv.startup : leadTime(C, f.clock, f.lead);
          if (C.pair) sample(C.a, Math.min(0, ct), this.rig, out); else { this.play(C, ct); ik = smooth(-0.1, 0, f.clock); }
          keyedAir();
          if (air) tilt = -clamp(f.pitch, -0.9, 0.9) * 0.6;
          this.striking = f.clock > -0.12 ? 0.6 : 0;
          grit = 0.9; turnK = 40; exact = k > 0.5; break;
        }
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
        if (C && !C.pair) {
          // Cock the blow at once and carry it in; release just before contact.
          this.go('k' + this.act, 0.14);
          const A = -C.start, left = -f.clock;
          this.play(C, left < A ? -left : -A);
          if (hs > 1.5 && !air) {
            this.gait += adt * clamp(hs / 4.5, 0.7, 1.6) / Math.sqrt(this.scale);
            this.lib.sample(hs > 6 ? 'run' : 'jog', this.gait, this.tmp);
            out.blend(this.tmp, smooth(1.5, 3.5, hs) * 0.85, LOWER);
          }
          keyedAir();
          out.pre('chest', qaxis(1, 0, 0, -0.1 * smooth(0, 0.5, k) * smooth(A, A + 0.2, left)));
          grit = 1; look = 0.5; break;
        }
        this.go('w' + f.serial, 0.15);
        if (M.clip) b.sampleMove(M, -1 + 0.15 * k, out); else b.sampleMove(M, -1, out);
        if (air && legsFree) this.airLegs(out);
        out.pre('chest', qaxis(1, 0, 0, -0.12 * k));
        grit = 1; look = 0.6; jitter = k > 0.6 ? 0.006 : 0; break;
      }
      case ST.strike: case ST.cast: {
        if (C && st === ST.strike) {
          if (f.flags & 2048 && f.clock > 0) {
            this.go('st' + this.act, 0.08); this.play(K.get('stumble'), f.clock * 1.2);
            if (air) this.airLegs(out, 0.8);
            shout = 0.3; break;
          }
          this.go('k' + this.act, this.fromLunge || this.fromWind ? 0.04 : FEEL.blendFastSec);
          const ct = this.fromWind ? f.clock : leadTime(C, f.clock, f.lead);
          if (C.pair) {
            // A grapple that could not take hold plays its closing blow.
            sample(C.a, C.dur + Math.max(-0.25, f.clock), this.rig, out);
          } else {
            const room = Math.max(0.2, f.dur - mv.startup);
            this.play(C, ct > 0 && room < C.end * 0.6 ? ct * Math.min(1.8, C.end * 0.6 / room) : ct);
            ik = f.clock < 0 ? smooth(-0.1, 0, f.clock) : 1 - smooth(0.04, 0.12, f.clock);
          }
          keyedAir();
          if (air) tilt = -clamp(f.pitch, -0.9, 0.9) * 0.55;
          this.striking = f.clock > -0.12 && f.clock < 0.12 ? 1 : 0;
          grit = 1; shout = f.clock > -0.1 && f.clock < 0.3 ? (mv.toss > 0 || mv.damage > 14 ? 0.6 : 0.2) : 0; turnK = 40; exact = f.clock > -0.03;
          this.settled = hero;
          break;
        }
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
        // The reaction starts on the contact frame, with the body still where the blow found it.
        if (fresh || !this.react) { this.reactT = 0; [this.react] = this.reaction(f, ctx.content); this.reactKey = 'h' + f.serial; }
        else this.reactT += adt;
        this.go(this.reactKey, FEEL.reactBlendSec);
        const dur = Math.max(f.dur, 0.25);
        this.play(this.react, st === ST.victim ? Math.min(this.reactT, 0.2) : this.reactT * clamp(this.react.end / dur, 0.8, 1.6));
        if (st === ST.hitstun && this.style !== 'thug') out.blend(this.idle(air, false, this.tmp), smooth(0.6, 1, t / dur));
        if (air) this.airLegs(out, 0.8);
        shout = 0.5 * (1 - smooth(0, 0.4, this.reactT)); grit = 1; turnK = 30; break;
      }
      case ST.stun: {
        if (fresh || !this.daze) { this.dazeT = 0; this.daze = this.prev === ST.stun ? this.reaction(f, ctx.content)[0] : K.get('dazed'); this.dazeKey = 'z' + f.serial; if (this.daze === K.get('snapBack') && this.prev === ST.stun) this.daze = K.get(f.serial & 1 ? 'jolt' : 'joltSide'); }
        else this.dazeT += adt;
        this.go(this.dazeKey, FEEL.reactBlendSec);
        this.play(this.daze, this.dazeT);
        const w = smooth(this.daze.end * 0.7, this.daze.end + 0.25, this.dazeT);
        if (w > 0) out.blend(this.play(K.get('dazeLoop'), this.clock, this.tmp), w);
        if (air) this.airLegs(out, 0.8);
        shout = 0.3 + 0.4 * (1 - smooth(0, 0.2, this.dazeT)); grit = 0.6; turnK = 20; break;
      }
      case ST.launch: case ST.dead: {
        if (f.toss >= 0) {
          if (this.go('toss' + f.serial, wasPair ? 0.15 : FEEL.reactBlendSec * 1.4)) {
            if (!(wasPair && this.fallClip)) this.fallClip = this.reaction(f, ctx.content)[1];
            this.lie = this.fallClip.lie ?? 'lieBack'; this.lieFlip = this.fallClip.tr[this.fallClip.tr.length - 1].spin !== 0;
            this.lieMirror = !!this.fallClip.mirrored;
          }
          this.groundT = 0;
          if (air) {
            // In flight the body is flung back and catches itself.
            this.play(this.fallClip, Math.min(0.55, f.toss * 0.9));
            out.blend(this.idle(true, false, this.tmp), smooth(0.65, 1, f.toss));
          } else this.play(this.fallClip, f.toss);
          shout = 0.8; grit = 1; turnK = 30; break;
        }
        if (st === ST.dead && f.grounded) {
          if (this.go('lie', this.prev === ST.dead && this.tossed ? 0.02 : 0.15)) { if (!this.tossed && !this.fromPair) { this.lie = 'lieBack'; this.lieFlip = false; } this.groundT = 0; }
          this.groundT += adt; this.lieDown(this.groundT, out); grit = 0; shout = 0.2; wantYaw = this.yaw;
        } else {
          this.groundT = 0; this.lie = 'lieBack'; this.lieFlip = false; this.fromPair = false;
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
      case ST.down:
        if (this.go('lie', this.tossed || this.fromPair ? 0.02 : 0.1)) { if (!this.tossed && !this.fromPair) { this.lie = 'lieBack'; this.lieFlip = false; } this.groundT = 0; }
        if (fresh && this.prev === ST.down) this.groundT = 0;
        this.groundT += adt; this.lieDown(this.groundT, out); shout = 0.3; grit = 0.8; wantYaw = this.yaw; break;
      case ST.getup: {
        const k = clamp(t / Math.max(f.dur, 0.1), 0, 1); this.go('getup', 0.1);
        this.play(this.lieClip('rise'), k);
        if (this.style !== 'thug') out.blend(this.idle(false, false, this.tmp), smooth(0.75, 1, k));
        break;
      }
      case ST.evade: {
        const k = clamp(t / Math.max(f.dur, 0.05), 0, 1);
        if (f.phase === 2) {
          this.go('e' + f.serial, 0.06);
          // The clip passes overhead at 0.5; `turn` says when the arc does.
          const mid = clamp(f.turn || 0.5, 0.3, 0.7), q = k < mid ? k / mid * 0.5 : 0.5 + (k - mid) / (1 - mid) * 0.5;
          const vc = K.get(air ? 'airRoll' : f.act % 2 ? 'vaultFlip' : f.act % 4 ? 'vaultSide~' : 'vaultSide');
          this.play(vc, q);
          if (vc.hold) hold = smooth(vc.hold[0] - 0.1, vc.hold[0], q) * (1 - smooth(vc.hold[1], vc.hold[1] + 0.1, q));
          this.settled = !air; grit = 0.7; turnK = 30; break;
        }
        if (!air && f.phase === 0 && hero && FEEL.on.keyed) {
          this.go('e' + f.serial, 0.05); this.play(K.get('roll'), k); this.settled = true; grit = 0.6; turnK = 35; break;
        }
        this.go('e' + f.serial, 0.05);
        out.copy(b.pose(air ? 'evade' : 'slip'));
        if (sp > 3) { bank = -side * 0.5; lean = fwd * 0.4; }
        grit = 0.6; look = 1; break;
      }
      case ST.guard: case ST.whiff:
        this.go('g', 0.06);
        if (FEEL.on.keyed && b.defs.guard === POSES.guard) out.copy(this.stance('block')); else out.copy(b.pose('guard'));
        if (air) this.airLegs(out); grit = 0.8; break;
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
    this.tossed = f.toss >= 0 || (this.tossed && (st === ST.down || st === ST.dead));
    if (!pair && st !== ST.down && st !== ST.dead && f.toss < 0) this.fromPair = false;
    if (st !== ST.hitstun && st !== ST.victim) this.react = null;
    if (st !== ST.stun) this.daze = null;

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
    this.yaw = exact ? wrap(wantYaw) : wrap(this.yaw + dyaw * damp(turnK, dt));
    const lk = damp(st === ST.free ? FEEL.leanK : 14, dt);
    this.lean += (lean - this.lean) * lk; this.tilt += (tilt - this.tilt) * damp(12, dt);
    this.bank += (bank - clamp(dyaw * 0.8, -0.5, 0.5) * smooth(10, 30, sp) * (air ? 1 : 0) - this.bank) * damp(6, dt);
    let q = qmul(qaxis(0, 1, 0, this.yaw), qmul(qaxis(0, 0, 1, this.bank), qaxis(1, 0, 0, this.lean + this.tilt)));
    if ((st === ST.launch || (st === ST.dead && !f.grounded)) && f.react === 2 && f.toss < 0) q = qmul(q, qaxis(0, 1, 0, this.spin));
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
    this.root = sub(foot, qrot(this.q, [0, pivot, 0]));

    // Put the striking limb on the spot it was aimed at.
    if (ik > 0.01 && C && !C.pair && FEEL.on.contactIK && f.target >= 0 && ctx.other) {
      const o = ctx.other(f.target);
      if (o && !o.first) this.touch(P, C, o, ik, f.clock);
    }
    if (hold > 0.01 && FEEL.on.contactIK && f.target >= 0) { const o = ctx.other?.(f.target); if (o && !o.first) this.vaultHold(P, o, hold); }
    this.sk.solve(P, this.root, this.q, s);
    this.sk.simulate(adt, this.clock, ctx.ground ?? -1e9, FEEL.on.secondary && ctx.secondary !== false);
    this.pos = c;
    this.expr[0] += (shout - this.expr[0]) * damp(14, dt); this.expr[1] += (grit - this.expr[1]) * damp(10, dt);
    return this.sk.pack();
  }

  lieClip(kind) {
    const front = this.lie === 'lieFront';
    let n = kind + (front ? 'Front' : 'Back');
    if (front && !this.lieFlip) return this.unflipped(n);
    return this.K.get(this.lieMirror && !this.fromPair ? n + '~' : n);
  }
  unflipped(n) { const c = this.K.get(n); return c.flat ??= { ...c, tr: c.tr.map(k => ({ ...k, spin: 0 })) }; }
  lieDown(t, out) { return this.play(this.lieClip('rest'), t, out); }

  // ---- conversions between rig space and the world ----
  toWorld(p) { return add(this.root, scale(qrot(this.q, p), this.unit)); }
  toRig(p) { return qrot(qinv(this.q), scale(sub(p, this.root), 1 / this.unit)); }
  /** World position of a named point on this body as last posed. */
  point(name) { return this.toWorld(pointOn(this.rig, this.base, name)); }

  touch(P, C, o, w, clock) {
    // Follow the mark up to contact, then remember where it was before it reeled away.
    if (clock < 0 || this.aimAct !== this.act || !this.aimAt || !this.aimSet) { this.aimAt = o.point(C.aim); this.aimAct = this.act; this.aimSet = clock >= 0; }
    const here = pointOn(this.rig, P, C.limb), goal = this.toRig(this.aimAt);
    const dir = norm(sub(goal, [0, here[1], 0]));
    const want = madd(goal, dir, -(reachOf(C.limb) + AIM[C.aim][2] * (o.unit / this.unit) * 0.8));
    let off = sub(want, here); const L = Math.hypot(...off), max = FEEL.contactReachM;
    if (L > max * 2.5) return;
    if (L > max) off = scale(off, max / L);
    const tgt = add(here, off);
    if (LIMBS[C.limb]) this.rig.reach(P, C.limb, tgt, null, w, C.limb.startsWith('foot'));
    else if (C.limb === 'both') for (const h of ['handL', 'handR']) this.rig.reach(P, h, add(this.rig.joint(P, h), off), null, w);
  }

  /** Plant the hands on the shoulders of whoever is being vaulted. */
  vaultHold(P, o, w) {
    const A = this.toRig(o.point('upperArmL')), B = this.toRig(o.point('upperArmR'));
    const [l, r] = A[0] > B[0] ? [A, B] : [B, A];
    for (const [h, s, g] of [['handL', 'upperArmL', l], ['handR', 'upperArmR', r]]) {
      const goal = [g[0], g[1] + 0.08, g[2]], far = dist(goal, this.rig.joint(P, s));
      const k = w * (1 - smooth(0.6, 1.0, far));
      if (k > 0.01) this.rig.reach(P, h, goal, null, k);
    }
  }

  /** Second pass: pin gripping limbs to the partner's body. */
  grip(find) {
    const pc = this.pairClip; if (!pc || !pc.grips.length || !FEEL.on.contactIK) return false;
    const me = this.pairRole === 1 ? 'a' : 'v', t = this.pairT; let any = false;
    for (const g of pc.grips) {
      if (g.who !== me) continue;
      const w = smooth(g.from - 0.1, g.from + 0.04, t) * (1 - smooth(g.to - 0.06, g.to + 0.06, t));
      if (w <= 0.01) continue;
      const o = find(this, g.other); if (!o) continue;
      const goal = this.toRig(o.point(g.on)), here = this.rig.joint(this.base, g.limb);
      if (dist(goal, here) > 1.2) continue;
      this.rig.reach(this.base, g.limb, goal, null, w); any = true;
    }
    if (any) { this.sk.solve(this.base, this.root, this.q, this.scale); this.sk.simulate(0, this.clock, -1e9, FEEL.on.secondary); this.sk.pack(); }
    return any;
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
