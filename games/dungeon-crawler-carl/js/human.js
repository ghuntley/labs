// Clip-driven animation for the human cast: locomotion blending, cross-faded one-shots, look-at and jaw flap.
import * as THREE from './three.js';
import { fetchBin } from './model.js';
import { clamp, damp, lerp } from '../core/util.js';

let LIB = null;
const TYPES = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, u32: Uint32Array };

export async function loadAnims() {
  if (LIB) return LIB;
  const buf = await fetchBin('anims.bin');
  const hl = new DataView(buf).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  const view = k => { const [t, o, n] = head.views[k]; return new TYPES[t](buf, 8 + hl + o, n); };
  const q = view('rot'), rot = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) rot[i] = q[i] / 32767;
  for (const [name, c] of Object.entries(head.clips)) { c.name = name; c.len = (c.loop ? c.frames : c.frames - 1) / c.fps; }
  LIB = { tracks: head.tracks, clips: head.clips, rot, root: view('root'), n: head.tracks.length };
  return LIB;
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
// upper body mask for layered actions while moving
const LOWER = new Set(['hips', 'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR']);

class Pose {
  constructor(n) { this.q = new Float32Array(n * 4); this.r = new Float32Array(3); for (let i = 0; i < n; i++) this.q[i * 4 + 3] = 1; }
  copy(p) { this.q.set(p.q); this.r.set(p.r); return this; }
  sample(c, t) {
    const n = LIB.n; let f = t * c.fps, i0, i1, k;
    if (c.loop) { f = ((f % c.frames) + c.frames) % c.frames; i0 = Math.floor(f); i1 = (i0 + 1) % c.frames; k = f - i0; }
    else { f = clamp(f, 0, c.frames - 1); i0 = Math.min(Math.floor(f), c.frames - 1); i1 = Math.min(i0 + 1, c.frames - 1); k = f - i0; }
    const a = (c.start + i0) * n * 4, b = (c.start + i1) * n * 4, R = LIB.rot, o = this.q;
    for (let i = 0; i < n * 4; i += 4) {
      const s = R[a + i] * R[b + i] + R[a + i + 1] * R[b + i + 1] + R[a + i + 2] * R[b + i + 2] + R[a + i + 3] * R[b + i + 3] < 0 ? -k : k;
      const x = R[a + i] * (1 - k) + R[b + i] * s, y = R[a + i + 1] * (1 - k) + R[b + i + 1] * s, z = R[a + i + 2] * (1 - k) + R[b + i + 2] * s, w = R[a + i + 3] * (1 - k) + R[b + i + 3] * s;
      const l = 1 / (Math.hypot(x, y, z, w) || 1); o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = w * l;
    }
    for (let i = 0; i < 3; i++) this.r[i] = lerp(LIB.root[(c.start + i0) * 3 + i], LIB.root[(c.start + i1) * 3 + i], k);
    return this;
  }
  mix(p, w, mask) {
    if (w <= 0) return this;
    const o = this.q, s = p.q;
    for (let j = 0, i = 0; i < o.length; j++, i += 4) {
      const k = mask ? w * mask[j] : w; if (k <= 0) continue;
      const sg = o[i] * s[i] + o[i + 1] * s[i + 1] + o[i + 2] * s[i + 2] + o[i + 3] * s[i + 3] < 0 ? -k : k;
      const x = o[i] * (1 - k) + s[i] * sg, y = o[i + 1] * (1 - k) + s[i + 1] * sg, z = o[i + 2] * (1 - k) + s[i + 2] * sg, ww = o[i + 3] * (1 - k) + s[i + 3] * sg;
      const l = 1 / (Math.hypot(x, y, z, ww) || 1); o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = ww * l;
    }
    if (!mask) for (let i = 0; i < 3; i++) this.r[i] = lerp(this.r[i], p.r[i], w);
    return this;
  }
}

// Generic action names shared with the procedural animators.
const MAP = {
  fist: { slash: ['jab', 'cross', 'hook', 'hookR'], heavy: ['power', 'uppercut', 'haymaker', 'bodyCross'], kick: ['kick', 'pushKick', 'roundhouse'], stomp: ['stomp'], spin: ['spinKick'], slam: ['haymaker'], windup: ['block'], sweep: ['roundhouse'] },
  weapon: { slash: ['swing', 'swing2'], heavy: ['heavy'], kick: ['kick'], slam: ['heavy'], windup: ['block'], sweep: ['swing2'], spin: ['spinKick'], stomp: ['stomp'] },
  gun: { slash: ['shoot'], shoot: ['shoot'], slam: ['shoot'], windup: ['shoot'], heavy: ['shoot'] },
};
const COMMON = { throw: 'throw', cast: 'cast', drink: 'drink', cheer: 'victory', roar: 'taunt', roll: 'roll', use: 'interact', pickup: 'pickup', open: 'open', shoot: 'shoot', dash: 'dash', bash: 'bash', stagger: 'stagger', knock: 'knockback', getup: 'getup', yes: 'yes', hurt: 'hitBody', block: 'block', scratch: 'scratch' };
const FULL = new Set(['roll', 'haymaker', 'kick', 'pushKick', 'stomp', 'spinKick', 'roundhouse', 'victory', 'taunt', 'knockback', 'getup', 'open', 'dash', 'stagger', 'heavy']);

export class HumanAnim {
  constructor(rig, o = {}) {
    this.rig = rig; this.o = o; this.style = o.style || 'fist';
    this.bones = LIB.tracks.map(t => rig.b[t]);
    this.upper = Float32Array.from(LIB.tracks, t => LOWER.has(t) ? 0 : t === 'spine' ? 0.6 : 1);
    const n = LIB.n; this.cur = new Pose(n); this.from = new Pose(n); this.tmp = new Pose(n); this.tmp2 = new Pose(n);
    this.H = rig.rest.hips.y; this.t = Math.random() * 5; this.phase = Math.random(); this.move = 0; this.runK = 0;
    this.act = null; this.fade = 1; this.fadeT = 0.15; this.base = null; this.dead = 0; this.deadT = 0; this.look = 0; this.flinch = 0; this.talk = 0; this.turns = {}; this.lean = 0;
    this.idle = o.idle || 'idle';
  }
  clip(n) { return LIB.clips[n] || LIB.clips.idle; }
  crossfade(t = 0.15) { this.from.copy(this.cur); this.fade = 0; this.fadeT = t; }
  play(name, { dur, lead = 0, speed = 1, hold = false, at } = {}) {
    const set = (MAP[this.style] || MAP.fist)[name];
    const turn = set ? (this.turns[name] = (this.turns[name] ?? -1) + 1) : 0;
    const cn = set ? set[turn % set.length] : COMMON[name] || name;
    const c = LIB.clips[cn] || LIB.clips.jab;
    const hit = c.hit ?? c.len * 0.4;
    let rate = dur ? c.len / dur : speed, t0 = lead * hit, end = c.len;
    if (at && c.hit) {
      // land the contact frame exactly `at` seconds from now, then recover within dur
      t0 = Math.max(0, hit - at * 1.6); rate = clamp((hit - t0) / at, 0.6, 3); end = Math.min(c.len, hit + (dur - at) * rate);
    } else if (dur && c.hit && !FULL.has(cn)) rate = clamp(rate, 0.7, 2.2);
    else if (dur && c.len > 2) { rate = 1.5; end = Math.min(c.len, dur * rate); }
    this.crossfade(0.07);
    this.act = { c, t: t0, rate, hold, end, full: FULL.has(cn) || !!dur && name === 'roll', name };
    return { dur: c.len / rate, hit: hit / c.len, limb: c.limb };
  }
  stop() { if (this.act) { this.crossfade(0.15); this.act = null; } }
  get busy() { return !!this.act; }
  hit(s = 1) { this.flinch = Math.min(1.2, this.flinch + s); if (!this.act && this.move < 0.3 && s > 0.6) this.play(Math.random() < 0.5 ? 'hitBody' : 'hitHead'); }

  update(dt, st) {
    dt = Math.min(dt, 0.1); this.t += dt;
    const sp = st.speed || 0, cur = this.cur;
    this.move = damp(this.move, sp > 0.25 ? 1 : 0, 12, dt);
    this.runK = damp(this.runK, clamp((sp - 1.6) / 2.2, 0, 1) + clamp((sp - 5.5) / 2, 0, 1), 8, dt);
    this.flinch = damp(this.flinch, 0, 10, dt);
    this.look = damp(this.look, clamp(st.look || 0, -1.1, 1.1), 6, dt);
    this.lean = damp(this.lean, clamp(st.turn || 0, -1, 1), 6, dt);
    this.talk = damp(this.talk, st.talk ? 1 : 0, 10, dt);

    let base = st.pose || (st.air ? 'fall' : st.talk && !st.combat ? 'talk' : st.combat ? (this.o.stance || (this.style === 'weapon' ? 'swordIdle' : this.style === 'gun' ? 'gunIdle' : 'stance')) : this.idle);
    if (st.dead) base = 'death';
    if (base !== this.base) { if (this.base) this.crossfade(st.dead ? 0.1 : 0.22); this.base = base; if (st.dead) { this.deadT = st.deadNow ? 9 : 0; this.act = null; } }
    const bc = this.clip(base);
    if (st.dead) { this.deadT += dt * 1.5; this.dead = Math.min(1, this.deadT / bc.len); cur.sample(bc, this.deadT); }
    else {
      this.dead = 0; cur.sample(bc, this.t);
      if (this.move > 0.01 && !st.pose && !st.air) {
        const walk = this.clip(st.gait || this.o.walk || 'walk'), jog = this.clip(st.gait || this.o.run || 'jog'), run = this.clip(st.gait || this.o.run || 'run');
        const k = this.runK, stride = lerp(lerp(1.5, 3.0, Math.min(1, k)), 4.2, Math.max(0, k - 1)) * (this.H / 0.95);
        this.phase = (this.phase + dt * sp / stride * (st.mz < -0.3 ? -1 : 1)) % 1;
        const ph = (this.phase + 1) % 1;
        if (k < 1) { this.tmp.sample(walk, ph * walk.len); if (k > 0.02) this.tmp.mix(this.tmp2.sample(jog, ph * jog.len), k); }
        else { this.tmp.sample(jog, ph * jog.len); if (k > 1.02) this.tmp.mix(this.tmp2.sample(run, ph * run.len), k - 1); }
        cur.mix(this.tmp, this.move);
      }
      this.hold = damp(this.hold || 0, st.hold ? 1 : 0, 10, dt);
      if (this.hold > 0.01) cur.mix(this.tmp.sample(this.clip('carry'), 0.3), this.hold, this.upper);
      if (this.act) {
        const a = this.act; a.t += dt * a.rate;
        const left = (a.end - a.t) / a.rate;
        if (left <= 0 && !a.hold) { this.act = null; }
        else {
          this.tmp.sample(a.c, Math.min(a.t, a.c.len));
          const w = a.hold ? 1 : clamp(left / 0.14, 0, 1);
          if (a.full || this.move < 0.05) cur.mix(this.tmp, w);
          else { cur.mix(this.tmp, w * (1 - this.move)); cur.mix(this.tmp, w * this.move, this.upper); }
        }
      }
    }
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / this.fadeT); this.tmp2.copy(cur); cur.copy(this.from).mix(this.tmp2, this.fade * this.fade * (3 - 2 * this.fade)); }

    const q = cur.q;
    for (let i = 0; i < this.bones.length; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]);
    const b = this.rig.b, H = this.H;
    b.hips.position.set(cur.r[0] * H, cur.r[1] * H, cur.r[2] * H);
    if (!st.dead) {
      if (Math.abs(this.look) > 0.01) { _q.setFromEuler(_e.set(0, this.look * 0.4, 0)); b.neck.quaternion.multiply(_q); _q.setFromEuler(_e.set(0, this.look * 0.6, 0)); b.head.quaternion.multiply(_q); }
      if (this.flinch > 0.01 || Math.abs(this.lean) > 0.01) { _q2.setFromEuler(_e.set(-this.flinch * 0.25, 0, -this.lean * 0.12)); b.chest.quaternion.multiply(_q2); }
      if (this.o.hunch) { _q2.setFromEuler(_e.set(this.o.hunch, 0, 0)); b.chest.quaternion.multiply(_q2); _q2.setFromEuler(_e.set(-this.o.hunch * 0.8, 0, 0)); b.neck.quaternion.multiply(_q2); }
    }
    this.mouth = damp(this.mouth || 0, st.mouth ?? (0.4 + 0.6 * Math.abs(Math.sin(this.t * 13) * Math.sin(this.t * 5.3))), 30, dt);
    b.jaw.rotation.x = this.talk * 0.16 * this.mouth;
  }
}
