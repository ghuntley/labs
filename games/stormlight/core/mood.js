// What a face shows while a line is spoken. Voice packs carry the director's
// mood for each line; lines without one are read from their words.
import { clamp, hash } from './util.js';

// [smile, frown, sorrow, raise] for each mood, in the order packs number them.
export const MOODS = [
  ['calm', 0, 0, 0, 0],
  ['smile', 0.75, 0, 0, 0.1],
  ['smirk', 0.45, 0.25, 0, 0.15],
  ['anger', 0, 1, 0, 0],
  ['stern', 0, 0.55, 0, 0],
  ['sorrow', 0, 0, 0.9, 0],
  ['worry', 0, 0.15, 0.6, 0.25],
  ['wonder', 0.25, 0, 0, 0.85],
  ['curious', 0.1, 0, 0, 0.5],
  ['fear', 0, 0, 0.6, 0.7],
  ['surprise', 0, 0, 0.1, 1],
  ['warm', 0.45, 0, 0.1, 0.1],
  ['pain', 0, 0.7, 0.6, 0],
  ['puzzled', 0, 0.3, 0.2, 0.4],
  ['weary', 0, 0.1, 0.4, 0],
];
const NAMES = ['smile', 'frown', 'sorrow', 'raise'];
/** Packs store mood * 4 + intensity (1 to 3), plus 128 for a thought that is heard but not spoken. */
export const moodCode = (name, k = 2, thought = false) => (Math.max(0, MOODS.findIndex(m => m[0] === name)) * 4 + clamp(k, 1, 3)) | (thought ? 128 : 0);
export const isThought = code => !!(code & 128);

export function expression(code, gain = 1) {
  code &= 127;
  const M = MOODS[code >> 2] || MOODS[0], s = [0, 0.55, 0.85, 1.1][code & 3] * gain, e = {};
  NAMES.forEach((n, i) => { if (M[i + 1]) e[n] = Math.min(1, M[i + 1] * s); });
  return e;
}

const WORDS = [
  ['sorrow', /\b(sorry|died|dead|death|lost|mourn|grief|forgive|miss (him|her|them)|failed)\b/i],
  ['anger', /\b(damn|traitor|kill you|how dare|liar|coward|bastard|storms take)\b/i],
  ['fear', /\b(run|help|hurry|look out|flee)\b.*!/i],
  ['smile', /\b(thank|welcome|glad|wonderful|friend|beautiful|delight|ha)\b/i],
  ['worry', /\b(afraid|worried|danger|careful|what if)\b/i],
];
/** A guess for lines that carry no direction. */
export function guessMood(text = '') {
  for (const [n, r] of WORDS) if (r.test(text)) return moodCode(n, /!/.test(text) ? 2 : 1);
  if (/!\s*$/.test(text)) return moodCode('stern', 2);
  if (/\?\s*$/.test(text)) return moodCode('curious', 1);
  return 0;
}

/** Mouth shape for a moment of speech. `level` is loudness and `tone` brightness, both 0 to 1. */
export function lips(level, tone, gain = 1, out = [0, 0, 0]) {
  const l = clamp(level * gain, 0, 1), t = clamp(tone, 0, 1);
  out[0] = l * (0.95 - t * 0.35); out[1] = l * (1 - t) * 0.6; out[2] = l * t * 0.6;
  return out;
}
/** Mouth movement for unspoken text. */
export function mime(t) { const s = Math.sin(t * 13) * 0.5 + Math.sin(t * 7.3 + 1) * 0.35 + Math.sin(t * 2.1) * 0.3; return clamp(s, 0, 0.8); }

export const ENV_RATE = 50;
/** Loudness and brightness of a clip, fifty times a second, scaled to the clip's own level. */
export function envelope(d, sr) {
  const hop = Math.max(1, Math.floor(sr / ENV_RATE)), n = Math.ceil(d.length / hop), lv = new Float32Array(n), tn = new Float32Array(n), k = Math.max(1, Math.round(sr / 12000));
  for (let f = 0; f < n; f++) {
    let s = 0, z = 0, c = 0; const a = f * hop, e = Math.min(d.length, a + hop);
    for (let i = a; i < e; i += k) { s += d[i] * d[i]; c++; if (i >= k && (d[i] > 0) !== (d[i - k] > 0)) z++; }
    lv[f] = c ? Math.sqrt(s / c) : 0; tn[f] = c ? clamp((z / c - 0.05) / 0.2, 0, 1) : 0.5;
  }
  const top = Math.max(0.02, Float32Array.from(lv).sort()[Math.floor(n * 0.92)] || 0);
  for (let f = 0; f < n; f++) lv[f] = clamp((lv[f] / top - 0.12) / 0.9, 0, 1);
  return { lv, tn };
}

// How the body carries each mood: [quiet lines, strong lines].
const GESTURES = {
  calm: [['explain', 'quiet', 'reason', 'explain'], ['reason', 'explain', 'present']],
  smile: [['explain', 'reason', 'present'], ['talk', 'present', 'reason']],
  smirk: [['shrug', 'folded', 'explain'], ['shrug', 'present', 'folded']],
  anger: [['urge', 'folded', 'point'], ['urge', 'point', 'talk']],
  stern: [['command', 'explain', 'folded'], ['urge', 'command', 'point']],
  sorrow: [['quiet', 'grieve', 'heart'], ['grieve', 'plead', 'heart']],
  worry: [['reason', 'quiet', 'explain'], ['plead', 'reason', 'urge']],
  wonder: [['wonder', 'explain'], ['wonder', 'present']],
  curious: [['explain', 'muse', 'quiet'], ['reason', 'explain']],
  fear: [['recoil', 'quiet'], ['recoil', 'plead']],
  surprise: [['recoil', 'shrug'], ['recoil', 'wonder']],
  warm: [['heart', 'explain', 'quiet'], ['heart', 'reason', 'present']],
  pain: [['grieve', 'heart'], ['grieve', 'plead']],
  puzzled: [['muse', 'shrug'], ['shrug', 'muse']],
  weary: [['quiet', 'grieve', 'explain'], ['grieve', 'quiet']],
};
// The way someone stands while listening, and how they speak from that stance.
const STANCES = { stand: 'explain', clasp: 'quiet', behind: 'command', fold: 'folded', hip: 'explain', akimbo: 'reason', ponder: 'muse' };
const BEARING = {
  stern: ['behind', 'fold', 'behind', 'akimbo'], gentle: ['clasp', 'stand', 'clasp', 'ponder'], easy: ['hip', 'stand', 'akimbo', 'fold'], any: ['stand', 'clasp', 'fold', 'behind', 'hip', 'stand'],
};
export const POSES = [...new Set([...Object.keys(STANCES), ...Object.values(STANCES), ...Object.values(GESTURES).flat(2), 'bowed', 'drift'])];

/** The stance a person habitually takes. `bearing` is stern, gentle, easy or any. */
export function stance(name = '', bearing = 'any') { const L = BEARING[bearing] || BEARING.any; return L[hash('stance:' + name) % L.length]; }

/** The gesture that goes with a spoken line. The same line is always carried the same way. */
export function gesture(code, line = '', rest = 'stand') {
  code &= 127; const k = code & 3, G = GESTURES[(MOODS[code >> 2] || MOODS[0])[0]], h = hash(line);
  const own = STANCES[rest] || 'explain';
  if (line.length < 18 && k < 3) return own;
  if (k < 2 && h % 3 === 0) return own;
  const L = G[k >= 3 || (k === 2 && h % 2) ? 1 : 0]; return L[(h >>> 3) % L.length];
}

// ------------------------------------------------------------ acting
export const moodName = code => (MOODS[(code & 127) >> 2] || MOODS[0])[0];
/** How a feeling sits in the body: [energy, lean forward, shoulders up, chin down, head tilt]. Angles in radians. */
export const CARRIAGE = {
  calm: [0.55, 0.02, 0, 0, 0], smile: [0.75, 0.03, 0, -0.03, 0.05], smirk: [0.6, -0.04, 0, -0.05, 0.08], anger: [1, 0.12, 0.08, 0.08, 0],
  stern: [0.7, 0.04, 0.02, 0.03, 0], sorrow: [0.35, 0.07, -0.06, 0.16, 0.03], worry: [0.6, 0.05, 0.07, 0.03, 0.04], wonder: [0.65, -0.05, 0.02, -0.12, 0.03],
  curious: [0.55, 0.06, 0, 0, 0.1], fear: [0.8, -0.1, 0.14, 0.04, 0], surprise: [0.85, -0.1, 0.12, -0.06, 0], warm: [0.5, 0.05, 0, 0.02, 0.07],
  pain: [0.5, 0.14, 0.1, 0.12, 0.05], puzzled: [0.5, 0, 0.05, 0, 0.12], weary: [0.3, 0.08, -0.07, 0.12, 0.03],
};
const BY_MOOD = {
  calm: ['offer', 'beat', 'rest', 'both', 'offer', 'weigh', 'beat'], smile: ['offer', 'both', 'sweep', 'rest'], smirk: ['shrug', 'rest', 'offer', 'sweep'],
  anger: ['chop', 'point', 'fist', 'both'], stern: ['chop', 'point', 'beat', 'rest', 'weigh'], sorrow: ['rest', 'heart', 'offer', 'rest'],
  worry: ['both', 'beat', 'rest', 'offer', 'weigh'], wonder: ['wide', 'rest', 'offer'], curious: ['offer', 'rest', 'beat', 'weigh', 'chin'], fear: ['stop', 'both', 'rest'],
  surprise: ['stop', 'shrug', 'rest'], warm: ['offer', 'heart', 'rest', 'both', 'weigh'], pain: ['heart', 'rest', 'both'], puzzled: ['shrug', 'chin', 'offer'], weary: ['rest', 'offer', 'rest', 'shrug'],
};
// Words that suggest a movement of their own.
const CUES = [
  ['stop', /^(no|stop|wait|enough|hold|halt|silence|quiet|never)\b|\b(stop|wait|enough|back off|stay back)\b/i],
  ['shrug', /\b(i don'?t know|who knows|whatever|perhaps|maybe|i suppose|what else|doesn'?t matter|who cares|couldn'?t say|i guess|or something|anyway|somehow|probably)\b/i],
  ['heart', /\b(i swear|i promise|my word|on my honor|i'?m sorry|forgive me|thank you|i believe|my heart|i owe|trust me|i love|i failed|sorry|thanks|grateful|i know how|honestly|truly|myself|i feel|i care)\b/i],
  ['sweep', /\b(there|over there|out there|beyond|north|south|east|west|that way|yonder|across|go on|this way|look at|behold|welcome|ahead|outside|inside|away from|back to|go to|the city|the tower|the plains|follow|that'?s where|over by)\b/i],
  ['wide', /\b(everyone|everybody|all of|the world|everything|everywhere|whole|army|armies|entire|all these|so many|thousands|huge|vast|all this|all that|every|none of|so much|countless|people of)\b/i],
  ['point', /^(you|your)\b|\b(you will|you must|you dare|you did|that one|him|her)\b.*!|\byou (will|must|dare|should|need|have to|can'?t|were|are the|know)\b|^that'?s (him|her|it)/i],
  ['offer', /\b(take|come|here|please|give|let me|help|join|tell me|what do you|will you|can you|would you|could you|do you|are you|have you|did you|listen|consider|imagine|think of|what about|how about|if you)\b/i],
  ['chop', /\b(must|now|never|always|absolutely|exactly|right now|have to|cannot|can'?t|won'?t|need to|will not|don'?t|isn'?t|no more|only|impossible|definitely|certainly|of course)\b/i],
  ['chin', /^(why|how|what if|i wonder|hm+|if)\b|\b(i wonder|i think|strange|odd|curious|interesting|could be|seems|suppose)\b/i],
];
const HOLDS = { fold: 0.55, behind: 0.5, clasp: 0.3, ponder: 0.4, akimbo: 0.3, hip: 0.15, stand: 0.1 };

/**
 * Plans the movements that carry a line. `P` is a track from visemes.js.
 * Returns one entry per phrase: { t0, t1, move, hand, k, nod, shake, away }.
 * hand is 0 for the left, 1 for the right. The same line is always acted the same way.
 */
export function act(P, code = 0, rest = 'stand', who = '') {
  const name = moodName(code), k = [0.6, 0.7, 0.9, 1.15][code & 3], energy = CARRIAGE[name][0] * k, thought = isThought(code);
  const lead = hash('hand:' + who) % 5 === 0 ? 0 : 1, out = []; let last = '', run = 0;
  P.phrases.forEach((ph, i) => {
    const h = hash(ph.text + i), len = ph.t1 - ph.t0, text = ph.text.replace(/^[^A-Za-z]+/, '');
    let move = null, k2 = energy * (ph.cry ? 1.25 : 1);
    for (const [mv, re] of CUES) if (re.test(text)) { move = mv; break; }
    // gentle speakers keep sharp movements soft, and sharp ones keep soft movements plain
    if (move === 'chop' && energy < 0.6) move = h % 2 ? 'beat' : 'weigh';
    if (move === 'point' && energy < 0.6) move = h % 2 ? 'offer' : null;
    if (move === 'heart' && (name === 'anger' || name === 'smirk')) move = 'beat';
    if (move === 'wide' && energy < 0.45) move = 'both';
    if (move === 'chin' && (energy > 0.75 || len < 0.8)) move = null;
    if (move === 'stop' && /^no\b/i.test(text) && energy < 0.7) move = null;
    const L = BY_MOOD[name], r = (h % 1000) / 1000;
    const hold = (HOLDS[rest] ?? 0.2) * (1.25 - energy);
    if (move && r < hold * 0.5) move = 'rest';
    if (!move) move = r < hold + (len < 0.7 ? 0.25 : 0) ? 'rest' : L[(h >>> 10) % L.length];
    if (move === last && move !== 'rest') move = L[((h >>> 10) + 1 + (L.indexOf(move) + 1)) % L.length];
    if (move === last && move !== 'rest') move = 'rest';
    if (run >= 3 && move !== 'rest' && energy < 0.8) move = 'rest';
    // few people get through a whole line without moving at all
    if (move === 'rest' && !out.some(o => o.move !== 'rest') && i === P.phrases.length - 1 && len > 0.5 && (h >>> 4) % 6 && energy > 0.3) move = L[0] === 'rest' ? L[1] : L[0];
    if (thought) move = 'rest';
    run = move === 'rest' ? 0 : run + 1; last = move;
    const hand = rest === 'hip' ? 1 : (h >>> 16) % 6 === 0 ? 1 - lead : lead;
    out.push({
      t0: ph.t0, t1: ph.t1, move, hand, k: clamp(k2, 0.25, 1.3), beats: ph.beats, ask: !!ph.ask,
      shake: /^(no|never|nope)\b|\b(i don'?t|can'?t believe|not at all|no one|nothing)\b/i.test(text) && (h >>> 5) % 3 !== 0,
      nod: /^(yes|aye|of course|indeed|very well|agreed|right|true|exactly|certainly|good)\b/i.test(text),
      // eyes leave the listener while a thought is gathered
      away: thought || ((h >>> 20) % 100 < (name === 'sorrow' || name === 'puzzled' || name === 'weary' ? 55 : 25) && len > 1) ? ((h >>> 8) % 2 ? 1 : -1) : 0,
    });
  });
  return out;
}
