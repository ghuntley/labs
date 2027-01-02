// Faces: lip sync from tracks aligned to each recorded line (tests/cryptonomicon/art/lips.py),
// the mood each line was directed with, blinking, gaze and listeners' reactions.
import { loadPack } from '../assets.js';
import { clamp, damp, rng } from '../../../core/util.js';
import { T } from '../../../core/tuning.js';

const sat = v => clamp(v, 0, 1);
export const LIPS = { meta: null, d: null, job: null };
export function loadLips() {
  return LIPS.job ||= loadPack('lips.bin').then(pk => { LIPS.meta = pk.meta; LIPS.d = pk.u8(pk.meta.d); }).catch(e => { LIPS.job = null; console.warn(e); });
}
const GESTURES = ['', 'laugh', 'shrug', 'whisper', 'shout'];
// What a face needs to perform one recorded line. `at` returns seconds into the line, or -1 once it is over.
export function performance(key, cue, at) {
  const e = LIPS.meta?.l[`${key}:${cue.id}`];
  return { id: `${key}:${cue.id}`, cue, mood: cue.mood, track: e ? LIPS.d.subarray(e[0], e[0] + e[1]) : null, gesture: e ? GESTURES[e[2]] || '' : '', at };
}

// shape weights per mouth shape, in the order of lips.py
const VIS = [null, { aa: 1 }, { ee: 0.9, aa: 0.2 }, { oh: 1 }, { oo: 0.9 }, { mm: 1 }, { ff: 1 }, { ss: 0.9 }, { ch: 0.9 }, { aa: 0.4, ee: 0.25 }];
const MOUTH = ['aa', 'ee', 'oh', 'oo', 'mm', 'ff', 'ss', 'ch'];
const EXPR = ['blink', 'smile', 'frown', 'browDown', 'browUp', 'worry', 'squint', 'wide', 'smirk', 'press'];
const ALL = [...MOUTH, ...EXPR];

// Expressions for every mood in the script.
export const MOODS = {
  neutral: {}, calm: { smile: 0.12 }, flat: { blink: 0.12, press: 0.2 }, story: { browUp: 0.2, smile: 0.15 },
  warm: { smile: 0.5, worry: 0.1 }, tender: { smile: 0.4, worry: 0.35, blink: 0.1 }, relief: { smile: 0.45, worry: 0.3, blink: 0.15 },
  joy: { smile: 1, browUp: 0.35 }, joke: { smile: 0.85, browUp: 0.3, smirk: 0.2 }, excited: { smile: 0.7, browUp: 0.6, wide: 0.5 },
  wry: { smirk: 0.8, browUp: 0.2 }, smug: { smirk: 0.9, squint: 0.3, browUp: 0.2 }, sly: { smirk: 0.9, squint: 0.45, browUp: 0.2 }, proud: { smile: 0.35, browUp: 0.2 },
  curious: { browUp: 0.55, wide: 0.2 }, think: { browDown: 0.35, squint: 0.35, press: 0.3 }, wonder: { browUp: 0.8, wide: 0.6, smile: 0.2 }, awe: { browUp: 0.8, wide: 0.7 },
  surprise: { browUp: 1, wide: 0.9 },
  resolve: { browDown: 0.45, press: 0.4, squint: 0.2 }, firm: { browDown: 0.4, press: 0.3 }, grave: { worry: 0.45, browDown: 0.3, frown: 0.35 },
  cold: { squint: 0.55, browDown: 0.45, press: 0.45 }, bitter: { frown: 0.6, browDown: 0.5, squint: 0.4 },
  angry: { browDown: 1, squint: 0.6, frown: 0.5, press: 0.3 }, shout: { browDown: 1, wide: 0.4, frown: 0.4 },
  urgent: { browDown: 0.5, wide: 0.5, browUp: 0.25 }, tense: { browDown: 0.4, worry: 0.4, press: 0.4 }, nervous: { worry: 0.8, wide: 0.35, smile: 0.1 },
  fear: { worry: 0.9, wide: 0.85, browUp: 0.3, frown: 0.3 }, whisper: { worry: 0.3, browDown: 0.25 },
  weary: { blink: 0.28, worry: 0.3, frown: 0.3 }, sad: { worry: 1, frown: 0.7 }, grief: { worry: 1, frown: 0.9, squint: 0.4, blink: 0.2 },
  pain: { squint: 1, worry: 0.8, browDown: 0.6, frown: 0.6 }, focus: { browDown: 0.6, squint: 0.5, press: 0.4 }, dead: { blink: 1, aa: 0.25 },
};
// how a listener tends to answer
const ECHO = { warm: 'warm', tender: 'warm', relief: 'relief', joy: 'warm', joke: 'warm', excited: 'curious', wry: 'wry', smug: 'cold', sly: 'cold', proud: 'calm',
  angry: 'cold', shout: 'tense', bitter: 'grave', cold: 'cold', grave: 'grave', urgent: 'urgent', tense: 'tense', nervous: 'tense', fear: 'tense', surprise: 'surprise',
  awe: 'curious', wonder: 'curious', sad: 'sad', grief: 'sad', weary: 'grave', whisper: 'curious', resolve: 'firm' };
const LOUD = { shout: 1.35, angry: 1.15, excited: 1.1, whisper: 0.65, weary: 0.85, flat: 0.85, tender: 0.85 };

export class Face {
  constructor(actor, u, shapes, max = 8) {
    this.a = actor; this.u = u; this.max = max; this.r = rng((Math.random() * 1e9) | 0);
    this.idx = Object.fromEntries(shapes.map((n, i) => [n, i]));
    this.w = Object.fromEntries(ALL.map(n => [n, 0])); this.t = { ...this.w };
    this.blink = 0; this.nextBlink = 1 + this.r() * 3; this.mood = 'neutral'; this.k = 0; this.hold = 0;
    this.gx = 0; this.gy = 0; this.sx = 0; this.sy = 0; this.nextSac = 0.5; this.away = 0; this.open = 0; this.energy = 0; this.accent = 0; this.nod = 0; this.talking = false;
    this.rest = MOODS[actor.look.mood] || null; this.list = [];
  }
  feel(m, k = 1, hold = T.moodHoldS) { if (!MOODS[m]) return; if (m !== this.mood && this.r() < 0.6) this.nextBlink = Math.min(this.nextBlink, 0.1); this.mood = m; this.k = k; this.hold = hold; }

  // yaw, pitch: where the gaze target lies relative to the head
  update(dt, yaw = 0, pitch = 0) {
    const a = this.a, t = this.t, w = this.w, r = this.r;
    for (const n of ALL) t[n] = 0;
    let line = a.line, at = line ? line.at() : -1;
    if (line && at < 0) { a.line = line = null; }
    const heard = a.heard;
    if (line && line !== this.line) { this.line = line; this.feel(line.mood, 0.9); this.away = r() < 0.4 ? 0.4 + r() * 0.6 : 0; }
    if (!line) this.line = null;
    if (heard && heard !== this.heard) { this.heard = heard; if (ECHO[heard.mood]) this.feel(ECHO[heard.mood], 0.5, 3); if (r() < 0.5) this.nod = 1; }
    if (!line) { this.hold -= dt; if (this.hold < 0) this.k = damp(this.k, 0, 1.2, dt); }
    const talk = this.talking = !!line || !!a.chatter;

    let open = 0; const tr = line?.track;
    if (tr && tr.length) {
      const x = (at + T.lipLeadS) * LIPS.meta.hz, i0 = Math.floor(x), g = (LOUD[line.mood] || 1) * (line.gesture === 'shout' ? 1.15 : 1) * T.lipGain; let sum = 0;
      for (let j = -1; j <= 2; j++) { // neighbouring shapes overlap
        const b = tr[i0 + j], k = Math.max(0, 1.6 - Math.abs(i0 + j + 0.5 - x)); sum += k;
        if (!b) continue; const vi = b >> 4, v = VIS[vi], o = (b & 15) / 15; if (!v) continue;
        const shut = vi === 5 || vi === 6, s = (shut ? 1 : (0.4 + 0.75 * o) * g) * k;
        for (const n in v) t[n] += v[n] * s; if (!shut) open += o * k;
      }
      for (const n of MOUTH) t[n] /= sum || 1; open /= sum || 1;
      if (t.mm > 0.3) for (const n of ['aa', 'ee', 'oh']) t[n] *= 0.3;
    } else if (talk) {
      const c = a.t, o = sat(0.45 + 0.5 * Math.sin(c * 13) * Math.sin(c * 5.3 + 1) + 0.2 * Math.sin(c * 21)) * (Math.sin(c * 1.7) > -0.6 ? 1 : 0.1), wd = 0.3 + 0.25 * Math.sin(c * 3.7);
      const round = sat(1 - wd * 3), wide = sat((wd - 0.3) * 3);
      t.aa = o * (1 - round * 0.6 - wide * 0.5) * 0.9; t.oh = o * round * 0.8; t.ee = o * wide; t.ss = wide * (1 - o) * 0.6; open = o;
    }
    this.open = open; this.energy = damp(this.energy, open, 3, dt);
    this.accent = damp(this.accent, sat((open - this.energy) * 2.5), 7, dt);
    this.nod = Math.max(0, this.nod - dt * 1.1);

    let mood = this.mood, k = this.k * T.exprGain; const st = a.state, dead = st === 'down';
    if (dead) { mood = 'dead'; k = 1; }
    else if (st === 'hurt' || a.flinch > 0.3) { mood = 'pain'; k = 1; }
    else if (!line && (a.armed || st === 'strike' || st === 'shoot' || st === 'use')) { mood = 'focus'; k = 0.9; if (st === 'strike') t.ss = 0.9; }
    if (this.rest && !dead) for (const n in this.rest) t[n] += this.rest[n] * 0.4;
    const M = MOODS[mood]; for (const n in M) t[n] += M[n] * k * (n === 'wide' ? 0.7 : 1);
    if (!M.wide || k < 0.3) t.blink += 0.1; // lids rest a little over the iris
    if (line?.gesture === 'laugh') t.smile += 0.5;
    // speech carries into the brows and cheeks
    if (talk) { const hot = mood === 'angry' || mood === 'shout'; t[hot ? 'browDown' : 'browUp'] += this.accent * 0.45; t.press *= 0.2; t.frown *= 0.6; t.smile *= 0.8; t.smirk *= 0.8; }

    this.nextBlink -= dt;
    if (this.nextBlink < 0 && this.blink <= 0) { this.blink = 0.001; this.nextBlink = r() < 0.12 ? 0.3 : T.blinkGapS * (1 + r() * 2); }
    let b = 0;
    if (this.blink > 0) { this.blink += dt / T.blinkS; b = this.blink < 0.4 ? this.blink / 0.4 : Math.max(0, 1 - (this.blink - 0.4) / 0.6); if (this.blink >= 1) this.blink = 0; }

    this.nextSac -= dt; this.away -= dt;
    if (this.nextSac < 0) {
      this.nextSac = 0.4 + r() * 1.8; const s = talk || heard ? 0.05 : 0.16;
      this.sx = (r() - 0.5) * 2 * s; this.sy = (r() - 0.5) * s;
      if (talk && r() < (mood === 'nervous' || mood === 'think' ? 0.3 : 0.12)) this.away = 0.4 + r() * 0.8;
      if (r() < 0.15) this.nextBlink = Math.min(this.nextBlink, 0.05);
    }
    let tx = yaw + this.sx, ty = pitch + this.sy;
    if (this.away > 0 && talk) { tx += this.sx > 0 ? 0.3 : -0.3; ty += mood === 'sad' || mood === 'weary' || mood === 'grief' ? 0.2 : -0.1; }
    if (mood === 'sad' || mood === 'grief') ty += 0.08 * k;
    this.gx = damp(this.gx, clamp(tx, -0.45, 0.45), 30, dt); this.gy = damp(this.gy, clamp(ty, -0.25, 0.25), 30, dt);
    if (this.gy > 0) t.blink += this.gy * 0.8;

    for (const n of MOUTH) w[n] = damp(w[n], t[n], t[n] > w[n] ? 28 : 20, dt);
    for (const n of EXPR) w[n] = damp(w[n], t[n], dead || mood === 'pain' ? 12 : 5, dt);
    this.apply(b);
  }
  apply(b = 0) {
    this.shut = b;
    const u = this.u, L = this.list; L.length = 0;
    const val = n => (n === 'blink' ? Math.min(1.05, Math.max(this.w[n], b) * 1.05) : this.w[n]);
    for (const n of ALL) if (val(n) > 0.02 && this.idx[n] !== undefined) L.push(n);
    if (L.length > this.max) L.sort((p, q) => val(q) - val(p));
    const c = Math.min(this.max, L.length);
    for (let i = 0; i < c; i++) u.uMorph.value[i].set(this.idx[L[i]], Math.min(1.5, val(L[i])));
    u.uNM.value = c;
  }
  // a fixed expression, for inspection
  pose(o) { for (const n of ALL) this.w[n] = o[n] || 0; this.apply(); }
}
