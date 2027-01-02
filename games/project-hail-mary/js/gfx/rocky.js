// Rocky: five legs on a pentagonal body, moved entirely by code.
import * as THREE from 'three';
import { model, modelMat } from './models.js';
import { patch } from './atmos.js';
import { creature, creatureMat, creatureRig, finery, fineryRig } from './creature-skin.js';
import { damp, clamp, TAU, ease } from '../util.js';

const L1 = 0.36, L2 = 0.42, STAND = 0.38, REACH = 0.64, HIP = 0.22;
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _h = new THREE.Vector3(), _k = new THREE.Vector3(), _f = new THREE.Vector3(), _p = new THREE.Vector3();
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();

// Body language: height, pitch, and what each of the front legs is doing.
const POSE = {
  stand: { h: 1, reach: 1 }, low: { h: 0.6, reach: 1.15, pitch: 0.12 }, sleep: { h: 0.42, reach: 1.2, still: 1 }, down: { h: 0.36, reach: 1.3, roll: 0.25, still: 1, limp: 1 },
  high: { h: 1.3, reach: 0.9 }, float: { h: 1, reach: 0.9, tuck: 0.12 }, ball: { h: 0.95, reach: 0.72 },
};
const GEST = { wave: 2.2, jazz: 1.8, play: 3, shake: 1.6, fist: 1.6, low: 2.5, high: 1.8, reach: 3.2, work: 3, turn: 1.4, raise: 3, tap: 1.2, cheer: 1.8, nod: 1 };
// mood -> [height, bounce, shiver, octave]
const MOOD = { joy: [1.25, 1, 0, 1], excite: [1.2, 1, 0, 1], eager: [1.12, 0.5, 0, 1], proud: [1.25, 0.1, 0, 0], surprise: [1.3, 0.3, 0, 1], awe: [1.2, 0.2, 0, 1], relief: [0.95, 0, 0, 0], warm: [1.05, 0.1, 0, 0],
  sad: [0.65, 0, 0, -1], despair: [0.55, 0, 0, -1], guilt: [0.7, 0, 0, -1], wistful: [0.8, 0, 0, -1], weary: [0.75, 0, 0, -1], plead: [0.85, 0, 0.3, -1],
  angry: [1.15, 0.6, 0.6, 0], fury: [1.2, 0.8, 1, 0], annoy: [1.05, 0.2, 0.3, 0], indig: [1.2, 0.5, 0.3, 0], fear: [0.75, 0, 0.8, 0], panic: [1.1, 0.8, 1, 1], worry: [0.9, 0, 0.3, 0], nervous: [0.95, 0.2, 0.4, 0], urgent: [1.15, 0.6, 0.2, 0], pain: [0.6, 0, 0.6, -1], shock: [1.3, 0, 0.4, 1] };

function orient(o, from, to, pole) {
  _y.subVectors(to, from).normalize(); _x.crossVectors(_y, pole); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _z.crossVectors(_x, _y);
  o.position.copy(from); o.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

let ballGeo, edgeGeo;
export function xenoball(r = 0.78) {
  const g = new THREE.Group();
  if (!ballGeo) {
    ballGeo = new THREE.DodecahedronGeometry(1, 0);
    const e = new THREE.EdgesGeometry(ballGeo), P = e.attributes.position;
    const pos = [], nrm = [];
    for (let i = 0; i < P.count; i += 2) {
      const a = new THREE.Vector3().fromBufferAttribute(P, i), b = new THREE.Vector3().fromBufferAttribute(P, i + 1);
      const c = new THREE.CylinderGeometry(0.022, 0.022, a.distanceTo(b), 5, 1, true).toNonIndexed();
      c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize())); c.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      pos.push(...c.attributes.position.array); nrm.push(...c.attributes.normal.array);
    }
    edgeGeo = new THREE.BufferGeometry(); edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); edgeGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  }
  const glass = new THREE.Mesh(ballGeo, glassMat()); glass.renderOrder = 5;
  const edge = new THREE.Mesh(edgeGeo, edgeMat()); edge.castShadow = true;
  g.add(glass, edge); g.scale.setScalar(r); return g;
}
let _glass, _edge;
export const glassMat = () => (_glass ||= clearMat('#c8d8d0', 0.1));
const edgeMat = () => (_edge ||= patch(new THREE.MeshStandardMaterial({ color: '#8a7a66', roughness: 0.45, metalness: 0.6 }), 'xedge'));
/** Clear xenonite: nearly invisible face on, bright at grazing angles. */
export function clearMat(col = '#bcd0d8', a = 0.08) {
  return patch(new THREE.MeshStandardMaterial({ color: col, roughness: 0.06, metalness: 0.3, transparent: true, opacity: a, depthWrite: false, side: THREE.DoubleSide }), 'clear', sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ float fr = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 3.0);
      diffuseColor.a = clamp(diffuseColor.a + fr * 0.55, 0.0, 0.9); outgoingLight += uRimC * fr * 0.6; }
      #include <opaque_fragment>`);
  });
}

// How Rocky carries his weight.
export const GAIT = { stepS: 0.26, stepLiftM: 0.11, stepAtM: 0.15, settleAtM: 0.05, leadS: 0.2, springHz: 2.6, springDamp: 0.55, handPerS: 14, chatS: 1.3, chatVarS: 1.4, fidgetS: 5, fidgetVarS: 6, hearS: 0.4, hearHoldS: 3.5, shiftM: 0.05, leanRad: 0.12 };
// What each feeling does with the hands while talking.
const CHATTER = { joy: ['both', 'open', 'up'], excite: ['both', 'up', 'open'], eager: ['open', 'point', 'both'], proud: ['up', 'self'], surprise: ['both', 'up'], awe: ['open', 'both'],
  sad: ['none', 'none', 'low'], despair: ['none'], guilt: ['low', 'none'], weary: ['none', 'low'], wistful: ['low', 'open'], plead: ['both', 'offer'],
  angry: ['shake', 'point', 'click'], fury: ['shake', 'click'], annoy: ['click', 'shake', 'none'], indig: ['up', 'self'], fear: ['guard', 'none'], panic: ['both', 'guard'], worry: ['guard', 'low'], nervous: ['guard', 'fidget'], urgent: ['point', 'both'],
  confuse: ['open', 'fidget'], muse: ['self', 'fidget'], curious: ['point', 'open'], fond: ['offer', 'open'], warm: ['open', 'offer'], firm: ['point', 'click'] };
const CHAT = ['open', 'point', 'none', 'offer', 'both', 'fidget'];
// What hearing each feeling draws out: [height, gesture]
const HEARD = { joy: [1.12, 'nod'], excite: [1.12, ''], joke: [1.08, 'wiggle'], tease: [1.05, 'wiggle'], warm: [1.05, 'nod'], fond: [1.05, 'nod'], sad: [0.8, ''], despair: [0.75, ''], guilt: [0.85, ''], grief: [0.75, ''],
  angry: [0.9, ''], fury: [0.85, ''], shock: [1.15, ''], surprise: [1.12, ''], panic: [1.1, ''], fear: [0.9, ''], awe: [1.1, ''], realize: [1.1, 'nod'], confuse: [1, 'wiggle'], muse: [1, ''], firm: [1, 'nod'], relief: [0.95, ''] };
Object.assign(GEST, { wiggle: 1.2, point: 1.8, thumbs: 1.6, shrug: 1.4, shock: 1.0, click: 1.2 });

/** A mass on a spring. */
class Spring { constructor(v = 0) { this.x = v; this.v = 0; } to(g, dt, hz = GAIT.springHz, z = GAIT.springDamp) { if (dt > 0.2) { this.x = g; this.v = 0; return g; } const w = hz * TAU; for (let i = 0; i < 2; i++) { this.v += ((g - this.x) * w * w - 2 * z * w * this.v) * dt / 2; this.x += this.v * dt / 2; } return this.x; } set(v) { this.x = v; this.v = 0; } }

export class Rocky {
  constructor(look = 'rocky', o = {}) {
    this.look = look; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const burnt = look === 'burnt', scar = look === 'scarred';
    const hero = this.hero = !!creature(), bones = [], dress = hero && look === 'party' && finery() ? [] : null;
    this.mat = hero ? creatureMat({ soot: burnt ? 1 : 0, scar: scar ? 1 : 0, stone: scar ? '#d8ccc0' : '#ffffff', cloth: look === 'ball' ? '#b8b0a0' : '#ffffff', gloves: dress ? 1 : 0 }) : modelMat({ scale: 9, rim: 0.6, relief: 1.6, age: scar ? 2 : 0.8, all: burnt ? '#6a5a52' : scar ? '#a89888' : '#ffffff' });
    const mk = (n, part) => {
      if (hero) { const g = new THREE.Group(); bones.push([part, g, dress && /hand|finger|tip/.test(part) ? 1 : 0]); return g; }
      const g = model(n, { shadow: o.shadow }); g.traverse(c => { if (c.isMesh) c.material = this.mat; }); return g;
    };
    this.shell = mk('rocky_body', 'body'); this.body.add(this.shell);
    if (hero && look === 'ball') this.shell.add(mk('', 'cooler'));
    if (dress) dress.push(['dress', this.shell]); else if (look === 'party') this.shell.add(model('rocky_party', { scale: 4, rim: 0.6 }));
    this.seed = ((o.seed || 0.5) * 7919) | 1;
    this.legs = [];
    for (let i = 0; i < 5; i++) {
      // leg 0 and 4 straddle the front (+z)
      const a = Math.PI / 2 + Math.PI / 5 + i * TAU / 5;
      const L = { i, a, dir: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), up: mk('rocky_upper', i % 2 ? 'upper2' : 'upper'), lo: mk('rocky_lower', i % 2 ? 'lower' : 'lower2'), hand: mk('rocky_hand', 'hand'), fingers: [], tips: [], fg: [0.2, 0.2, 0.2], foot: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, cur: new THREE.Vector3(), grip: 0.3, thumb: 0, lift: 0, want: new THREE.Vector3(), w: 0, jit: new THREE.Vector3((this.rand() - 0.5) * 0.1, 0, (this.rand() - 0.5) * 0.1), ph: this.rand() * 6 };
      if (dress) dress.push(['cuff', L.up]);
      for (let f = 0; f < 3; f++) {
        const piv = new THREE.Group(); piv.rotation.y = f * TAU / 3 + (i * 0.7) % 2; const j = new THREE.Group(); j.position.set(0, 0.055, 0.022); j.add(mk('rocky_finger', 'finger')); piv.add(j); L.hand.add(piv); L.fingers.push(j);
        if (hero) { j.position.set(0, 0.058, 0.026); const t = mk('', 'tip' + (i === 4 && f === 0 ? '2' : '')); t.position.y = 0.052; j.add(t); L.tips.push(t); }
      }
      this.root.add(L.up, L.lo, L.hand);
      L.foot.copy(L.dir).multiplyScalar(REACH); L.cur.copy(L.foot);
      L.hurt = scar && (i === 1 || i === 2);
      this.legs.push(L);
    }
    if (hero) { this.skin = creatureRig(bones, this.mat, o.shadow !== false); this.root.add(this.skin); }
    if (dress) { this.dress = fineryRig(dress, o.shadow !== false); this.root.add(this.dress); }
    // front pair, in order of preference for gestures
    this.front = [this.legs[4], this.legs[0], this.legs[3], this.legs[1], this.legs[2]];
    if (look === 'ball') { this.ball = xenoball(0.72); this.ball.position.y = 0.62; this.root.add(this.ball); }
    this.pose = look === 'ball' ? 'ball' : 'stand'; this.h = 1; this.reach = 1; this.pitch = 0; this.roll = 0; this.twist = 0; this.time = o.seed || 0.5;
    this.S = { h: new Spring(1), x: new Spring(), z: new Spring(), pitch: new Spring(), roll: new Spring(), twist: new Spring() };
    this.gest = null; this.gt = 0; this.gd = 1; this.mood = [1, 0, 0, 0]; this.speech = null; this.level = 0; this.slow = 0; this.vel = new THREE.Vector3(); this.glow = burnt ? 1.6 : hero ? 0.35 : 0.5;
    this.height = 0.75; this.scale = o.scale || 1; this.root.scale.setScalar(this.scale);
    this.target = null; this.chat = { k: 'none', t: 0, side: 0, n: 0 }; this.idle = GAIT.fidgetS * (0.5 + this.rand()); this.heard = null; this.lean = new THREE.Vector3();
  }
  rand() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  setPose(p, snap) { if (this.ball && (!p || p === 'stand' || p === 'float')) p = 'ball'; this.pose = POSE[p] ? p : 'stand'; if (snap) { const P = POSE[this.pose]; this.h = P.h; this.S.h.set(P.h); this.reach = P.reach; this.pitch = P.pitch || 0; this.roll = P.roll || 0; this.S.pitch.set(this.pitch); this.S.roll.set(this.roll); this.plant(); } }
  plant() { for (const L of this.legs) { this.home(L, L.foot); L.cur.copy(L.foot); L.t = 1; } this.lastM = null; }
  home(L, out) {
    const P = POSE[this.pose]; out.copy(L.dir).multiplyScalar(REACH * this.reach);
    if (!this.ball) out.add(L.jit);
    if (P.tuck) { // in free fall two hands hold on and the rest hang loose
      const holds = L === this.front[2] || L === this.front[4];
      return holds ? out.multiplyScalar(1.2).setY(STAND - 0.3) : out.multiplyScalar(1.08).setY(STAND - 0.2 - (L.i % 2) * 0.1);
    }
    return out.setY(this.ball ? 0.22 : this.hero ? 0.105 : 0.075);
  }
  gesture(g, hold) { if (!GEST[g]) return; this.gest = g; this.gt = 0; this.gd = hold || GEST[g]; if (g === 'high' || g === 'cheer' || g === 'jazz' || g === 'shock') this.S.h.v += 1.2; if (g === 'low') this.S.h.v -= 0.8; }
  emote(m) { this.mood = MOOD[m] || [1, 0, 0, 0]; this.moodName = m; }
  /** Take in what someone else said. */
  hear(m) { const e = HEARD[m] || [1.03, this.rand() < 0.3 ? 'nod' : '']; this.heard = { h: e[0], g: e[1], wait: GAIT.hearS + this.rand() * 0.4, left: GAIT.hearHoldS }; }
  say(text, dur, voice) {
    this.speech = text ? { t: 0, dur: dur || 2, voice, ask: /question\W*$|\?\s*$/i.test(text) } : null;
    if (text) { this.heard = null; this.chat.t = 0.15; this.S.h.v += 0.35 * (this.mood[0] - 0.9) * 4; }
  }
  sing(dur = 0.6) { this.song = dur; this.S.h.v += 0.5; }

  /** Where a gesturing leg wants its hand, in root space. Returns weight. */
  reachFor(i, L, out, k) {
    const g = this.gest, t = this.gt, y = this.body.position.y, s = L.dir.x >= 0 ? 1 : -1;
    switch (g) {
      case 'wave': if (i === 0) { out.set(s * 0.45 + Math.sin(t * 9) * 0.12, y + 0.5, 0.5); L.grip = -0.1; return k; } break;
      case 'jazz': case 'cheer': if (i < 2) { out.set(s * 0.5 + Math.sin(t * 30 + i) * 0.03, y + 0.45 + Math.sin(t * 26 + i) * 0.03, 0.42); L.grip = Math.sin(t * 30) * 0.4; return k; } break;
      case 'fist': if (i === 0) { const u = Math.min(1, t * 1.6), push = u < 0.3 ? -u * 0.3 : Math.sin(Math.min(1, (u - 0.3) / 0.5) * Math.PI * 0.5) * 0.16; out.set(s * 0.14, y + 0.28, 0.58 + push); L.grip = 1; return k; } break;
      case 'thumbs': if (i === 0) { out.set(s * 0.25, y + 0.35, 0.55); L.grip = 1; L.thumb = 1; return k; } break;
      case 'point': if (i === 0) { out.set(s * 0.2, y + 0.3, 0.75); L.grip = 1; L.thumb = 1; return k; } break;
      case 'shrug': if (i < 2) { out.set(s * 0.5, y + 0.2, 0.4); L.grip = -0.3; return k; } break;
      case 'click': if (i < 2) { out.set(s * (0.08 + Math.abs(Math.sin(t * 9)) * 0.12), y + 0.12, 0.55); L.grip = 0.7; return k; } break;
      case 'shake': if (i === 0) { out.set(s * 0.3, y + 0.4 + Math.sin(t * 16) * 0.06, 0.42); L.grip = 1; return k; } break;
      case 'reach': if (i === 0) { if (this.target) { out.copy(this.target); this.root.worldToLocal(out); } else out.set(s * 0.1, y + 0.35, 0.7); L.grip = -0.4; return k; } break;
      case 'play': if (i < 2) { out.set(s * (0.12 + (i ? 0.15 * (0.5 + 0.5 * Math.sin(t * 5)) : 0)), y + 0.1, 0.5); L.grip = 0.8; return k; } break;
      case 'work': if (i < 3) { out.set(L.dir.x * 0.4 + Math.sin(t * 7 + i * 2) * 0.06, y - 0.05 + Math.abs(Math.sin(t * 9 + i)) * 0.08, 0.5 + Math.cos(t * 6 + i) * 0.05); L.grip = 0.5 + Math.sin(t * 11 + i) * 0.3; return k; } break;
      case 'raise': if (i === 0) { out.set(s * 0.3, y + 0.65, 0.15); L.grip = 0; return k; } break;
      case 'tap': if (i === 0) { out.set(s * 0.15, y - 0.1 + Math.abs(Math.sin(t * 10)) * 0.08, 0.6); L.grip = 0.8; return k; } break;
    }
    return 0;
  }
  /** The smaller business of the hands while talking or idling. */
  chatter(i, L, out) {
    const c = this.chat, y = this.body.position.y, s = L.dir.x >= 0 ? 1 : -1, t = this.time, one = i === c.side, beat = this.accent * 0.07, sw = Math.sin(t * 3.1 + i) * 0.03;
    switch (c.k) {
      case 'open': if (one) { out.set(s * 0.45, y + 0.14 + sw + beat, 0.58); L.grip = 0; return 1; } break;
      case 'offer': if (one) { out.set(s * 0.18, y + 0.1 + beat, 0.6); L.grip = -0.2; return 1; } break;
      case 'point': if (one) { out.set(s * 0.22, y + 0.25 + beat, 0.66 + beat); L.grip = 1; L.thumb = 1; return 1; } break;
      case 'up': if (one) { out.set(s * 0.45, y + 0.45 + sw, 0.42); L.grip = 0.1; return 1; } break;
      case 'self': if (one) { out.set(s * 0.12, y + 0.24 + Math.abs(Math.sin(t * 7)) * 0.05, 0.3); L.grip = 0.6; return 1; } break;
      case 'low': if (one) { out.set(s * 0.3, y - 0.12, 0.5); L.grip = 0.5; return 0.8; } break;
      case 'shake': if (one) { out.set(s * 0.3, y + 0.3 + Math.sin(t * 15) * 0.05, 0.45); L.grip = 1; return 1; } break;
      case 'fidget': if (one) { out.set(s * 0.3, y + 0.02 + sw, 0.5); L.grip = 0.4 + Math.sin(t * 8) * 0.4; return 0.9; } break;
      case 'both': if (i < 2) { out.set(s * 0.52, y + 0.2 + sw + beat, 0.52); L.grip = -0.1; return 1; } break;
      case 'guard': if (i < 2) { out.set(s * 0.16, y + 0.02, 0.42); L.grip = 0.7; return 0.9; } break;
      case 'click': if (i < 2) { out.set(s * (0.08 + Math.abs(Math.sin(t * 8)) * 0.1), y + 0.1, 0.55); L.grip = 0.7; return 1; } break;
    }
    return 0;
  }

  update(dt) {
    this.time += dt; const t = this.time, P = POSE[this.pose], S = this.S, jump = dt > 0.2;
    // speech
    let lv = 0;
    if (this.speech) {
      const s = this.speech; s.t = s.voice ? s.voice.time() : s.t + dt;
      if (s.voice ? s.voice.done() : s.t >= s.dur) this.speech = null; else lv = s.voice ? s.voice.level() : 0.5 + 0.5 * Math.sin(s.t * 14);
    }
    if (this.song > 0) { this.song -= dt; lv = Math.max(lv, 0.8); }
    this.level = damp(this.level, lv, 18, dt); this.slow = damp(this.slow, lv, 2.5, dt);
    this.accent = damp(this.accent || 0, clamp((this.level - this.slow) * 2.5, 0, 1), 10, dt);
    let k = 0;
    if (this.gest) { this.gt += dt; k = ease(Math.min(this.gt / 0.3, (this.gd - this.gt) / 0.4)); if (this.gt >= this.gd) { this.gest = null; k = 0; } }

    // choose what the hands do next
    const c = this.chat;
    if (P.still) c.k = 'none';
    else if (this.speech) {
      if ((c.t -= dt) <= 0) { const set = CHATTER[this.moodName] || CHAT; let n = set[Math.floor(this.rand() * set.length)]; if (n === c.k && n !== 'none') n = set[(set.indexOf(n) + 1) % set.length]; c.k = n; c.t = GAIT.chatS + this.rand() * GAIT.chatVarS; if (this.rand() < 0.6) c.side = 1 - c.side; }
    } else {
      if (c.k !== 'none' && (c.t -= dt) <= 0) c.k = 'none';
      if (c.own !== true && c.k !== 'none') c.t = Math.min(c.t, 0.5);
      if ((this.idle -= dt) <= 0 && !jump) { this.idle = GAIT.fidgetS + this.rand() * GAIT.fidgetVarS; const r = this.rand();
        if (r < 0.4) { c.k = 'fidget'; c.t = 1.6; c.own = true; c.side = this.rand() < 0.5 ? 0 : 1; }
        else if (r < 0.7) { const L = this.legs[Math.floor(this.rand() * 5)]; L.jit.set((this.rand() - 0.5) * 0.16, 0, (this.rand() - 0.5) * 0.16); }
        else if (!this.gest) this.gesture('wiggle', 0.9); }
    }
    if (this.speech) c.own = false;
    let hh = 1;
    if (this.heard) { const H = this.heard; if (H.wait > 0) { if ((H.wait -= dt) <= 0 && H.g && !this.gest && !P.still) this.gesture(H.g, 1); } else { hh = H.h; if ((H.left -= dt) <= 0) this.heard = null; } }

    const [mh, bounce, shiver] = P.still ? [1, 0, 0] : this.mood;
    let h = P.h * (this.speech || this.hold ? mh : this.heard ? hh : 1 + (mh - 1) * 0.4), pitch = P.pitch || 0, twist = 0, roll = P.roll || 0;
    const g = this.gest;
    if (g === 'low') { h *= 1 - 0.4 * k; pitch += 0.15 * k; }
    if (g === 'high' || g === 'cheer' || g === 'jazz' || g === 'shock') h *= 1 + 0.25 * k;
    if (g === 'shrug') h *= 1 + 0.08 * k;
    if (g === 'turn' || g === 'shake') twist = Math.sin(this.gt * 10) * 0.3 * k;
    if (g === 'wiggle') { twist = Math.sin(this.gt * 14) * 0.12 * k; roll += Math.sin(this.gt * 11) * 0.05 * k; }
    if (g === 'nod') pitch += Math.sin(this.gt * 10) * 0.15 * k;
    if (g === 'reach' || g === 'fist' || g === 'point') pitch -= 0.12 * k;
    if (g === 'shock') pitch -= 0.15 * k;
    if (this.speech?.ask) { roll += 0.1; h *= 1.05; }
    this.reach = damp(this.reach, P.reach, 5, dt);
    const live = P.still ? 0.15 : 1, act = this.speech ? 1 : 0.25;
    const hop = Math.abs(Math.sin(t * 7)) * 0.05 * bounce * act + (g === 'high' || g === 'cheer' ? Math.abs(Math.sin(this.gt * 8)) * 0.08 * k : 0);

    // travel since last frame, in root space; planted feet stay where they were in the world
    this.root.updateMatrixWorld();
    _p.setFromMatrixPosition(this.root.matrixWorld);
    const walking = !P.tuck && !this.ball;
    _m.copy(this.root.matrixWorld).invert();
    if (this.lastM && dt > 0) {
      _m2.multiplyMatrices(_m, this.lastM); _a.setFromMatrixPosition(_m2).negate();
      if (_a.length() > 1.5) { this.plant(); _a.set(0, 0, 0); }
      else if (walking) for (const L of this.legs) { L.foot.applyMatrix4(_m2); L.from.applyMatrix4(_m2); L.to.applyMatrix4(_m2); L.cur.applyMatrix4(_m2); }
    } else _a.set(0, 0, 0);
    (this.lastM ||= new THREE.Matrix4()).copy(this.root.matrixWorld);
    if (dt > 0) this.vel.lerp(_b.copy(_a).divideScalar(dt), 1 - Math.exp(-10 * dt));
    const sp = this.vel.length();
    if (this.ball && sp > 0.01) this.ball.rotateOnWorldAxis(_c.set(this.vel.z, 0, -this.vel.x).normalize().applyQuaternion(this.root.quaternion), sp * dt / 0.72);
    let stepping = this.legs.filter(L => L.t < 1).length;
    for (const L of this.legs) {
      this.home(L, _d);
      if (walking) {
        L.foot.y = _d.y;
        if (L.t < 1) {
          L.t = Math.min(1, L.t + dt / (GAIT.stepS * clamp(1.3 - sp * 0.3, 0.6, 1.3))); L.foot.lerpVectors(L.from, L.to, ease(L.t)); L.foot.y += Math.sin(L.t * Math.PI) * GAIT.stepLiftM;
          if (L.t >= 1) S.h.v -= 0.12;
        } else {
          const err = Math.hypot(L.foot.x - _d.x, L.foot.z - _d.z), nb = this.legs[(L.i + 1) % 5].t < 1 || this.legs[(L.i + 4) % 5].t < 1;
          if ((err > GAIT.stepAtM && stepping < 2 && !nb) || err > 0.4 || (err > GAIT.settleAtM && stepping === 0 && sp < 0.1)) { L.from.copy(L.foot); L.to.copy(_d).addScaledVector(this.vel, GAIT.leadS); L.to.y = _d.y; L.t = 0; stepping++; }
        }
      } else { L.foot.lerp(_d, 1 - Math.exp(-6 * dt)); L.t = 1; }
    }

    // hands
    let sx = 0, sz = 0;
    this.front.forEach((L, i) => {
      L.grip = P.limp ? 0.5 : P.tuck ? (i === 2 || i === 4 ? 0.85 : 0.35 + Math.sin(t * 0.8 + L.ph) * 0.15) : 0.1; L.thumb = 0;
      _f.copy(L.foot);
      if (P.tuck && i !== 2 && i !== 4) { _f.y += Math.sin(t * 1.1 + L.ph) * 0.06; _f.x += Math.sin(t * 0.7 + L.ph) * 0.04; }
      let w = 0;
      if (g) w = this.reachFor(i, L, _c, k);
      if (w > 0) { L.want.copy(_c); L.w = w; }
      else {
        const cw = g ? 0 : this.chatter(i, L, _c);
        if (cw > 0) { if (L.w < 0.02 || jump) L.want.copy(_c); else L.want.lerp(_c, 1 - Math.exp(-8 * dt)); L.cg = L.grip; L.ct = L.thumb; }
        else if (L.w > 0.02) { L.grip = L.cg ?? L.grip; L.thumb = L.ct || 0; }
        L.w = jump ? cw : damp(L.w, cw, 6, dt);
      }
      if (L.w > 0.005) { const e = ease(L.w); _f.lerp(L.want, e); _f.y += Math.sin(e * Math.PI) * 0.06; sx -= L.dir.x * e; sz -= L.dir.z * e; }
      L.lift = L.w;
      if (L.hurt) _f.lerp(_c.copy(L.dir).multiplyScalar(0.4).setY(this.body.position.y - 0.15), 0.7);
      if (jump) L.cur.copy(_f); else L.cur.lerp(_f, 1 - Math.exp(-(L.w > 0.005 ? GAIT.handPerS : 30) * dt));
      for (let f = 0; f < 3; f++) { const fg = L.thumb && f === 0 ? -0.3 : L.grip + (L.w > 0.3 && !L.thumb ? Math.sin(t * 5 + f * 2 + L.ph) * 0.12 : 0); L.fg[f] = jump ? fg : damp(L.fg[f], fg, 14 - f * 2, dt); }
    });

    // the body shifts its weight off lifted legs and leans toward what it attends to
    this.lean.set(0, 0, 0);
    if (this.target && !P.still) { this.lean.copy(this.target); this.root.worldToLocal(this.lean); this.lean.y = 0; this.lean.normalize(); }
    const shift = walking ? GAIT.shiftM : 0.02, att = this.speech ? 1 : this.heard ? 0.8 : 0.3;
    const bx = S.x.to(sx * shift + Math.sin(t * 0.43) * 0.015 * live + this.lean.x * 0.03 * att, dt, 1.8, 0.8), bz = S.z.to(sz * shift + Math.sin(t * 0.31) * 0.012 * live + this.lean.z * 0.03 * att, dt, 1.8, 0.8);
    this.h = S.h.to(h + this.accent * 0.04, dt);
    pitch += (this.lean.z * GAIT.leanRad * att + this.vel.z * 0.08 + this.accent * 0.05) * live; roll += (-this.lean.x * GAIT.leanRad * att - this.vel.x * 0.08 + sx * 0.05) * live;
    this.pitch = S.pitch.to(pitch, dt, 3, 0.6); this.roll = S.roll.to(roll, dt, 3, 0.6);
    const base = this.ball ? 0.55 : 0, breathe = Math.sin(t * (P.still ? 0.9 : 1.6)) * (P.still ? 0.006 : 0.008);
    this.body.position.set(bx + Math.sin(t * 40) * 0.006 * shiver * act, (this.ball ? base + (this.h - 1) * 0.2 : STAND * this.h) + hop + breathe + this.level * 0.012 + (P.tuck ? Math.sin(t * 0.6) * 0.03 : 0), bz);
    this.twist = S.twist.to(Math.sin(t * 0.7) * 0.06 * live + Math.sin(t * 2.3) * 0.07 * this.slow, dt, 2, 0.7);
    this.body.rotation.set(this.pitch + (P.tuck ? Math.sin(t * 0.5) * 0.06 : 0), this.twist + twist, this.roll + Math.sin(t * 1.1) * 0.02 * live, 'YXZ');
    this.body.updateMatrix();
    this.mat.userData.U.uGlow.value = this.glow * (P.still ? 0.3 : 0.6 + breathe * 20) + this.level * 3;
    for (const L of this.legs) this.solve(L);
  }

  solve(L) {
    _h.copy(L.dir).multiplyScalar(HIP).applyMatrix4(this.body.matrix);
    _a.subVectors(L.cur, _h); let d = _a.length(); const max = (L1 + L2) * 0.98;
    if (d > max) { _a.multiplyScalar(max / d); d = max; }
    d = Math.max(d, 0.12);
    _b.copy(_a).normalize();
    // knees bow upward and outward
    // a raised arm carries its elbow out to the side and below the hand
    const up = ease(L.lift);
    _c.copy(L.dir).multiplyScalar(0.5 + up * 1.2); _c.y = 1 - up * 1.5; _c.z -= up * 0.5; _c.addScaledVector(_b, -_c.dot(_b)).normalize();
    const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, L1 * L1 - along * along));
    _k.copy(_h).addScaledVector(_b, along).addScaledVector(_c, out);
    _f.copy(_h).addScaledVector(_b, d);
    orient(L.up, _h, _k, _c); orient(L.lo, _k, _f, _c);
    L.hand.position.copy(_f);
    // a planted hand stands upright whatever the leg above it does
    const P = POSE[this.pose], plant = P.tuck || this.ball ? 0 : (1 - L.lift) * (L.hurt ? 0.3 : 0.75);
    if (plant > 0.01) { _d.subVectors(_f, _k).normalize(); _d.x *= 1 - plant; _d.z *= 1 - plant; _d.y -= plant; orient(L.hand, _f, _e.copy(_f).add(_d), L.dir); }
    else L.hand.quaternion.copy(L.lo.quaternion);
    for (let f = 0; f < 3; f++) {
      const g = clamp(L.fg[f], -0.5, 1);
      if (this.hero) { L.fingers[f].rotation.x = 1.0 - g * 0.75; L.tips[f].rotation.x = -0.35 - g * 0.9; }
      else L.fingers[f].rotation.x = 0.9 - g * 1.1;
    }
  }
  faceWorld(out = new THREE.Vector3()) { return this.body.getWorldPosition(out); }
  snap() { this.plant(); for (let i = 0; i < 4; i++) this.update(0.6); }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.skin?.skeleton.dispose(); if (this.dress) { this.dress.skeleton.dispose(); this.dress.material.dispose(); } }
}
const _m2 = new THREE.Matrix4(), _e = new THREE.Vector3();

/** A small Eridian, cheap enough for a classroom of them. */
export class Kid {
  constructor(tint = '#8a6a4a', seed = 0) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.body.add(model('kid_body', { tint, scale: 5 })); this.body.position.y = 0.4;
    this.legs = [];
    for (let i = 0; i < 5; i++) { const p = new THREE.Group(); p.rotation.y = -(Math.PI / 2 + i * TAU / 5); const l = model('kid_leg', { scale: 5, shadow: false }); l.position.x = 0.2; p.add(l); this.body.add(p); this.legs.push(l); }
    this.t = seed * 10; this.up = 0; this.want = 0; this.excite = 0.3 + (seed % 1) * 0.7;
  }
  update(dt) {
    this.t += dt; this.up = damp(this.up, this.want, 8, dt);
    const hop = Math.max(0, Math.sin(this.t * (3 + this.excite * 3))) ** 4 * 0.12 * this.excite;
    this.body.position.y = 0.4 + hop + this.up * 0.1; this.body.rotation.y = Math.sin(this.t * 0.8) * 0.4;
    this.legs[0].rotation.z = this.up * (1.9 + Math.sin(this.t * 12) * 0.15);
    for (let i = 1; i < 5; i++) this.legs[i].rotation.z = -hop * 1.5;
  }
}
