// Recipes mixing the standard shape keys into every FACES expression and VISEMES mouth shape.
// A name without L/R applies to both sides. Extra channels: ears (+perk, -droop), blush, tears, pupil, gazeX, gazeY.

const P = s => { const o = {}; for (const kv of s.trim().split(/\s+/)) { if (!kv) continue; const [k, v] = kv.split('='); o[k] = +v; } return o; };

export const EXPRESSIONS = {
  neutral: P(''),
  smile: P('smile=0.75 cheek=0.45 squint=0.15 browUp=0.12 ears=0.3'),
  grin: P('smile=1 cheek=0.8 squint=0.35 jawOpen=0.22 upperUp=0.55 lowerDown=0.45 stretch=0.25 browUp=0.3 ears=0.7'),
  laugh: P('smile=1 cheek=1 squint=0.8 blink=0.35 jawOpen=0.6 upperUp=0.6 lowerDown=0.4 browUp=0.35 browIn=0.2 ears=0.6'),
  smirk: P('smileL=0.95 smileR=0.1 cheekL=0.6 squintL=0.3 browUpL=0.55 browDownR=0.3 mouthL=0.3 press=0.25 ears=0.2'),
  smug: P('smileL=0.7 smileR=0.45 blink=0.38 cheek=0.3 browUpL=0.6 browDownR=0.35 chinUp=0.2 press=0.2 ears=0.4'),
  brow: P('browUpL=1 browDownR=0.7 wideL=0.3 squintR=0.35 frownR=0.3 mouthR=0.25 press=0.3'),
  angry: P('browDown=1 browKnit=0.8 sneer=0.6 squint=0.4 frown=0.6 upperUp=0.35 lowerDown=0.25 stretch=0.2 ears=-0.6 pupil=-0.3'),
  shout: P('browDown=1 browKnit=0.6 sneer=0.8 jawOpen=0.85 upperUp=0.8 lowerDown=0.7 stretch=0.45 wide=0.3 ears=-0.8 pupil=-0.4'),
  fear: P('browIn=1 browUp=0.6 wide=1 jawOpen=0.35 stretch=0.8 lowerDown=0.5 frown=0.4 ears=-1 pupil=-0.6'),
  shock: P('browUp=1 browIn=0.3 wide=1 jawOpen=0.8 funnel=0.35 lowerDown=0.3 ears=1 pupil=-0.7'),
  surprise: P('browUp=0.95 wide=0.75 jawOpen=0.4 funnel=0.45 ears=0.9 pupil=0.2'),
  sad: P('browIn=1 frown=0.75 chinUp=0.5 blink=0.25 squint=0.15 ears=-1 gazeY=-0.4'),
  cry: P('browIn=1 browKnit=0.5 frown=1 stretch=0.55 squint=0.9 blink=0.4 cheek=0.3 chinUp=0.6 jawOpen=0.25 lowerDown=0.5 sneer=0.3 tears=1 blush=0.5 ears=-1'),
  disgust: P('sneerL=1 sneerR=0.7 upperUpL=0.8 upperUpR=0.4 browDown=0.6 squint=0.6 frown=0.6 chinUp=0.5 mouthR=0.3 ears=-0.6'),
  annoyed: P('browDown=0.65 browKnit=0.5 blink=0.35 frown=0.4 press=0.4 mouthR=0.3 chinUp=0.2 ears=-0.4'),
  bored: P('blink=0.5 frown=0.25 browDownL=0.15 mouthL=0.25 press=0.15 ears=-0.5 gazeX=0.3'),
  confused: P('browUpL=0.8 browDownR=0.7 browInL=0.4 squintR=0.5 mouthR=0.5 frownR=0.4 smileL=0.15 jawOpen=0.08 ears=0.2 earSplit=1 gazeY=0.3'),
  sheepish: P('smile=0.6 stretch=0.45 upperUp=0.4 lowerDown=0.4 browIn=0.8 cheek=0.3 squint=0.2 blush=0.6 ears=-0.6 gazeX=-0.3'),
  love: P('smile=0.7 cheek=0.6 browIn=0.55 browUp=0.2 blink=0.25 blush=0.8 pupil=1 ears=0.3'),
  dreamy: P('smile=0.5 browIn=0.4 browUp=0.3 blink=0.45 jawOpen=0.08 pupil=0.7 blush=0.3 gazeY=0.5 gazeX=0.3 ears=-0.2'),
  determined: P('browDown=0.7 browKnit=0.5 squint=0.35 press=0.5 chinUp=0.3 frown=0.15 ears=0.5'),
  pain: P('browIn=0.7 browDown=0.6 browKnit=0.8 squint=1 blink=0.55 sneer=0.7 stretch=0.8 upperUp=0.7 lowerDown=0.7 jawOpen=0.12 cheek=0.3 frown=0.5 ears=-1'),
  effort: P('browDown=0.9 browKnit=0.8 squint=0.8 blink=0.25 sneer=0.5 stretch=0.7 upperUp=0.6 lowerDown=0.6 press=0.2 blush=0.4 ears=-0.6'),
  sleep: P('blink=1 jawOpen=0.12 browIn=0.1 ears=-0.5'),
  wink: P('blinkL=1 cheekL=0.8 squintL=0.6 browDownL=0.5 browUpR=0.5 smileL=0.9 smileR=0.5 upperUpL=0.3 ears=0.6'),
  roar: P('jawOpen=1.15 upperUp=1 lowerDown=0.9 stretch=0.6 sneer=1 browDown=1 browKnit=1 wide=0.5 squint=0.3 ears=-1 pupil=-0.5'),
  pucker: P('pucker=1 blink=0.7 browUp=0.3 browIn=0.3 cheek=0.2 blush=0.4 ears=0.2'),
  sly: P('smileL=0.8 smileR=0.55 blink=0.35 squint=0.5 browDown=0.55 browUpL=0.5 cheek=0.4 gazeX=0.5 ears=0.3 pupil=-0.2'),
  worried: P('browIn=0.95 browKnit=0.4 wide=0.3 frown=0.45 stretch=0.35 press=0.2 chinUp=0.3 ears=-0.7'),
};

export const VISEME_SHAPES = {
  rest: P(''),
  A: P('jawOpen=0.62 upperUp=0.2 lowerDown=0.25'),
  E: P('jawOpen=0.32 stretch=0.55 smile=0.25 upperUp=0.3 lowerDown=0.3'),
  I: P('jawOpen=0.2 stretch=0.6 smile=0.35 upperUp=0.35 lowerDown=0.3'),
  O: P('jawOpen=0.5 funnel=0.85 pucker=0.2'),
  U: P('jawOpen=0.16 pucker=0.9 funnel=0.4'),
  M: P('press=1 chinUp=0.15'),
  F: P('roll=1 jawOpen=0.08 upperUp=0.25'),
  L: P('jawOpen=0.36 tongueUp=1 upperUp=0.15 stretch=0.15'),
};

// One recipe per coarticulated lip shape of engine/speech.js. The second column names the older viseme whose
// per-character overrides carry over.
export const LIP_RECIPES = {
  aa: ['A', P('jawOpen=0.78 upperUp=0.3 lowerDown=0.35 stretch=0.08')],
  E: ['E', P('jawOpen=0.46 stretch=0.45 smile=0.18 upperUp=0.4 lowerDown=0.38')],
  I: ['I', P('jawOpen=0.24 stretch=0.6 smile=0.3 upperUp=0.45 lowerDown=0.35')],
  O: ['O', P('jawOpen=0.55 funnel=0.95 pucker=0.3')],
  U: ['U', P('jawOpen=0.16 pucker=0.85 funnel=0.45')],
  PP: ['M', P('press=1 chinUp=0.2')],
  FF: ['F', P('roll=1 jawOpen=0.06 upperUp=0.35')],
  TH: ['L', P('jawOpen=0.24 tongueUp=0.7 tongueOut=0.3 upperUp=0.25 stretch=0.12')],
  DD: ['E', P('jawOpen=0.2 tongueUp=0.9 upperUp=0.12 lowerDown=0.08 stretch=0.12')],
  kk: ['E', P('jawOpen=0.3 upperUp=0.12 lowerDown=0.08 stretch=0.12')],
  CH: ['U', P('jawOpen=0.14 funnel=0.85 pucker=0.3 upperUp=0.4 lowerDown=0.35')],
  SS: ['E', P('jawOpen=0.08 stretch=0.4 upperUp=0.3 lowerDown=0.25 smile=0.1')],
  nn: ['L', P('jawOpen=0.28 tongueUp=1 upperUp=0.12 lowerDown=0.06 stretch=0.1')],
  RR: ['O', P('jawOpen=0.2 funnel=0.6 pucker=0.3')],
};

export const PAIRED = new Set(['blink', 'wide', 'squint', 'browUp', 'browDown', 'browIn', 'cheek', 'sneer', 'smile', 'frown', 'upperUp']);
export const MOUTH = /^(jaw|gape|smile|frown|stretch|pucker|funnel|press|upperUp|lowerDown|roll|mouth|chinUp|tongue)/;
export const CHANNELS = new Set(['ears', 'earSplit', 'blush', 'tears', 'pupil', 'gazeX', 'gazeY']);

// Where a missing shape's weight goes on lighter faces.
export const FALLBACK = {
  squintL: ['blinkL', 0.35], squintR: ['blinkR', 0.35], cheekL: ['smileL', 0.2], cheekR: ['smileR', 0.2],
  sneerL: ['browDownL', 0.4], sneerR: ['browDownR', 0.4], browKnit: ['browDownL', 0.3],
  upperUpL: ['jawOpen', 0.08], upperUpR: ['jawOpen', 0.08], lowerDown: ['jawOpen', 0.15],
  gape: ['jawOpen', 0.3], roll: ['press', 0.5], chinUp: ['frownL', 0.2], funnel: ['pucker', 0.8], mouthL: ['smileL', 0.3], mouthR: ['smileR', 0.3],
};

// Expand a recipe to concrete shape names.
export function expand(rec, k = 1, out = {}) {
  for (const n in rec) {
    const v = rec[n] * k;
    if (PAIRED.has(n)) { out[n + 'L'] = (out[n + 'L'] || 0) + v; out[n + 'R'] = (out[n + 'R'] || 0) + v; } else out[n] = (out[n] || 0) + v;
  }
  return out;
}
