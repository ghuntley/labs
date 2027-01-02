// A face's performance: mood, speech, blinking, gaze and the small reactions of listening.
// Pure; gfx/face.js applies the result to the mesh.
import { clamp, damp, rng, smooth } from '../../util.js';
import { articulate, sampleCurves, SHAPE } from './speech.js';
import { MOODS, COARSE, pose, MOUTHY, CREASE } from './moods.js';

export const FEEL = {
  moodInPerS: 5, moodOutPerS: 1.6, holdS: 2.5, listenShare: 0.3, listenDelayS: 0.6,
  blinkCloseS: 0.07, blinkHoldS: 0.03, blinkOpenS: 0.16, blinkEveryS: [2.2, 5.5],
  saccadePerS: 45, gazeSideRad: 0.5, gazeUpRad: 0.28, gazeDownRad: 0.32, leadS: 0.03,
};
const ease = (a, m) => m * Math.tanh(a / m);

export class Performer {
  // o: { seed, rest: {action: w}, gain, flip }
  constructor(o = {}) {
    this.r = rng(o.seed || 1); this.rest = pose(o.rest || {}); this.gain = o.gain ?? 1; this.flip = o.flip ?? this.r() < 0.5;
    this.cur = {}; this.w = {}; this.vis = new Float32Array(10); this.info = [0, 0];
    this.mood = ''; this.P = {}; this.M = {}; this.held = 0; this.level = 0; this.talk = 0;
    this.t = this.r() * 10; this.nextBlink = 0.5 + this.r() * 3; this.blinkT = -1; this.blink = 0; this.again = false;
    this.gaze = [0, 0]; this.want = [0, 0]; this.fix = [0, 0]; this.nextFix = 0.3; this.away = 0; this.awayAt = [0, 0];
    this.line = null; this.heard = null; this.react = 0; this.reactIn = -1; this.nodT = -1; this.nods = 0;
    this.wr = [0, 0, 0]; this.lids = 0; this.open = 0; this.head = [0, 0, 0]; this.forced = null; this.idle = 0; this.micro = {}; this.nextMicro = 3;
    this.asym = (this.r() - 0.5) * 0.3;
  }
  setMood(name) {
    if (name === this.mood) return;
    this.mood = name; this.M = MOODS[name] || {}; this.P = pose(this.M, this.flip);
  }
  doBlink() { if (this.blinkT < 0) this.blinkT = 0; }

  // s: { talk, mood, face, track, at, mouth, line, heard, listen, gesture, asleep, gaze: [yaw, pitch] | null }
  update(dt, s) {
    const r = this.r, F = FEEL; this.t += dt;
    // ---- mood
    const speaking = !!s.line || (!!s.talk && !s.listen);
    let name = speaking ? (s.mood || COARSE[s.face] || 'tell') : s.face ? COARSE[s.face] : '';
    if (this.forced) name = this.forced;
    if (name) { this.setMood(name); this.held = F.holdS; this.level = damp(this.level, 1, F.moodInPerS, dt); }
    else if (s.listen && s.mood && MOODS[s.mood]) {
      if (s.heard !== this.heard) { this.heard = s.heard; this.reactIn = F.listenDelayS * (0.6 + r() * 0.8); this.reactTo = s.mood; }
      if (this.reactIn >= 0 && (this.reactIn -= dt) < 0) {
        // listeners mirror warmth and alarm, and meet anger with concern
        const m = { angry: 'tense', scorn: 'firm', stern: 'tense', cold: 'tense', ask: 'curious', no: 'calm' }[this.reactTo] || this.reactTo;
        if (this.level < 0.5 || this.mood === m) this.setMood(m);
        this.react = 1;
        if (r() < (['warm', 'calm', 'firm', 'tell', 'joke', 'eager'].includes(this.reactTo) ? 0.55 : 0.2)) { this.nodT = 0; this.nods = 1 + (r() < 0.5 ? 1 : 0); }
        if (r() < 0.5) this.doBlink();
      }
      this.react = Math.max(0.4, this.react - dt * 0.15);
      this.level = damp(this.level, F.listenShare * this.react * (this.reactIn >= 0 ? 0.5 : 1), 2.5, dt);
    } else if ((this.held -= dt) < 0) this.level = damp(this.level, 0, F.moodOutPerS, dt);
    if (this.forced) this.level = 1;
    const M = this.M, lv = this.level;

    // ---- speech
    let energy = 0, stress = 0;
    if (s.talk && s.track) {
      [energy, stress] = sampleCurves(articulate(s.track), (s.at || 0) + F.leadS, this.vis);
      if (s.track.guessed && s.mouth !== undefined && s.mouth !== null) { const g = 0.35 + 0.9 * clamp(s.mouth, 0, 1); for (let v = 1; v < 5; v++) this.vis[v] *= g; }
    } else if (s.talk) { // no words known: babble
      if ((this.idle -= dt) <= 0) { this.idle = 0.08 + r() * 0.1; this.bab = [1, 2, 3, 1, 2, 4, 9, 7, 5][Math.floor(r() * 9)]; }
      const a = s.mouth ?? 0.5 + 0.4 * Math.sin(this.t * 13);
      for (let v = 1; v < 10; v++) this.vis[v] = damp(this.vis[v], v === this.bab ? a * 0.8 : 0, 22, dt);
      energy = 0.4;
    } else for (let v = 1; v < 10; v++) this.vis[v] = dt ? damp(this.vis[v], 0, 18, dt) : 0;
    const g = s.gesture || '';
    const amp = (M.talk ?? 1) * (g === 'whisper' ? 0.65 : g === 'shout' ? 1.3 : 1);
    let open = 0; for (let v = 1; v < 10; v++) open += this.vis[v];
    this.open = Math.min(1, open);
    this.talk = damp(this.talk, s.talk ? 1 : 0, s.talk ? 8 : 3, dt);
    this.stress = damp(this.stress || 0, stress, 14, dt); this.energy = damp(this.energy || 0, energy, 6, dt);
    if (s.line && s.line !== this.line) {
      this.line = s.line; if (r() < 0.6) this.doBlink();
      // speakers often glance away as they begin a thought
      if (r() < 0.45 && !['angry', 'alarm', 'stern', 'cold', 'urgent'].includes(name)) { this.away = 0.5 + r() * 0.7; this.awayAt = [(r() < 0.5 ? -1 : 1) * (0.15 + r() * 0.15), (r() - 0.4) * 0.2]; }
      if (g === 'nod') { this.nodT = 0; this.nods = 2; }
    } else if (!s.line) this.line = null;

    // ---- small involuntary movements
    if ((this.nextMicro -= dt) <= 0) {
      this.nextMicro = 2.5 + r() * 5; const k = r();
      this.micro = k < 0.25 ? { press: 0.35 } : k < 0.4 ? { browInL: 0.2, browInR: 0.2 } : k < 0.55 ? { squint: 0.25 } : k < 0.65 ? { mouthL: 0.15 } : k < 0.75 ? { browOutL: 0.25 } : {};
      this.microT = 0.6 + r() * 1.2;
    }
    if ((this.microT -= dt) < 0) this.micro = {};

    // ---- blend
    const tgt = { ...this.rest };
    const add = (k, v) => { if (v) tgt[k] = (tgt[k] || 0) + v; };
    for (const k in this.P) add(k, this.P[k] * lv * this.gain);
    if (!this.forced) for (const k in this.micro) add(k, this.micro[k] * (1 - this.talk * 0.7));
    if (g === 'laugh') { add('smileL', 0.5); add('smileR', 0.5); add('cheek', 0.4); add('happy', 0.3); }
    if (g === 'sigh') { add('lid', 0.2); add('browInL', 0.25); add('browInR', 0.25); }
    if (g === 'shrug') { add('browOutL', 0.35); add('browOutR', 0.3); add('chin', 0.3); add('frown', 0.2); }
    if (g === 'shout') { add('browDownL', 0.3); add('browDownR', 0.3); add('widen', 0.3); }
    if (s.asleep) { for (const k in tgt) delete tgt[k]; tgt.lid = 1; tgt.jaw = 0.06; }
    for (const k in tgt) if (!(k in this.cur)) this.cur[k] = 0;
    const rate = this.forced ? 1000 : dt ? 7 : 1000;
    for (const k in this.cur) { const v = damp(this.cur[k], tgt[k] || 0, rate, dt || 1); if (v < 0.002 && !tgt[k]) delete this.cur[k]; else this.cur[k] = v; }

    // ---- gaze
    this.look(dt, s, M, lv);

    // ---- blinking
    this.nextBlink -= dt * (M.blink ?? 1) * (s.talk ? 1.2 : 1);
    if (this.nextBlink <= 0 && this.blinkT < 0) { this.blinkT = 0; this.again = !this.again && r() < 0.12; this.nextBlink = this.again ? 0.35 : F.blinkEveryS[0] + r() * (F.blinkEveryS[1] - F.blinkEveryS[0]); }
    let b = 0;
    if (this.blinkT >= 0) {
      const t = (this.blinkT += dt), c = F.blinkCloseS, h = c + F.blinkHoldS;
      b = t < c ? smooth(t / c) : t < h ? 1 : 1 - smooth((t - h) / F.blinkOpenS);
      if (t > h + F.blinkOpenS) { this.blinkT = -1; b = 0; }
    }
    this.blink = this.holdBlink ?? (this.forced ? 0 : b);

    // ---- output
    const w = this.w = {}, tk = this.talk * (0.5 + 0.5 * this.open), shut = Math.min(1, this.vis[5] * 1.2);
    let lid = 0; this.wr[0] = this.wr[1] = this.wr[2] = 0;
    const put = (k, v) => { if (v > 0.003) w[k] = Math.min(1.3, (w[k] || 0) + v); };
    for (const k in this.cur) {
      let v = this.cur[k];
      if (k === 'lid') { lid = v; continue; }
      const m = MOUTHY[k]; if (m) v *= (1 - m * tk) * (1 - 0.6 * m * shut);
      put(k, v);
    }
    // speech carries into cheeks, brows and lids
    if (this.talk > 0.01) {
      const st = this.stress * amp, en = this.energy, cross = (this.cur.browDownL || 0) > 0.25;
      const side = this.asym;
      if (cross) { put('browDownL', st * 0.25); put('browDownR', st * 0.25); put('squint', st * 0.2); }
      else { put('browOutL', st * (0.3 + side * 0.5)); put('browOutR', st * (0.3 - side * 0.5)); put('browInL', st * 0.15 + en * 0.08); put('browInR', st * 0.15 + en * 0.08); put('widen', st * 0.15); }
      put('cheek', (this.vis[2] * 0.25 + this.vis[1] * 0.12) * amp); put('squint', this.vis[2] * 0.12 + this.vis[1] * 0.06);
      put('sneer', this.vis[1] * 0.05 * amp);
    }
    for (let v = 1; v < 10; v++) if (this.vis[v] > 0.003) put(SHAPE[v], this.vis[v] * (v === 5 || v === 6 ? 1 : amp));
    for (const k in w) { const c = CREASE[k]; if (c) for (let i = 0; i < 3; i++) this.wr[i] += c[i] * w[k]; }
    lid = clamp(lid, 0, 1); this.lids = lid + this.blink * (1 - lid);
    const free = 1 - this.lids, [gx, gy] = this.gaze;
    if (gy < 0) put('lookDown', Math.min(0.6, -gy * 1.8) * free); else put('lookUp', Math.min(1, gy * 3) * free);
    if (gx > 0) put('lookLeft', Math.min(0.8, gx * 1.5) * free); else put('lookRight', Math.min(0.8, -gx * 1.5) * free);

    // ---- head: pitch (+ down), yaw, roll
    let nod = (M.nod || 0) * lv + this.stress * 0.025 * amp, yaw = 0;
    if (this.nodT >= 0) { this.nodT += dt; const T = 0.45 * this.nods; if (this.nodT > T) this.nodT = -1; else nod += 0.07 * Math.sin((this.nodT / 0.45) * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.035 * Math.sin((this.nodT / T) * Math.PI); }
    if (g === 'shake' && s.talk && (s.at || 0) < 1.2) yaw = 0.08 * Math.sin((s.at || 0) * 14) * Math.sin(((s.at || 0) / 1.2) * Math.PI);
    const k = dt ? 6 : 1000;
    this.head[0] = damp(this.head[0], nod, k * 1.5, dt || 1); this.head[1] = yaw; this.head[2] = damp(this.head[2], (M.tilt || 0) * lv * (this.flip ? -1 : 1), 3, dt || 1);
    return w;
  }

  look(dt, s, M, lv) {
    const r = this.r, F = FEEL, dart = M.dart ?? 1, has = !!s.gaze;
    if ((this.nextFix -= dt * dart) <= 0) {
      if (has) { // between the other person's eyes and mouth
        const p = [[-0.035, 0.005], [0.035, 0.005], [0, -0.06], [0, 0], [-0.02, 0.02]][Math.floor(r() * 5)], sc = s.near ?? 1;
        this.fix = [p[0] * sc + (r() - 0.5) * 0.01, p[1] * sc + (r() - 0.5) * 0.01]; this.nextFix = 0.35 + r() * r() * 1.8;
        if (this.away <= 0 && r() < (s.talk ? 0.12 : 0.05)) { this.away = 0.4 + r() * 0.8; this.awayAt = [(r() - 0.5) * 0.5, (r() - 0.6) * 0.25]; }
      } else {
        const big = r() < 0.25; this.fix = [(r() - 0.5) * (big ? 0.7 : 0.12) + (big ? 0 : this.fix[0] * 0.8), (r() - 0.55) * (big ? 0.25 : 0.06)];
        this.nextFix = 0.5 + r() * 2.5; if (big && r() < 0.5) this.doBlink();
      }
    }
    let x = (has ? s.gaze[0] : 0) + this.fix[0], y = (has ? s.gaze[1] : 0) + this.fix[1];
    if (this.away > 0) { this.away -= dt; x += this.awayAt[0]; y += this.awayAt[1]; if (this.away <= 0 && r() < 0.4) this.doBlink(); }
    if (M.look) { x += M.look[0] * lv * (this.flip ? -1 : 1); y += M.look[1] * lv; }
    if (this.forced) { x = s.gaze?.[0] || 0; y = s.gaze?.[1] || 0; }
    x = ease(x, F.gazeSideRad); y = ease(y, y > 0 ? F.gazeUpRad : F.gazeDownRad);
    if (Math.hypot(x - this.want[0], y - this.want[1]) > 0.3 && r() < 0.5) this.doBlink();
    this.want[0] = x; this.want[1] = y;
    const k = dt ? F.saccadePerS : 1000;
    this.gaze[0] = damp(this.gaze[0], x, k, dt || 1); this.gaze[1] = damp(this.gaze[1], y, k, dt || 1);
  }
}
