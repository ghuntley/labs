// How each mood shows on the face.
import { MOODS, FACES, faceOf } from '../../core/moods.js';

// Expressions (fig morphs) for each mood in core/moods.js.
export const EXPRESS = {
  calm: {},
  warm: { smile: 0.65, smileL: 0.12, browUp: 0.1 },
  tender: { smile: 0.45, browSad: 0.25, cheek: 0.1 },
  joy: { grin: 0.85, browUp: 0.3, cheek: 0.2 },
  amused: { smile: 0.75, grin: 0.2, smileL: 0.15, browUpL: 0.2 },
  wry: { smirk: 0.85, skeptic: 0.2, cheek: 0.1 },
  smug: { smirk: 0.95, squint: 0.15, chinUp: 0.15 },
  playful: { grin: 0.55, smirk: 0.4, browUpL: 0.35 },
  hopeful: { smile: 0.5, browSad: 0.3, browUp: 0.15 },
  relieved: { smile: 0.45, relief: 0.5, browSad: 0.15 },
  awe: { awe: 0.9, lipsApart: 0.2 },
  surprise: { surprise: 0.9, browUpL: 0.15 },
  curious: { browUp: 0.35, browUpL: 0.35, skeptic: 0.2 },
  earnest: { browSad: 0.45, wide: 0.2, browUpL: 0.1 },
  firm: { angry: 0.3, resolve: 0.45 },
  stern: { angry: 0.55, frown: 0.25, resolve: 0.2 },
  defiant: { angry: 0.55, browUp: 0.2, jawFwd: 0.3, chinUp: 0.2 },
  proud: { smile: 0.4, smirk: 0.3, browUp: 0.2, chinUp: 0.1 },
  cold: { focus: 0.45, angry: 0.2, weary: 0.12, press: 0.2 },
  menace: { angry: 0.55, sneer: 0.4, browDownL: 0.2 },
  contempt: { sneer: 0.75, disgust: 0.3, wrinkle: 0.15 },
  bitter: { angry: 0.4, frown: 0.5, sad: 0.2, mouthL: 0.2 },
  irritated: { angry: 0.5, squint: 0.2, frown: 0.25, browDownL: 0.25, press: 0.2 },
  angry: { angry: 0.9, rage: 0.12, wrinkle: 0.15 },
  furious: { angry: 0.6, rage: 0.7 },
  urgent: { fear: 0.4, browSad: 0.4, wide: 0.3 },
  anxious: { fear: 0.35, browSad: 0.5, grimace: 0.12, stretch: 0.15 },
  fear: { fear: 0.85, wide: 0.3 },
  panic: { fear: 0.95, gasp: 0.4 },
  pleading: { sad: 0.6, browSad: 0.5, pout: 0.3 },
  sad: { sad: 0.8, chinUp: 0.15 },
  grief: { grief: 0.95 },
  weary: { weary: 0.75, sad: 0.2 },
  wistful: { sad: 0.3, smileL: 0.35 },
  guilty: { sad: 0.55, wince: 0.25, press: 0.2 },
  pain: { pain: 0.9, wince: 0.2 },
  solemn: { sad: 0.2, focus: 0.2, press: 0.15 },
  tense: { fear: 0.3, focus: 0.4, stretch: 0.2, press: 0.2 },
  whisper: { fear: 0.25, browUp: 0.2 },
  flat: { weary: 0.15 },
  smile: { smile: 0.8, grin: 0.35, cheek: 0.15 },
  mellow: { smile: 0.35, weary: 0.35, smileL: 0.1 },
  deadpan: { weary: 0.25, browUpL: 0.2 },
  confused: { confused: 0.85, doubt: 0.25 },
  exasperated: { angry: 0.3, browSad: 0.5, grimace: 0.25, frown: 0.25, wince: 0.2 },
  incredulous: { skeptic: 0.75, surprise: 0.35 },
  outraged: { rage: 0.5, surprise: 0.45, angry: 0.35 },
  excited: { grin: 0.75, surprise: 0.35 },
  scheming: { smirk: 0.7, squint: 0.4, browDownL: 0.2 },
  pompous: { smirk: 0.4, browUp: 0.4, weary: 0.25, chinUp: 0.25 },
  flustered: { grimace: 0.4, smile: 0.4, browUp: 0.45, wince: 0.15 },
  innocent: { browUp: 0.5, wide: 0.4, smile: 0.3 },
  bored: { weary: 0.7, frown: 0.2, mouthL: 0.2 },
  dazed: { weary: 0.55, awe: 0.45 },
  sly: { smirk: 0.9, squint: 0.3 },
  sarcastic: { skeptic: 0.6, smirk: 0.6 },
  folksy: { smile: 0.5, cheek: 0.3, browUp: 0.1 },
  laugh: { laugh: 0.95 },
  shout: { shout: 0.8, angry: 0.35 },
  groan: { pain: 0.45, grief: 0.35, weary: 0.3 },
};

// How one person wears the moods differently. `moods` replace entries of EXPRESS, `gain` scales single expressions
// wherever they come from, and `keep` is the share of the resting face that shows through every mood.
export const TEMPERS = {
  // easygoing: tiredness and puzzlement stay loose and half amused
  easy: {
    keep: 0.5,
    gain: { browSad: 0.55, chinUp: 0.4, press: 0.5, squint: 0.5, cheek: 0.7, browDown: 0.7, wince: 0.7, sad: 0.8, frown: 0.6 },
    moods: {
      mellow: { mellow: 0.8, smile: 0.2, smileL: 0.15 },
      weary: { mellow: 0.6, weary: 0.4, lipsApart: 0.2 },
      flat: { mellow: 0.4 },
      deadpan: { mellow: 0.5, browUpL: 0.25 },
      bored: { mellow: 0.6, weary: 0.3, mouthL: 0.2 },
      dazed: { mellow: 0.6, awe: 0.35, lipsApart: 0.4 },
      confused: { confused: 0.55, browUpL: 0.3, mellow: 0.3, lipsApart: 0.3 },
      smug: { smirk: 0.6, smile: 0.25, mellow: 0.3 },
      wry: { smirk: 0.6, smile: 0.2, mellow: 0.25 },
      wistful: { sad: 0.2, smileL: 0.35, mellow: 0.3 },
      earnest: { browSad: 0.35, wide: 0.15, mellow: 0.25 },
      amused: { smile: 0.65, mellow: 0.3, smileL: 0.15, browUpL: 0.2 },
    },
  },
};

const SWAP = { browUpL: 'browUpR', browUpR: 'browUpL', browDownL: 'browDownR', browDownR: 'browDownL', smileL: 'smileR', smileR: 'smileL', mouthL: 'mouthR', mouthR: 'mouthL' };
/** The same expression with its one-sided actions on the other side. */
export function mirror(w) { const o = {}; for (const k in w) o[SWAP[k] || k] = w[k]; return o; }

// Families of moods, which share a manner of speaking and listening.
// brow: what a stressed beat does to the brows. avert: how readily the eyes leave the listener, and `down` where they go.
// blink, dart: rates. hold: how long the mood keeps its first strength. react: what a listener shows.
const FAMILY = {
  glad: { moods: 'warm tender joy amused playful hopeful relieved smile mellow folksy excited laugh', brow: { browUp: 0.8, cheek: 0.4 }, avert: 0.8, down: 0.1, blink: 1, dart: 1, react: { smile: 0.4, cheek: 0.2, browUp: 0.1 } },
  arch: { moods: 'wry smug sly scheming sarcastic proud pompous', brow: { browUpL: 0.9, smileL: 0.3 }, avert: 0.7, down: -0.2, blink: 0.8, dart: 0.8, react: { doubt: 0.35, browUpL: 0.2 } },
  hot: { moods: 'firm stern defiant irritated angry furious outraged shout exasperated bitter', brow: { browDown: 0.8, wrinkle: 0.3 }, avert: 0.35, down: 0, blink: 0.8, dart: 0.6, react: { browSad: 0.25, press: 0.3, wince: 0.15, wide: 0.15 } },
  cold: { moods: 'cold menace contempt', brow: { browDownL: 0.6 }, avert: 0.2, down: 0.2, blink: 0.5, dart: 0.4, react: { press: 0.35, browSad: 0.2, stretch: 0.15 } },
  fret: { moods: 'urgent anxious fear panic pleading flustered tense whisper pain', brow: { browSad: 0.8, wide: 0.3 }, avert: 1.3, down: 0.4, blink: 1.6, dart: 1.6, react: { browSad: 0.4, lipsApart: 0.2, wide: 0.15 } },
  low: { moods: 'sad grief weary wistful guilty solemn groan', brow: { browSad: 0.7 }, avert: 1.4, down: 1, blink: 0.8, dart: 0.7, react: { browSad: 0.45, chinUp: 0.2, press: 0.15 } },
  struck: { moods: 'awe surprise incredulous dazed', brow: { browUp: 1, wide: 0.4 }, avert: 0.4, down: -0.2, blink: 0.6, dart: 0.7, react: { browUp: 0.4, lipsApart: 0.3 } },
  muse: { moods: 'curious confused innocent earnest', brow: { browUp: 0.7, browUpL: 0.4 }, avert: 1.2, down: -0.5, blink: 1.2, dart: 1.2, react: { browUpL: 0.3, doubt: 0.2 } },
  even: { moods: 'calm flat deadpan bored', brow: { browUp: 0.6, browUpL: 0.3 }, avert: 1, down: 0.2, blink: 1, dart: 1, react: { browUp: 0.15, press: 0.15 } },
};
const OF = {}; for (const n in FAMILY) { FAMILY[n].name = n; for (const m of FAMILY[n].moods.split(' ')) OF[m] = FAMILY[n]; }
export const familyOf = mood => OF[mood] || FAMILY.even;

// What the direction of a line adds to its face. `rise` grows through the line, `fall` fades; `look` sends the eyes somewhere.
const NOTES = [
  [/squint|peer|scrutin|inspect|examin|eyeing|eying|suspic/, { act: { cheek: 0.4, browDown: 0.35 } }],
  [/stare|staring|glar|fix(ed|ing) (on|him|her)|unblink|level (stare|look|gaze)/, { act: { browDown: 0.2 }, avert: 0.2, blink: 0.4 }],
  [/blink/, { blink: 2.5 }],
  [/roll(s|ing)? (his|her|their|an)? ?eyes|eyes? roll/, { look: [0.5, 1.2], act: { browUp: 0.3 } }],
  [/look(s|ing)? (away|off|aside|out|around)|glanc|avert|aside|evasive|drift/, { avert: 1.8 }],
  [/look(s|ing)? down|down at|reading|to himself|to herself|mutter|mumbl|under (his|her) breath/, { look: [0.2, -1], gain: 0.8 }],
  [/look(s|ing)? up|upward|to the (sky|ceiling)|heaven/, { look: [0, 1] }],
  [/think|consider|ponder|mull|recall|remember|searching|calculat|work(s|ing)? it out|puzzl/, { look: [0.9, 0.7], act: { doubt: 0.35 } }],
  [/smil|\bgrin|\bbeam|pleas|delight|amused|relish|savou?r|\bfond|friendly|cheerful|genial/, { act: { smileL: 0.4, smileR: 0.3, cheek: 0.3 } }],
  [/smirk|\bsly|knowing|\bwry|teas|\barch\b/, { act: { smileL: 0.5, browUpR: 0.4 } }],
  [/frown|scowl|grim|stern|disapprov/, { act: { browDown: 0.45, chinUp: 0.3 } }],
  [/winc|grimac|cring|awkward|embarrass|sheepish|apolog/, { act: { wince: 0.45 } }],
  [/disgust|distaste|sneer|disdain|contempt|sour/, { act: { wrinkle: 0.45, sneer: 0.3 } }],
  [/disbelief|incredul|doubt|skeptic|sceptic|dubious|unconvinced|baffl|bewilder|confus/, { act: { doubt: 0.5, browUpL: 0.3 } }],
  [/dismiss|shrug|conced|whatever|offhand|casual|nonchal/, { act: { chinUp: 0.35, browUp: 0.3 } }],
  [/clench|through (his|her|their|gritted) teeth|gritt|\btight|clipped|terse|\bcurt\b/, { act: { press: 0.3, stretch: 0.3, browDown: 0.3 }, gain: 0.8 }],
  [/determin|resolute|insist|\bfirm|emphat|jab|precise|each word|every word|correcting/, { act: { resolve: 0.35 }, beat: 1.4 }],
  [/sincere|genuine|earnest|heartfelt|gentle|tender|\bkind/, { act: { browSad: 0.3 } }],
  [/build|\brising|escalat|working (himself|herself|up)|gathering|mounting|louder|winding up/, { rise: 1 }],
  [/trail|\bfad|defl|subsid|quieter|giving up|losing|petering|wilt/, { fall: 1 }],
  [/sudden|snap|blurt|burst|explod|erupt/, { snap: 1 }],
  [/tired|weary|exhaust|\bheavy|drows|sleepy|hungover|long-suffering|resign/, { act: { weary: 0.35 }, blink: 0.8 }],
  [/nervous|anxious|fidget|uneasy|rattl|shak|fluster|panick/, { act: { stretch: 0.2 }, blink: 1.6, avert: 1.5 }],
  [/reliev|exhal|breath/, { act: { relief: 0.35 } }],
  [/stunn|shock|startl|astonish|amaz|wide-eyed|aghast/, { act: { wide: 0.4, browUp: 0.4 } }],
  [/\bflat|deadpan|blank|impassive|monoton|bored|\bdry/, { beat: 0.4, gain: 0.85 }],
];
const noted = new Map();
export function readNote(note) {
  if (!note) return NONE;
  let r = noted.get(note); if (r) return r;
  const s = note.toLowerCase(); r = { act: {}, avert: 1, blink: 1, beat: 1, gain: 1, rise: 0, fall: 0, snap: 0, look: null };
  for (const [re, n] of NOTES) if (re.test(s)) {
    for (const k in n.act || {}) r.act[k] = Math.max(r.act[k] || 0, n.act[k]);
    for (const k of ['avert', 'blink', 'beat', 'gain']) if (n[k]) r[k] *= n[k];
    for (const k of ['rise', 'fall', 'snap']) if (n[k]) r[k] = 1;
    if (n.look) r.look = n.look;
  }
  if (noted.size > 400) noted.clear();
  noted.set(note, r); return r;
}
const NONE = { act: {}, avert: 1, blink: 1, beat: 1, gain: 1, rise: 0, fall: 0, snap: 0, look: null };

// Sounds made before the words: [seconds, actions, pulses per second].
export const LEADS = {
  sigh: [0.9, { relief: 0.7, lipsApart: 0.6, weary: 0.3 }, 0],
  laugh: [1.0, { laugh: 0.8, cheek: 0.4 }, 5],
  chuckle: [0.7, { laugh: 0.4, smile: 0.5, cheek: 0.4 }, 4.5],
  gasp: [0.5, { gasp: 0.8, wide: 0.5 }, 0],
  groan: [0.9, { wince: 0.6, weary: 0.4, lipsApart: 0.6, browSad: 0.3 }, 0],
  clear: [0.5, { press: 0.5, chinUp: 0.4, browUp: 0.2 }, 6],
  scoff: [0.5, { sneer: 0.6, browUpL: 0.5, lipsApart: 0.3 }, 0],
  sniff: [0.4, { wrinkle: 0.6, browUp: 0.2 }, 0],
  yawn: [1.3, { jaw: 0.7, squint: 0.8, browSad: 0.4 }, 0],
  cough: [0.6, { wince: 0.5, jaw: 0.3 }, 4],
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

export function express(m, k = 1, jaw, temper) {
  if (!m) return {};
  const r = moodOf(m, jaw), out = {};
  if (r && EXPRESS[r.name]) { const g = typeof m === 'string' ? k : r.k, E = temper?.moods[r.name] || EXPRESS[r.name]; for (const e in E) out[e] = E[e] * g * (temper?.gain[e] ?? 1); return out; }
  for (const e in m) out[PLAIN[e] || e] = m[e];
  return out;
}
