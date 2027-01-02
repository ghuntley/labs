// Player preferences. They stay on this device.
import { KEYS } from '../core/input.js';

export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const KEY = 'shrek-2.prefs-v1';
export const TIERS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
export const DIFFICULTY = [['Story', 'Gentle fights and forgiving timing.'], ['Adventure', 'The tale as intended.'], ['Heroic', 'Tougher foes and tighter timing.']];

export function defaults() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { tier: 'auto', difficulty: 1, music: 0.7, sfx: 0.9, voice: 1, muted: false, subtitles: true, captions: false, textScale: 1,
    shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.25 : 1, dof: 1, sens: 1, invert: false, assist: false, speed: 1,
    hints: true, online: true, rumble: true, autoRun: false, hero: 0, keys: {} };
}
export function loadSettings(off) {
  const s = defaults(), old = off ? null : store.get(KEY);
  if (old && typeof old === 'object') {
    for (const k in s) if (k !== 'keys' && typeof old[k] === typeof s[k] && (typeof s[k] !== 'number' || Number.isFinite(old[k]))) s[k] = old[k];
    for (const k in KEYS) if (Array.isArray(old.keys?.[k])) s.keys[k] = old.keys[k].filter(c => typeof c === 'string').slice(0, 3);
  }
  if (!TIERS.includes(s.tier)) s.tier = 'auto';
  s.difficulty = [0, 1, 2].includes(s.difficulty) ? s.difficulty : 1;
  s.speed = Math.max(0.5, Math.min(1, s.speed)); s.textScale = Math.max(0.8, Math.min(1.5, s.textScale));
  return s;
}
export const saveSettings = s => store.set(KEY, s);

// [key, label, kind, ...args]
export const GROUPS = {
  Game: [['difficulty', 'Difficulty', 'pick', DIFFICULTY.map((d, i) => [i, d[0]])], ['hints', 'Hints when stuck', 'flag'], ['assist', 'Hold instead of tapping fast', 'flag'],
    ['autoRun', 'Always run', 'flag'], ['speed', 'Game speed', 'range', 0.5, 1, 0.1], ['online', 'Play online with others', 'flag']],
  Sound: [['muted', 'Mute everything', 'flag'], ['voice', 'Voices', 'range', 0, 1, 0.05], ['music', 'Music', 'range', 0, 1, 0.05], ['sfx', 'Sound effects', 'range', 0, 1, 0.05],
    ['subtitles', 'Subtitles', 'flag'], ['captions', 'Captions for sounds', 'flag']],
  Picture: [['tier', 'Graphics quality', 'pick', TIERS.map(t => [t, { auto: 'Auto', min: 'Lowest', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' }[t]])],
    ['textScale', 'Text size', 'range', 0.8, 1.5, 0.1], ['shake', 'Screen shake', 'range', 0, 1, 0.1], ['flash', 'Flashes', 'range', 0, 1, 0.1],
    ['motion', 'Camera motion', 'range', 0, 1, 0.25], ['dof', 'Depth of field', 'range', 0, 1, 0.25]],
  Controls: [['sens', 'Look sensitivity', 'range', 0.3, 2.5, 0.1], ['invert', 'Invert look', 'flag'], ['rumble', 'Vibration', 'flag']],
};

export const CAPTIONS = { roar: 'A mighty roar', roar_giant: 'A gigantic roar', dragon_roar: 'A dragon roars', explosion: 'Explosion', explosion_big: 'Huge explosion', thunder: 'Thunder rumbles',
  alarm: 'Alarm blaring', crowd_gasp: 'The crowd gasps', crowd_cheer: 'The crowd cheers', crowd_laugh: 'The crowd laughs', crowd_aww: 'The crowd goes aww', applause: 'Applause',
  knock: 'Knocking at the door', door_creak: 'A door creaks', door_kick: 'A door is kicked in', glass_break: 'Glass shatters', clock_chime: 'A clock chimes', bell: 'A bell rings',
  fanfare: 'Fanfare', fanfare_fail: 'A sad fanfare', transform: 'Magic swirls', fart: 'A rude noise', burp: 'A burp', bray: 'A donkey brays', whinny: 'A horse whinnies',
  record_scratch: 'Record scratch', firework: 'Fireworks', splash_big: 'A big splash', drawbridge: 'The drawbridge groans', crash: 'A crash', howl: 'A howl', purr: 'Purring', ribbit: 'Ribbit', horn: 'A horn sounds' };
