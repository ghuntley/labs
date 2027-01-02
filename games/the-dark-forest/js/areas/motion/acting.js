// Who moves how, and which captured takes suit each mood. Pure data and choice.
import { hashStr } from '../../util.js';

export const FEEL = {
  blendS: 0.45, talkInS: 0.4, talkOutS: 0.7, gestureS: 0.3, moveBlendS: 0.22, airBlendS: 1.1,
  holdTalkS: 0.6,          // a speaker keeps their bearing through short gaps between lines
  listenDelayS: [0.35, 0.9], nodChance: 0.4, glanceEveryS: [5, 11], glanceS: [0.7, 1.6],
  fidgetEveryS: [9, 20], shiftEveryS: [7, 16], shiftM: 0.022,
  headPerS: 7, torsoPerS: 2.6, headMaxRad: 1.15, torsoShare: 0.35, torsoMaxRad: 0.5, pitchMaxRad: 0.5,
  leadS: 0.12,             // gestures run a little ahead of the words
  beatRad: 0.07, breathHz: 0.24,
};

// Mood families: takes to speak with, takes to listen with, how large the motion is, and a carriage.
// lean: forward (+), chin: down (+), shrug: shoulders up, open: arms away from the body. Radians.
export const FAMILY = {
  tell: { talk: ['talk', 'talk2', 'talk3', 'talk4', 'talk_calm'], listen: ['listen', 'listen2'], amp: 0.85 },
  calm: { talk: ['talk_calm', 'talk_calm2', 'talk2'], listen: ['listen_calm', 'listen'], amp: 0.7, rate: 0.9 },
  warm: { talk: ['talk_calm', 'talk_calm2', 'talk'], listen: ['listen_calm', 'listen2'], amp: 0.75, rate: 0.92, lean: 0.03, tilt: 0.05, open: 0.03 },
  ask: { talk: ['talk2', 'talk', 'talk_calm2', 'talk3'], listen: ['listen', 'think'], amp: 0.85, lean: 0.04, tilt: 0.06 },
  firm: { talk: ['talk_sure', 'talk_sure2', 'talk3', 'talk'], listen: ['listen', 'listen2'], amp: 0.85, chin: -0.03, lean: -0.01 },
  wry: { talk: ['talk_cool', 'talk_calm2', 'talk2'], listen: ['listen_calm', 'listen'], amp: 0.8, tilt: 0.06, lean: -0.02 },
  merry: { talk: ['talk_excited', 'talk_cool', 'talk_calm'], listen: ['listen_excited', 'listen_calm'], amp: 0.95, rate: 1.05, chin: -0.05, open: 0.05 },
  eager: { talk: ['talk_excited', 'talk_excited2', 'talk3', 'talk4'], listen: ['listen_excited', 'listen'], amp: 0.95, rate: 1.1, lean: 0.06 },
  awe: { talk: ['talk_calm', 'talk2', 'talk_calm2'], listen: ['listen', 'listen_calm'], amp: 0.6, rate: 0.85, chin: -0.08, lean: -0.03, open: 0.05 },
  start: { talk: ['talk_excited2', 'talk3'], listen: ['listen_excited'], amp: 0.9, lean: -0.07, shrug: 0.06, chin: -0.05 },
  tense: { talk: ['talk_nervous', 'talk3', 'talk_sure2'], listen: ['listen_nervous', 'listen2'], amp: 0.75, rate: 1.08, shrug: 0.05, open: -0.03, lean: 0.03 },
  urgent: { talk: ['talk_angry2', 'talk_excited2', 'talk_sure', 'talk4'], listen: ['listen_nervous', 'listen'], amp: 1, rate: 1.15, lean: 0.08, shrug: 0.04 },
  fear: { talk: ['talk_nervous', 'talk_angry2'], listen: ['listen_nervous', 'fret'], amp: 0.8, rate: 1.12, shrug: 0.09, open: -0.06, lean: -0.04, chin: 0.05 },
  grave: { talk: ['talk_calm2', 'talk2', 'talk_sad'], listen: ['listen', 'listen_sad'], amp: 0.55, rate: 0.85, chin: 0.04 },
  cold: { talk: ['talk2', 'talk_sure2'], listen: ['listen_angry', 'listen'], amp: 0.4, rate: 0.85, chin: 0.03 },
  sad: { talk: ['talk_sad'], listen: ['listen_sad'], amp: 0.7, rate: 0.82, lean: 0.07, chin: 0.12, shrug: -0.03, round: 0.06 },
  weary: { talk: ['talk_sad', 'talk_calm2'], listen: ['listen_sad', 'listen_calm'], amp: 0.55, rate: 0.8, lean: 0.06, chin: 0.08, shrug: -0.04, round: 0.05 },
  hush: { talk: ['talk_calm2', 'talk2'], listen: ['listen', 'listen_calm'], amp: 0.45, rate: 0.85, lean: 0.08, chin: 0.04, open: -0.03 },
  stern: { talk: ['talk_sure', 'talk_angry2', 'talk_sure2'], listen: ['listen_angry', 'listen'], amp: 0.85, lean: 0.05, chin: 0.04 },
  angry: { talk: ['talk_angry', 'talk_angry2', 'talk_angry2'], listen: ['listen_angry'], amp: 1, rate: 1.1, lean: 0.09, chin: 0.05, shrug: 0.05 },
  scorn: { talk: ['talk_cool', 'talk_angry2', 'talk_sure2'], listen: ['listen_angry', 'listen_calm'], amp: 0.85, lean: -0.05, chin: -0.07, tilt: 0.05 },
  flat: { talk: ['talk2', 'talk_calm2'], listen: ['listen2', 'listen'], amp: 0.45, rate: 0.9 },
};
const OF = { title: 'tell', tell: 'tell', calm: 'calm', firm: 'firm', ask: 'ask', no: 'calm', curious: 'ask', wry: 'wry', joke: 'merry', proud: 'firm', joy: 'merry', eager: 'eager',
  warm: 'warm', awe: 'awe', wonder: 'awe', surprise: 'start', tense: 'tense', urgent: 'urgent', nervous: 'tense', alarm: 'urgent', fear: 'fear', grave: 'grave', dread: 'grave',
  cold: 'cold', sad: 'sad', wistful: 'weary', weary: 'weary', hush: 'hush', stern: 'stern', angry: 'angry', scorn: 'scorn', flat: 'flat' };
export const familyOf = m => OF[m] || 'tell';
// How a listener takes what is said.
export const HEARD = { angry: 'tense', scorn: 'cold', stern: 'tense', merry: 'warm', eager: 'ask', urgent: 'tense', start: 'start', ask: 'tell' };
export const NODDY = new Set(['tell', 'calm', 'warm', 'firm', 'merry', 'eager', 'wry']);

export const GESTURE = { laugh: ['laugh', 'laugh2'], shrug: ['shrug', 'shrug2'], nod: ['nod', 'nod2'], shake: ['shake', 'shake2'] };

// The written direction is not shipped, so lines without a track are read for cues.
export function guessGesture(l) {
  const t = (l?.t || '').trim(); if (!t) return '';
  if (/\b(ha(ha)+|heh|hah)\b/i.test(t)) return 'laugh';
  if (/^(yes|right|exactly|of course|indeed|agreed|that's right|correct|true)\b/i.test(t)) return 'nod';
  if (/^(no|never|impossible|i don't think|not at all)\b/i.test(t)) return 'shake';
  if (/^(who knows|whatever|maybe|perhaps|i suppose|i guess)\b/i.test(t)) return 'shrug';
  if (l.m === 'alarm' || (l.m === 'angry' && t.includes('!'))) return 'shout';
  if (l.m === 'hush') return 'whisper';
  if (l.m === 'weary' || /^(ah|oh|well|alas)[,.…]/i.test(t) && (l.m === 'sad' || l.m === 'wistful')) return 'sigh';
  return '';
}

// ---------------------------------------------------------------- people
const FEMALE = new Set('yan ye dongfang officer2 date say keiko nurse xizi director civ2 xia'.split(' '));
const OLD = new Set('ye father oldding yang garanin collector zhang'.split(' '));
const SOLDIER = new Set('beihai chang wu officer1 officer2 officer3 commander captain colonel dongfang xizi levine crew guo garanin'.split(' '));

// amp scales gestures; rate their tempo; stance is a held carriage of the arms; the rest as in FAMILY.
const BASE = { amp: 1, rate: 1, lean: 0, chin: 0, shrug: 0, open: 0, round: 0, tilt: 0, sway: 1, idle: ['idle', 'idle2', 'idle4'], walk: 'walk' };
const PEOPLE = {
  luoji: { amp: 1.05, lean: -0.02, chin: -0.02, tilt: 0.03, idle: ['loose', 'idle2', 'idle4'], walk: 'walk_cool', talk: ['talk_cool', 'talk_calm2'], sit: 'sit_wait' },
  luoji2: { amp: 0.55, rate: 0.85, lean: 0.11, round: 0.08, chin: -0.06, shrug: -0.02, sway: 0.6, idle: ['listen_sad', 'idle'], walk: 'walk_sad', sit: 'sit' },
  shi: { amp: 1.15, lean: -0.03, open: 0.07, sway: 1.5, chin: -0.03, tilt: 0.04, idle: ['loose', 'fold', 'wait'], stance: 'hips', walk: 'walk_cool', talk: ['talk_cool', 'talk_calm', 'talk3'], sit: 'sit' },
  beihai: { amp: 0.45, rate: 0.9, lean: -0.04, chin: -0.02, sway: 0.4, idle: ['idle3', 'idle'], stance: 'behind', walk: 'walk2', sit: 'sit3' },
  chang: { amp: 0.6, rate: 0.9, lean: -0.03, sway: 0.5, idle: ['idle', 'idle3'], stance: 'behind', walk: 'walk2' },
  wu: { amp: 0.8, lean: 0.01, idle: ['idle2', 'listen'], stance: 'behind' },
  say: { amp: 0.7, rate: 0.92, lean: -0.03, chin: -0.03, sway: 0.5, idle: ['idle', 'idle3'], stance: 'clasp', talk: ['talk_sure', 'talk_calm', 'present'] },
  dongfang: { amp: 0.7, lean: -0.03, sway: 0.6, idle: ['idle', 'idle3'], stance: 'behind', talk: ['talk_sure2', 'talk2'] },
  yan: { amp: 0.75, rate: 0.92, tilt: 0.05, open: -0.02, idle: ['idle2', 'idle4', 'listen_calm'], stance: 'clasp', talk: ['talk_calm', 'talk2'] },
  ye: { amp: 0.5, rate: 0.75, lean: 0.13, round: 0.09, chin: -0.08, sway: 0.5, idle: ['idle3', 'idle'], stance: 'clasp', walk: 'walk_slow', talk: ['talk_calm2', 'talk2'] },
  breaker: { amp: 0.9, lean: 0.04, round: 0.04, chin: 0.03, tilt: 0.05, idle: ['idle4', 'wait'], talk: ['talk_cool', 'talk_sure2'] },
  hines: { amp: 0.9, lean: -0.02, chin: -0.03, idle: ['idle', 'think', 'idle2'], talk: ['talk4', 'talk_sure', 'present'] },
  hines2: { amp: 0.5, rate: 0.8, lean: 0.12, round: 0.08, chin: 0.06, shrug: -0.03, sway: 0.6, idle: ['listen_sad'], walk: 'walk_sad' },
  evans: { amp: 0.6, rate: 0.85, lean: -0.02, sway: 0.5, idle: ['idle3'], stance: 'behind' },
  tyler: { amp: 0.8, lean: 0.02, idle: ['idle2', 'think'] },
  diaz: { amp: 1.1, open: 0.08, lean: -0.03, chin: -0.04, idle: ['fold', 'idle'], talk: ['talk_sure', 'talk_angry2', 'talk3'] },
  kent: { amp: 0.7, lean: -0.02, idle: ['fold', 'idle3'], stance: 'clasp' },
  keiko: { amp: 0.75, lean: -0.02, idle: ['idle', 'think'] },
  ding: { amp: 1.1, lean: -0.02, idle: ['loose', 'idle2'], talk: ['talk_cool', 'talk4', 'talk_calm'] },
  oldding: { amp: 0.85, rate: 0.85, lean: 0.07, round: 0.05, chin: -0.05, idle: ['loose'], walk: 'walk_slow', talk: ['talk_cool', 'talk_calm'] },
  xiaoming: { amp: 1.2, rate: 1.08, idle: ['wait', 'loose'], walk: 'walk_cool', talk: ['talk_excited', 'talk_cool', 'talk3'] },
  emperor: { amp: 0.8, rate: 0.85, lean: -0.05, chin: -0.06, open: 0.08, stance: 'behind', idle: ['idle3'] },
  allen: { amp: 1, idle: ['idle2', 'think'], talk: ['talk4', 'talk3'] },
  ringier: { amp: 0.95, idle: ['think', 'idle'], talk: ['talk4', 'present'] },
  xia: { amp: 1.1, rate: 1.15, sway: 1.4, idle: ['idle2', 'idle4'], walk: 'walk_fast', child: true },
  assassin: { amp: 0.5, sway: 0.4, idle: ['idle3'] },
};

export function persona(id, def) {
  const body = (def?.name || id || '').replace(/_s$/, ''), who = (id || body).replace(/_s$/, '');
  const form = def?.rec?.form || '';
  const f = form ? form[0] === 'f' || (form === 'child' && FEMALE.has(who)) : FEMALE.has(who) || FEMALE.has(body);
  const p = { ...BASE, id: who, f, suit: /_s$|^eva$/.test(def?.name || id || ''), seed: hashStr(who) };
  if (SOLDIER.has(who)) Object.assign(p, { amp: 0.7, lean: -0.03, sway: 0.6, idle: ['idle', 'idle3'], stance: 'behind', walk: 'walk2' });
  if (OLD.has(who)) Object.assign(p, { amp: 0.8, rate: 0.88, lean: 0.06, round: 0.04, chin: -0.03, walk: 'walk_slow' });
  Object.assign(p, PEOPLE[body] || PEOPLE[who] || {});
  if (/bulk|heavy|full/.test(form)) p.open += 0.05;
  if (p.suit) { p.open += 0.12; p.amp *= 0.75; p.rate *= 0.85; }
  return p;
}

// Pick a take for a speaker, avoiding the one just used.
export function pickTalk(lib, who, mood, r, last, energy = 0.5) {
  const fam = FAMILY[familyOf(mood)], name = n => (who.f && lib.has(n + '_f') ? n + '_f' : n);
  let list = fam.talk.filter(n => !(who.f && !lib.has(n + '_f')));
  if (who.talk && (fam === FAMILY.tell || fam === FAMILY.calm || fam === FAMILY.ask || fam === FAMILY.wry)) list = [...who.talk, ...who.talk, ...list];
  list = list.map(name).filter(n => lib.has(n));
  if (!list.length) return 'talk';
  const fresh = list.filter(n => n !== last); if (fresh.length) list = fresh;
  // livelier speech leans toward livelier takes
  const w = list.map(n => { const e = lib.clip(n).e ?? 0.6; return Math.exp(-Math.abs(Math.log(e / (0.35 + energy * 0.6))) * 0.8); });
  let x = r() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) if ((x -= w[i]) <= 0) return list[i];
  return list[0];
}

// The shape of a spoken line: loudness over time and the beats that deserve a gesture.
const shapes = new WeakMap();
export function shapeOf(track, text = '', dur = 0) {
  const key = track || null;
  if (key && shapes.has(key)) return shapes.get(key);
  const hz = 20; let e;
  if (track?.d?.length) {
    const n = Math.max(1, Math.ceil(track.d.length / track.hz * hz)); e = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i / hz * track.hz), b = Math.max(a + 1, Math.floor((i + 1) / hz * track.hz)); let s = 0;
      for (let j = a; j < b && j < track.d.length; j++) s += (track.d[j] & 15) / 15;
      e[i] = s / (b - a);
    }
  } else {
    // no recording: syllables guessed from the words, with pauses at punctuation
    const words = text.split(/\s+/).filter(Boolean), out = [];
    for (const w of words) {
      const syl = Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length), stress = w.length > 5 ? 0.9 : 0.55;
      for (let k = 0; k < syl; k++) out.push(stress * 0.6, k ? stress * 0.7 : stress, stress * 0.8, 0.3);
      out.push(0.1); if (/[,;:—]$/.test(w)) out.push(0, 0, 0, 0, 0); if (/[.!?…]$/.test(w)) for (let k = 0; k < 9; k++) out.push(0);
    }
    if (!out.length) for (let i = 0; i < 60; i++) out.push(0.5 + 0.3 * Math.sin(i * 0.9));
    if (dur > 0) { const n = Math.max(1, Math.round(dur * hz)); e = Float32Array.from({ length: n }, (_, i) => out[Math.floor(i / n * out.length)]); } else e = Float32Array.from(out);
  }
  const n = e.length, sm = new Float32Array(n), slow = new Float32Array(n);
  const blur = (dst, r) => { let acc = 0; const cs = new Float32Array(n + 1); for (let i = 0; i < n; i++) cs[i + 1] = (acc += e[i]); for (let i = 0; i < n; i++) { const a = Math.max(0, i - r), b = Math.min(n, i + r + 1); dst[i] = (cs[b] - cs[a]) / (b - a); } };
  blur(sm, 2); blur(slow, 8);
  let top = 0.05, sum = 0; for (let i = 0; i < n; i++) { top = Math.max(top, sm[i]); sum += sm[i]; }
  const beats = [];
  for (let i = 2; i < n - 2; i++) if (sm[i] > top * 0.55 && sm[i] >= sm[i - 1] && sm[i] > sm[i + 1] && sm[i] - slow[i] > top * 0.08 && (!beats.length || i / hz - beats[beats.length - 1] > 0.45)) beats.push(i / hz);
  for (let i = 0; i < n; i++) { sm[i] /= top; slow[i] = Math.min(1, slow[i] / top * 1.4); }
  const s = { hz, e: sm, slow, beats, dur: n / hz, level: Math.min(1, sum / n * 2.2) };
  if (key) shapes.set(key, s);
  return s;
}
export const curve = (s, c, t) => { const a = s[c], f = t * s.hz; if (f < 0 || f >= a.length - 1) return 0; const i = f | 0; return a[i] + (a[i + 1] - a[i]) * (f - i); };
