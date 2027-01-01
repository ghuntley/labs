// Saved record, scoring and device preferences.
import { storage, read } from '../../progress.js';

export const MAX_SCORE = 100000;
const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const KEYS = ['best', 'wins', 'games', 'live', 'kills', 'mates'];
// `mates` is a bitmask of the pieces you have won with.
export const records = {
  initial: { best: 0, wins: 0, games: 0, live: 0, kills: 0, mates: 0 },
  legacy: () => null,
  valid: d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === KEYS.length && KEYS.every(k => Object.hasOwn(d, k)) &&
    int(d.best, 0, MAX_SCORE) && int(d.games, 0, 1e6) && int(d.wins, 0, d.games) && int(d.live, 0, d.wins) && int(d.kills, 0, 1e8) && int(d.mates, 0, 31),
  describe: d => `${d.wins} wins in ${d.games} matches · ${d.live} live · ${mastery(d)}/5 pieces mastered · best ${d.best.toLocaleString('en-US')}`,
};
export const mastery = d => [0, 1, 2, 3, 4].filter(i => d.mates & (1 << i)).length;
export const RANKS = [[0, 'Novice'], [1, 'Club Player'], [3, 'Candidate'], [6, 'Expert'], [10, 'Master'], [20, 'Grandmaster']];
export const rankOf = d => RANKS.filter(r => d.wins >= r[0]).pop()[1];

const MULT = [0.6, 1, 1.5, 2.2];
export function score({ won, t, h, st, level, reason }) {
  let s = h.kills * 300 + h.assists * 150 + h.lh * 15 - h.deaths * 100 + (st ? st[0] / 20 + st[1] / 5 + st[2] / 20 + st[3] * 50 : 0);
  s = Math.max(0, s);
  if (won) s += 4000 + Math.max(0, 720 - t) * 8 + (reason === 'mate' ? 1000 : 0); else s *= 0.4;
  return Math.max(0, Math.min(MAX_SCORE, Math.round(s * (MULT[level] ?? 1))));
}
export function fold(d, r) {
  const o = { ...d };
  o.games = Math.min(1e6, d.games + 1);
  if (r.won) { o.wins = Math.min(o.games, d.wins + 1); o.mates = d.mates | (1 << r.hero); if (r.online) o.live = Math.min(o.wins, d.live + 1); }
  if (r.ranked) o.best = Math.max(d.best, r.score);
  o.kills = Math.min(1e8, d.kills + r.kills);
  return o;
}

export const ACTIONS = {
  a0: ['Ability 1', 'KeyQ'], a1: ['Ability 2', 'KeyW'], a2: ['Ability 3', 'KeyE'], a3: ['Ultimate', 'KeyR'], gambit: ['Gambit move', 'Space'],
  attack: ['Attack nearest / attack-move', 'KeyA'], stop: ['Stop', 'KeyS'], i0: ['Use item 1', 'Digit1'], i1: ['Use item 2', 'Digit2'], i2: ['Use item 3', 'Digit3'],
  recall: ['Recall', 'KeyF'], shop: ['Shop', 'KeyB'], buy: ['Quick buy', 'KeyT'], ping: ['Ping', 'KeyG'], scores: ['Scoreboard', 'Tab'], center: ['Centre camera', 'KeyC'],
};
export const keyName = c => (!c ? '—' : c === 'Space' ? 'Space' : c.replace(/^Key|^Digit/, '').replace('Backquote', '`'));

const DEFAULTS = {
  hero: 0, level: 0, side: 0, music: 0.55, sfx: 0.8, muted: false, shake: 0.7, flash: 0.8, quality: 'auto', palette: 'standard', ui: 1,
  quickCast: true, leftMove: true, autoLearn: true, autoBuy: false, assistAim: true, hints: true, tutorial: true, captions: false, haptics: true,
  numbers: true, tiles: true, fog: true, speed: 1, assist: false, keys: {},
};
const PKEY = 'chess-dota.prefs-v1';
export function loadPrefs() {
  const p = { ...DEFAULTS, keys: {} }, s = read(PKEY);
  if (s && typeof s === 'object') for (const k in DEFAULTS) if (typeof s[k] === typeof DEFAULTS[k] && s[k] !== null) p[k] = s[k];
  if (!int(p.hero, 0, 5)) p.hero = 0; if (!int(p.level, 0, 3)) p.level = 0; if (!int(p.side, 0, 1)) p.side = 0;
  for (const k of ['music', 'sfx', 'shake', 'flash']) p[k] = Math.min(1, Math.max(0, p[k] || 0));
  p.ui = Math.min(1.3, Math.max(0.8, p.ui || 1)); if (![0.7, 0.85, 1].includes(p.speed)) p.speed = 1;
  if (!s && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { p.shake = 0; p.flash = 0.3; }
  return p;
}
export const savePrefs = p => storage.set(PKEY, JSON.stringify(p));
export const keyFor = (p, a) => (typeof p.keys[a] === 'string' ? p.keys[a] : ACTIONS[a][1]);
