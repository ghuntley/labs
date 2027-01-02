// Player preferences. These never leave the device.
import { KEYS, PAD } from '../core/input.js';

export const PREFS_KEY = 'the-hangover.prefs-v1', MARK_KEY = 'the-hangover.mark-v1';
export const DEFAULTS = {
  tier: 'auto', master: 0.9, voice: 1, music: 0.7, effects: 0.85, muted: false,
  subs: true, captions: false, big: false, hints: true,
  shake: 1, flash: 1, motion: 1, dof: true, bright: 1, rumble: true,
  easy: false, hold: false, toggleRun: false, speed: 1,
  sens: 1, invert: false, online: true, keys: {}, pad: {},
};
const RANGE = { master: [0, 1], voice: [0, 1], music: [0, 1], effects: [0, 1], shake: [0, 1], flash: [0, 1], motion: [0, 1], bright: [0.6, 1.5], speed: [0.5, 1], sens: [0.3, 2.5] };

export function clean(raw, calm = false) {
  const p = { ...DEFAULTS, keys: {}, pad: {} };
  if (calm) Object.assign(p, { shake: 0, flash: 0.2, motion: 0.3 });
  if (!raw || typeof raw !== 'object') return p;
  for (const [k, d] of Object.entries(DEFAULTS)) {
    const v = raw[k];
    if (typeof d === 'boolean' && typeof v === 'boolean') p[k] = v;
    else if (typeof d === 'number' && Number.isFinite(v)) p[k] = Math.max(RANGE[k][0], Math.min(RANGE[k][1], v));
  }
  if (['auto', 'min', 'low', 'medium', 'high', 'ultra'].includes(raw.tier)) p.tier = raw.tier;
  if (raw.keys && typeof raw.keys === 'object') for (const a in KEYS) { const v = raw.keys[a]; if (Array.isArray(v) && v.length && v.every(c => typeof c === 'string' && /^\w{1,24}$/.test(c))) p.keys[a] = v.slice(0, 3); }
  if (raw.pad && typeof raw.pad === 'object') for (const a in PAD) { const v = raw.pad[a]; if (Number.isInteger(v) && v >= 0 && v < 16 && v !== 9) p.pad[a] = v; }
  return p;
}

// Bind a key to an action, taking it from whichever action had it. Returns that action, if any.
export function rebind(keys, action, code) {
  const cur = { ...KEYS, ...keys }; let lost = null;
  for (const a in cur) if (a !== action && cur[a].includes(code)) { lost = a; keys[a] = cur[a].filter(c => c !== code); if (!keys[a].length) keys[a] = [cur[action][0]]; }
  keys[action] = [code, ...cur[action].slice(1).filter(c => c !== code)];
  return lost;
}
export function rebindPad(pad, action, b) {
  const cur = { ...PAD, ...pad }; const other = Object.keys(cur).find(a => a !== action && cur[a] === b);
  if (other) pad[other] = cur[action];
  pad[action] = b; return other || null;
}
