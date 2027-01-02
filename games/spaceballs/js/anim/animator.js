// One actor's motion: chooses and layers captured clips, authored poses, manners, gaze and footing.
import { clamp, lerp, damp, smooth, wrap, rng } from '../core/util.js';
import { LIB, UPPER, newPose, copy, blend, sample, Skel, qeul, qaxis, qrot, turnBone } from './rig.js';
import { Puppet, sat, S, TAU, wob } from './puppet.js';
import { LOOPS } from './loops.js';
import { ACTS } from './acts.js';
import { STYLES, TICS, doze } from './styles.js';
import { GESTURES, LISTEN } from './gestures.js';
import { carry } from './carry.js';
import { onHips } from './poses.js';
import { holdOf, isBlade } from './holds.js';
import { feeling, echo } from './feel.js';
import { Face } from './face.js';
import { Performer, Delivery } from './perform.js';
import { variant } from './context.js';
import { A, ON } from './tune.js';
import { Inertia, Phrasing, about, graft } from './blend.js';
import { performs, sayClip, hearClip, gestK, seatClip, seatMood, seatOf, restHands, loopTake, loopTime, overLoop, seatTalk, actTake, playAct, overAct, TIC_TAKES, SEAT_TICS, HEAD_TICS, playTic, clearHead } from './takes.js';

const T1 = newPose(), T2 = newPose();
const LOW = new Set(['lie', 'sleep', 'faint']);
const ONEHAND = new Set(['wave', 'point', 'facepalm', 'grab', 'reach', 'press', 'give', 'drink', 'toss', 'throw', 'pickup', 'saluteOnce', 'spray', 'wipe', 'scratch', 'beckon', 'present', 'dismiss', 'pinch']);
const OWNS = new Set(['attention', 'limp', 'swagger', 'sneak', 'look', 'dance', 'jig', 'march']);
const KEEP = new Set(['drink', 'give', 'toss', 'throw', 'spray', 'grab', 'pickup', 'cast', 'shoot', 'parry', 'slash', 'slash2', 'slash3', 'thrust', 'spin', 'twirl', 'catch']);

export class Animator {
  // body: { def, scale, height, style, drive, u }
  constructor(body, actor) {
    const def = this.def = body.def; this.body = body;
    this.k = new Skel(def.J); this.p = new Puppet(this.k, def, (body.scale || 1) / (actor.scale || 1));
    this.scale = body.scale || 1; this.legM = def.J[1] * this.scale;
    this.rnd = rng(Math.floor((actor.seed ?? Math.random()) * 1e6) + 7);
    this.seed = actor.seed ?? this.rnd();
    this.styleName = actor.gait && STYLES[actor.gait] ? actor.gait : body.style;
    this.style = STYLES[this.styleName] || STYLES[def.female ? 'woman' : 'man'];
    this.cur = newPose(); this.from = newPose(); this.P = newPose(); this.idx = { L: 0, R: 0 };
    this.face = body.head ? new Performer(body.head, this.rnd) : new Face(def, body.u?.uFace?.value || null, this.rnd);
    this.delivery = new Delivery(this.seed);
    this.t = this.rnd() * 20; this.ph = this.rnd(); this.sp = 0; this.mv = 0; this.fade = 1; this.fadeT = 0.2; this.init = false;
    this.talkW = 0; this.hearW = 0; this.lookY = 0; this.lookP = 0; this.lean = 0; this.bank = 0; this.strafe = 0; this.back = 1; this.flinch = 0;
    this.state = ''; this.loop = actor.loop || 'idle'; this.lt = 0; this.was = ''; this.actN = -1; this.climb = 0;
    this.v = Math.floor(this.rnd() * 6); this.vT = 6 + this.rnd() * 8; this.gv = 0; this.gT = 2;
    this.tic = null; this.ticT = 3 + this.rnd() * A.ticEveryS;
    this.gy = { L: 0, R: 0 }; this.last = null; this.vel = [0, 0, 0]; this.spin = 0; this.mood = null; this.moodW = 0;
    const pick = l => l[Math.floor(this.rnd() * l.length)];
    this.idle = this.clip(this.style.idle) || this.clip(pick(def.female ? ['idleF', 'idleB', 'stand'] : ['idle', 'idleB', 'idleC', 'idle2']));
    this.sitClip = this.clip(this.style.sitClip || pick(['seated', 'seated', 'sitWait']));
    this.c = { p: this.p, seed: this.seed, style: this.style, female: !!def.female, gap: d => this.gap(d), half: d => this.half(d) };
    this.out = { face: {}, drive: {} };
    this.live = ON.takes && performs(this.style, def);
    if (this.live && !this.style.idle) this.idle = this.clip(pick(def.female ? ['idleF', 'idleB', 'stand', 'idleD', 'idleE'] : ['idle', 'idleB', 'idleC', 'idle2', 'idleD', 'idleE', 'idleF2'])) || this.idle;
    this.inertia = new Inertia(); this.phrase = new Phrasing(); this.lines = Math.floor(this.rnd() * 6); this.k2 = new Skel(def.J); this.seatW = 0;
    this.springs = {}; this.drift = [0, 0, 0];
  }
  clip(n) { if (!n) return null; const C_ = LIB.clips; return (this.def.female && C_[n + 'F']) || C_[n] || C_[n + 'F'] || null; }
  crossfade(t = A.fadeS) { if (!this.init) return; copy(this.from, this.cur); this.fade = 0; this.fadeT = Math.max(0.01, t); if (ON.inertia) this.inertia.start(this.cur, t); }

  // The nearest other actor in front, for motions done in pairs.
  partner(a, g, want) {
    let best = null, bd = 2.2;
    if (g?.actors) for (const o of g.actors.values()) {
      if (o === a || !o.visible) continue;
      const dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz); if (d > bd || d < 0.05) continue;
      if (Math.abs(wrap(Math.atan2(dx, dz) - a.yaw)) > 1) continue;
      const score = d - (want && (o.loop === want || o.act?.name === want) ? 1 : 0);
      if (score < bd) { bd = score; best = o; this.pd = d; }
    }
    return best;
  }
  // How far to step in so that two bodies meet at distance d (standard metres).
  gap(d) { return this.mate ? clamp((this.pd - d) / 2, -0.3, 0.5) / (this.p.u * this.scale) : 0; }
  half(d) { return this.mate ? clamp(this.pd / 2, 0.25, 0.7) : d; }

  // ------------------------------------------------------------ locomotion
  gaits(L) {
    const st = this.style, walk = this.clip(L.gait) || this.clip(st.walk) || this.clip('walk');
    if (L.gait) return [walk];
    return [walk, this.clip(st.run) || this.clip('jog'), this.clip('run'), LIB.clips.sprint];
  }
  loco(P, dt, L) {
    const G = this.gaits(L), stride = L.gait ? 1 : this.style.stride || 1;
    const v = this.sp / this.legM;   // leg lengths per second
    let a = G[0], b = G[0], k = 0;
    const va = i => G[i].v * (i === 0 ? stride : 1);
    if (G.length > 1) {
      if (v > va(2)) { a = G[2]; b = G[3]; k = clamp((v - va(2)) / (va(3) - va(2)), 0, 0.6); }
      else if (v > va(1)) { a = G[1]; b = G[2]; k = (v - va(1)) / (va(2) - va(1)); }
      else { b = G[1]; const lo = Math.min(va(0) * 1.35, va(1) * 0.7), hi = Math.max(lo + 0.1, va(1) * 0.85); k = clamp((v - lo) / (hi - lo), 0, 1); }
    }
    const len = lerp(a.v * a.d * (a === G[0] ? stride : 1), b.v * b.d, k);
    const rate = Math.min(v / len, A.maxCadence / lerp(a.d, b.d, k) * (this.legM < 0.6 ? 1.6 : 1));
    this.ph = (this.ph + this.back * dt * rate + 1) % 1;
    sample(a, this.ph * a.d, T1);
    if (k > 0.01) blend(T1, sample(b, this.ph * b.d, T2), k);
    blend(P, T1, this.mv);
  }

  // ------------------------------------------------------------ frame
  update(dt, a, ctx = {}) {
    const st = a.st || {}, fx = a.fx || {}, g = ctx.g || a.g, snap = !!ctx.snap || !this.init;
    if (fx.frozen > 0.5 && this.init) return this.cur;
    dt = Math.min(dt, 0.1);
    this.t += dt; this.lt += dt;
    const style = this.style, c = this.c, p = this.p, P = this.P, body = this.body;

    // ---- how the body is travelling
    let sp = a.speed || 0;
    if (this.last && !snap && dt > 0) {
      const dx = a.x - this.last[0], dy = a.y - this.last[1], dz = a.z - this.last[2], d = Math.hypot(dx, dz);
      if (d < 3) {
        const cy = Math.cos(a.yaw), sy = Math.sin(a.yaw);
        const lx = (dx * cy - dz * sy) / dt, lz = (dx * sy + dz * cy) / dt;
        for (const [i, v] of [[0, lx], [1, dy / dt], [2, lz]]) this.vel[i] = damp(this.vel[i], v, 10, dt);
        this.spin = damp(this.spin, wrap(a.yaw - this.last[3]) / dt, 8, dt);
        // carried along by something else
        if (a.attach && (a.loop === 'push' || a.loop === 'pull' || a.loop.startsWith('carry') && a.loop !== 'carried' || (a.attach.on?.isActor && a.loop !== 'carried'))) sp = Math.max(sp, Math.hypot(this.vel[0], this.vel[2]));
        this.climb += (Math.abs(dy) > 1e-4 ? dy / (0.6 * this.legM / 0.9) : 0);
      }
    } else if (snap) { this.vel = [0, 0, sp]; this.spin = 0; }
    this.last = [a.x, a.y, a.z, a.yaw];
    if (Math.abs(this.vel[1]) < 0.05) this.climb += dt * 0.15;

    // ---- which loop
    let name = LOOPS[a.loop] ? a.loop : 'idle';
    if (name === 'idle' && st.carry) name = 'carry';
    if (name === 'idle' && st.flat && sp > 0.2) name = 'hop';
    const L = LOOPS[name];
    if (name !== this.loop) {
      this.was = this.loop; const wasL = LOOPS[this.loop] || {};
      const landed = this.lastAct && ACTS[this.lastAct]?.stay && LOW.has(name);
      this.crossfade(landed ? 0.3 : L.seat || wasL.seat || L.low || wasL.low ? A.fadeSlowS : A.fadeS);
      this.loop = name; this.lt = 0;
    }

    // turning on the spot takes small steps
    const turning = ON.strafe && Math.abs(this.spin) > A.turnStepRadS && sp < 0.3 && !L.seat && !L.low && !L.air;
    const spT = turning ? 0.7 * this.legM : sp;
    const prev = this.sp;
    this.sp = snap ? spT : damp(this.sp, spT, A.speedPerS, dt);
    const mvT = clamp((spT - A.moveFromMps) / (A.moveFullMps * Math.min(1, this.legM / 0.9 + 0.2)), 0, 1);
    this.mv = snap ? mvT : damp(this.mv, mvT, A.moveInPerS, dt);
    // strafing and backing up
    let dir = 0, back = 1;
    if (ON.strafe && sp > 0.5 && Math.hypot(this.vel[0], this.vel[2]) > 0.4 && !snap) {
      dir = Math.atan2(this.vel[0], this.vel[2]);
      if (Math.abs(dir) > 1.9) { back = -1; dir = wrap(dir - Math.PI); }
      if (Math.abs(dir) < 0.35) dir = 0;
    } else if (sp > 0.5) back = this.back;
    this.back = back; this.strafe = damp(this.strafe, clamp(dir, -A.strafeMaxRad, A.strafeMaxRad), 8, dt);

    // ---- feeling
    const talk = a.talk || null, hear = !talk && a.hear ? a.hear : null;
    let mood = feeling(a.mood), mk = 1;
    if (!mood && hear?.L) { mood = feeling({ mood: echo(hear.L.mood), k: 1 }); mk = A.hearK * 1.5; }
    if (mood) this.mood = mood;
    this.moodW = snap ? (mood ? mk : 0) : damp(this.moodW, mood ? mk * Math.min(1.2, mood.k) : 0, 4, dt);
    this.talkW = snap ? +!!talk : damp(this.talkW, talk ? 1 : 0, A.talkPerS, dt);
    this.hearW = snap ? +!!hear : damp(this.hearW, hear ? 1 : 0, A.hearPerS, dt);
    if (talk && talk !== this.line) { this.line = talk; this.gv = Math.floor(this.rnd() * 2); this.gT = A.gestureEveryS * (0.7 + this.rnd() * 0.6); this.gOff = this.rnd() * 6; this.lines++; this.fresh = true; }
    if ((this.gT -= dt) < 0) { this.gT = A.gestureEveryS * (0.7 + this.rnd() * 0.6); if (talk || hear) { this.gv ^= 1; this.crossfade(A.gestureFadeS); } }
    if ((this.vT -= dt) < 0) { this.vT = 8 + this.rnd() * 10; if (name === 'idle' && !talk && this.mv < 0.1) { this.v++; this.crossfade(0.6); } }

    // ---- action
    const act = a.act && ACTS[a.act.name] ? a.act : null;
    if (act && act.n !== this.actN) {
      c.seat = !!L.seat; c.a = a;
      [this.alt, c.near] = variant(this, a, g, act, c) || [null, null];
      c.eye = (a.eye ? a.eye.y - a.y - (a.seat || 0) : (a.h || 1.75) * 0.93);
    }
    const D = act ? this.alt || style.acts?.[act.name] || ACTS[act.name] : null;
    if (act && act.n !== this.actN) {
      this.actN = act.n; this.prevAct = act.name; this.crossfade(Math.min(D.in ?? A.actInS, 0.12) * (act.t > 0.05 ? 0.6 : 1));
      this.actWas = this.lt < 0.3 ? this.was : this.loop; this.visor0 = +st.visor || 0; this.tic = null;
      this.side = Math.abs(this.vel[0]) > 0.5 ? Math.sign(this.vel[0]) : act.n % 2 ? 1 : -1;
    } else if (!act && this.lastAct) { if (!ACTS[this.lastAct]?.stay) this.crossfade(ACTS[this.lastAct]?.out ?? A.actOutS); }
    this.lastAct = act ? act.name : null;
    if (act) this.prevT = this.t;

    // ---- context for authored motion
    const held = a.held?.R || null, heldL = a.held?.L || null;
    if (held !== this.held || heldL !== this.heldL) { if (this.init) this.crossfade(0.2); this.held = held; this.heldL = heldL; }
    const fixedLow = L.seat || L.low || L.air;
    Object.assign(c, { t: this.t, lt: this.lt, ph: this.ph, mv: this.mv, sp: this.sp, held, heldL, talk: !!talk, talkW: this.talkW, hear: !!hear, beat: this.face.beat, v: this.v, mood: mood?.emo, a,
      seat: !!L.seat, climb: this.climb, stand: false, load: null, glow: +st.glow || 0, gallop: name === 'ride' ? Math.max(+a.attach?.on?.st?.gallop || 0, Math.min(1, Math.hypot(this.vel[0], this.vel[2]) / 4), this.mv) : 0, aimPitch: clamp(ctx.lookPitch || 0, -0.5, 0.5) * 0.8, style });
    p.held = held;
    // a performer plays to the house
    if (style.vaude) {
      const cam = g?.cam?.pos, show = (name === 'dance' || name === 'jig') && cam && !a.feed;
      const want = show ? clamp(wrap(Math.atan2(cam.x - a.x, cam.z - a.z) - a.yaw), -1.8, 1.8) * 0.8 : 0;
      this.cheat = snap ? want : damp(this.cheat || 0, want, 6, dt); c.cheat = this.cheat;
    }
    // typing at a standing console
    if (name === 'type' && g?.activity?.s?.who === a && g.activity.s.posed) c.stand = true;
    if (name === 'carryPerson' && g?.actors) { c.rider = null; for (const o of g.actors.values()) if (o.attach?.on === a && o.loop === 'carried') c.rider = o.attach; }
    if (name === 'carryHeavy' && g?.props) for (const o of g.props.values()) {
      const on = o.attach?.on; if (!on || !(on === a || on === a.attach?.on) || Math.abs(o.attach.x) < 0.4) continue;
      c.load = (on === a ? o.attach.x : o.attach.x - a.attach.x) > 0 ? 'L' : 'R';
    }
    const paired = name === 'hug' || name === 'kiss' ? name : act && (act.name === 'handshake' || act.name === 'highfive' || act.name === 'pinch') ? act.name : null;
    this.mate = paired ? this.partner(a, g, paired) : null;
    c.reach = this.mate ? { d: this.pd, y: this.mate.y - a.y + this.mate.h * 0.82 } : null;
    c.mateD = this.mate ? this.pd : 0;
    c.tall = this.mate ? clamp(a.h - this.mate.h, -0.4, 0.4) : 0;
    c.meetY = this.mate ? clamp(Math.min(a.h, this.mate.h) * 0.62 + Math.abs(a.h - this.mate.h) * 0.25, 0.5, 1.3) : (a.h || 1.75) * 0.6;

    // ---- base layer
    const walks = !fixedLow && (L.up || L.walk || L.gait);
    const canTalk = (L.talk || 0) * (talk?.L?.still || this.line?.L?.still ? 0.3 : 1);
    const M = this.mood, live = this.live;
    let take = null;
    if (live) {
      if (name === 'sit') {
        const want = (this.moodW > 0.3 && !talk && seatMood(M) && this.clip(seatMood(M))) || seatClip(this, g);
        if (want !== this.seat) { if (this.seat && this.lt > 0.1) this.crossfade(0.8); this.seat = want; }
      }
      take = loopTake(this, name, c);
      if (take && take.E.seat) { c.seated = seatOf(this, take.clip); }
    }
    let base = typeof L.clip === 'function' ? L.clip(c) : L.clip;
    base = take ? take.clip : name === 'sit' ? this.sitClip : base ? this.clip(base) : null;
    sample(base || this.idle, take ? loopTime(take.E, base, this.t) : this.t, P);
    if (L.idle && !style.blob) {
      if (this.hearW > 0.01) blend(P, sample(live ? hearClip(this, M) : this.clip(M?.hear) || this.clip('listen'), this.t, T1), this.hearW * 0.8);
    }
    let sat_ = 0;
    if (this.talkW > 0.01 && canTalk > 0 && !style.blob) {
      if (live) {
        const gc = sayClip(this, M, this.lines), lips = ON.delivery && talk ? ctx.lips : null;
        if (gc !== this.gc || this.fresh) {
          if (this.gc && this.talkW > 0.3) this.crossfade(0.4);
          this.gc = gc; this.fresh = false; this.phrase.begin(gc, this.t + (this.gOff || 0), lips?.beats, lips?.t || 0);
        }
        const gt = this.phrase.step(dt, lips?.beats, lips?.t || 0), gw = this.talkW * canTalk;
        if (take && name === 'sit') { seatTalk(this, P, gc, gt, gw * 0.9, M, this.lines); sat_ = gw; }
        else if (take?.E.seat) graft(P, sample(gc, gt, T1), gw * 0.6, { keep: 0.9, mean: about(gc).mean, arms: 0 });
        else if (L.idle) blend(P, sample(gc, gt, T1), gw * 0.95);
        else graft(P, sample(gc, gt, T1), gw * 0.8, { keep: 0.8, mean: about(gc).mean });
      } else {
        let gname = M?.say || 'say'; if (gname === 'say' && this.seed > 0.5) gname = 'say2';
        if (this.def.female && (M?.emo === 'panic' || M?.emo === 'whine')) gname = 'sayStressF';
        if (!this.def.female && this.gv && (gname === 'sayAngry' || gname === 'sayExcited')) gname += '2';
        const gc = this.clip(gname) || this.clip('say');
        if (gc !== this.gc) { if (this.gc && this.talkW > 0.3) this.crossfade(0.4); this.gc = gc; }
        sample(gc, this.t + (this.gOff || 0), T1);
        blend(P, T1, this.talkW * 0.9 * canTalk, L.idle ? null : UPPER);
      }
    }
    // idle business taken from capture
    if (live && ON.tics) {
      const can = (L.idle || name === 'sit') && !act && !talk && !hear && this.mv < 0.1 && !held && !heldL && !ctx.far && !(+st.sleep > 0.5);
      if (can) this.idleTake(dt, name === 'sit'); else if (this.tic?.clip) { this.tic = null; this.crossfade(0.4); }
      if (this.tic?.clip) { const T = this.tic; playTic(P, T.clip, T.t, smooth(T.t / 0.4) * smooth((T.d - T.t) / 0.5) * (T.seat ? 0.9 : 0.85), T.seat); }
    }
    if (walks && this.mv > 0.01) {
      if (take?.E.walk) { copy(this.keepP ||= newPose(), P); this.loco(P, dt, L); graft(P, this.keepP, this.mv * 0.85, { keep: 0.6 }); }
      else this.loco(P, dt, L);
    }
    else if (this.mv > 0.01) this.ph = (this.ph + dt * this.sp / (this.legM * 1.2)) % 1;

    // a full-body action with captured motion beneath
    let u = 0, w = 0, upper = false, played = null, flip = false;
    if (act) {
      u = act.loop ? (act.t / act.d) % 1 : clamp(act.t / act.d, 0, 1);
      const tin = D.in ?? A.actInS, tout = D.out ?? A.actOutS, end = act.hold || act.loop || D.stay || act.down;
      w = (act.loop ? 1 : smooth(act.t / tin + (tin < 0.06 ? 0.5 : 0))) * (end ? 1 : smooth((act.d - act.t) / Math.min(tout, act.d * 0.4)));
      if (act.hold && u >= 1) u = D.holdAt ?? Math.max(act.hit / act.d, 0.6);
      upper = !D.full ? (!!act.upper || !!D.up || !!fixedLow || (this.mv > 0.4 && !D.stay)) : !!L.seat && !D.stay;
      if (style.blob) upper = true;
      Object.assign(c, { h: clamp(act.hit / act.d, 0.02, 0.95), hs: act.hit, s: act.loop ? act.t : u * act.d, n: act.n, was: this.actWas, wasLow: LOW.has(this.actWas), side: this.side,
        airborne: !!a.driven || (a.vy || 0) !== 0, visorUp: (+st.visor || 0) >= this.visor0 && !(this.visor0 > 0.5) });
      // one-handed business goes to the hand that holds the prop, or to the free one
      const pointWith = act.name === 'point' && (held === 'remote' || held === 'cane') || act.name === 'press' && (held === 'glove' || held === 'keycard' || held === 'remote');
      flip = ONEHAND.has(act.name) && !pointWith && (KEEP.has(act.name) ? !held && !!heldL : !!held && !heldL);
      if (live && D === ACTS[act.name]) played = actTake(this, act.name, c, act.n);
      const cn = played ? null : typeof D.clip === 'function' ? D.clip(c) : D.clip, cl = cn && this.clip(cn);
      if (played) {
        playAct(P, played, u, w, upper, flip || (played.E.alt && act.n % 2 === 0), c, D.stay);
        c.clipped = !upper && played.E.mode !== 'add';
      } else if (cl && !upper) { const [s0, s1] = D.span || [0, 1]; blend(P, sample(cl, lerp(s0, s1, u) * cl.d, T1), Math.max(w, D.stay ? 1 : 0)); c.clipped = true; } else c.clipped = false;
    }

    // ---- authored layers
    p.begin(P); p.soft = live; p.seated = live && !!L.seat;
    const full = act && !upper && w > 0.01;
    if (walks && Math.abs(this.strafe) > 0.02 && this.mv > 0.05) { const y = this.strafe * this.mv; p.tilt(0, y, 0); p.lean(0, 0, -y * 0.8); }
    if (style.out && !fixedLow) { turnBone(P, 7, qaxis(0, 0, 1, style.out)); turnBone(P, 13, qaxis(0, 0, 1, -style.out)); this.k.sub(6); this.k.sub(12); }

    // breathing
    const breath = S(this.t * A.breathHz * TAU);
    if (!style.stiff) p.lean(breath * A.breathRad);

    const bw = full ? 1 - w : 1;
    if (bw > 0.01) {
      p.w = bw;
      if (style.blob) { style.stand(p, c); if (L.f && !L.low) { p.lower = false; L.f(p, c); p.lower = true; } }
      else if (L.idle) {
        const calm = 1 - Math.max(this.talkW, this.hearW * 0.6) * (style.stiff || style.dog ? 0.6 : 0.85);
        if (this.mv < 0.99 && style.stand) { p.w = bw * (1 - this.mv) * (held ? Math.min(calm, 0.5) : calm); if (p.w > 0.01) { style.stand(p, c); if (held) p.arms.L.w = p.arms.R.w = 0; } }
        if (this.mv > 0.01 && style.go) { p.w = bw * this.mv; style.go(p, c); }
        p.w = bw;
      } else if (take) {
        if (!(played && full && c.clipped)) overLoop(p, c, L, take.E, bw);
        if (name === 'sit') restHands(p, bw * (1 - w), sat_);
      } else if (L.f) L.f(p, c);
      if (L.seat && !talk && +st.sleep > 0.5) { p.lean(0.12); p.head(0.4, 0, 0.1); p.feel({ blink: 1 }); p.nolook(); }
      // posture of the mood
      if (M && this.moodW > 0.01 && (L.idle || L.talk)) {
        const b = M.b, k = this.moodW * bw * (L.idle ? 1 : 0.6);
        p.w = 1;
        p.lean((b.lean || 0) * k, (b.side || 0) * k + (b.shake ? S(this.t * 40) * 0.012 * b.shake * k : 0));
        p.head(M.pitch * k, 0, (b.roll || 0) * k);
        if (b.sh) p.shrug(b.sh * k);
        if (b.bob && L.idle && this.mv < 0.3 && !style.blob) p.move(0, -Math.abs(S(this.t * 7)) * 0.025 * b.bob * k, 0);
        if (b.nod && !style.sleepy) doze(p, c, 0.6 * k);
        if (b.wag) p.drive.wag = Math.max(p.drive.wag || 0, b.wag * k);
        if (b.ears) p.drive.ears = b.ears * k;
        p.w = bw;
      }
      // idle business
      if (this.tic?.clip) { if (HEAD_TICS.has(this.tic.n)) clearHead(p); }
      else if (ON.tics && L.idle && !act && !talk && !hear && this.mv < 0.1 && !held && !ctx.far) this.business(dt, p, c);
      else this.tic = null;
      // gestures
      const fam = M?.b.g || 'calm', G = GESTURES[fam];
      if (ON.gestures && G && canTalk > 0) {
        const gw = this.talkW * A.gestureK * canTalk * (style.gest ?? 1) * (0.6 + 0.4 * Math.min(1.3, M?.k || 1)) * (1 - this.mv * 0.6);
        const lw = (LISTEN[fam] || 0) * this.hearW * canTalk * (1 - this.mv);
        const over = live ? gestK(fam) * (lw > gw ? 1.3 : 1) : 1, k = Math.min(1, Math.max(gw, lw)) * bw * over;
        if (k > 0.02) {
          const saveL = heldL ? { ...p.arms.L } : null, saveR = held ? { ...p.arms.R } : null;
          // a hand that rests on the body does not stop halfway there
          if (live) p.touchK = 1.25 / over;
          G(p, this.t, ctx.lips && ON.delivery ? Math.max(this.delivery.o.beat, this.face.beat * 0.5) : this.face.beat, k, this.gv);
          p.touchK = 0;
          if (saveL) p.arms.L = saveL; if (saveR) p.arms.R = saveR;
        }
      }
      // what is carried
      if (style.vaude && heldL === 'hat') { p.arms.L.w = 0; if (L.idle) onHips(p, 'L', 0.9); }
      const owns = L.idle || (L.talk && !p.drive.propR) || (OWNS.has(name) && !p.drive.propR);
      if (owns || (held && isBlade(held) && !L.low && !['guard', 'aim', 'strain', 'shield'].includes(name))) {
        p.w = bw;
        if (held) carry(p, c, 'R', held, L.idle || name === 'sit' ? 1 : 0.9);
        if (heldL && !(style.vaude && heldL === 'hat')) carry(p, c, 'L', heldL);
      }
      p.w = 1;
    }
    // speech moves the head
    const lips = ON.delivery && talk ? ctx.lips : null, heard = ON.delivery && hear ? ctx.heard : null;
    const dl = this.delivery.update(dt, talk, lips, hear, heard, M?.b.e ?? 0.6);
    if (!L.low && (Math.abs(dl.pitch) + Math.abs(dl.yaw) + Math.abs(dl.roll) + Math.abs(dl.sh) + Math.abs(dl.lean) > 0.002)) {
      p.head(dl.pitch, dl.yaw, dl.roll); if (Math.abs(dl.sh) > 0.005) p.shrug(dl.sh); if (Math.abs(dl.lean) > 0.005) p.lean(dl.lean);
    }
    if (lips && !L.low) { const e = (M?.b.e ?? 0.6) * this.talkW; p.head((this.face.open - this.face.stress) * A.nodRad * 0.8 * e, wob(this.t * 0.8, 5) * 0.05 * e, wob(this.t * 0.6, 9) * 0.04 * e); }
    else if (heard && !L.low) p.head(0, 0, 0.03 * this.hearW);
    else if (this.talkW > 0.01 && !L.low) { const e = (M?.b.e ?? 0.6) * this.talkW; p.head((this.face.open - this.face.stress) * A.nodRad * 1.5 * e - this.face.beat * 0.03, wob(this.t * 0.8, 5) * 0.08 * e, wob(this.t * 0.6, 9) * 0.07 * e); }
    else if (this.hearW > 0.01 && !L.low) { const n = (this.t % 5) / 5; p.head(n < 0.2 ? Math.max(0, S(n * 60)) * 0.08 * this.hearW : 0, 0, 0.04 * this.hearW); }

    // lean into starts, stops and turns
    if (walks && dt > 0) {
      this.lean = damp(this.lean, clamp((spT - prev) / Math.max(dt, 0.008) * A.leanPerMps2 * 0.2 + this.sp * 0.012, -A.leanMaxRad, A.leanMaxRad), 6, dt);
      this.bank = damp(this.bank, clamp(this.spin * A.bankPerRadS * Math.min(1.5, this.sp / 3), -A.bankMaxRad, A.bankMaxRad), 6, dt);
      if (Math.abs(this.lean) + Math.abs(this.bank) > 0.003) p.lean(this.lean * this.back, this.bank);
    }
    if (body.flinch) { this.flinch = Math.max(this.flinch, body.flinch); body.flinch = 0; }
    if (this.flinch > 0.01) { p.lean(-0.15 * this.flinch); p.head(-0.2 * this.flinch); this.flinch = damp(this.flinch, 0, A.flinchPerS, dt); }

    if (act && w > 0.01) {
      const keep = { ...p.drive };
      if (full) { p.drive = {}; for (const n in keep) if (typeof keep[n] === 'number') p.drive[n] = keep[n] * (1 - w); else if (style.vaude) p.drive[n] = keep[n]; }
      p.w = w; p.lower = !upper;
      // one-handed business goes to the hand that holds the prop, or to the free one
      const uses = KEEP.has(act.name);
      p.flip = flip;
      const saveR = upper && held && !uses && !p.flip && p.arms.R.w > 0 ? { ...p.arms.R } : null;
      if (played) {
        // arms the loop was holding give way to the take
        if (upper && played.E.mode !== 'add') for (const s of ['L', 'R']) if (!(s === 'R' ? held && !flip : heldL && flip)) p.arms[s].w *= 1 - w;
        overAct(p, u, c, D, played.E, w);
      } else D.f(p, u, c);
      if (saveR && !['shrug', 'cheerOnce', 'startle', 'recoil', 'visor', 'laugh', 'yawn'].includes(act.name)) p.arms.R = saveR;
      p.w = 1; p.lower = true; p.flip = false;
      if (p.drive.propR && !held && !heldL) p.held = p.drive.propR;
    }
    if (held && !p.arms.R.g && holdOf(held).kind !== 'ring') p.grip('R', 'hold');
    if (heldL && !p.arms.L.g) p.grip('L', 'hold');

    // ---- in conversation the face stays toward the other person, however many layers tip it
    const engage = ON.level && !style.blob && !style.sleepy && (L.idle || L.talk) && !L.low ? Math.max(this.talkW, this.hearW) * (1 - w) * (M?.b.nod ? 0 : 1) * p.lookK : 0;
    this.gazeKeep = 0;
    if (engage > 0.01) {
      const f = qrot(this.k.wq[5], [0, 0, 1]), pit = Math.asin(clamp(-f[1], -1, 1)), yaw = Math.atan2(f[0], f[2]);
      const ease = (v, lim) => lim * Math.tanh(v / lim);
      const dp = (ease(pit, pit < 0 ? A.chinUpRad : A.chinDownRad) - pit) * engage, dy = (ease(yaw, A.chatYawRad) - yaw) * engage;
      this.gazeKeep = -dp;
      if (Math.abs(dp) + Math.abs(dy) > 0.002) p.head(dp, dy);
    }

    // ---- gaze
    let ly = ctx.look || 0, lp = ctx.lookPitch || 0;
    if (ON.notice && !a.lookAt && g?.player && g.player !== a && L.idle && !talk && !a.o?.extra && this.mv < 0.2 && g.control === 'walk') {
      const o = g.player, dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz);
      if (d < A.noticeM && d > 0.5) { const y = wrap(Math.atan2(dx, dz) - a.yaw); if (Math.abs(y) < 1.6) { ly = y * 0.8; lp = clamp(-Math.atan2((o.h - a.h) * 0.9, d), -0.4, 0.4); } }
    }
    const lk = ON.look ? p.lookK * (L.low ? 0 : 1) : 0;
    const backwards = +st.backwards > 0.5;
    ly = clamp(ly, -A.lookMaxRad, A.lookMaxRad) * lk; lp = clamp(lp, -A.pitchMaxRad, A.pitchMaxRad) * lk;
    const errY = ly - this.lookY, errP = lp - this.lookP;
    this.lookY = snap ? ly : damp(this.lookY, ly, A.lookPerS, dt); this.lookP = snap ? lp : damp(this.lookP, lp, A.lookPerS, dt);
    if (Math.abs(this.lookY) + Math.abs(this.lookP) > 0.003 && !backwards) {
      const sp_ = A.lookSpine * (this.mv > 0.5 || held ? 0.4 : 1) * sat(Math.abs(this.lookY) * 1.5), rest = this.lookY * (1 - sp_);
      if (sp_ > 0) { const q = qaxis(0, 1, 0, this.lookY * sp_ / 2); turnBone(P, 2, q); turnBone(P, 3, q); }
      turnBone(P, 4, qeul(this.lookP * 0.4, rest * 0.4, 0)); turnBone(P, 5, qeul(this.lookP * 0.6, rest * 0.6, 0));
      this.k.sub(2);
    }
    this.backK = snap ? +backwards : damp(this.backK || 0, +backwards, 10, dt);

    // ---- footing on slopes
    const grounded = ON.ground && !fixedLow && !a.fixed && !ctx.far && (ctx.dist || 0) < A.groundFarM && g?.world && g.set?.floor !== null && !(full && (D.stay || c.clipped || D.full));
    this.footing(dt, a, g, grounded, snap);

    p.solve();
    if (this.backK > 0.01) { turnBone(P, 4, qaxis(0, 1, 0, Math.PI * 0.35 * this.backK)); turnBone(P, 5, qaxis(0, 1, 0, Math.PI * 0.65 * this.backK + this.lookY * 0.5)); }

    // ---- transition
    if (ON.inertia) {
      if (snap) this.inertia.clear(); else if (this.fade >= 1) this.inertia.stop();
      this.inertia.apply(this.cur, P, dt);
      this.fade = this.inertia.on ? 0.5 : 1;
    } else {
      if (snap) this.fade = 1; else this.fade = Math.min(1, this.fade + dt / this.fadeT);
      copy(this.cur, P);
      if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade));
    }
    for (const s of ['L', 'R']) { const G_ = p.arms[s].g; this.idx[s] = damp(this.idx[s], G_ ? G_[1] - G_[0] : 0, snap ? 1e3 : 20, dt); }
    this.init = true;

    // ---- face and the channels the body reads
    const dr = p.drive, tongue = Math.max(+st.tongue || 0, dr.tongue || 0);
    const asleep = L.low && name !== 'crawl' && !talk;
    if (!ctx.far || snap) this.face.update(dt, { talk, hear, mouth: ctx.mouth, tone: ctx.tone, lips: ctx.lips, heard: ctx.heard, delivery: this.delivery.o, mood: asleep ? null : mood, k: mk, over: talk && L.low ? null : p.face, rest: style.face, lookErr: errY, pitchErr: errP - this.gazeKeep * 0.5, shut: asleep && !act, up: dr.lookUp, tongue: this.body.extra?.tongue || dr.tongue || this.body.head ? tongue : 0, snap });
    const d = body.drive;
    if (d) {
      d.talk = this.face.open; d.tongue = dr.tongue || 0; d.glow = dr.glow || 0; d.squash = ON.squash ? dr.squash || 0 : 0; d.fire = dr.fire || 0; d.recoil = dr.recoil || 0;
      d.propR = held ? null : dr.propR || null; d.propL = heldL ? null : dr.propL || null;
      d.swipe = dr.swipe || 0; d.drape = L.drape || 0;
      d.wag = Math.max(+st.wag || 0, dr.wag || 0); d.ears = (+st.ears || 0) + (dr.ears || 0);
    }
    this.out.drive = dr;
    return this.cur;
  }

  idleTake(dt, seat) {
    if (this.tic) { if (this.tic.clip && (this.tic.t += dt) >= this.tic.d) this.tic = null; return; }
    if (seat) { if ((this.ticT -= dt * 0.7) > 0) return; this.ticT = A.ticEveryS * (0.6 + this.rnd()); }
    else { if (this.ticT - dt > 0 || !this.style.tics?.length) return; }
    const n = seat ? SEAT_TICS[Math.floor(this.rnd() * SEAT_TICS.length)] : this.style.tics[Math.floor(this.rnd() * this.style.tics.length)];
    const clip = (this.def.meta?.faceK || 1) > 1.1 && HEAD_TICS.has(n) ? null : this.clip(seat ? n : TIC_TAKES[n]);
    if (seat && !clip) return;
    if (!seat) this.ticT = A.ticEveryS * (0.6 + this.rnd());
    this.tic = clip ? { n, clip, t: 0, d: clip.d, seat } : { n, t: 0, d: TICS[n] ? A.ticS : 1.6 };
  }

  business(dt, p, c) {
    const list = this.style.tics; if (!list?.length) return;
    if (!this.tic) { if ((this.ticT -= dt) > 0) return; const n = list[Math.floor(this.rnd() * list.length)]; this.tic = { n, t: 0, d: TICS[n] ? A.ticS : 1.6 }; this.ticT = A.ticEveryS * (0.6 + this.rnd()); }
    const T = this.tic; T.t += dt; const u = T.t / T.d;
    if (u >= 1) { this.tic = null; return; }
    const w0 = p.w; p.w = w0 * smooth(u / 0.2) * smooth((1 - u) / 0.25);
    if (TICS[T.n]) TICS[T.n](p, u, c);
    else if (ACTS[T.n]) { Object.assign(c, { h: 0.4, hs: 0.64, s: T.t, n: 0, was: 'idle', wasLow: false }); ACTS[T.n].f(p, u, c); }
    p.w = w0;
  }

  footing(dt, a, g, on, snap) {
    const k = this.k, p = this.p;
    let any = false;
    for (const s of ['L', 'R']) {
      let want = 0; const L = p.legs[s];
      if (on && !L.free) {
        const f = L.w > 0.5 ? L.t : L.at, x = f[0] * this.scale, z = f[2] * this.scale, cy = Math.cos(a.yaw), sy = Math.sin(a.yaw);
        const h = g.world.ground(a.x + x * cy + z * sy, a.z - x * sy + z * cy, a.y + 0.3) - a.y;
        want = Math.abs(h) > A.groundMaxM * 1.5 ? 0 : clamp(h, -A.groundMaxM, A.groundMaxM);
      }
      this.gy[s] = snap ? want : damp(this.gy[s], want, A.groundPerS, dt);
      if (Math.abs(this.gy[s]) > 0.004) any = true;
    }
    if (!any) return;
    const lo = Math.min(0, this.gy.L, this.gy.R) / this.scale;
    if (lo < 0) k.moveHip([0, lo, 0]);
    for (const s of ['L', 'R']) {
      const L = p.legs[s], d = this.gy[s] / this.scale; if (L.free) continue;
      L.at = [L.at[0], L.at[1] + d, L.at[2]]; if (L.t) L.t = [L.t[0], L.t[1] + d, L.t[2]];
    }
    p.plant = 1;
  }
}
