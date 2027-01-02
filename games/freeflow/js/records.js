// Saved records, grading and device preferences.

export const MAX_SCORE = 9_999_999;
export const BOARDS = { 'duel-v1': 'Goku vs Frieza', 'ginyu-v1': 'The Ginyu Force', 'juniors-v1': 'Cell Juniors', 'endless-v1': 'Endless assault' };
const BEST = { 'duel-v1': 'duel', 'ginyu-v1': 'ginyu', 'juniors-v1': 'juniors', 'endless-v1': 'endless' };
const LIMITS = { duel: MAX_SCORE, ginyu: MAX_SCORE, juniors: MAX_SCORE, endless: MAX_SCORE, cleared: 7, combo: 99999, kos: 1e8, wins: 1e7, runs: 1e7, liveWins: 1e7, liveWaves: 1e7 };
const int = (n, hi) => Number.isSafeInteger(n) && n >= 0 && n <= hi;
const fmt = n => n.toLocaleString('en-US');

export const records = {
  initial: Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0])),
  legacy: () => null,
  valid: d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === Object.keys(LIMITS).length && Object.entries(LIMITS).every(([k, hi]) => Object.hasOwn(d, k) && int(d[k], hi)),
  describe: d => `${rankOf(d)} · ${d.wins} wins in ${d.runs} fights · best combo ${d.combo} · ${d.liveWins} live duel wins`,
};
export const bestFor = (d, board) => d[BEST[board]] ?? 0;
const cap = (k, v) => Math.max(0, Math.min(LIMITS[k], Math.floor(v) || 0));

export function fold(d, r) {
  const o = { ...d }, add = (k, v) => { o[k] = cap(k, d[k] + (v || 0)); };
  if (r.live) { add('liveWins', r.liveWins); add('liveWaves', r.liveWaves); add('kos', r.kos); return o; }
  add('runs', 1); add('kos', r.kos); if (r.won) add('wins', 1);
  o.combo = cap('combo', Math.max(d.combo, r.combo || 0));
  const k = BEST[r.board];
  if (k && r.ranked) o[k] = cap(k, Math.max(d[k], r.score));
  if (k && r.won && k !== 'endless') o.cleared = d.cleared | (1 << ['duel', 'ginyu', 'juniors'].indexOf(k));
  return o;
}
export function rankOf(d) {
  const n = [1, 2, 4].filter(b => d.cleared & b).length, pts = n * 10 + Math.min(10, d.wins) + Math.min(10, d.liveWins + Math.floor(d.liveWaves / 5));
  return pts >= 45 ? 'Living legend' : pts >= 32 ? 'Master' : n >= 2 ? 'Champion' : n >= 1 ? 'Fighter' : d.runs ? 'Challenger' : 'Newcomer';
}

/** Final score and letter grade for a run. */
export function grade({ score, won, time, hp, combo, taken, perfects, variety, mult = 1, par = 150, endless = false }) {
  const speed = won ? Math.max(0, Math.round((par * 1.5 - time) * 40)) : 0;
  const total = cap('duel', (score + speed) * mult * (won || endless ? 1 : 0.5));
  const pts = (won ? 40 : 10) + hp * 20 + Math.min(20, combo / 2.5) + Math.max(0, 15 - taken * 0.6) + Math.min(5, perfects) + Math.min(5, variety / 3);
  const letter = !won && !endless ? 'D' : pts >= 85 ? 'S' : pts >= 72 ? 'A' : pts >= 58 ? 'B' : pts >= 45 ? 'C' : 'D';
  return { total, speed, letter };
}

// ---------- preferences ----------
export const ACTIONS = {
  up: ['Move forward', 'KeyW', 'ArrowUp'], down: ['Move back', 'KeyS', 'ArrowDown'], left: ['Move left', 'KeyA', 'ArrowLeft'], right: ['Move right', 'KeyD', 'ArrowRight'],
  strike: ['Strike', 'KeyJ'], heavy: ['Stun / heavy blow', 'KeyK'], counter: ['Counter', 'KeyL'], evade: ['Evade (hold to boost)', 'ShiftLeft', 'ShiftRight'],
  ki: ['Energy (hold for beam)', 'KeyE', 'KeyI'], special: ['Special / finisher', 'KeyF', 'KeyO'], charge: ['Charge / transform', 'KeyR', 'KeyU'],
  rise: ['Fly up', 'Space'], sink: ['Fly down', 'KeyC', 'ControlLeft'], lock: ['Lock on', 'KeyQ', 'Tab'],
};
export const DEFAULTS = { quality: 'auto', rays: true, shake: 1, flash: 1, motion: true, cinematic: true, haptics: true, music: 0.6, sfx: 0.8, muted: false,
  sens: 1, invertY: false, mouseLook: true, ui: 1, hints: true, captions: false, autoCounter: false, generous: false, speed: 1, tough: false, toggleCharge: false, holdStrike: false,
  level: 1, enc: '', hero: '', keys: {}, seen: {} };
const KEY = 'freeflow.prefs-v1';

export function loadPrefs(store = globalThis.localStorage) {
  const p = structuredClone(DEFAULTS);
  try { if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) Object.assign(p, { shake: 0.3, flash: 0.3, motion: false }); } catch { /* no media queries */ }
  try {
    const d = JSON.parse(store?.getItem(KEY) ?? 'null');
    if (d && typeof d === 'object') for (const k in DEFAULTS) if (typeof d[k] === typeof DEFAULTS[k] && d[k] !== null) p[k] = d[k];
  } catch { /* defaults */ }
  const c = (v, a, b) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : a);
  for (const k of ['shake', 'flash', 'music', 'sfx']) p[k] = c(p[k], 0, 1);
  p.sens = c(p.sens, 0.3, 2.5); p.ui = c(p.ui, 0.8, 1.5); p.speed = c(p.speed, 0.5, 1); p.level = Math.round(c(p.level, 0, 2));
  return p;
}
export function savePrefs(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode */ } }
export const keysFor = (p, a) => (p.keys[a] ? [p.keys[a]] : ACTIONS[a].slice(1));
export function keyName(code) {
  if (!code) return '—';
  return { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Mouse0: 'Click', Mouse2: 'R-click', Mouse1: 'M-click', Escape: 'Esc', Enter: 'Enter', Backquote: '`' }[code]
    ?? code.replace(/^Key|^Digit/, '').replace('Numpad', 'Num ');
}
