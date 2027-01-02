// What each mood of the script (tests/the-dark-forest/voice/moods.py) does to a face.
// Actions without a side act on both. lid closes the eyes; talk scales speech; look is [aside, up] in radians;
// blink scales how often; dart scales how restless the eyes are; tilt and nod move the head a little.
export const MOODS = {
  title: { browIn: 0.05, talk: 0.9 },
  tell: { browOut: 0.08, smile: 0.04 },
  calm: { smile: 0.1, lid: 0.08, browIn: 0.05, talk: 0.85, blink: 0.9, dart: 0.7 },
  firm: { browDown: 0.4, squint: 0.2, widen: 0.2, press: 0.25, chin: 0.1, talk: 1.05, blink: 0.7, dart: 0.5, nod: 0.03 },
  ask: { browOutL: 0.5, browOutR: 0.3, browIn: 0.25, widen: 0.15, tilt: 0.06, talk: 1 },
  no: { browDown: 0.3, browIn: 0.2, press: 0.2, frown: 0.15, mouthL: 0.1, tilt: -0.03 },
  curious: { browOutL: 0.55, browDownR: 0.2, browIn: 0.1, squint: 0.15, smileL: 0.12, tilt: 0.08, widen: 0.1 },
  wry: { smileL: 0.5, smileR: 0.08, browOutR: 0.45, browDownL: 0.2, squint: 0.2, mouthL: 0.12, lid: 0.08, tilt: -0.04 },
  joke: { smile: 0.55, smileL: 0.1, happy: 0.4, cheek: 0.3, browOut: 0.25, squint: 0.15, talk: 1.05, tilt: 0.04 },
  proud: { smile: 0.3, smileL: 0.12, cheek: 0.2, lid: 0.12, browOut: 0.2, chin: 0.15, nod: -0.07, talk: 1.05 },
  joy: { smile: 0.8, happy: 0.7, cheek: 0.5, browOut: 0.35, browIn: 0.2, squint: 0.2, jaw: 0.12, talk: 1.15, nod: -0.04 },
  eager: { smile: 0.45, happy: 0.25, browOut: 0.45, browIn: 0.2, widen: 0.35, talk: 1.15, blink: 1.2, nod: 0.03 },
  warm: { smile: 0.4, happy: 0.2, cheek: 0.3, browIn: 0.25, lid: 0.1, tilt: 0.05, talk: 0.9 },
  awe: { browIn: 0.6, browOut: 0.45, widen: 0.4, jaw: 0.25, smile: 0.1, look: [0, 0.1], talk: 0.85, blink: 0.5, nod: -0.06 },
  wonder: { browIn: 0.4, browOut: 0.35, widen: 0.25, jaw: 0.12, smile: 0.18, look: [0.05, 0.07], talk: 0.85, blink: 0.6, tilt: 0.04 },
  surprise: { browIn: 0.6, browOut: 0.85, widen: 0.7, jaw: 0.4, talk: 1.1, blink: 0.5, nod: -0.05 },
  tense: { browDown: 0.45, browIn: 0.25, squint: 0.25, widen: 0.25, stretch: 0.2, press: 0.25, blink: 1.3, dart: 1.5 },
  urgent: { browIn: 0.5, browDown: 0.35, browOut: 0.2, widen: 0.4, stretch: 0.25, talk: 1.25, blink: 1.2, dart: 1.3, nod: 0.04 },
  nervous: { browIn: 0.55, browDown: 0.15, stretch: 0.2, press: 0.2, smileL: 0.1, widen: 0.15, blink: 1.8, dart: 2.2, look: [0.08, -0.04], talk: 0.9 },
  alarm: { browIn: 0.8, browOut: 0.6, browDown: 0.3, widen: 0.85, stretch: 0.4, lipUp: 0.25, jaw: 0.35, talk: 1.4, blink: 0.6 },
  fear: { browIn: 0.9, browOut: 0.3, browDown: 0.3, widen: 0.6, stretch: 0.45, frown: 0.2, jaw: 0.15, lipDown: 0.15, blink: 1.5, dart: 2, talk: 1.05 },
  grave: { browIn: 0.3, browDown: 0.3, frown: 0.25, press: 0.2, lid: 0.1, talk: 0.9, blink: 0.7, dart: 0.5, nod: 0.03 },
  dread: { browIn: 0.6, browDown: 0.25, widen: 0.25, frown: 0.3, chin: 0.2, stretch: 0.12, talk: 0.8, blink: 0.5, dart: 0.6, look: [0, -0.03] },
  cold: { lid: 0.2, squint: 0.3, browDown: 0.25, press: 0.3, frown: 0.1, talk: 0.75, blink: 0.4, dart: 0.3, nod: -0.02 },
  sad: { browIn: 0.9, browDown: 0.2, frown: 0.55, chin: 0.35, lid: 0.2, look: [0, -0.1], talk: 0.8, nod: 0.07 },
  wistful: { browIn: 0.5, smile: 0.15, smileL: 0.1, lid: 0.15, look: [0.14, 0.05], talk: 0.8, blink: 0.8, tilt: 0.05 },
  weary: { lid: 0.35, browIn: 0.4, frown: 0.25, jaw: 0.06, look: [0, -0.08], talk: 0.7, blink: 1.3, dart: 0.5, nod: 0.08 },
  hush: { browIn: 0.2, lid: 0.1, widen: 0.05, talk: 0.6, dart: 0.8 },
  stern: { browDown: 0.65, squint: 0.3, widen: 0.35, press: 0.4, frown: 0.3, chin: 0.2, talk: 1.1, blink: 0.6, dart: 0.4, nod: 0.04 },
  angry: { browDown: 0.85, squint: 0.3, sneer: 0.35, widen: 0.6, lipUp: 0.3, lipDown: 0.2, frown: 0.3, stretch: 0.2, talk: 1.35, blink: 0.8, nod: 0.05 },
  scorn: { sneerL: 0.6, browDownL: 0.5, browOutR: 0.3, squint: 0.3, frown: 0.3, smileR: 0.15, lid: 0.15, mouthL: 0.1, nod: -0.06, tilt: -0.05 },
  flat: { lid: 0.12, talk: 0.8, blink: 0.8, dart: 0.5 },
};
// The older, coarser names.
export const COARSE = { smile: 'warm', worry: 'nervous', frown: 'stern' };
const META = new Set(['talk', 'look', 'blink', 'dart', 'tilt', 'nod']);
const SIDED = new Set(['browIn', 'browOut', 'browDown', 'smile']);

// Expands a mood into weights per action. `side` mirrors one-sided moods so that not everyone smirks the same way.
export function pose(m, flip = false) {
  const out = {};
  for (const k in m) {
    if (META.has(k)) continue;
    if (SIDED.has(k)) { out[k + 'L'] = (out[k + 'L'] || 0) + m[k]; out[k + 'R'] = (out[k + 'R'] || 0) + m[k]; continue; }
    let n = k;
    if (flip && /^(browIn|browOut|browDown|smile)[LR]$/.test(k)) n = k.slice(0, -1) + (k.endsWith('L') ? 'R' : 'L');
    out[n] = (out[n] || 0) + m[k];
  }
  return out;
}
// How much of each action lives in the mouth and gives way to speech.
export const MOUTHY = { smileL: 0.35, smileR: 0.35, happy: 0.4, frown: 0.5, stretch: 0.7, lipUp: 0.7, lipDown: 0.7, press: 1, pucker: 1, chin: 0.8, mouthL: 0.7, jaw: 0.8, sneerL: 0.5 };
// Wrinkles each action draws: forehead, around the eyes, frown and folds.
export const CREASE = { browInL: [0.4, 0, 0.1], browInR: [0.4, 0, 0.1], browOutL: [0.45, 0, 0], browOutR: [0.45, 0, 0], browDownL: [0, 0.05, 0.45], browDownR: [0, 0.05, 0.45],
  smileL: [0, 0.2, 0.2], smileR: [0, 0.2, 0.2], happy: [0, 0.4, 0.3], cheek: [0, 0.6, 0.2], squint: [0, 0.5, 0.1], sneer: [0, 0.3, 0.8], sneerL: [0, 0.2, 0.5] };
