// How each mood is performed: its family, how quickly it comes and goes, where the eyes wander,
// what the brows do on a stressed word, and what a listener feels in answer.
import { MOODS, GAIN, CARRIAGE } from './moods.js';
import { controls, isPaired } from './rig.js';

// family: [onset s, decay s, aversion 0..1, aversion direction (x aside, y down), beat style, blink rate, listener's answer, answer strength]
export const FAMILY = {
  plain: { on: 0.4, off: 1.4, avert: 0.3, dir: [1, 0.2], beat: 'lift', blink: 1, echo: 'curious', echoK: 0.25, arc: 'even', nod: 1 },
  warm: { on: 0.45, off: 1.8, avert: 0.22, dir: [1, 0.5], beat: 'lift', blink: 1, echo: 'warm', echoK: 0.5, arc: 'even', nod: 1.4 },
  amused: { on: 0.3, off: 1.6, avert: 0.3, dir: [1, 0.3], beat: 'lift', blink: 1, echo: 'amused', echoK: 0.45, arc: 'late', nod: 1.1 },
  sly: { on: 0.4, off: 1.5, avert: 0.25, dir: [1, -0.2], beat: 'one', blink: 0.8, echo: 'tense', echoK: 0.35, arc: 'late', nod: 0.5 },
  sad: { on: 0.7, off: 2.6, avert: 0.6, dir: [0.6, 1], beat: 'knit', blink: 1.1, echo: 'sad', echoK: 0.45, arc: 'late', nod: 0.8 },
  tired: { on: 0.8, off: 2.2, avert: 0.45, dir: [0.7, 0.8], beat: 'knit', blink: 0.8, echo: 'earnest', echoK: 0.3, arc: 'early', nod: 0.8 },
  shame: { on: 0.6, off: 2.4, avert: 0.8, dir: [0.8, 1], beat: 'knit', blink: 1.3, echo: 'earnest', echoK: 0.35, arc: 'even', nod: 0.6 },
  stern: { on: 0.3, off: 1.6, avert: 0.1, dir: [1, 0], beat: 'press', blink: 0.7, echo: 'tense', echoK: 0.35, arc: 'even', nod: 0.6 },
  cold: { on: 0.6, off: 2, avert: 0.08, dir: [1, 0], beat: 'none', blink: 0.5, echo: 'anxious', echoK: 0.4, arc: 'even', nod: 0.3 },
  angry: { on: 0.18, off: 2.2, avert: 0.12, dir: [1, 0.2], beat: 'press', blink: 1.1, echo: 'fear', echoK: 0.4, arc: 'rise', nod: 0.3 },
  scorn: { on: 0.35, off: 1.8, avert: 0.35, dir: [1, -0.3], beat: 'one', blink: 0.8, echo: 'irritated', echoK: 0.4, arc: 'late', nod: 0.3 },
  worry: { on: 0.35, off: 1.8, avert: 0.55, dir: [1, 0.4], beat: 'knit', blink: 1.5, echo: 'anxious', echoK: 0.4, arc: 'even', nod: 0.9 },
  fear: { on: 0.15, off: 2.2, avert: 0.5, dir: [1, 0.1], beat: 'lift', blink: 1.6, echo: 'anxious', echoK: 0.5, arc: 'rise', nod: 0.6 },
  urgent: { on: 0.18, off: 1.3, avert: 0.15, dir: [1, 0.1], beat: 'lift', blink: 1.2, echo: 'tense', echoK: 0.45, arc: 'rise', nod: 1.2 },
  shock: { on: 0.1, off: 1.4, avert: 0.1, dir: [1, 0], beat: 'lift', blink: 0.6, echo: 'curious', echoK: 0.4, arc: 'early', nod: 0.5 },
  wonder: { on: 0.6, off: 2.2, avert: 0.4, dir: [0.8, -0.7], beat: 'lift', blink: 0.6, echo: 'curious', echoK: 0.35, arc: 'rise', nod: 0.6 },
  think: { on: 0.4, off: 1.5, avert: 0.6, dir: [1, -0.6], beat: 'one', blink: 1.1, echo: 'curious', echoK: 0.3, arc: 'even', nod: 0.7 },
  pain: { on: 0.15, off: 1.8, avert: 0.5, dir: [0.7, 0.8], beat: 'wince', blink: 1.3, echo: 'pleading', echoK: 0.4, arc: 'early', nod: 0.5 },
  odd: { on: 0.9, off: 2.5, avert: 0.03, dir: [1, 0], beat: 'none', blink: 0.3, echo: 'fear', echoK: 0.4, arc: 'even', nod: 0.2 },
};
const OF = {};
for (const [f, ms] of Object.entries({
  plain: 'calm earnest whisper asleep', warm: 'warm hopeful relieved smile tender', amused: 'amused playful joy', sly: 'wry smug proud',
  sad: 'sad wistful grief pleading solemn', tired: 'weary flat', shame: 'guilty', stern: 'firm stern defiant', cold: 'cold menace',
  angry: 'irritated angry furious manic', scorn: 'contempt bitter', worry: 'anxious tense', fear: 'fear panic', urgent: 'urgent',
  shock: 'surprise', wonder: 'awe', think: 'curious confused', pain: 'pain strain', odd: 'eerie',
})) for (const m of ms.split(' ')) OF[m] = f;
export const familyOf = m => OF[m] || 'plain';

// Detail only the fuller rig shows, and leanings to one side. `A` is the side this face favours, `B` the other.
const MORE = {
  calm: {}, flat: { chin: 0.1 }, curious: { browOuterA: 0.3, dimpleA: 0.2 }, earnest: { chin: 0.1, browInA: 0.1 },
  warm: { cheek: 0.25, dimple: 0.15 }, hopeful: { cheek: 0.15, browOuter: 0.15 }, relieved: { cheek: 0.2 }, smile: { cheek: 0.4, dimple: 0.2 },
  amused: { cheek: 0.4, cheekA: 0.15, dimpleA: 0.3 }, playful: { cheekB: 0.3, dimpleB: 0.4, browOuterB: 0.3 }, joy: { cheek: 0.6, lipUp: 0.2 },
  wry: { dimpleA: 0.5, pressB: 0.3, mouthA: 0.25, chin: 0.2 }, smug: { dimpleB: 0.4, chin: 0.3, cheekB: 0.2 }, proud: { chin: 0.3, cheek: 0.15 },
  tender: { cheek: 0.15, chin: 0.1 }, whisper: { funnel: 0.15 }, wistful: { dimpleA: 0.2, browInA: 0.15 },
  sad: { chin: 0.4, frownA: 0.1, browInA: 0.1 }, weary: { chin: 0.15, blinkA: 0.06 }, guilty: { chin: 0.35, rollLow: 0.3 },
  pleading: { chin: 0.4, lipDown: 0.15 }, grief: { chin: 0.7, lipUp: 0.25, lipDown: 0.3, cheek: 0.4, flare: 0.4, neckTense: 0.4 },
  pain: { lipUp: 0.4, lipDown: 0.4, cheek: 0.5, flare: 0.5, neckTense: 0.6, squintA: 0.15 },
  firm: { chin: 0.3, jawFwd: 0.2 }, stern: { chin: 0.35, jawFwd: 0.2, browDownA: 0.1 }, cold: { chin: 0.15 }, menace: { chin: 0.2, lipUpA: 0.15, flare: 0.2 },
  defiant: { chin: 0.45, jawFwd: 0.35, flare: 0.4 }, irritated: { lipUpA: 0.25, flare: 0.3, chin: 0.2, mouthA: 0.15 },
  angry: { lipUp: 0.3, lipDown: 0.25, flare: 0.6, neckTense: 0.5, jawFwd: 0.2, browDownA: 0.1 },
  furious: { lipUp: 0.5, lipDown: 0.45, flare: 0.9, neckTense: 0.9, jawFwd: 0.3, cheek: 0.3 },
  contempt: { dimpleA: 0.5, lipUpA: 0.3, frownB: 0.2, squintA: 0.2 }, bitter: { chin: 0.4, lipUpA: 0.2, pressA: 0.15 },
  anxious: { chin: 0.25, rollLow: 0.2, flare: 0.2 }, tense: { chin: 0.3, flare: 0.3, neckTense: 0.3, rollLow: 0.2 }, urgent: { flare: 0.3, neckTense: 0.2 },
  fear: { lipDown: 0.3, flare: 0.5, neckTense: 0.6 }, panic: { lipDown: 0.5, lipUp: 0.3, flare: 0.8, neckTense: 0.9 },
  surprise: { browOuter: 0.4, funnel: 0.15 }, awe: { browOuter: 0.3 }, solemn: { chin: 0.25 },
  confused: { browDownB: 0.3, squintB: 0.25, mouthA: 0.25, frownB: 0.2 }, eerie: { cheekA: 0.2 }, manic: { lipUp: 0.3, flare: 0.6, neckTense: 0.6, cheekA: 0.3 },
  strain: { lipUp: 0.4, lipDown: 0.4, flare: 0.8, neckTense: 1, cheek: 0.4 },
};
// What the brows and eyes add on a stressed word.
export const BEATS = {
  lift: { browUp: 0.4, browOuter: 0.25, wide: 0.15, browUpA: 0.1 },
  one: { browUpA: 0.5, browOuterA: 0.3, browDownB: 0.15, squintB: 0.1 },
  knit: { browIn: 0.35, browUp: 0.12, squint: 0.12, chin: 0.15 },
  press: { browDown: 0.3, squint: 0.2, flare: 0.3, neckTense: 0.3, wide: 0.1 },
  wince: { squint: 0.35, browIn: 0.2, sneer: 0.15, cheek: 0.2 },
  none: { browUp: 0.06 },
};

function sided(o, side) {
  const r = {};
  for (const n in o) {
    const m = /^(.*)([AB])$/.exec(n);
    if (m && isPaired(m[1])) { const sd = (m[2] === 'A') === (side > 0) ? 'L' : 'R'; r[m[1] + sd] = (r[m[1] + sd] || 0) + o[n]; }
    else r[n] = (r[n] || 0) + o[n];
  }
  return r;
}
// Mirrors a one-sided expression for faces that favour the other side.
function flip(o, side) {
  if (side > 0) return o; const r = {};
  for (const n in o) { const m = /^(.*)([LR])$/.exec(n); r[m && isPaired(m[1]) ? m[1] + (m[2] === 'L' ? 'R' : 'L') : n] = o[n]; }
  return r;
}

const cache = new Map();
// { v: controls, carry, fam, name }
export function expression(name, side = 1, rich = false) {
  const key = name + side + rich; let e = cache.get(key); if (e) return e;
  const M = MOODS[name] || MOODS.calm, o = {}, carry = {};
  for (const n in M) { if (CARRIAGE.includes(n)) carry[n] = M[n]; else o[n] = M[n] * (GAIN[n] || 1); }
  if (side < 0 && carry.tilt) carry.tilt = -carry.tilt;
  if (side < 0 && carry.turn) carry.turn = -carry.turn;
  const v = controls(flip(o, side));
  // on the older rig keep only the leanings; stand-ins for the rest would double what the mood already says
  const more = {};
  for (const n in MORE[name] || {}) if (rich || (/[AB]$/.test(n) && /^(brow|frown|squint|blink|press|wide)/.test(n))) more[n] = MORE[name][n];
  controls(sided(more, side), v);
  e = { name, v, carry, fam: FAMILY[familyOf(name)], family: familyOf(name) };
  cache.set(key, e); return e;
}
const bcache = new Map();
export function beatShape(style, side) { const k = style + side; let b = bcache.get(k); if (!b) bcache.set(k, (b = controls(sided(BEATS[style] || BEATS.lift, side)))); return b; }

// Per-character manner: how much shows, which side leads, how the eyes behave.
export const MANNER = {
  john: { k: 1, avert: 1.1, side: 1, rest: { browIn: 0.12 } },
  schreber: { k: 1.1, avert: 1.3, side: -1, blink: 1.4, rest: { browIn: 0.2, press: 0.1 } },
  emma: { k: 1.05, avert: 0.9, side: 1, rest: { browIn: 0.1 } },
  anna: { k: 1.05, avert: 0.8, side: 1, rest: { smile: 0.12 } },
  bumstead: { k: 0.85, avert: 0.7, side: -1, blink: 0.8, rest: { blink: 0.12, frown: 0.15, browDown: 0.1 } },
  hand: { k: 0.8, avert: 0.3, side: 1, blink: 0.35, alien: 0.6 },
  book: { k: 0.7, avert: 0.1, side: -1, blink: 0.2 },
  walenski: { k: 1.2, avert: 1.6, side: 1, blink: 1.6 },
  karl: { k: 1.1, avert: 1, side: -1 },
  may: { k: 0.95, avert: 1, side: -1 },
  clerk: { k: 1.1, avert: 1, side: 1 },
  husselbeck: { k: 0.9, avert: 0.8, side: 1, rest: { browDown: 0.1 } },
  wall: { k: 0.7, avert: 0.1, side: 1, blink: 0.2 },
};
export const mannerOf = id => MANNER[id] || MANNER[String(id).split('_')[0]] || {};
