// What each sound of speech and each manner of speaking does to a face.

// Per viseme of core/lips.js: how far the lips part (share of FEEL.mouthOpenM), then weights of the shaping
// movements. `jaw` names the shape that supplies the opening.
export const VISEME = {
  sil: { o: 0 },
  PP: { o: 0, mm: 1 },
  FF: { o: 0.3, jaw: 'ff', ff: 1 },
  TH: { o: 0.45, tongue: 1, lipUp: 0.25, ee: 0.1 },
  DD: { o: 0.38, tongue: 0.8, lipUp: 0.2, ee: 0.2 },
  kk: { o: 0.5, lipUp: 0.15, ee: 0.15 },
  CH: { o: 0.5, jaw: 'ch', ch: 0.8 },
  SS: { o: 0.32, jaw: 'ee', ee: 0.55, lipUp: 0.15 },
  nn: { o: 0.42, tongue: 1, lipUp: 0.2, ee: 0.1 },
  RR: { o: 0.4, jaw: 'oo', oo: 0.4, ch: 0.3 },
  aa: { o: 1.15, lipUp: 0.2, lipDown: 0.1 },
  E: { o: 0.75, jaw: 'ee', ee: 0.35, open: 0.6 },
  I: { o: 0.5, jaw: 'ee', ee: 0.6, open: 0.3 },
  O: { o: 0.85, jaw: 'oo', oo: 0.75 },
  U: { o: 0.45, jaw: 'oo', oo: 0.6, pucker: 0.45 },
};
export const CHANNELS = ['open', 'oo', 'ee', 'mm', 'ff', 'ch', 'lipUp', 'lipDown', 'tongue', 'pucker'];

// Stand-ins on heads with fewer shapes.
export const SPARE = {
  ff: [['mm', 0.5], ['ee', 0.2]], ch: [['oo', 0.5], ['ee', 0.3]], lipUp: [['ee', 0.5]], lipDown: [['open', 0.25]], tongue: [],
  lookL: [], lookR: [], browUpR: [['browUp', 0.5]], browDownL: [['browDown', 0.5]], browDownR: [['browDown', 0.5]], cheek: [['squint', 0.4]],
  sneerL: [['sneer', 0.5]], chin: [['press', 0.4]], mouthL: [], mouthR: [], grin: [['ee', 0.3]],
};

// Nuance each mood lays over the expression the game chose, and how the speaker carries it.
// life: how much stressed words move brows and head. beat: which movement a stressed word gets.
// away: how often the eyes leave the listener.
export const MOOD = {
  neutral: { x: {}, life: 0.8 },
  calm: { x: { smile: 0.12 }, life: 0.6 },
  warm: { x: { cheek: 0.3, browIn: 0.15 }, life: 0.7 },
  tender: { x: { browIn: 0.3, blink: 0.1, smile: -0.2 }, life: 0.5 },
  amused: { x: { smileL: 0.25, cheek: 0.3 }, life: 0.9, beat: 'smile' },
  joking: { x: { browUpL: 0.3, cheek: 0.3 }, life: 1.1, beat: 'smile' },
  deadpan: { x: { blink: 0.18, press: 0.2 }, life: 0.25 },
  smug: { x: { chin: 0.2, smileL: 0.2 }, life: 0.7, beat: 'one' },
  sarcastic: { x: { browDownR: 0.3, mouthL: 0.2 }, life: 0.9, beat: 'one' },
  sheepish: { x: { chin: 0.2 }, life: 0.7, away: 0.6 },
  awkward: { x: { press: 0.2, mouthR: 0.25, smile: -0.2 }, life: 0.7, away: 0.8 },
  earnest: { x: { browIn: 0.45, smile: -0.3, wide: 0.15 }, life: 1 },
  excited: { x: { wide: 0.3, browUp: 0.2 }, life: 1.3 },
  giddy: { x: { cheek: 0.4 }, life: 1.3, beat: 'smile' },
  proud: { x: { chin: 0.3 }, life: 0.9 },
  triumphant: { x: { cheek: 0.4, browUp: 0.2 }, life: 1.3 },
  confused: { x: { mouthR: 0.25, chin: 0.2 }, life: 0.9, beat: 'one', away: 0.4 },
  surprised: { x: { open: -0.2 }, life: 1.2 },
  awed: { x: { browIn: 0.2 }, life: 0.7 },
  annoyed: { x: { sneerL: 0.25, browDown: -0.3, press: -0.2 }, life: 0.9, beat: 'down' },
  exasperated: { x: { browIn: 0.4, blink: -0.2, browUp: 0.3 }, life: 1.1, away: 0.5 },
  angry: { x: { sneerL: 0.2, chin: 0.3 }, life: 1.2, beat: 'down' },
  furious: { x: { chin: 0.3 }, life: 1.4, beat: 'down' },
  scared: { x: {}, life: 1.1, away: 0.5 },
  panicked: { x: { wide: 0.2 }, life: 1.4, away: 0.7 },
  anxious: { x: { wide: -0.5, stretch: -0.4, press: 0.3 }, life: 0.9, away: 0.8 },
  desperate: { x: { wide: 0.4, blink: -0.2 }, life: 1.3 },
  pleading: { x: { browIn: 0.2, frown: -0.4, blink: -0.15 }, life: 1.1 },
  sad: { x: { chin: 0.4 }, life: 0.5, away: 0.6 },
  weary: { x: {}, life: 0.45, away: 0.3 },
  pained: { x: {}, life: 0.8, beat: 'down' },
  disgusted: { x: { sneerL: 0.4, sneer: -0.4 }, life: 0.9, beat: 'down' },
  suspicious: { x: { squint: 0.4, browDownR: 0.4, open: -0.1 }, life: 0.6, beat: 'one' },
  menacing: { x: { smileL: 0.3, frown: -0.4, press: -0.3 }, life: 0.6, beat: 'down' },
  cold: { x: { blink: 0.12 }, life: 0.3, beat: 'down' },
  determined: { x: { chin: 0.3 }, life: 0.9, beat: 'down' },
  urgent: { x: { wide: 0.4, browIn: 0.3 }, life: 1.3 },
  whispering: { x: { browUp: 0.2, wide: 0.15 }, life: 0.6 },
  shouting: { x: { open: -0.1 }, life: 1.4, beat: 'down' },
  singing: { x: { browIn: 0.3, blink: 0.15 }, life: 1.1 },
  drunk: { x: { blink: 0.3, smileR: -0.3 }, life: 0.9, beat: 'smile' },
};

// Words in a line's direction that colour the face.
const CUES = [
  [/laugh|giggl|chuckl|grin/i, { smile: 0.3, cheek: 0.3 }], [/smirk|wry|dry|sarcas|teas/i, { smileL: 0.3, browUpL: 0.3 }],
  [/sigh|exhaust|tired|hungover|groan/i, { blink: 0.2, browIn: 0.2 }], [/squint|peer|suspic|skeptic|doubt/i, { squint: 0.4, browDownR: 0.3 }],
  [/winc|grimac|cring|through (his|her|clenched) teeth/i, { stretch: 0.35, squint: 0.3 }], [/disbelief|incredul|baffl|bewilder/i, { browUp: 0.4, wide: 0.2 }],
  [/nervous|hesita|stammer|uneas|guilt/i, { browIn: 0.3, press: 0.2 }], [/mutter|mumbl|grumbl/i, { browDown: 0.25, mouthL: 0.2 }],
  [/cry|sob|tear|chok/i, { chin: 0.5, browIn: 0.3, squint: 0.3 }], [/sneer|scoff|contempt|disdain/i, { sneerL: 0.45 }],
  [/clench|grit|seeth|through gritted/i, { ee: 0.3, chin: 0.3 }], [/relie|exhal/i, { blink: 0.2, smile: 0.2 }],
];
export function cues(dir) {
  if (!dir) return null;
  let out = null;
  for (const [re, x] of CUES) if (re.test(dir)) { out ||= {}; for (const k in x) out[k] = (out[k] || 0) + x[k]; }
  return out;
}

// How a listener takes what is said.
export const HEARD = {
  amused: 'smile', joking: 'smile', warm: 'smile', tender: 'smile', excited: 'smile', giddy: 'smile', triumphant: 'smile', singing: 'smile',
  angry: 'worry', furious: 'worry', shouting: 'worry', menacing: 'worry', sarcastic: 'doubt', smug: 'doubt',
  sad: 'concern', desperate: 'concern', pleading: 'concern', pained: 'concern', scared: 'worry', panicked: 'worry', anxious: 'concern',
  surprised: 'alert', urgent: 'alert', confused: 'doubt', suspicious: 'doubt', disgusted: 'doubt', awkward: 'doubt',
};
export const REACT = {
  smile: { smile: 0.35, cheek: 0.2 }, worry: { browIn: 0.35, press: 0.25, wide: 0.1 }, doubt: { browUpL: 0.35, squint: 0.2, press: 0.2 },
  concern: { browIn: 0.45, frown: 0.2 }, alert: { browUp: 0.35, wide: 0.2 },
};
