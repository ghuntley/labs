// Per-person animation state: which clip plays, crossfades, gait driven by distance, overlays and gaze. Pure.
import { TUNE, ease } from './tuning.js';
import { newPose, blend, amplify, twist, ARM_L, ARM_R, ARMS, SWAY, HEAD, B } from './rig.js';

export const GAITS = new Set(['walk', 'hurry', 'stroll', 'run', 'flee']);
export const CLIPS = ['idle', 'walk', 'walk2', 'walk3', 'walk4', 'walk5', 'hurry', 'stroll', 'run', 'flee', 'look', 'think', 'nervous', 'talk', 'listen', 'laugh',
  'phone', 'text', 'browse', 'work', 'read', 'drink', 'carry', 'umbrella', 'dance', 'dance2', 'cheer', 'clap', 'wave', 'lookup', 'cower', 'crouch', 'sit', 'dine',
  'turn_l', 'turn_r', 'turn_l180', 'turn_r180'];
const ALIAS = { chat: 'talk', stand: 'idle', wait: 'idle', jog: 'run', sprint: 'flee', panic: 'flee', gawk: 'lookup', look_up: 'lookup', lookUp: 'lookup', eat: 'dine',
  sit_table: 'dine', seated: 'sit', shop: 'browse', call: 'phone', fast: 'hurry', slow: 'stroll', scared: 'cower', duck: 'cower', applaud: 'clap',
  walk_phone: 'walk5', walk_carry: 'walk4', walk_text: 'walk6', walk_umbrella: 'walk7' };
// legacy gait names and what they imply
const IMPLIED = { walk2: ['hurry', null], walk3: ['stroll', null], walk4: ['walk', 'carry'], walk5: ['walk', 'phone'], walk6: ['walk', 'text'], walk7: ['walk', 'umbrella'] };
export const known = c => c === 'auto' || CLIPS.includes(c) || c in ALIAS || c in IMPLIED;
export function resolve(c) {
  if (c === 'auto' || c == null) return { g: 'auto', over: null };
  c = ALIAS[c] || c;
  if (IMPLIED[c]) return { g: IMPLIED[c][0], over: IMPLIED[c][1], fixed: true };
  return CLIPS.includes(c) ? { g: c, over: null } : null;
}

// Upper-body layers laid over a gait: source group, bones, weight on the head.
const OVER = {
  phone: { g: 'phone', bones: ARM_R, head: 0.8, prop: 'phone', hand: 'R' },
  text: { g: 'text', bones: ARM_R, head: 1, prop: 'phone', hand: 'R' },
  umbrella: { g: 'umbrella', bones: ARM_L, head: 0, prop: 'umbrella', hand: 'L' },
  cup: { g: 'drink', v: 1, bones: ARM_R, head: 0, prop: 'cup', hand: 'R' },
  carry: { g: null, bones: ARM_R, head: 0, hand: 'R' },
  carryL: { g: null, bones: ARM_L, head: 0, hand: 'L' },
  // posed holds; these stay on while standing
  clutch: { g: 'hold_clutch', bones: ARM_R, head: 0, hand: 'R', grip: 0.25, keep: true },
  crook: { g: 'hold_crook', bones: ARM_R, head: 0, hand: 'R', grip: 0.3, keep: true },
  strap: { g: 'hold_strap', bones: ARM_L, head: 0, hand: 'L', grip: 0.8, keep: true },
  straps: { g: 'hold_straps', bones: ARMS, head: 0, hand: 'B', grip: 0.8, keep: true },
  cradle: { g: 'hold_cradle', bones: ARMS, head: 0, hand: 'B', grip: 0.2, keep: true },
  behind: { g: 'hold_behind', bones: ARMS, head: 0, hand: 'B', grip: 0.5, keep: true },
};
export const OVERLAYS = Object.keys(OVER);
const KEEP_ON = new Set(['idle', 'look', 'carry', 'think', 'listen', 'talk', 'nervous', 'laugh']);
const HELD_ON = new Set(['browse', 'work', 'lookup', 'cheer', 'clap', 'wave', 'dance', 'dance2']);
const SPINE = [2, 3], UPPER_MIX = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const h1 = n => { const x = Math.sin(n * 91.7 + 17.3) * 43758.5453; return x - Math.floor(x); };
const SWAP = new Set(['@idle', 'idle', 'talk', 'listen', 'dance', 'dance2', 'browse', 'dine', 'sit']);
const tmp = newPose(), tmp2 = newPose();
const wrap = a => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

export class Animator {
  constructor(rig, r) {
    this.rig = rig; this.r = r; this.seed = r();
    this.want = 'auto'; this.over = null; this.carry = null; this.fixedGait = false;
    this.cur = null; this.u = r(); this.prev = null; this.pu = 0; this.mix = 1; this.fade = TUNE.blendSec;
    this.rate = 1 + (r() - 0.5) * 2 * TUNE.rateJitter;
    this.speed = 0; this.moving = false; this.still = 0; this.fresh = true;
    this.pref = r(); this.gaitKind = 'walk'; this.idleKind = 'idle'; this.idleT = r.range(...TUNE.idleSwapSec);
    this.look = { yaw: 0, pitch: 0, w: 0 }; this.lookT = null;
    this.ou = r(); this.ow = 0; this.ocur = null;
    this.turn = null; this.frozen = false; this.force = null; this.gk = null; this.lean = (r() - 0.5) * 0.06;
    this.pool = null; // weights for idle variations
    this.hold = false; // keep the chosen idle variation
    this.clock = this.seed * 50;
    // carriage: how this person holds themselves. Set through style().
    this.st = null; this.alt = null; this.mate = 0; this.chat = 0; this.chatT = 0; this.roll = 0; this.rollT = 0; this.wander = true;
  }
  /** Give this person their own way of moving. o: {older, girth, k} */
  style(o = {}) {
    const r = this.r, k = (o.k ?? 1) * TUNE.carriage, bell = () => (r() + r() + r() - 1.5) / 1.5, old = o.older ? 1 : 0, g = (o.girth || 1) - 1;
    this.st = k > 0 ? {
      swing: 1 + (r.range(-0.55, 0.3) - old * 0.2) * k,          // amplitude of arm and torso swing
      stoop: (Math.max(0, bell()) * 0.07 + old * r.range(0.06, 0.14) - Math.max(0, g) * 0.2) * k,
      spread: (Math.max(0, g) * 0.9 + r.range(-0.02, 0.04)) * k,  // arms away from the body
      nod: bell() * 0.12 * k, tilt: bell() * 0.06 * k, cock: bell() * 0.12 * k,
      lop: bell() * 0.04 * k, mixw: r.range(0.2, 0.5) * Math.min(1, k), alt: r(),
    } : null;
    this.lean = (r() - 0.5) * 0.08 * k;
  }

  /** Ask for a clip. 'auto' walks or stands according to movement. */
  play(name, o = {}) {
    const c = resolve(name); if (!c) return false;
    const same = this.want === c.g && this.variant === o.variant && this.cur;
    this.want = c.g; this.fixedGait = !!c.fixed || c.g === 'hurry' || c.g === 'stroll' || c.g === 'flee' || !!o.exact;
    this.over = o.over !== undefined ? o.over : c.over;
    this.variant = o.variant; this.fadeReq = o.fade;
    if (o.phase !== undefined) { this.u = o.phase; this.seed = o.phase; }
    if (!same) { this.turn = null; this.dirty = true; }
    if (o.snap) this.fresh = true;
    return true;
  }

  pickGait(g, v) {
    const R = this.rig;
    let kind = g === 'walk' && !this.fixedGait ? this.gaitKind : g, list = R.group(kind);
    if (this.variant != null) return list[this.variant % list.length];
    if (v > 0.3) {
      // prefer gaits whose natural pace is near, so cadence stays believable
      const run = g === 'run' || g === 'flee';
      const fam = this.fixedGait && !run ? list : (R.fam ||= { w: [...R.group('walk'), ...R.group('hurry'), ...R.group('stroll')], r: [...R.group('run'), ...R.group('flee')] })[run ? 'r' : 'w'];
      const scored = fam.map(c => [c, Math.abs(Math.log(v / c.speed)) + (c.g === kind ? 0 : run ? 0.4 : 0.15)]).sort((a, b) => a[1] - b[1]);
      list = (g === 'flee' ? scored.slice(0, 9).filter(s => s[1] < scored[0][1] + 0.4) : scored.slice(0, 4).filter(s => s[1] < scored[0][1] + 0.22)).map(s => s[0]);
      // someone holding a bag keeps that hand down
      if (g === 'flee' && this.carry?.startsWith('carry')) { const free = list.filter(c => !c.up || c.up.length === 1); if (free.length) list = free; }
      // the upper body borrows from a neighbour, so few people walk quite alike
      const c = list[Math.floor(this.pref * list.length) % list.length];
      this.alt = null;
      if (this.st && !run) { const o = scored.slice(0, 5).map(s => s[0]).filter(x => x !== c); if (o.length) this.alt = o[Math.floor(this.st.alt * o.length)]; }
      return c;
    }
    this.alt = null;
    return list[Math.floor(this.pref * list.length) % list.length];
  }
  pickIdle(g) {
    const list = this.rig.group(g);
    if (this.variant !== undefined && this.variant !== null) return list[this.variant % list.length];
    const any = l => l[Math.floor(this.r() * l.length)];
    if (this.carry === 'umbrella' && g !== 'cower') return any(this.rig.group('umbrella'));
    if ((this.carry === 'carry' || this.carry === 'carryL') && g === 'idle') return any(this.rig.group('carry'));
    if (OVER[this.carry]?.keep && g === 'idle') return any(this.rig.group('idle').slice(0, 4));
    return list[Math.floor(this.r() * list.length)];
  }
  autoIdle() {
    if (!this.pool || this.carry) return this.idleKind;
    let s = 0; for (const k in this.pool) s += this.pool[k];
    let x = this.r() * s; for (const k in this.pool) if ((x -= this.pool[k]) <= 0) return k;
    return 'idle';
  }

  to(c, fade = TUNE.blendSec, keepPhase = false) {
    if (c === this.cur) return;
    if (this.cur && !this.fresh && fade > 0) { this.prev = this.cur; this.pu = this.u; this.mix = 0; this.fade = fade; }
    else { this.prev = null; this.mix = 1; }
    if (!keepPhase) this.u = c.once ? 0 : c.stride ? this.seed - Math.floor(this.seed) : this.r();
    this.cur = c;
  }

  get gait() { return !!this.cur?.stride; }
  get clip() { return this.cur?.stride && (this.gk === 'run' || this.gk === 'flee') ? this.gk : this.cur?.g; }

  /**
   * Advance by dt. dist: metres covered over the ground this step.
   * mode: how `want` is read. this.follow = true lets movement decide between walking and standing.
   */
  update(dt, dist, scale = 1) {
    if (this.frozen && this.cur && !this.dirty) return;
    if (this.frozen) dt = 0;
    const d = dist / scale;
    if (dt > 0) {
      const v = d / dt;
      this.speed = this.fresh ? v : this.speed + (v - this.speed) * ease(TUNE.speedSmoothHz, dt);
      if (this.speed > TUNE.startMoveMps) { this.moving = true; this.still = 0; }
      else if (this.speed < TUNE.stopMoveMps) { this.still += dt; if (this.still > TUNE.stopDelaySec || this.fresh) this.moving = false; }
    }
    let g = this.force || this.want;
    if (g === 'auto') g = this.moving ? (this.speed > TUNE.runMps * (this.gk === 'run' ? 0.85 : 1) ? 'run' : 'walk') : '@idle';
    else if (g === 'walk' && this.follow && !this.moving) g = '@idle';
    else if (g === 'idle' && this.vary) g = '@idle';
    const fade = this.fadeReq;
    if (this.turn && (GAITS.has(g) || this.dirty)) this.turn = null;
    if (!this.turn) {
      if (GAITS.has(g)) {
        const v = this.speed > 0.2 ? this.speed : this.hint || 0;
        if (!this.cur?.stride || this.dirty || this.gk !== g) { this.to(this.pickGait(g, v), fade ?? TUNE.gaitBlendSec, !!this.cur?.stride); this.gk = g; this.regait = 0.6; }
        else if ((this.regait -= dt) < 0 && this.speed > 0.3 && !this.fixedGait) {
          this.regait = 1.5;
          const k = v / this.cur.speed;
          if (k > 1.3 || k < 0.75) { const c = this.pickGait(g, v); if (Math.abs(Math.log(v / c.speed)) < Math.abs(Math.log(k)) - 0.15) this.to(c, 0.4, true); }
        }
      } else if (this.dirty || !this.cur || this.gk !== g) {
        this.to(this.pickIdle(g === '@idle' ? this.autoIdle() : g), fade); this.gk = g; this.idleT = this.r.range(...TUNE.idleSwapSec);
      } else if (dt > 0 && !this.hold && this.variant == null && (this.idleT -= dt) < 0) {
        this.idleT = this.r.range(...TUNE.idleSwapSec);
        if (SWAP.has(g)) this.to(this.pickIdle(g === '@idle' ? this.autoIdle() : g), 0.6);
      }
    }
    this.dirty = false; this.fadeReq = undefined;

    if (dt > 0) {
      this.clock += dt;
      this.u = this.advance(this.cur, this.u, dt, d);
      if (this.prev) { this.pu = this.advance(this.prev, this.pu, dt, d); this.mix += dt / this.fade; if (this.mix >= 1) { this.mix = 1; this.prev = null; } }
      if (this.turn && this.u >= 1) { this.turned = this.turn; this.turn = null; this.gk = null; }
    }
    // upper-body layer
    const want = this.over || this.carry, O = want && OVER[want], fleeing = this.gk === 'flee' || this.cur.g === 'flee';
    let w2 = !O ? null : this.cur.stride ? (fleeing && want !== 'cradle' ? null : want) : O.keep && (KEEP_ON.has(this.cur.g) || this.turn || (O.hand !== 'B' || want === 'cradle') && HELD_ON.has(this.cur.g)) ? want : null;
    if (w2 && this.cur.stride && (this.cur.g === 'run' || this.gk === 'run') && !w2.startsWith('carry') && w2 !== 'cradle') w2 = null;
    if (w2 && O.keep && !this.rig.groups[O.g]) w2 = null;
    if (this.fresh) { this.ocur = w2; this.ow = w2 ? 1 : 0; }
    else {
      if (!this.ocur) this.ocur = w2;
      const tgt = w2 && w2 === this.ocur ? 1 : 0;
      this.ow += Math.max(-dt * 3, Math.min(dt * 3, tgt - this.ow));
      if (this.ow <= 0) this.ocur = w2;
    }
    this.ou += dt / 6;
    // chatting with a companion walking alongside
    const chatting = this.mate && this.cur.stride && !fleeing && this.cur.g !== 'run' && (!w2 || w2.startsWith('carry') || w2 === 'strap') && h1(Math.floor(this.clock / 5 + this.seed * 9)) < 0.65;
    this.chat = this.fresh ? (chatting ? 1 : 0) : this.chat + ((chatting ? 1 : 0) - this.chat) * ease(2.5, dt);
    this.roll += (this.rollT - this.roll) * (this.fresh ? 1 : ease(5, dt));
    // gaze
    const L = this.look, k = this.fresh ? 1 : ease(TUNE.gazeEaseHz, dt);
    let T = this.lookT;
    if (!T && this.st && this.wander && this.cur.stride && !fleeing && this.chat < 0.1 && !(O && O.head)) {
      // eyes drift to shop windows and passers-by
      const x = this.clock / TUNE.wanderSec + this.seed * 31, i = Math.floor(x), u = h1(i);
      if (u < TUNE.wanderChance && x - i < 0.6) { T = this.wt ||= { yaw: 0, pitch: 0, w: 0.8 }; T.yaw = (h1(i + 0.5) - 0.5) * 1.7; T.pitch = (h1(i + 0.25) - 0.65) * 0.35; }
    }
    if (T) {
      if (L.w < 0.01) { L.yaw = T.yaw; L.pitch = T.pitch; }
      L.yaw += (T.yaw - L.yaw) * k; L.pitch += (T.pitch - L.pitch) * k; L.w += ((T.w ?? 1) - L.w) * (this.fresh ? 1 : k * 0.7);
    } else L.w -= L.w * (this.fresh ? 1 : k * 0.6);
    if (L.w < 0.002) L.w = 0;
    if (dt > 0) this.fresh = false;
  }
  advance(c, u, dt, d) {
    if (c.stride) {
      // feet follow the ground; a gait asked for on the spot plays at its own pace
      const step = this.treadmill ? dt / c.dur * this.rate : d / c.stride;
      u += step; return u - Math.floor(u);
    }
    if (c.once) return Math.min(1, u + dt / c.dur * (this.turn ? TUNE.turnSpeed : 1));
    u += dt / c.dur * this.rate; return u - Math.floor(u);
  }

  /** Begin a stepping turn of `delta` radians. Returns false when none fits. */
  startTurn(delta) {
    const a = Math.abs(delta); if (a < TUNE.turnInPlaceRad || this.turn || this.cur?.stride) return false;
    const g = (delta > 0 ? 'turn_l' : 'turn_r') + (a > 2.4 ? '180' : '');
    const c = this.rig.groups[g]?.[0]; if (!c) return false;
    this.to(c, 0.2); this.turn = { c, delta, done: 0 }; return true;
  }
  /** Radians turned since the last call. */
  turnStep() {
    const t = this.turn || this.turned; if (!t) return 0;
    const cv = t.c.curve, x = (this.turn ? this.u : 1) * (cv.length - 1), i = Math.min(cv.length - 2, x | 0), f = cv[i] + (cv[i + 1] - cv[i]) * (x - i);
    const now = this.turn ? f * t.delta : t.delta, s = now - t.done; t.done = now;
    if (!this.turn) this.turned = null;
    return s;
  }

  /** What the current clip or overlay holds. */
  held() {
    if (this.ocur && this.ow > 0.5) return OVER[this.ocur].prop || null;
    return this.cur?.prop || null;
  }

  /** Evaluate the pose. */
  pose(out) {
    const R = this.rig, c = this.cur || R.group('idle')[0];
    R.sample(c, this.u, out);
    const S = this.st;
    if (S && c.stride) {
      if (this.alt) { R.sample(this.alt, this.u, tmp); blend(out, tmp, S.mixw, UPPER_MIX); }
      amplify(out, R.mean(c), S.swing, SWAY);
    }
    if (this.prev && this.mix < 1) {
      R.sample(this.prev, this.pu, tmp);
      const t = this.mix * this.mix * (3 - 2 * this.mix);
      blend(tmp, out, t); out.set(tmp);
    }
    if (S && !c.once && c.g !== 'cower' && c.g !== 'crouch' && c.g !== 'sit' && c.g !== 'dine') {
      if (S.stoop) { twist(out, B.chest, 1, 0, 0, S.stoop * 0.5); twist(out, B.upperChest, 1, 0, 0, S.stoop * 0.6); twist(out, B.neck, 1, 0, 0, S.stoop * 0.5); twist(out, B.head, 1, 0, 0, -S.stoop * 1.1); }
      if (c.stride) {
        twist(out, B.upperArmL, 0, 0, 1, S.spread); twist(out, B.upperArmR, 0, 0, 1, -S.spread);
        twist(out, B.head, 1, 0, 0, S.nod); twist(out, B.head, 0, 1, 0, S.cock);
      }
      twist(out, B.head, 0, 0, 1, S.tilt); twist(out, B.upperChest, 0, 0, 1, S.lop);
    }
    if (this.chat > 0.01 && c.stride) {
      const list = R.groups[this.mate > 0 ? 'side_l' : 'side_r'];
      if (list) {
        R.sample(list[0], this.ou * 0.75, tmp2);
        blend(out, tmp2, this.chat * 0.8, HEAD); blend(out, tmp2, this.chat * 0.4, SPINE);
        if (this.talks && !this.ocur) blend(out, tmp2, this.chat * 0.7, this.mate > 0 ? ARM_R : ARM_L);
      }
    }
    if (this.ocur && this.ow > 0) {
      const O = OVER[this.ocur], w = this.ow;
      if (O.g) {
        const list = R.group(O.g), oc = list[Math.min(O.v || 0, list.length - 1)];
        R.sample(oc, this.ou, tmp2);
        blend(out, tmp2, w, O.bones);
        if (O.head) blend(out, tmp2, w * O.head, HEAD);
      } else {
        // a loaded arm swings less and hangs a little away from the leg
        R.sample(R.group('idle')[0], 0, tmp2);
        blend(out, tmp2, w * (this.load ?? 0.7), O.bones);
        const s = O.hand === 'R' ? -1 : 1;
        twist(out, O.bones[1], 0, 0, 1, s * 0.13 * w);
        // the body leans away from a heavy load
        if (c.stride) twist(out, B.spine, 0, 0, 1, s * 0.035 * w);
      }
      const gr = O.grip ?? 0.9;
      if (O.hand !== 'L') out[4] += (gr - out[4]) * w;
      if (O.hand !== 'R') out[3] += (gr - out[3]) * w;
    } else if (c.prop) { if (c.prop === 'umbrella') out[3] = 0.9; else out[4] = Math.max(out[4], 0.7); }
    if (c.stride && this.lean) twist(out, B.chest, 1, 0, 0, this.lean);
    if (c.stride && Math.abs(this.roll) > 1e-3) { twist(out, B.spine, 0, 0, 1, this.roll * 0.6); twist(out, B.chest, 0, 0, 1, this.roll * 0.4); }
    return out;
  }
}
export { wrap };
