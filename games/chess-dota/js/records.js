// Saved progress, scoring and device preferences.
import { storage, read } from '../../progress.js';
import { LADDER, OPENINGS, TITLES, MAX_SCORE, MIN_RATING, MAX_RATING, validV1, validV2, freshRecord, starsFor } from '../core/ladder.js';

export { MAX_SCORE };
export const BOARD = 'ladder-v1';
const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
// `mates` is a bitmask of the pieces you have won with.
// Migration: a schema 1 record keeps its wins, captures and mastered pieces.
// The ladder and the best score start fresh; the next result saves schema 2.
export const upgrade = d => (validV1(d) ? { ...freshRecord(), ...d, best: 0 } : d);
export const records = {
  initial: freshRecord(),
  legacy: () => null,
  version: d => (validV1(d) ? 1 : 2),
  valid: d => validV2(d) || validV1(d),
  describe: raw => { const d = upgrade(raw); return `${TITLES[d.rung]} · ${d.rung}/${LADDER.length} rivals beaten · ${totalStars(d)} stars · ${d.wins} wins in ${d.games}${d.rated ? ` · live rating ${d.rating}` : ''}`; },
};
export const mastery = d => [0, 1, 2, 3, 4].filter(i => d.mates & (1 << i)).length;
export const totalStars = d => d.stars.reduce((a, b) => a + b, 0);
export const titleOf = d => TITLES[d.rung];
// The rival waiting for you, or the last one once the ladder is cleared.
export const current = d => Math.min(d.rung, LADDER.length - 1);
export const unlocked = (d, i) => int(i, 0, LADDER.length - 1) && i <= d.rung;
export const hasOpening = (d, i) => !!OPENINGS[i] && OPENINGS[i].need <= d.rung;

export function score({ won, t, left = 0, h, st, stage = -1, reason }) {
  let s = h.kills * 300 + h.assists * 150 + h.lh * 20 - h.deaths * 120 + (st ? st[0] / 15 + st[1] / 4 + st[2] / 15 + st[3] * 60 + (st[4] || 0) * 20 : 0);
  s = Math.max(0, s);
  if (won) s += 3000 + Math.max(0, 300 - t) * 10 + left * 10 + (reason === 'mate' ? 1500 : 0); else s *= 0.4;
  return Math.max(0, Math.min(MAX_SCORE, Math.round(s * (stage >= 0 ? 0.7 + stage * 0.2 : 1))));
}

// Elo change for one rated live match against an even field.
export const ratingStep = (d, won) => (d.rated < 10 ? 24 : 16) * (won ? 1 : -1);

// Which rung a win counts toward. Solo, only unlocked rivals can be met. In a
// friend's court, beating a stronger rival counts as beating your current one.
export const creditFor = (d, stage, coop) => (stage >= 0 && stage < LADDER.length ? (coop ? Math.min(stage, d.rung) : unlocked(d, stage) ? stage : -1) : -1);

// Fold one finished match into the record. Only beating the current rival climbs the ladder.
export function fold(raw, r) {
  const d = upgrade(raw), o = { ...d, stars: [...d.stars] };
  o.games = Math.min(1e6, d.games + 1);
  if (r.won) { o.wins = Math.min(o.games, d.wins + 1); o.mates = d.mates | (1 << r.hero); if (r.online) o.live = Math.min(o.wins, d.live + 1); }
  if (r.ranked) o.best = Math.max(d.best, r.score);
  o.kills = Math.min(1e8, d.kills + r.kills);
  const i = creditFor(d, r.stage ?? -1, r.coop);
  if (r.won && unlocked(d, i)) {
    if (i === d.rung) o.rung = d.rung + 1;
    o.stars[i] = Math.max(d.stars[i], starsFor(r.stage, true, r.reason, r.t ?? 1e9));
  }
  if (r.rated) { o.rating = Math.max(MIN_RATING, Math.min(MAX_RATING, d.rating + ratingStep(d, r.won))); o.rated = Math.min(o.games, d.rated + 1); }
  return o;
}

export const ACTIONS = {
  a0: ['Ability 1', 'KeyQ'], a1: ['Ability 2', 'KeyW'], a2: ['Ability 3', 'KeyE'], a3: ['Ultimate', 'KeyR'], gambit: ['Gambit move', 'Space'],
  attack: ['Attack nearest / attack-move', 'KeyA'], stop: ['Stop', 'KeyS'], i0: ['Use item 1', 'Digit1'], i1: ['Use item 2', 'Digit2'], i2: ['Use item 3', 'Digit3'],
  recall: ['Recall', 'KeyF'], shop: ['Shop', 'KeyB'], buy: ['Quick buy', 'KeyT'], ping: ['Ping', 'KeyG'], scores: ['Scoreboard', 'Tab'], center: ['Centre camera', 'KeyC'],
};
export const keyName = c => (!c ? '—' : c === 'Space' ? 'Space' : c.replace(/^Key|^Digit/, '').replace('Backquote', '`'));

const DEFAULTS = {
  hero: 0, opening: 0, side: 0, music: 0.55, sfx: 0.8, muted: false, shake: 0.7, flash: 0.8, quality: 'auto', palette: 'standard', ui: 1,
  quickCast: true, leftMove: true, autoLearn: true, autoBuy: false, assistAim: true, hints: true, tutorial: true, captions: false, haptics: true,
  numbers: true, tiles: true, fog: true, speed: 1, assist: false, keys: {},
};
const PKEY = 'chess-dota.prefs-v1';
export function loadPrefs() {
  const p = { ...DEFAULTS, keys: {} }, s = read(PKEY);
  if (s && typeof s === 'object') for (const k in DEFAULTS) if (typeof s[k] === typeof DEFAULTS[k] && s[k] !== null) p[k] = s[k];
  if (!int(p.hero, 0, 5)) p.hero = 0; if (!int(p.opening, 0, OPENINGS.length - 1)) p.opening = 0; if (!int(p.side, 0, 1)) p.side = 0;
  for (const k of ['music', 'sfx', 'shake', 'flash']) p[k] = Math.min(1, Math.max(0, p[k] || 0));
  p.ui = Math.min(1.3, Math.max(0.8, p.ui || 1)); if (![0.7, 0.85, 1].includes(p.speed)) p.speed = 1;
  if (!s && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { p.shake = 0; p.flash = 0.3; }
  return p;
}
export const savePrefs = p => storage.set(PKEY, JSON.stringify(p));
export const keyFor = (p, a) => (typeof p.keys[a] === 'string' ? p.keys[a] : ACTIONS[a][1]);
