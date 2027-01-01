// Saved record, scoring, the Gauntlet ladder and device preferences.
import { storage, read } from '../../progress.js';

export const MAX_SCORE = 100000;
// Six rivals of rising strength. Beating one unlocks the next.
export const LADDER = [
  { name: 'Bosun Hale', faction: 2, map: 0, level: 0, style: 'balanced', line: 'A cheerful smuggler with more sail than sense.' },
  { name: 'Warden Ostra', faction: 1, map: 2, level: 1, style: 'boom', line: 'She grows her reef slowly, then all at once.' },
  { name: 'Castellan Vey', faction: 0, map: 1, level: 1, style: 'tech', line: 'Holds the ring and waits for his Colossi.' },
  { name: 'Corsair Queen Ishra', faction: 2, map: 0, level: 2, style: 'rush', line: 'Strikes before your walls are warm.' },
  { name: 'The Thornmother', faction: 1, map: 1, level: 2, style: 'balanced', line: 'Every tide is her tide.' },
  { name: 'Solararch Aurel', faction: 0, map: 2, level: 3, style: 'balanced', line: 'The last light of the old empire. Undefeated.' },
];

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const KEYS = ['best', 'wins', 'games', 'pvp', 'ladder', 'kills'];
export const records = {
  initial: { best: 0, wins: 0, games: 0, pvp: 0, ladder: 0, kills: 0 },
  legacy: () => null,
  valid: d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === KEYS.length &&
    KEYS.every(k => Object.hasOwn(d, k)) && int(d.best, 0, MAX_SCORE) && int(d.games, 0, 1e6) && int(d.wins, 0, d.games) &&
    int(d.pvp, 0, 1e6) && int(d.ladder, 0, 6) && int(d.kills, 0, 1e8),
  describe: d => `${d.wins} wins in ${d.games} battles · ${d.pvp} live wins · Gauntlet ${d.ladder}/6 · Best ${d.best.toLocaleString('en-US')}`,
};

export const LEVEL_MULT = [0.5, 1, 1.6, 2.5];
export function score({ won, t, stats, level, reason }) {
  if (!stats) return 0;
  let s = stats.kills * 20 + stats.razed * 150 + stats.caps * 100 + Math.min(2000, stats.mined / 10);
  if (won) s += 3000 + Math.max(0, 900 - t) * 6 + (reason === 'citadel' ? 1000 : 0);
  else s *= 0.3;
  return Math.max(0, Math.min(MAX_SCORE, Math.round(s * (LEVEL_MULT[level] ?? 1))));
}
export function fold(d, r) {
  const o = { ...d };
  o.games = Math.min(1e6, d.games + 1);
  if (r.won) o.wins = Math.min(o.games, d.wins + 1);
  if (r.won && r.online) o.pvp = Math.min(1e6, d.pvp + 1);
  if (r.ranked) o.best = Math.max(d.best, r.score);
  if (r.won && r.ladder === d.ladder && d.ladder < 6) o.ladder = d.ladder + 1;
  o.kills = Math.min(1e8, d.kills + (r.kills || 0));
  return o;
}

export const ACTIONS = {
  up: ['Pan up', 'KeyW'], down: ['Pan down', 'KeyS'], left: ['Pan left', 'KeyA'], right: ['Pan right', 'KeyD'],
  army: ['Select army', 'KeyQ'], attack: ['Attack-move', 'KeyE'], retreat: ['Fall back', 'KeyR'], hold: ['Hold ground', 'KeyF'], stop: ['Stop', 'KeyG'],
  home: ['Go to Citadel', 'KeyH'], alert: ['Jump to alert', 'Space'], idle: ['Next idle unit', 'Tab'],
  p0: ['Power 1', 'KeyZ'], p1: ['Power 2', 'KeyX'], p2: ['Power 3', 'KeyC'], p3: ['Power 4', 'KeyV'],
  t1: ['Train Guard', 'KeyT'], t2: ['Train Striker', 'KeyY'], t3: ['Train Lancer', 'KeyU'], t4: ['Train Siege', 'KeyI'], t5: ['Train Champion', 'KeyO'],
};
export const keyName = c => !c ? '—' : c.replace(/^Key|^Digit/, '').replace('Backquote', '`');

const DEFAULTS = {
  music: 0.6, sfx: 0.8, muted: false, shake: 0.7, flash: 0.8, quality: 'auto', palette: 'standard', ui: 1,
  edgePan: true, panSpeed: 1, engage: 'smart', steward: 1, hints: true, captions: false, bars: 'auto', haptics: true,
  speed: 1, assist: false, faction: 0, enemy: 3, level: 0, map: 0, keys: {}, tutorial: true,
};
const PKEY = 'rts-revival.prefs-v1';
export function loadPrefs() {
  const p = { ...DEFAULTS, keys: {} };
  const s = read(PKEY);
  if (s && typeof s === 'object') for (const k in DEFAULTS) if (typeof s[k] === typeof DEFAULTS[k] && s[k] !== null) p[k] = s[k];
  for (const [k, n] of [['faction', 3], ['enemy', 3], ['level', 3], ['map', 3], ['steward', 2]]) if (!int(p[k], 0, n)) p[k] = DEFAULTS[k];
  if (!s && matchMedia?.('(prefers-reduced-motion: reduce)').matches) { p.shake = 0; p.flash = 0.3; }
  return p;
}
export function savePrefs(p) { storage.set(PKEY, JSON.stringify(p)); }
export const keyFor = (p, a) => (typeof p.keys[a] === 'string' ? p.keys[a] : ACTIONS[a][1]);
