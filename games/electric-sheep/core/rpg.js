// The hunter's sheet: experience, aptitudes, perks, conscience, money and livestock.
import { clamp } from './rng.js';

export const STATS = {
  eye: { name: 'Eye', desc: 'Read faces and traces. Steadies the needles and spots hidden details.' },
  nerve: { name: 'Nerve', desc: 'Hold a room. Subjects give you more questions and rattle less.' },
  heart: { name: 'Heart', desc: 'Reach people. Opens gentler lines and calms a frightened subject.' },
  hand: { name: 'Hand', desc: 'Draw, drive and climb. Wider windows in a standoff.' },
};
export const STAT_IDS = Object.keys(STATS);

export const PERKS = [
  { id: 'caliper', name: 'Caliper', desc: 'The chart prints the onset time of every response.', lvl: 2 },
  { id: 'rapport', name: 'Easy Manner', desc: 'One extra Reassure in every interview.', lvl: 2 },
  { id: 'lean', name: 'Lean In', desc: 'One extra Press, and pressing angers less.', lvl: 2 },
  { id: 'filter', name: 'Clean Signal', desc: 'Agitation adds half as much noise to the trace.', lvl: 3 },
  { id: 'tells', name: 'Cold Reader', desc: 'Shows a subject\'s involuntary tells as they answer.', lvl: 3 },
  { id: 'quick', name: 'Quick Draw', desc: 'Standoff windows are 30% wider.', lvl: 3 },
  { id: 'haggle', name: 'Haggler', desc: 'Sidney\'s dealers knock 15% off every animal.', lvl: 4 },
  { id: 'patient', name: 'Long Form', desc: 'Two extra questions in every interview.', lvl: 4 },
  { id: 'second', name: 'Second Opinion', desc: 'Once per interview, the department checks one of your marks.', lvl: 5 },
  { id: 'fusion', name: 'Open Hands', desc: 'Mercer\'s hill is kinder: fewer stones find you.', lvl: 5 },
];

export const ANIMALS = [
  { id: 'rat', name: 'Fancy rat', model: null, price: 25, note: 'Full grown. Lives in a pocket.' },
  { id: 'chicken', name: 'Rhode Island hen', model: 'chicken', price: 400, note: 'Lays most weeks. Graveson keeps one.' },
  { id: 'rabbit', name: 'Rabbit', model: 'rabbit', price: 600, note: 'Soft, nervous, long-lived indoors.' },
  { id: 'squirrel', name: 'Grey squirrel', model: 'squirrel', price: 750, note: 'Needs a wheel. Runs all day and gets nowhere.' },
  { id: 'cat', name: 'Tabby cat', model: 'cat', price: 900, note: 'A domestic pet. Barbour suggested it.' },
  { id: 'sheep', name: 'Suffolk sheep', model: 'sheep', price: 2500, note: 'What Groucho was. Check the hay for wire.' },
  { id: 'goat', name: 'Nubian goat', model: 'goat', price: 3000, note: 'Black, descended from sacred stock.' },
  { id: 'donkey', name: 'Donkey', model: 'donkey', price: 3500, note: 'Sacred to Mercer, after the toad.' },
  { id: 'raccoon', name: 'Raccoon', model: 'raccoon', price: 4000, note: 'Clever hands. Needs a stout latch.' },
  { id: 'horse', name: 'Percheron mare', model: 'horse', price: 8000, note: 'Listed in italics. Found through a private seller.' },
  { id: 'ostrich', name: 'Ostrich', model: 'ostrich', price: 30000, note: 'Fresh from a Cleveland zoo. Priced accordingly.' },
];

export const MOODS = [
  { code: 3, name: 'The desire to dial', desc: 'Stimulates the wish to dial something else.', fx: {} },
  { code: 481, name: 'Awareness of manifold possibilities', desc: '+1 Heart for the day.', fx: { heart: 1 } },
  { code: 888, name: 'The desire to watch television', desc: 'Whatever is on. No practical benefit.', fx: {} },
  { code: 594, name: 'Pleased acknowledgment', desc: 'Of another\'s superior wisdom. +1 Nerve.', fx: { nerve: 1 } },
  { code: 382, name: 'Contentment', desc: 'Despair, heard but not felt. Subjects rattle less.', fx: { calm: 1 } },
  { code: 104, name: 'Easy contentment', desc: 'A settled, unhurried warmth. +1 Heart, +1 patience.', fx: { heart: 1, patience: 1 } },
  { code: 670, name: 'Long deserved peace', desc: 'Rest at last. +1 Nerve.', fx: { nerve: 1 } },
  { code: 276, name: 'Businesslike attitude', desc: '+1 Eye for the day.', fx: { eye: 1 } },
  { code: 517, name: 'Creative and fresh', desc: '+1 Hand for the day.', fx: { hand: 1 } },
];

export const MAX_LEVEL = 10;
export const xpFor = lvl => (lvl <= 1 ? 0 : Math.round(120 * (lvl - 1) ** 1.45 / 10) * 10);
export function levelOf(xp) { let l = 1; while (l < MAX_LEVEL && xp >= xpFor(l + 1)) l++; return l; }

export function newSheet() {
  return { xp: 0, st: [1, 1, 1, 1], pts: 2, perks: 0, cash: 600, emp: 0, pets: 0, mood: 0, flags: [], ch: 1, done: 0, kills: 0, right: 0, judged: 0, best: 0, grades: '', seen: '' };
}

export const hasPerk = (s, id) => !!(s.perks & (1 << PERKS.findIndex(p => p.id === id)));
export const owns = (s, id) => !!(s.pets & (1 << ANIMALS.findIndex(a => a.id === id)));
export const moodOf = s => MOODS.find(m => m.code === s.mood);

export function stat(s, id) { return s.st[STAT_IDS.indexOf(id)] + (moodOf(s)?.fx[id] || 0); }

export function gainXp(s, n) {
  const before = levelOf(s.xp); s.xp = clamp(Math.round(s.xp + n), 0, 999999);
  const after = levelOf(s.xp); s.pts = Math.min(40, s.pts + (after - before));
  return after - before;
}
export function raise(s, id) {
  const i = STAT_IDS.indexOf(id);
  if (i < 0 || s.pts <= 0 || s.st[i] >= 8) return false;
  s.st[i]++; s.pts--; return true;
}
export const perkSlots = s => Math.max(0, Math.floor(levelOf(s.xp) / 2)) ;
export const perksTaken = s => PERKS.filter(p => hasPerk(s, p.id)).length;
export function takePerk(s, id) {
  const i = PERKS.findIndex(p => p.id === id);
  if (i < 0 || hasPerk(s, id) || levelOf(s.xp) < PERKS[i].lvl || perksTaken(s) >= perkSlots(s)) return false;
  s.perks |= 1 << i; return true;
}
export const price = (s, a) => Math.round(a.price * (hasPerk(s, 'haggle') ? 0.85 : 1));
export function buy(s, id) {
  const i = ANIMALS.findIndex(a => a.id === id), a = ANIMALS[i];
  if (!a || owns(s, id) || s.cash < price(s, a)) return false;
  s.cash -= price(s, a); s.pets |= 1 << i; return true;
}
export function grant(s, id) { const i = ANIMALS.findIndex(a => a.id === id); if (i >= 0) s.pets |= 1 << i; }
export function take(s, id) { const i = ANIMALS.findIndex(a => a.id === id); if (i >= 0) s.pets &= ~(1 << i); }
export const addCash = (s, n) => { s.cash = clamp(Math.round(s.cash + n), 0, 9999999); };
export const feel = (s, n) => { s.emp = clamp(s.emp + n, -20, 20); };
export const flag = (s, f) => s.flags.includes(f);
export function setFlag(s, f, on = true) {
  const i = s.flags.indexOf(f);
  if (on && i < 0 && s.flags.length < 90) s.flags.push(f);
  if (!on && i >= 0) s.flags.splice(i, 1);
}

export function conscience(e) {
  return e >= 10 ? 'Fused' : e >= 5 ? 'Tender' : e >= 2 ? 'Stirred' : e > -2 ? 'Professional' : e > -5 ? 'Detached' : e > -10 ? 'Hardened' : 'Hollow';
}

// Modifiers handed to an interview.
export function interviewMods(s, assist = false) {
  const eye = stat(s, 'eye'), nerve = stat(s, 'nerve'), heart = stat(s, 'heart'), m = moodOf(s)?.fx || {};
  return {
    patience: Math.floor(nerve / 3) + (hasPerk(s, 'patient') ? 2 : 0) + (m.patience || 0) + (assist ? 2 : 0),
    heatMul: Math.max(0.5, 1 - nerve * 0.05 - (hasPerk(s, 'lean') ? 0.15 : 0) - (m.calm ? 0.15 : 0)),
    calm: Math.max(0.35, 1 - eye * 0.07) * (hasPerk(s, 'filter') ? 0.5 : 1),
    gain: 1 + eye * 0.03,
    reassure: Math.floor(heart / 3) + (hasPerk(s, 'rapport') ? 1 : 0),
    press: hasPerk(s, 'lean') ? 1 : 0,
    steady: eye >= 4 ? 1 : 0,
    flags: s.flags,
  };
}

// A deterministic aptitude check: no dice, the sheet either reaches or it does not.
export const passes = (s, id, dc) => stat(s, id) >= dc;

// ------------------------------------------------------------------ persistence
const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const KEYS = Object.keys(newSheet());
export function validSheet(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
  if (Object.keys(d).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(d, k))) return false;
  return int(d.xp, 0, 999999) && Array.isArray(d.st) && d.st.length === 4 && d.st.every(v => int(v, 1, 8)) && int(d.pts, 0, 40) &&
    int(d.perks, 0, (1 << PERKS.length) - 1) && int(d.cash, 0, 9999999) && int(d.emp, -20, 20) && int(d.pets, 0, (1 << ANIMALS.length) - 1) &&
    (d.mood === 0 || MOODS.some(m => m.code === d.mood)) && Array.isArray(d.flags) && d.flags.length <= 90 && d.flags.every(f => typeof f === 'string' && /^[a-z0-9_]{1,14}$/.test(f)) &&
    int(d.ch, 1, 23) && int(d.done, 0, (1 << 22) - 1) && int(d.kills, 0, 99999) && int(d.right, 0, 99999) && int(d.judged, 0, 99999) && int(d.best, 0, 9999999) &&
    typeof d.grades === 'string' && /^[SABCD-]{0,24}$/.test(d.grades) && typeof d.seen === 'string' && /^[0-9a-f]{0,64}$/.test(d.seen);
}
export const clone = s => JSON.parse(JSON.stringify(s));
export const sameSheet = (a, b, skip = []) => KEYS.every(k => skip.includes(k) || JSON.stringify(a[k]) === JSON.stringify(b[k]));
// What a shift at the checkpoint added to a sheet, or null when anything else changed.
export function earned(from, to) {
  if (!sameSheet(from, to, ['xp', 'pts', 'cash', 'best']) || to.xp < from.xp || to.cash < from.cash) return null;
  return [to.xp - from.xp, to.cash - from.cash, to.best];
}

// A sheet fit for jumping straight into a later chapter.
export function sheetFor(ch) {
  const s = newSheet();
  if (ch <= 1) return s;
  gainXp(s, (ch - 1) * 110);
  for (let i = 0; s.pts > 0 && i < 40; i++) raise(s, STAT_IDS[i % 4]);
  const kills = ch > 19 ? 6 : ch > 12 ? 3 : ch > 11 ? 2 : ch > 8 ? 1 : 0;
  s.kills = kills; s.cash += kills * 1000 - (ch > 15 ? 3000 : 0); s.cash = Math.max(s.cash, 200);
  if (ch > 15 && ch <= 20) grant(s, 'goat');
  s.ch = ch; s.done = (1 << (ch - 1)) - 1;
  return s;
}

// Edits the player makes from the case file. Logged so a resumed chapter replays them.
export function edit(s, [op, id]) {
  if (op === 'raise') return raise(s, id);
  if (op === 'perk') return takePerk(s, id);
  if (op === 'buy') return buy(s, id);
  if (op === 'earn') { gainXp(s, id[0]); addCash(s, id[1]); s.best = Math.max(s.best, id[2]); return true; }
  return false;
}
