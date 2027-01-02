// Ways of standing. The captured idles all plant their feet in the same square stance, so each person is given a
// stance of their own beneath them: weight on one leg, that hip high and the shoulder above it low, the free knee
// eased forward, and somewhere for the hands to rest. The captured motion rides on top, and now and then the
// weight crosses to the other leg.
// Stances are written with the weight on the left leg (+X) and mirrored as a whole.
import { B, Pose } from './skeleton.js';
import { clamp, lerp, smooth, noise, spring, wobble, qeuler, qmul, qmulinv, qlog, qexp, qnlerp } from './math.js';
import { meanPose, sample } from './clips.js';
import { hash, rng } from './acting.js';
import { add } from './holding.js';
import { skinOf, CORE, TRUNK } from './skin.js';
import { LIE, LACED, mix, shoulder, palm, clearOf, foldArm } from './rest.js';
import { nudge } from './contact.js';

export const STANDING = {
  shiftSec: 1.3, everySec: 16, moodAfterSec: 4,
  swayM: 0.012,      // slow drift of the weight
  life: 0.7,         // how much of the idle's own travel of the hips is kept
  talkLife: 1.0,     // and of a spoken phrase's
  talkMaxM: 0.06,
  reach: 0.992,      // share of the leg's length the weighted leg stands at
  handSec: 0.6,
  driveM: 0.02,      // how far the hips follow a stroke
  faceShare: 0.45, faceMaxRad: 0.5, // how far the whole stance turns toward whoever is attended to
};

// load: share of the weight on the left leg (0 even .. 1 all). feet: [out, ahead, toes] for the weighted and the free foot.
// heel: the free heel lifted (rad). tilt: pelvis tipped back. fwd: hips carried forward. pitch: lean of the chest.
// curl: rounding of the back. yaw: turn of the pelvis toward the weighted side. twist: the chest turned back against it.
// drop: knees softened (m). hands: [weighted side, free side]. mood: +1 squared up, -1 at ease. sh: shoulders raised.
export const STANCES = {
  easy: { load: 0.8, feet: [[0.1, -0.03, 0.18], [0.17, 0.1, 0.4]], tilt: 0.02, pitch: 0.0, curl: 0.04, yaw: -0.1, twist: 0.08, hands: ['hang', 'hang'], mood: -0.3 },
  hip: { load: 0.9, feet: [[0.1, -0.03, 0.18], [0.18, 0.1, 0.42]], tilt: 0.03, pitch: -0.02, curl: 0.03, yaw: -0.12, twist: 0.1, hands: ['hip', 'hang'], mood: -0.3 },
  pocket: { load: 0.8, feet: [[0.11, -0.02, 0.2], [0.17, 0.12, 0.4]], tilt: 0.04, pitch: 0.0, curl: 0.05, yaw: -0.1, twist: 0.08, hands: ['pocket', 'hang'], mood: -0.4 },
  pockets: { load: 0.6, feet: [[0.13, -0.02, 0.22], [0.17, 0.08, 0.35]], tilt: 0.05, pitch: 0.02, curl: 0.08, yaw: -0.08, twist: 0.06, hands: ['pocket', 'pocket'], mood: -0.5, sh: 0.03 },
  // the Dude: sunk onto one hip, belly forward, shoulders round
  slump: { load: 1, feet: [[0.1, -0.03, 0.22], [0.17, 0.13, 0.4]], tilt: 0.12, fwd: 0.04, pitch: -0.04, curl: 0.16, yaw: -0.14, twist: 0.1, drop: 0.0, hands: ['pocket', 'hang'], mood: -1, cock: 0.06 },
  slump2: { load: 0.9, feet: [[0.12, -0.03, 0.25], [0.19, 0.12, 0.45]], heel: 0.12, tilt: 0.1, fwd: 0.04, pitch: -0.02, curl: 0.14, yaw: -0.1, twist: 0.08, drop: 0.0, hands: ['belly', 'hang'], mood: -0.8, cock: 0.05 },
  slump3: { load: 0.85, feet: [[0.12, -0.03, 0.25], [0.2, 0.1, 0.5]], tilt: 0.09, fwd: 0.035, pitch: -0.02, curl: 0.12, yaw: -0.12, twist: 0.1, hands: ['hang', 'thumb'], mood: -0.7 },
  // Walter: feet planted wide, chest out
  planted: { load: 0.25, feet: [[0.19, -0.02, 0.3], [0.2, 0.05, 0.35]], tilt: 0.04, fwd: 0.015, pitch: -0.04, curl: -0.03, yaw: -0.06, twist: 0.04, drop: 0.008, hands: ['hip', 'hang'], mood: 0.3 },
  akimbo: { load: 0.2, feet: [[0.2, 0.0, 0.32], [0.2, 0.04, 0.35]], tilt: 0.04, fwd: 0.015, pitch: -0.05, curl: -0.04, yaw: -0.05, twist: 0.03, drop: 0.01, hands: ['hip', 'hip'], mood: 0.4 },
  thumbs: { load: 0.35, feet: [[0.18, -0.02, 0.3], [0.2, 0.07, 0.38]], tilt: 0.06, fwd: 0.02, pitch: -0.05, curl: -0.03, yaw: -0.08, twist: 0.06, drop: 0.006, hands: ['thumb', 'thumb'], mood: 0.0 },
  squared: { load: 0.1, feet: [[0.2, -0.08, 0.35], [0.19, 0.1, 0.2]], tilt: -0.04, pitch: 0.1, curl: 0.03, yaw: -0.16, twist: 0.12, drop: 0.025, hands: ['ready', 'ready'], mood: 1, sh: 0.06 },
  // Donny: narrow, keen, leaning in
  keen: { load: 0.6, feet: [[0.1, -0.03, 0.15], [0.14, 0.1, 0.3]], heel: 0.1, tilt: -0.03, pitch: 0.08, curl: 0.06, yaw: -0.12, twist: 0.1, hands: ['hang', 'hang'], mood: 0.3, cock: 0.06 },
  keen2: { load: 0.7, feet: [[0.1, -0.02, 0.15], [0.13, 0.08, 0.3]], tilt: -0.02, pitch: 0.07, curl: 0.06, yaw: -0.1, twist: 0.08, hands: ['pocket', 'hang'], mood: 0.1, cock: 0.05 },
  wring: { load: 0.5, feet: [[0.1, -0.02, 0.12], [0.13, 0.07, 0.25]], tilt: -0.02, pitch: 0.07, curl: 0.08, yaw: -0.08, twist: 0.06, hands: ['clasp', 'clasp'], mood: 0.4 },
  // others
  swagger: { load: 0.9, feet: [[0.13, -0.03, 0.3], [0.22, 0.12, 0.5]], tilt: 0.08, fwd: 0.03, pitch: -0.08, curl: -0.04, yaw: -0.2, twist: 0.14, hands: ['hip', 'hang'], mood: -0.4 },
  still: { load: 0.15, feet: [[0.13, 0, 0.15], [0.14, 0.03, 0.18]], tilt: 0, pitch: 0.01, curl: 0.02, yaw: -0.03, twist: 0.02, hands: ['hang', 'hang'], mood: 0.3 },
  prim: { load: 0.2, feet: [[0.1, 0, 0.2], [0.11, 0.04, 0.22]], tilt: 0, pitch: 0.02, curl: 0.02, yaw: -0.05, twist: 0.04, hands: ['clasp', 'clasp'], mood: 0.2 },
  behind: { load: 0.3, feet: [[0.14, -0.01, 0.25], [0.16, 0.05, 0.3]], tilt: 0.02, pitch: -0.03, curl: -0.02, yaw: -0.06, twist: 0.04, hands: ['behind', 'behind'], mood: 0.1 },
  poise: { load: 1, feet: [[0.07, -0.03, 0.2], [0.12, 0.12, 0.45]], tilt: 0.03, pitch: -0.03, curl: 0.0, yaw: -0.16, twist: 0.14, hands: ['hip', 'hang'], mood: -0.3 },
  poise2: { load: 0.9, feet: [[0.07, -0.02, 0.2], [0.1, 0.1, 0.4]], heel: 0.15, tilt: 0.02, pitch: -0.01, curl: 0.02, yaw: -0.14, twist: 0.12, hands: ['hang', 'hang'], mood: -0.1 },
  grave: { load: 0.3, feet: [[0.12, -0.01, 0.18], [0.14, 0.05, 0.22]], tilt: 0, pitch: 0.03, curl: 0.05, yaw: -0.05, twist: 0.04, hands: ['clasp', 'clasp'], mood: 0.2 },
  // held attitudes
  folded: { load: 0.6, feet: [[0.13, -0.02, 0.22], [0.18, 0.08, 0.38]], tilt: 0.04, pitch: -0.03, curl: 0.02, yaw: -0.1, twist: 0.08, hands: ['fold', 'fold'], mood: 0 },
  onhips: { load: 0.5, feet: [[0.15, -0.02, 0.25], [0.19, 0.07, 0.38]], tilt: 0.03, pitch: -0.04, curl: -0.02, yaw: -0.08, twist: 0.06, hands: ['hip', 'hip'] },
  clasped: { load: 0.35, feet: [[0.11, -0.01, 0.2], [0.13, 0.05, 0.25]], tilt: 0, pitch: 0.02, curl: 0.03, yaw: -0.05, twist: 0.04, hands: ['clasp', 'clasp'] },
  guard: { load: 0.1, feet: [[0.2, 0, 0.3], [0.2, 0.02, 0.3]], tilt: 0, pitch: -0.04, curl: 0, yaw: 0, twist: 0, drop: 0.015, hands: ['clasp', 'clasp'] },
  menace: { load: 0.1, feet: [[0.19, -0.08, 0.35], [0.18, 0.1, 0.2]], tilt: -0.05, pitch: 0.13, curl: 0.05, yaw: -0.18, twist: 0.12, drop: 0.03, hands: ['fist', 'fist'], sh: 0.1, mood: 1 },
  proud: { load: 0.4, feet: [[0.16, -0.02, 0.28], [0.19, 0.08, 0.38]], tilt: 0.06, fwd: 0.02, pitch: -0.07, curl: -0.05, yaw: -0.1, twist: 0.08, hands: ['hip', 'hang'], mood: 0 },
  fret: { load: 0.5, feet: [[0.1, -0.02, 0.1], [0.12, 0.06, 0.15]], tilt: -0.02, pitch: 0.06, curl: 0.1, yaw: -0.08, twist: 0.06, drop: 0.01, hands: ['hang', 'hang'], sh: 0.06, mood: 0.5 },
  loose: { load: 1, feet: [[0.11, -0.04, 0.25], [0.2, 0.14, 0.5]], tilt: 0.1, fwd: 0.04, pitch: 0.02, curl: 0.2, yaw: -0.14, twist: 0.1, drop: 0.005, hands: ['hang', 'hang'], mood: -1, cock: 0.08 },
};

const FOR = { arms: ['folded'], hips: ['onhips'], clasped: ['clasped'], guard: ['guard'], pockets: ['pockets'], menace: ['menace'], proud: ['proud'], slouch: ['loose'],
  nervous: ['fret', 'wring'], talkNervous: ['fret', 'wring'], angry: ['squared'], talkAngry: ['squared', 'planted'], rant: ['squared'] };
const ANY = { m: ['easy', 'pocket', 'hip', 'pockets', 'easy', 'folded'], f: ['poise2', 'poise', 'prim', 'easy', 'folded'] };
export const HABIT = {
  dude: ['slump', 'slump2', 'slump3'],
  walter: ['planted', 'akimbo', 'thumbs', 'folded'],
  donny: ['keen', 'keen2', 'wring'],
  quintana: ['swagger', 'onhips'], stranger: ['thumbs', 'easy'],
  brandt: ['prim'], marty: ['prim', 'wring'], donnelly: ['prim'], shoeman: ['prim'], houseman: ['prim'],
  maude: ['poise', 'folded'], bunny: ['poise', 'poise2'],
  uli: ['still'], kiefer: ['still', 'folded'], franz: ['still', 'planted'], blond: ['squared', 'guard'], chauffeur: ['guard'],
  treehorn: ['swagger', 'pocket'], chief: ['akimbo', 'thumbs'], cop: ['thumbs', 'planted'], cop2: ['thumbs', 'hip'],
  smokey: ['fret', 'pockets'], dafino: ['keen', 'hip'], knox: ['pocket', 'folded'], larry: ['loose'], woo: ['squared', 'swagger'],
};
// Stances that suit a mood whatever the person's habits.
const MOODY = { hot: ['squared', 'planted'], fret: ['fret', 'wring'] };
const PAIRED = { fold: 'hang', clasp: 'hang', behind: 'hang' };
const KEYS = ['load', 'heel', 'tilt', 'fwd', 'pitch', 'curl', 'yaw', 'twist', 'drop', 'sh', 'cock'];

export const stands = name => name in FOR || /^(idle|idle2|listen|talk|talk2|talkSad)$/.test(name);

const _p = new Pose(), _q = new Float64Array(4), _q2 = new Float64Array(4), _v = new Float64Array(3);
const sg = i => (i ? -1 : 1);

/** The mean of a clip in absolute terms, mirrored or not. */
const meanOf = (c, flip) => (flip ? (c.meanM ||= meanPose(c).clone().mirror()) : meanPose(c));

/** A stance's numbers with its side applied. */
function resolve(name, flip, j) {
  const S = STANCES[name], s = flip ? -1 : 1, o = { name, s };
  for (const k of KEYS) o[k] = S[k] || 0;
  o.load = clamp(o.load + j[0] * 0.15, 0, 1.05); o.yaw += j[1] * 0.06; o.pitch += j[2] * 0.03;
  const F = S.feet.map((f, i) => [(f[0] + j[i] * 0.02) * (i ? -1 : 1), f[1] + j[i + 1] * 0.04, f[2]]);
  o.feet = flip ? [[-F[1][0], F[1][1], F[1][2]], [-F[0][0], F[0][1], F[0][2]]] : F;
  o.hands = flip ? [S.hands[1], S.hands[0]] : S.hands.slice();
  o.free = flip ? 0 : 1;
  return o;
}

export class Stance {
  constructor(an) {
    this.an = an; this.on = false; this.cur = null; this.from = null; this.mix = 1; this.age = 0; this.t = 0; this.next = 10;
    this.hand = [0, 0]; this.kind = ['hang', 'hang']; this.drive = new Float64Array(8); this.face = new Float64Array(2);
    this.room = null; this.seeded = undefined;
  }

  options(name) {
    const an = this.an, own = HABIT[an.role];
    if (FOR[name]) return FOR[name];
    return own || ANY[an.sex] || ANY.m;
  }
  choose(name, mood = null, avoid = null) {
    let L = this.options(name);
    if (mood && !FOR[name] && !this.an.M?.still) {
      const M = MOODY[mood], fit = L.filter(n => (STANCES[n].mood || 0) > 0.2);
      L = fit.length ? fit : this.an.role === 'dude' && mood === 'hot' ? L : M;
    }
    const H = this.an.A.held, full = H && H.kind !== 'worn';
    let best = L[0], bs = -1e9;
    L.forEach((n, k) => {
      let s = 1 / (1 + k * 0.4) + this.rand() * 1.2;
      if (n === avoid) s -= 2;
      if (full && PAIRED[STANCES[n].hands[0]]) s -= 3;
      if (s > bs) { bs = s; best = n; }
    });
    return best;
  }
  take(name, flip, now) {
    const j = [this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5];
    const nx = resolve(name, flip, j);
    if (now || !this.cur) { this.from = null; this.mix = 1; this.kind = nx.hands.slice(); this.hand = [1, 1]; }
    else { this.from = this.now(); this.mix = 0; }
    this.cur = nx; this.flip = flip; this.age = 0;
    this.next = STANDING.everySec * (0.6 + this.rand() * 0.8) / clamp(this.an.act.me.fidget + 0.3, 0.5, 1.5);
  }
  /** The blend in force. */
  now() {
    const a = this.from, b = this.cur; if (!a) return b;
    const u = smooth(this.mix), o = { name: b.name, free: b.free, hands: b.hands, s: lerp(a.s * a.load, b.s * b.load, u) };
    for (const k of KEYS) o[k] = lerp(a[k], b[k], u);
    o.load = Math.abs(o.s); o.s = o.s < 0 ? -1 : 1;
    o.heel = lerp(a.heel, b.heel, u) * Math.abs(2 * u - 1);
    o.feet = [0, 1].map(i => mix(a.feet[i], b.feet[i], u));
    return o;
  }

  update(dt, name, p, base, cut) {
    const an = this.an, act = an.act;
    if (this.seeded !== act.id) { this.seeded = act.id; this.rand = rng(hash(act.id + 'stand')); this.rand(); this.cur = null; this.want = 0; this.goal = 0; this.since = 0; }
    this.t += dt; this.age += dt;
    const group = FOR[name] ? name : '';
    if (!this.cur || group !== this.group || p.stance !== this.asked) {
      const first = !this.cur; this.group = group; this.asked = p.stance;
      const pf = an.perf, said = pf?.line?.mood || pf?.heard?.mood || pf?.mood;
      const grave = !group && /solemn|grief|sad/.test(said || '') && !an.M?.still;
      const n = STANCES[p.stance] ? p.stance : grave ? 'grave' : this.choose(name, !group && /angry|furious|outraged|shout/.test(pf?.line?.mood || '') ? 'hot' : null);
      const flip = p.stance ? !!p.mirror : first ? this.rand() < 0.5 : this.flip;
      this.take(n, flip, first || cut);
    } else if (!p.stance && this.mix >= 1) {
      const st = act.state === 'speak' ? act.R?.name : act.state === 'listen' ? act.H?.st : null;
      const mood = /angry/.test(st) ? 'hot' : /frantic|nervous/.test(st) && act.state === 'speak' ? 'fret' : null;
      if (mood && !group && this.age > STANDING.moodAfterSec && (STANCES[this.cur.name].mood || 0) < 0.2 && this.mood !== mood) {
        this.mood = mood; const n = this.choose(name, mood); if (n !== this.cur.name) this.take(n, this.flip, false);
      } else if (this.age > this.next && act.state !== 'speak' && this.cur.name !== 'grave') {
        this.mood = null;
        const n = this.choose(name, null, this.cur.name);
        this.take(n, this.rand() < 0.7 ? !this.flip : this.flip, false);
      }
    }
    if (this.mix < 1) { this.mix = Math.min(1, this.mix + dt / STANDING.shiftSec); if (this.mix >= 1) this.from = null; }
    // square up to company, keeping the last heading through pauses
    const talk = an.perf && an.perf.state !== 'idle' && !an.scene?.extra && !an.scene?.who?.fixed && !p.stance;
    if (an.target && talk) { const y = Math.atan2(an.target[0], an.target[2]); this.want = Math.abs(y) < 2.1 ? clamp(y * STANDING.faceShare, -STANDING.faceMaxRad, STANDING.faceMaxRad) : 0; }
    else if (!talk && act.since > 4) this.want = 0;
    if (cut) this.since = 0; else this.since += dt;
    if (this.since < 0.15) { this.face[0] = this.want; this.face[1] = 0; if (this.want && this.since > 0) an.cutStance = true; }
    else if (Math.abs(this.want - (this.goal ?? 0)) > 0.15 || !this.want) this.goal = this.want;
    if (this.since < 0.15) this.goal = this.want; else spring(this.face, 0, this.goal, 0.5, dt);
    // hands leave one resting place before taking up another
    const H = an.A.held, full = !!H && H.kind !== 'worn';
    for (let i = 0; i < 2; i++) {
      let want = this.cur.hands[i];
      if ((full || an.leftFull) && PAIRED[want]) want = PAIRED[want];
      if ((i === 1 && full) || (i === 0 && an.leftFull)) want = 'hang';
      if (want !== this.kind[i]) {
        this.hand[i] = this.kind[i] === 'hang' || cut ? 0 : Math.max(0, this.hand[i] - dt / STANDING.handSec);
        if (this.hand[i] <= 0) { this.kind[i] = want; if (cut) this.hand[i] = 1; }
      } else this.hand[i] = Math.min(1, this.hand[i] + dt / STANDING.handSec);
    }
    if (this.base !== base) {
      this.base = base; const S = this;
      this.room = { ...base, stand: true, swivel: 0.6, level: base.level ?? 0.3, arms: base.arms.slice(), after: (P, i, w) => S.clear(P, i, w) };
    }
    if (!group) this.room.fidget = this.kind.some(k => PAIRED[k]) ? null : base.fidget;
    this.on = true;
  }

  /** Keeps a gesturing hand out of the body. */
  clear(P, i, w) {
    const k = Math.min(1, w * 2.5), K = skinOf(P);
    const d = clearOf(P, P.grip(i), 0.03, CORE); if (d) nudge(P, i, d[0] * k, d[1] * k, d[2] * k);
    const e = clearOf(P, P.at(i ? B.handR : B.handL), K.wrist, TRUNK); if (e) nudge(P, i, e[0] * k, e[1] * k, e[2] * k);
  }

  /** Lays the stance under the captured pose in P. w fades it. */
  pose(P, dt, w = 1) {
    const an = this.an, act = an.act, S = this.now(), out = P.pose, k = P.k;
    if (w < 1) _keep.copy(out);
    const s = S.s, L = S.load * s; // + when the weight is on the left

    // what the captured motion does about its mean
    const bed = act.bed, m0 = meanOf(bed.c, bed.flip);
    let lx = (out.p[0] - m0.p[0] * P.hip0) * STANDING.life, ly = (out.p[1] - m0.p[1] * P.hip0 - an.ground(bed.c)) * STANDING.life, lz = (out.p[2] - m0.p[2] * P.hip0) * STANDING.life;
    if (act.bedPrev.c) { const b2 = act.bedPrev, m1 = meanOf(b2.c, b2.flip), u = smooth(act.bedMix); lx = lerp(out.p[0] - m1.p[0] * P.hip0, lx, u); lz = lerp(out.p[2] - m1.p[2] * P.hip0, lz, u); ly *= u; }
    // keep the carriage the clip gave the torso over its own pelvis, less most of its lean to one side
    qlog(_v, 0, m0.q, 0); qexp(_q2, 0, _v[0], _v[1] * 0.5, _v[2] * 0.3); qmul(out.q, 4, _q2, 0, out.q, 4);
    qmulinv(_q, 0, out.q, 0, m0.q, 0); qlog(_v, 0, _q, 0);
    let rx = _v[0] * 0.6, ry = _v[1] * 0.6, rz = _v[2] * 0.6;
    if (act.bedPrev.c) { rx *= act.bedMix; ry *= act.bedMix; rz *= act.bedMix; }
    const V = act.voice;
    if (V.c && act.w > 0.01 && !V.c.sit) {
      const g = act.w * clamp(act.amp, 0.4, 1.2) * STANDING.talkLife * (act.prev.c ? smooth(act.mix) : 1), M = meanOf(V.c, V.flip), T = STANDING.talkMaxM;
      const lim = v => T * Math.tanh(v * g / T);
      sample(V.c, V.t, _p, P.hip0, 1, false); if (V.flip) _p.mirror();
      lx += lim(_p.p[0] - M.p[0] * P.hip0); ly += lim(_p.p[1] - M.p[1] * P.hip0); lz += lim(_p.p[2] - M.p[2] * P.hip0);
      qmulinv(_q, 0, _p.q, 0, M.q, 0); qlog(_v, 0, _q, 0);
      const r = v => 0.12 * Math.tanh(v * g / 0.12);
      rx += r(_v[0]); ry += r(_v[1]); rz += r(_v[2]);
    }

    // the weight follows what the hands do
    const D = this.drive, hit = act.hitNow || 0, up = act.arm[0] - act.arm[1];
    const push = clamp(act.att[0], -0.1, 0.15);
    spring(D, 0, (push * 0.25) * k, 0.4, dt);
    wobble(D, 2, hit * STANDING.driveM * k, 11, 0.6, dt);
    spring(D, 4, up, 0.3, dt);
    const t = this.t, id = act.id % 97;
    const drift = noise(t * 0.13, id) * STANDING.swayM, drift2 = noise(t * 0.1, id + 5) * STANDING.swayM * 0.7;

    // feet
    const F = [0, 1].map(i => {
      const f = S.feet[i], heel = i === S.free ? S.heel + Math.max(0, S.load - 0.4) * 0.2 : 0, yaw = f[2] * sg(i) + S.yaw * s * 0.5;
      const x = f[0] * k + sg(i) * P.broad * 0.4, z = f[1] * k - 0.02 * k;
      return { x, y: P.ankle + Math.sin(heel) * 0.13 * k, z, yaw, heel };
    });
    const mx = (F[0].x + F[1].x) / 2, mz = (F[0].z + F[1].z) / 2, W = F[L >= 0 ? 0 : 1];
    // most of the shift goes into the hips; the feet are set the other way so that the head stays put
    const share = Math.abs(L) * 0.75, ox = (W.x - mx) * share, oz = (W.z - mz) * share * 0.6;
    for (const f of F) { f.x -= ox * 0.4; f.z -= oz * 0.5 + S.fwd * k * 0.6; }
    let hx = mx + ox * 0.6 + lx + drift + D[4] * 0.008, hz = mz + 0.04 * k + oz * 0.5 + S.fwd * k * 0.4 + lz + drift2 + D[0] + D[2];
    const face = this.face[0], fc = Math.cos(face), fs = Math.sin(face);
    if (face) {
      for (const f of F) { const x = f.x; f.x = x * fc + f.z * fs; f.z = f.z * fc - x * fs; f.yaw += face; }
      const x = hx; hx = x * fc + hz * fs; hz = hz * fc - x * fs;
    }

    // pelvis
    const roll = L * 0.14 + drift * 1.5, yaw = S.yaw * s + ry, pitch = -S.tilt + rx;
    qeuler(out.q, 0, pitch, yaw + face, roll + rz);
    out.p[0] = hx; out.p[1] = P.hip0; out.p[2] = hz; P.dirty = true;
    // stand as tall as the legs allow
    let low = 0;
    for (let i = 0; i < 2; i++) {
      const h = P.at(i ? B.thighR : B.thighL), f = F[i], max = P.legLen * STANDING.reach, d2 = (h[0] - f.x) ** 2 + (h[2] - f.z) ** 2;
      low = Math.max(low, h[1] - (f.y + Math.sqrt(Math.max(0.01, max * max - d2))));
    }
    out.p[1] -= low + S.drop * k + Math.max(0, -ly) + Math.max(0, D[2]) * 0.5; P.dirty = true;

    // the spine answers the pelvis: back over the feet, the shoulders tipped the other way
    const bend = S.pitch + S.tilt - rx * 0.7, back = -roll * 1.3 - rz * 0.6, tw = S.twist * s - ry * 0.4 - D[4] * 0.06;
    const c = S.curl, go = D[2] * 2.5;
    P.rot(B.spine, bend * 0.3 - c * 0.4 + go * 0.3, tw * 0.3, back * 0.45);
    P.rot(B.chest, bend * 0.35 + c * 0.1 + go * 0.35, tw * 0.35, back * 0.35);
    P.rot(B.upperChest, bend * 0.35 + c * 0.35 + go * 0.35, tw * 0.35, back * 0.2);
    P.shoulder(0, S.sh - L * 0.08, S.sh * 0.6); P.shoulder(1, S.sh + L * 0.08, S.sh * 0.6);
    // the shoulder of a raised arm comes forward with it
    for (let i = 0; i < 2; i++) if (act.arm[i] > 0.01) P.shoulder(i, 0.02 * act.arm[i], 0.08 * act.arm[i] + Math.max(0, hit) * 0.06 * act.arm[i]);
    P.head(-S.pitch * 0.7 - c * 0.1, -(S.yaw + S.twist) * s * 0.7, -back * 0.2 + S.cock * s);

    // hanging arms fall plumb whatever the shoulders do
    const plumb = -(roll + back) * 0.8;
    for (let i = 0; i < 2; i++) P.turn(i ? B.upperArmR : B.upperArmL, plumb * fs, 0, plumb * fc);
    for (let i = 0; i < 2; i++) {
      const f = F[i], free = i === S.free ? S.load : 0;
      // the weighted knee locks over its toes; the free one falls a little inward
      P.foot(i, f.x, f.y, f.z, { turn: f.yaw, yaw: 0, pitch: f.heel, knee: [0.1 - free * 0.5, 0, 1], soft: 0.004 });
    }
    if (w < 1) { _keep.blend(out, w); out.copy(_keep); P.dirty = true; }
  }

  /** Sets the hands at rest. */
  hands(P, w = 1) {
    const K = skinOf(P);
    for (let i = 0; i < 2; i++) {
      const k = this.kind[i], fn = HANDS[k];
      if (!fn || this.hand[i] < 1) {
        // a hanging hand clears the hip
        const g = P.grip(i), h = K.near(P, g, CORE), gap = 0.012;
        if (h.d < gap) { const d = (gap - h.d) * w, s = sg(i); nudge(P, i, s * d * Math.max(0.6, Math.abs(h.n[0])), 0, h.n[2] * d * 0.5); }
      }
      if (!fn) continue;
      const u = smooth(this.hand[i]) * w; if (u <= 0.01) continue;
      if (u < 0.999) {
        _keep.copy(P.pose); fn(P, i);
        const b = 6 + i * 4;
        for (let j = b; j < b + 4; j++) qnlerp(P.pose.q, j * 4, _keep.q, j * 4, P.pose.q, j * 4, u);
        for (let j = i * 7; j < i * 7 + 7; j++) P.pose.c[j] = lerp(_keep.c[j], P.pose.c[j], u);
        P.dirty = true;
      } else fn(P, i);
    }
  }
}
const _keep = new Pose();

// ------------------------------------------------------------ hands at rest
const H = (P, x, y, z) => P.dir(B.hips, x, y, z);
const el = (P, i, out, up, fw) => H(P, sg(i) * out, up, fw);
/** A point on the pelvis at share u of its height, `a` radians round from the side toward the front. */
const onHip = (P, i, u, a) => skinOf(P).on(P, 'hips', u, H(P, sg(i) * Math.cos(a), 0, Math.sin(a)));

const HANDS = {
  hip: (P, i) => {
    const s = sg(i), q = onHip(P, i, 0.85, 0.2);
    palm(P, i, q.p, q.n, H(P, -s * 0.2, -0.55, 0.8), { e: el(P, i, 1, -0.2, -0.5), g: [0.12, 0.16, 0.21, 0.27, 0.33, 0.45, 0.1] });
  },
  pocket: (P, i) => {
    // fingers tucked into a front pocket, the heel of the hand outside
    const s = sg(i), q = onHip(P, i, 0.62, 0.75);
    palm(P, i, q.p, q.n, H(P, -s * 0.35, -1, 0.15), { e: el(P, i, 0.8, 0, -0.7), g: [0.1, 0.1, 0.12, 0.15, 0.2, 0.5, 0.1], gap: -0.012, dip: 0.25 });
  },
  thumb: (P, i) => {
    // thumb hooked in the belt, fingers hanging over the front of the hip
    const s = sg(i), q = onHip(P, i, 0.78, 0.85);
    palm(P, i, q.p, q.n, H(P, -s * 0.15, -1, 0.25), { e: el(P, i, 1, -0.1, -0.4), g: [0.2, 0.28, 0.37, 0.46, 0.54, 0.35, 0.3], gap: 0.008 });
  },
  belly: (P, i) => {
    const s = sg(i), q = skinOf(P).front(P, 'spine', 0.3, s * 0.06);
    palm(P, i, q.p, q.n, P.dir(B.spine, -s, -0.35, 0), { e: el(P, i, 1, -0.6, -0.3), g: LIE });
  },
  clasp: (P, i) => {
    const s = sg(i), q = skinOf(P).front(P, 'hips', 0.85, 0);
    const at = add(add(add(q.p, H(P, 0, 0, 1), 0.06 + i * 0.02), H(P, 1, 0, 0), s * 0.025), H(P, 0, 1, 0), -0.03 + i * 0.015);
    P.hand(i, at, { f: H(P, -s, -0.6, 0.2), p: H(P, -s * 0.3, 0, -1), e: el(P, i, 1, -0.5, -0.3), g: LACED, soft: 0.01 });
  },
  behind: (P, i) => {
    const s = sg(i), q = skinOf(P).front(P, 'hips', 0.9, 0, -1);
    const at = add(add(q.p, H(P, 0, 0, -1), 0.05 + i * 0.025), H(P, 1, 0, 0), s * 0.03);
    P.hand(i, at, { f: H(P, -s, -0.3, 0), p: H(P, 0, 0, i ? -1 : 1), e: el(P, i, 1, -0.3, -0.4), g: 'loose', soft: 0.01 });
  },
  fold: (P, i) => foldArm(P, i, 0.23),
  ready: (P, i) => loose(P, i, 0.07, 0.1, 0.06, [0.4, 0.45, 0.5, 0.55, 0.6, 0.1, 0.5]),
  fist: (P, i) => loose(P, i, 0.1, 0.1, 0.07, 'fist'),
};
/** An arm held a little off the body and forward, elbow soft. */
function loose(P, i, out, fwd, up, g) {
  const s = sg(i), sh = shoulder(P, i), K = skinOf(P), side = Math.max(Math.abs(sh[0] - P.pose.p[0]) + out, K.r('hips', 0.7, 1, 0, 0) + 0.06 + out * 0.5);
  const L = P.armLen - up;
  const to = add(add([P.pose.p[0], sh[1] - L * 0.95, sh[2]], H(P, s, 0, 0), side), H(P, 0, 0, 1), fwd);
  P.hand(i, to, { f: H(P, -s * 0.1, -1, 0.35), p: H(P, -s, 0, -0.3), e: el(P, i, 0.6, 0, -1), g, wrist: true, soft: 0.03 });
}
