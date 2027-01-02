// How each mood shows on the face and in the seated body.
import { MOODS, FACES, faceOf } from '../../core/moods.js';

// Expressions (fig morphs) for each mood in core/moods.js.
export const EXPRESS = {
  calm: {},
  warm: { smile: 0.7, browUp: 0.1 },
  tender: { smile: 0.5, browSad: 0.25 },
  joy: { grin: 0.9, browUp: 0.3 },
  amused: { smile: 0.8, grin: 0.25, browUp: 0.15 },
  wry: { smirk: 0.9, skeptic: 0.2 },
  smug: { smirk: 1, squint: 0.2 },
  playful: { grin: 0.6, smirk: 0.4, browUp: 0.3 },
  hopeful: { smile: 0.55, browSad: 0.3, browUp: 0.15 },
  relieved: { smile: 0.55, browSad: 0.3, weary: 0.25 },
  awe: { awe: 1 },
  surprise: { surprise: 1 },
  curious: { browUp: 0.5, skeptic: 0.25 },
  earnest: { browSad: 0.45, wide: 0.2 },
  firm: { angry: 0.35, focus: 0.4 },
  stern: { angry: 0.6, frown: 0.3 },
  defiant: { angry: 0.6, browUp: 0.2, frown: 0.2 },
  proud: { smile: 0.4, smirk: 0.3, browUp: 0.2 },
  cold: { focus: 0.5, angry: 0.2, weary: 0.15 },
  menace: { angry: 0.55, sneer: 0.4 },
  contempt: { sneer: 0.8, disgust: 0.3 },
  bitter: { angry: 0.4, frown: 0.6, sad: 0.2 },
  irritated: { angry: 0.55, squint: 0.3, frown: 0.3 },
  angry: { angry: 0.95, rage: 0.15 },
  furious: { angry: 0.6, rage: 0.8 },
  urgent: { fear: 0.4, browSad: 0.4, wide: 0.3 },
  anxious: { fear: 0.35, browSad: 0.5, grimace: 0.15 },
  fear: { fear: 0.9, wide: 0.3 },
  panic: { fear: 1, gasp: 0.5 },
  pleading: { sad: 0.6, browSad: 0.5, pout: 0.3 },
  sad: { sad: 0.85 },
  grief: { grief: 1 },
  weary: { weary: 0.9, sad: 0.2 },
  wistful: { sad: 0.3, smile: 0.25 },
  guilty: { sad: 0.6, grimace: 0.2 },
  pain: { pain: 1 },
  solemn: { sad: 0.2, focus: 0.2 },
  tense: { fear: 0.3, focus: 0.4, grimace: 0.15 },
  whisper: { fear: 0.25, browUp: 0.2 },
  flat: { weary: 0.15 },
  smile: { smile: 0.8, grin: 0.4 },
  mellow: { smile: 0.35, weary: 0.45 },
  deadpan: { weary: 0.3, browUp: 0.1 },
  confused: { confused: 1 },
  exasperated: { angry: 0.35, browSad: 0.5, grimace: 0.35, frown: 0.3 },
  incredulous: { skeptic: 0.8, surprise: 0.4 },
  outraged: { rage: 0.6, surprise: 0.5, angry: 0.3 },
  excited: { grin: 0.8, surprise: 0.4 },
  scheming: { smirk: 0.7, squint: 0.5 },
  pompous: { smirk: 0.4, browUp: 0.4, weary: 0.3, frown: 0.2 },
  flustered: { grimace: 0.5, smile: 0.4, browUp: 0.5 },
  innocent: { browUp: 0.5, wide: 0.4, smile: 0.3 },
  bored: { weary: 0.8, frown: 0.2 },
  dazed: { weary: 0.6, awe: 0.5 },
  sly: { smirk: 0.9, squint: 0.35 },
  sarcastic: { skeptic: 0.6, smirk: 0.6 },
  folksy: { smile: 0.5, squint: 0.25, browUp: 0.1 },
  laugh: { laugh: 1 },
  shout: { shout: 0.9, angry: 0.3 },
  groan: { pain: 0.5, grief: 0.4, weary: 0.3 },
};

const PLAIN = { smile: 'smile', sad: 'sad', angry: 'angry', fear: 'fear', brow: 'browUp' };
const TABLE = Object.keys(MOODS).map(n => { const f = faceOf(n); return [n, FACES.map(k => f[k] || 0)]; });

/** The stage hands over only the weights faceOf() gives; find the mood they came from. */
export function moodOf(m, jaw) {
  if (!m) return null;
  if (typeof m === 'string') return { name: m, k: 1 };
  const v = FACES.map(k => m[k] || 0), tot = v.reduce((a, b) => a + b, 0);
  if (tot < 1e-4) return { name: jaw !== undefined && jaw < 0.9 ? 'flat' : 'calm', k: 1 };
  let best = null, bd = 1e-3;
  for (const [n, w] of TABLE) {
    const s = w.reduce((a, b) => a + b, 0); if (s < 1e-4) continue;
    const k = tot / s; if (k > 1.3) continue;
    let d = 0; for (let i = 0; i < 5; i++) d += Math.abs(w[i] * k - v[i]);
    d += Math.abs(k - 1) * 2e-4;   // among moods of one hue, prefer the one at full strength
    if (jaw !== undefined && Math.abs((MOODS[n][4] ?? 1) - jaw) > 0.01) d += 5e-4;
    if (d < bd) { bd = d; best = { name: n, k }; }
  }
  return best;
}

export function express(m, k = 1, jaw) {
  if (!m) return {};
  const r = moodOf(m, jaw), out = {};
  if (r && EXPRESS[r.name]) { const g = typeof m === 'string' ? k : r.k; for (const e in EXPRESS[r.name]) out[e] = EXPRESS[r.name][e] * g; return out; }
  for (const e in m) out[PLAIN[e] || e] = m[e];
  return out;
}

const SEATED = {};
for (const [clip, list] of Object.entries({
  sitAngry: 'angry furious outraged shout irritated exasperated contempt defiant',
  sitLaugh: 'laugh joy excited',
  sitForward: 'urgent earnest pleading anxious curious incredulous surprise',
  sitSlouch: 'weary bored sad grief mellow dazed groan',
})) for (const n of list.split(' ')) SEATED[n] = clip;
export const sitTalk = mood => SEATED[mood] || 'sitTalk';
