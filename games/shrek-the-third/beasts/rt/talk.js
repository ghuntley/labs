// Automatic conversational acting driven by the emotion and intensity of the line being spoken.
import { C, SIDE, ARM, UPPER, newPose, blendMask, arm, pole, wrist, grip } from './pose.js';
import { clamp, lerp, sm, sin, cos, wob, reach, PI } from './clipkit.js';

// family per emotion
const FAM = {};
const fam = (f, list) => list.split(' ').forEach(e => (FAM[e] = f));
fam('calm', 'neutral calm weary'); fam('warm', 'warm tender dreamy pleading'); fam('open', 'happy amused joking excited silly triumphant');
fam('grand', 'theatrical proud awed singing'); fam('sly', 'smug sly sarcastic menacing'); fam('angry', 'angry furious shouting commanding urgent disgusted');
fam('annoyed', 'annoyed bored determined'); fam('fear', 'afraid panicked nervous desperate'); fam('meek', 'awkward embarrassed'); fam('sad', 'sad heartbroken crying pained');
fam('wonder', 'surprised confused'); fam('hush', 'whisper');

const OK = /^(idle|idle_\w+|talk\w*|listen|sit|sit_talk|walk|kneel|sit_floor|lean)$/;
export const GESTURE_OK = b => OK.test(b);

const T = newPose();
const hashS = s => { let h = 7; s = String(s || ''); for (let i = 0; i < s.length; i += 3) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0) / 4294967296; };

// One beat gesture: raises on stressed syllables.
export function talkGesture(P, line, w, c, fig, moving) {
  const R = c.R, f = FAM[line.emo] || 'calm', I = clamp(line.int ?? 0.6), t = line.t || 0, dur = line.dur || 2;
  const h = hashS(line.id || line.text), style = R.style || {};
  const amp = (0.45 + 0.75 * I) * (style.gesture ?? 1);
  const env = Math.min(sm(0, 0.25, t + 0.05), 1 - sm(dur - 0.1, dur + 0.3, t) * 0.6);
  const rate = { calm: 1.1, warm: 0.9, open: 1.9, grand: 1.0, sly: 0.8, angry: 2.4, annoyed: 1.4, fear: 2.8, meek: 1.5, sad: 0.7, wonder: 1.2, hush: 1.2 }[f];
  const beatN = t * rate * (0.8 + I * 0.5) + h * 10, bi = Math.floor(beatN), bu = beatN - bi;
  const beat = Math.exp(-bu * 5) * sm(0, 0.12, bu); // sharp accent decaying
  const pick = n => { const x = sin((bi + n * 17.3) * 12.9898 + h * 78.233) * 43758.5453; return x - Math.floor(x); };
  const prevPick = n => { const x = sin((bi - 1 + n * 17.3) * 12.9898 + h * 78.233) * 43758.5453; return x - Math.floor(x); };
  const glide = n => lerp(prevPick(n), pick(n), sm(0, 0.45, bu));
  const talk = c.a?.talk || 0;

  // head and torso accents ride on top of anything
  const k = w * env * amp;
  P[C.nx] += (beat * 0.07 + sin(t * 3.1 + h * 9) * 0.025) * k - (f === 'grand' ? 0.1 * k : 0) + (f === 'sad' ? 0.15 * k : 0) + (f === 'angry' ? 0.06 * k : 0);
  P[C.ny] += (glide(1) - 0.5) * 0.22 * k * (f === 'fear' ? 1.8 : 1);
  P[C.nz] += ((glide(2) - 0.5) * 0.16 + (f === 'warm' || f === 'wonder' || f === 'sly' ? 0.1 : 0)) * k;
  P[C.sx] += ({ angry: 0.1, fear: -0.06, grand: -0.08, sad: 0.1, hush: 0.14, warm: 0.05, sly: 0.06, meek: 0.05 }[f] || 0.02) * k + beat * 0.02 * k;
  P[C.sy] += (glide(3) - 0.5) * 0.14 * k;
  if (f === 'fear' || f === 'meek') { P[C.shrugL] += 0.12 * k; P[C.shrugR] += 0.12 * k; }
  if (f === 'open' && I > 0.6) P[C.hy] += beat * 0.02 * k * (moving ? 0 : 1);
  if (f === 'sad' && line.emo === 'crying') { P[C.shrugL] += sin(t * 14) * 0.04 * k; P[C.shrugR] += sin(t * 14) * 0.04 * k; }
  P[C.ear] += ({ open: 0.5, angry: -0.7, fear: -0.8, sad: -0.8, grand: 0.5 }[f] || 0) * k; P[C.wag] += (f === 'open' || f === 'warm' ? 0.8 : 0.1) * k;
  if (R.kind !== 'biped' || R.noHands) { if (R.talk) R.talk(P, f, k, beat, t, glide); return; }

  T.set(P);
  const lead = h < 0.7 ? 'R' : 'L', off = lead === 'R' ? 'L' : 'R', both = I > 0.55 || f === 'grand' || f === 'open' || f === 'wonder';
  const g1 = glide(4), g2 = glide(5), g3 = glide(6);
  const A = (s, x, y, z, o = {}) => { arm(T, s, x, y, z); pole(T, s, o.px ?? 0.5, o.py ?? -1, o.pz ?? -0.5); wrist(T, s, o.b ?? 0, o.tw ?? -1.1, o.d ?? 0); grip(T, s, o.cu ?? 0.25, o.pt ?? 0, o.th ?? 0.2); T[SIDE[s].aw] = 0; };
  const each = fn => { fn(lead, 1); if (both) fn(off, 0.8); };
  let use = 1;
  switch (f) {
    case 'calm': each((s, m) => A(s, 0.15 + g1 * 0.25, -0.62 + g2 * 0.15 * m + beat * 0.06, 0.45 + g3 * 0.15, { tw: -1.2 + g1 })); use = 0.55 + I * 0.4; break;
    case 'warm': if (h < 0.4) { reach(T, R, lead, 'chest', 0.08, -0.02, 0.02); pole(T, lead, 0.8, -1, 0); wrist(T, lead, 0.2, 0.3); grip(T, lead, 0.15); } else each(s => A(s, 0.1 + g1 * 0.2, -0.55 + beat * 0.04, 0.55 + g2 * 0.1, { tw: -1.5, cu: 0.2 })); break;
    case 'open': each((s, m) => { const up = line.emo === 'triumphant' || line.emo === 'excited' ? 0.35 * I : 0; A(s, 0.3 + g1 * 0.4 * m, -0.5 + g2 * 0.4 * m + up + beat * 0.1, 0.5 - up * 0.4 + g3 * 0.15, { tw: -1.3 + g3, cu: line.emo === 'triumphant' ? 0.9 : 0.1, b: -0.2 }); }); break;
    case 'grand': if (line.emo === 'proud' && h < 0.5) { for (const s of 'LR') { reach(T, R, s, 'hip', 0.02, 0, 0); pole(T, s, 1, 0, -0.4); grip(T, s, 0.6); wrist(T, s, 0.3, 0); } }
      else each((s, m) => A(s, 0.55 + g1 * 0.35, -0.15 + g2 * 0.6 * m * (0.5 + I * 0.6) + (s === off ? -0.25 : 0), 0.45 + g3 * 0.2, { tw: -1.4, cu: 0.1, b: -0.3, py: -0.8 })); break;
    case 'sly': A(lead, 0.05 + g1 * 0.2, -0.4 + g2 * 0.15, 0.55, { tw: -0.6 + sin(t * 2) * 0.6, cu: 0.45, pt: g3 > 0.5 ? 1 : 0 }); if (line.emo === 'menacing') A(off, -0.1, -0.5, 0.5, { cu: 0.6 + 0.3 * sin(t * 3), tw: 0 }); break;
    case 'angry': each((s, m) => { const chop = g3 > 0.5 || line.emo === 'commanding'; if (s === lead && (line.emo === 'commanding' || g1 > 0.6)) A(s, 0.1 + g2 * 0.3, -0.15 + beat * 0.1, 0.85, { cu: 1, pt: 1, tw: 0, th: 0.8 });
      else A(s, 0.2 + g1 * 0.3, -0.45 + g2 * 0.3 * m - beat * 0.15 + 0.08, 0.5 + g3 * 0.2, { cu: line.emo === 'disgusted' || line.emo === 'urgent' ? 0.15 : chop ? 0.2 : 1, tw: chop ? 0 : -0.4, th: 0.6 }); }); break;
    case 'annoyed': if (h < 0.45 && line.emo !== 'determined') { crossArms(T, R); } else { A(lead, 0.3 + g1 * 0.2, -0.5 + beat * 0.08, 0.5, { tw: -1.5, cu: line.emo === 'determined' ? 1 : 0.2 }); if (line.emo === 'determined') A(lead, 0.1, -0.4 + beat * 0.1, 0.5, { cu: 1, tw: 0, th: 0.9 }); } use = 0.85; break;
    case 'fear': for (const s of 'LR') { const j = sin(t * 23 + (s === 'L' ? 0 : 1)) * 0.015 * I; if (I > 0.7 && line.emo !== 'nervous') A(s, 0.35 + g1 * 0.2 + j, -0.05 + g2 * 0.3 + j, 0.55, { tw: 1.2, b: -0.9, cu: 0.05 }); else A(s, -0.12 + j, -0.5 + j, 0.42, { cu: 0.6, tw: -0.3 }); } break;
    case 'meek': if (h < 0.5) { reach(T, R, lead, 'ear', 0.1, 0.1 + sin(t * 9) * 0.08, -0.5); pole(T, lead, 1, 0.2, 0.3); grip(T, lead, 0.5); } else for (const s of 'LR') A(s, -0.2, -0.68 + sin(t * 5 + (s === 'L' ? 0 : 2)) * 0.02, 0.38, { cu: 0.55, tw: -0.5 }); break;
    case 'sad': if (line.emo === 'crying') { for (const s of 'LR') { reach(T, R, s, 'eye', 0.15, -0.35, 0.25); pole(T, s, 0.4, -1, 0); grip(T, s, 0.5); } } else if (line.emo === 'pained' || h < 0.4) { reach(T, R, lead, line.emo === 'pained' ? 'belly' : 'chest', 0.05, 0, 0.02); pole(T, lead, 0.8, -1, -0.2); grip(T, lead, 0.3); } else { use = 0.5; A(lead, 0.15, -0.7, 0.35 + beat * 0.05, { tw: -1.2 }); } break;
    case 'wonder': for (const s of 'LR') A(s, 0.5 + g1 * 0.1, -0.5 + beat * 0.05 + (line.emo === 'surprised' ? 0.3 : 0), 0.4, { tw: -1.6, cu: 0.1, px: 0.3 }); T[C.shrugL] = T[C.shrugR] = 0.15; break;
    case 'hush': reach(T, R, lead, 'mouth', 0.55, -0.1, 0.2); pole(T, lead, 0.6, -1, 0); grip(T, lead, 0.15); wrist(T, lead, 0.2, 0); break;
  }
  const seated = /^sit|kneel/.test(fig.st.baseName || '');
  const ww = w * env * use * (moving ? 0.6 : 1) * (seated ? 0.8 : 1);
  blendMask(P, T, ww * (0.96), MASK);
}
const MASK = new Float32Array(ARM.L.length); for (let i = 0; i < MASK.length; i++) MASK[i] = ARM.L[i] | ARM.R[i];

export function crossArms(P, R) {
  reach(P, R, 'L', 'mid', -0.22, -0.42, 0.2); reach(P, R, 'R', 'mid', -0.2, -0.36, 0.27);
  pole(P, 'L', 0.8, -0.6, 0.3); pole(P, 'R', 0.8, -0.6, 0.3); grip(P, 'L', 0.5); grip(P, 'R', 0.5); wrist(P, 'L', 0.2, 0); wrist(P, 'R', 0.2, 0);
}
