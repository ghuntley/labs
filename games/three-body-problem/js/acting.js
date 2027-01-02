// What a face does: the feeling of each line, the shapes of speech, blinks and glances. Pure logic;
// gfx/actors.js applies the weights to the shapes baked by tests/three-body-problem/art/express.py.
import { T } from './tuning.js';
import { clamp, damp, rng } from './util.js';

export const LIPS = ['aa', 'ee', 'oo', 'ff', 'mm'];
export const FEELS = ['smile', 'smirk', 'frown', 'sad', 'wide', 'sneer'];

// emotion: [shapes, how wide the mouth opens, how much the head moves]
const F = (face, open = 1, move = 1) => ({ face, open, move });
export const FEELINGS = {
  neutral: F({}), calm: F({}, 0.9, 0.7),
  cold: F({ frown: 0.3, blink: 0.12 }, 0.85, 0.5), grave: F({ frown: 0.3, sad: 0.3 }, 0.9, 0.7), hollow: F({ sad: 0.35, blink: 0.2 }, 0.75, 0.4),
  curious: F({ wide: 0.4, smirk: 0.2 }), warm: F({ smile: 0.55 }), awed: F({ wide: 0.8, smile: 0.15 }), dread: F({ wide: 0.5, sad: 0.5 }, 0.9),
  sad: F({ sad: 0.75 }, 0.85, 0.6), determined: F({ frown: 0.5 }, 1.05), anxious: F({ sad: 0.5, wide: 0.35 }, 1, 1.3), wry: F({ smirk: 0.7 }),
  tender: F({ smile: 0.35, sad: 0.3 }, 0.85, 0.7), reverent: F({ wide: 0.45, sad: 0.2 }, 0.9, 0.6), urgent: F({ wide: 0.5, frown: 0.5 }, 1.15, 1.4),
  angry: F({ frown: 1, sneer: 0.35 }, 1.2, 1.4), confused: F({ frown: 0.35, sad: 0.35, smirk: 0.2 }), amused: F({ smile: 0.85 }),
  whisper: F({ wide: 0.2 }, 0.6, 0.5), weary: F({ sad: 0.45, blink: 0.28 }, 0.8, 0.6), smug: F({ smirk: 1, smile: 0.2 }),
  commanding: F({ frown: 0.6 }, 1.1), desperate: F({ sad: 0.9, wide: 0.35, frown: 0.35 }, 1.1, 1.4), excited: F({ smile: 0.7, wide: 0.5 }, 1.15, 1.4),
  surprised: F({ wide: 1 }, 1.1), afraid: F({ wide: 0.75, sad: 0.7 }, 1, 1.2), impatient: F({ frown: 0.65, sneer: 0.2 }, 1.05, 1.3),
  triumphant: F({ smile: 0.75, frown: 0.2 }, 1.2, 1.3), shouting: F({ frown: 0.8, wide: 0.3 }, 1.4, 1.5), sarcastic: F({ smirk: 0.8, sneer: 0.3 }),
  disgusted: F({ sneer: 1 }), pleading: F({ sad: 0.9, wide: 0.3 }), panicked: F({ wide: 1, sad: 0.7 }, 1.25, 1.6),
  grieving: F({ sad: 1, frown: 0.35, blink: 0.25 }, 0.85, 0.7), joking: F({ smile: 0.8, smirk: 0.3 }), furious: F({ frown: 1, sneer: 0.6 }, 1.35, 1.6),
  relieved: F({ smile: 0.45, sad: 0.2, blink: 0.2 }), menacing: F({ frown: 0.8, smirk: 0.4 }, 0.9, 0.6), pained: F({ frown: 0.7, sad: 0.7, sneer: 0.4, blink: 0.4 }),
};
export const feelingOf = e => FEELINGS[e] || FEELINGS.neutral;

// How a listener takes what is said.
const SHARED = new Set(['warm', 'amused', 'joking', 'tender', 'awed', 'sad', 'grieving', 'dread', 'afraid', 'panicked', 'relieved', 'reverent', 'excited']);
const STUNG = new Set(['angry', 'furious', 'shouting', 'menacing', 'disgusted', 'sarcastic', 'smug', 'commanding']);
const UNEASY = F({ sad: 0.5, frown: 0.4 }), WARY = F({ frown: 0.5, wide: 0.2 });
export function reactionTo(e) {
  if (SHARED.has(e)) return feelingOf(e);
  if (STUNG.has(e)) return WARY;
  if (e === 'desperate' || e === 'pleading' || e === 'anxious' || e === 'urgent' || e === 'surprised') return UNEASY;
  return null;
}

// Baked shapes: rest, aa, ee, oo, uu, ff, mm, ss -> weights of [aa, ee, oo, ff, mm].
const MIX = [[0, 0, 0, 0, 0], [1, 0, 0, 0, 0], [0.45, 0.9, 0, 0, 0], [0.3, 0, 1, 0, 0], [0.15, 0, 1.05, 0, 0], [0.1, 0.2, 0, 1.1, 0], [0, 0, 0, 0, 1], [0.15, 0.8, 0, 0.2, 0]];
const REST = 0, AA = 1, EE = 2, OO = 3, UU = 4, FF = 5, MM = 6, SS = 7;

// The same shapes guessed from spelling alone, for lines heard without a recording.
const SPELL = [[/oo|ew|ue|ui|w|qu/y, UU], [/ou|oa|aw|au|o/y, OO], [/ee|ea|ie|ey|ai|ay|i|e|y/y, EE], [/a|u/y, AA], [/ph|[fv]/y, FF], [/[mbp]/y, MM], [/sh|ch|[szjc]/y, SS], [/[a-z]/y, -1], [/[^a-z]+/y, REST]];
export function spellTrack(text, seconds) {
  const seq = [], w = text.toLowerCase();
  for (let i = 0; i < w.length;) {
    let hit = false;
    for (const [re, s] of SPELL) { re.lastIndex = i; const m = re.exec(w); if (m) { i += m[0].length; hit = true; if (s === REST) { if (/[.,;:!?—]/.test(m[0])) seq.push(REST, REST, REST, REST); } else if (s >= 0 && seq[seq.length - 1] !== s) { seq.push(s); if (s <= UU) seq.push(s); } break; } }
    if (!hit) i++;
  }
  const hz = T.lipsHz, n = Math.max(1, Math.round(seconds * hz)), out = new Uint8Array(n);
  for (let i = 0; i < n && seq.length; i++) {
    const u = i / n * seq.length, s = seq[Math.floor(u)]; if (s === REST) continue;
    const k = s === MM ? 0.1 : s >= FF ? 0.4 : 0.45 + 0.4 * Math.abs(Math.sin(u * 1.3));
    out[i] = (s << 5) | Math.round(k * 31);
  }
  return { hz, data: out };
}

// Weights of the lip shapes `t` seconds into a track. Neighbouring frames blend, so one sound leans into the next.
export function lipsAt(track, t, out = [0, 0, 0, 0, 0]) {
  out.fill(0); if (!track) return 0;
  const { hz, data } = track, x = (t + T.lipsLeadS) * hz, i0 = Math.floor(x); let sum = 0, open = 0;
  for (let i = i0 - 1; i <= i0 + 2; i++) {
    const w = Math.max(0, 1 - Math.abs(i - x) / 1.6); if (!w) continue;
    sum += w; const b = i >= 0 && i < data.length ? data[i] : 0, s = b >> 5, o = (b & 31) / 31, m = MIX[s];
    open += o * w;
    for (let k = 0; k < 5; k++) out[k] += m[k] * (s === MM ? 1 : s >= FF ? Math.max(o, 0.5) : o) * w;
  }
  for (let k = 0; k < 5; k++) out[k] /= sum || 1;
  return open / (sum || 1);
}

// One face over time.
export class Face {
  constructor(seed = 1) {
    this.R = rng(Math.floor(seed * 7919) + 13);
    this.w = { aa: 0, ee: 0, oo: 0, ff: 0, mm: 0, blink: 0, gaze: 0, gazeup: 0, smile: 0, smirk: 0, frown: 0, sad: 0, wide: 0, sneer: 0, brow: 0, cheek: 0 };
    this.feel = {}; for (const n of [...FEELS, 'blink']) this.feel[n] = 0;
    this.lips = [0, 0, 0, 0, 0]; this.open = 0; this.slow = 0; this.nod = 0;
    this.blinkT = this.R.range(0.5, T.blinkEveryS); this.gazeT = this.R.range(0, 1.5); this.gx = 0; this.gy = 0; this.gxT = 0; this.gyT = 0;
    this.mood = null; this.k = 0; this.track = null; this.t = 0; this.level = -1; this.talking = false; this.shut = false; this.lead = 0; this.clock = 0;
  }
  // s: { mood, k, talking, track, t, level, shut, lead }
  update(dt) {
    const W = this.w, mood = this.shut ? null : this.mood, k = (mood ? this.k : 0) * T.feelK, R = this.R;
    this.clock += dt;
    // speech
    let open = 0; const L = this.lips;
    if (this.talking && !this.shut) {
      if (this.track) open = lipsAt(this.track, this.t, L);
      else {
        const c = this.clock; open = this.level >= 0 ? this.level : Math.max(0, Math.sin(c * 13) * 0.5 + Math.sin(c * 7.3) * 0.4) * (Math.sin(c * 1.7) > -0.5 ? 0.8 : 0);
        const r = Math.max(0, Math.sin(c * 5.1)), e = Math.max(0, Math.sin(c * 3.7 + 2));
        L[0] = open * (1 - r * 0.5 - e * 0.4); L[1] = open * e * 0.8; L[2] = open * r * 0.8; L[3] = L[4] = 0;
      }
    } else L.fill(0);
    const gain = T.lipsK * (mood ? mood.open : 1);
    for (let i = 0; i < 5; i++) { const v = Math.min(1.3, L[i] * (i === 4 ? 1 : gain)); W[LIPS[i]] = damp(W[LIPS[i]], v, v > W[LIPS[i]] ? 40 : 28, dt); }
    this.open = damp(this.open, open, 30, dt); this.slow = damp(this.slow, open, 4, dt);
    const stress = Math.max(0, this.open - this.slow);
    this.nod = damp(this.nod, stress * (mood ? mood.move : 1), 10, dt);
    // feeling
    for (const n in this.feel) this.feel[n] = damp(this.feel[n], Math.min(1.1, (mood?.face[n] || 0) * k), T.feelPerS, dt);
    for (const n of FEELS) W[n] = this.feel[n];
    // a stressed syllable lifts the brows; a broad smile eases while the lips round
    const mv = mood ? mood.move : 1;
    this.lift = damp(this.lift || 0, Math.min(1, stress * 2.2) * mv, 8, dt);
    W.brow = this.lift * 0.45 * (1 - this.feel.frown * 0.8) * (1 - this.feel.wide * 0.6);
    W.cheek = Math.min(0.6, this.open * 0.25 + W.ee * 0.3 + this.lift * 0.15) * (1 - this.feel.smile * 0.7);
    W.frown = Math.min(1.2, W.frown + this.lift * 0.2 * this.feel.frown);
    W.smile *= 1 - Math.min(0.6, W.oo * 0.8); W.smirk *= 1 - Math.min(0.6, W.oo * 0.8 + W.aa * 0.3);
    // blinks, sometimes twice
    this.blinkT -= dt;
    if (this.blinkT < -T.blinkS) this.blinkT = R() < 0.15 ? 0.12 : T.blinkEveryS * R.range(0.5, 1.5);
    const b = this.blinkT < 0 ? -this.blinkT / T.blinkS : 0, shut = this.shut ? 1 : b ? (b < 0.35 ? b / 0.35 : 1 - (b - 0.35) / 0.65) : 0;
    W.blink = clamp(Math.max(shut, this.feel.blink), 0, 1);
    // glances: small darts between the listener's eyes, now and then away while speaking
    this.gazeT -= dt;
    if (this.gazeT < 0) {
      const away = this.talking && R() < 0.22;
      this.gazeT = away ? R.range(0.4, 0.9) : R.range(0.5, 2.4);
      this.gxT = away ? (R() < 0.5 ? -1 : 1) * R.range(0.4, 0.8) : R.range(-0.15, 0.15);
      this.gyT = away ? R.range(-0.5, 0.5) : R.range(-0.15, 0.15);
      if (away && this.blinkT > 0.5 && R() < 0.5) this.blinkT = 0;
    }
    this.gx = damp(this.gx, this.shut ? 0 : clamp(this.gxT + this.lead, -1, 1), 22, dt); this.gy = damp(this.gy, this.shut ? 0 : this.gyT, 22, dt);
    W.gaze = this.gx; W.gazeup = this.gy;
    return W;
  }
}
