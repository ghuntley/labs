// Device preferences and key bindings. These never leave the browser.
export const ACTIONS = {
  up: ['Walk forward', 'KeyW'], down: ['Walk back', 'KeyS'], left: ['Step left', 'KeyA'], right: ['Step right', 'KeyD'],
  turnL: ['Turn left', 'KeyQ'], turnR: ['Turn right', 'KeyE'], run: ['Hurry', 'ShiftLeft'],
  view: ['High seat / on foot', 'KeyV'], next: ['Next ready piece', 'Tab'], end: ['End turn', 'Enter'],
  confirm: ['Strike / confirm', 'Space'], spare: ['Accept surrender', 'KeyF'], undo: ['Take back', 'KeyZ'],
  hint: ['Ask for advice', 'KeyH'], special: ['Piece ability', 'KeyR'], approach: ['Change approach', 'KeyC'],
  threat: ['Show threats', 'KeyT'], fast: ['Hurry rivals', 'KeyG'], emote: ['Gesture', 'KeyB'],
};
export const keyName = c => (!c ? '—' : c.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'R Shift').replace('Arrow', ''));
export const keyFor = (p, a) => (typeof p.keys[a] === 'string' ? p.keys[a] : ACTIONS[a][1]);

export const DEFAULTS = {
  music: 0.55, sfx: 0.8, voice: 1, muted: false, subs: true, auto: true, shake: 0.7, flash: 0.8, haptics: true, sway: true,
  quality: 'auto', ui: 1, speed: 1, hints: true, confirmMove: false, follow: true, look: 1, invert: false, palette: 'standard',
  view: 'walk', hall: true, diff: 1, keys: {}, known: {}, runToggle: false, seen: 0, chatter: true,
  sk: { board: 0, n: 2, lv: 1, pr: 1, venue: 'prow', rounds: 10, lesser: false },
};
const KEY = 'azad.prefs-v1';
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
export function loadPrefs() {
  const p = JSON.parse(JSON.stringify(DEFAULTS)), s = store.get(KEY);
  if (s && typeof s === 'object') for (const k in DEFAULTS) if (typeof s[k] === typeof DEFAULTS[k] && s[k] !== null && !Array.isArray(s[k])) p[k] = typeof DEFAULTS[k] === 'object' ? { ...DEFAULTS[k], ...s[k] } : s[k];
  for (const k of ['music', 'sfx', 'voice', 'shake', 'flash']) p[k] = Math.max(0, Math.min(1, +p[k] || 0));
  p.ui = Math.max(0.85, Math.min(1.3, +p.ui || 1)); p.speed = [1, 2, 4].includes(p.speed) ? p.speed : 1; p.diff = [0, 1, 2].includes(p.diff) ? p.diff : 1;
  p.look = Math.max(0.3, Math.min(2.5, +p.look || 1));
  if (!s && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { p.shake = 0; p.flash = 0.25; p.sway = false; }
  return p;
}
export const savePrefs = p => store.set(KEY, p);
