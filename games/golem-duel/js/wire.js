// Pure helpers: reading the compiled game's reports, packing live state, records and words.
import { RULES, MOVES, EVENTS } from './tuning.js';

export const MODE = 'ring-v1';
export const BOARD = 'fastest-v1';

const int = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (d, ...keys) => d !== null && typeof d === 'object' && !Array.isArray(d) &&
  Object.keys(d).length === keys.length && keys.every((k) => Object.hasOwn(d, k));
const clampInt = (n, min, max) => Math.min(max, Math.max(min, Math.round(Number(n) || 0)));

const rows = (word) => (typeof word === 'string' && word !== '-' ? word.split(';').map((r) => r.split(',').map(Number)) : []);

export const FORMS = ['disc', 'arc', 'lane', 'wave'];
export function parseZones(word) {
  return rows(word).map(([f, mv, x, z, yaw, size, half, r, wait, id]) => ({
    form: FORMS[f], move: MOVES[mv], x, z, yaw, size, half, r, wait: wait / 60, id,
    k: Math.min(1, Math.max(0, 1 - wait / 60 / RULES.dangerSec)),
  }));
}
export function parseFeed(word) {
  return rows(word).map(([id, kind, n, x, y, z, dx, dz, power]) => ({ id, kind: EVENTS[kind], n, x, y, z, dx, dz, power }));
}
/** Remembers which events were already handed on. */
export class Feed {
  constructor() { this.last = 0; }
  take(word) {
    const all = parseFeed(word);
    if (!all.length) return [];
    if (all[all.length - 1].id < this.last) this.last = 0;
    const fresh = all.filter((e) => e.id > this.last);
    this.last = all[all.length - 1].id;
    return fresh;
  }
  reset() { this.last = 0; }
}

export function parseHeard(text) {
  const out = [];
  if (!text) return out;
  for (const line of text.split('\n')) {
    const w = line.split(' ');
    if ((w[0] !== 'play' && w[0] !== 'hold') || w.length < 4) continue;
    const one = { hold: w[0] === 'hold', name: w[1], loud: +w[2], pitch: +w[3], side: 0, out: 0 };
    if (!Number.isFinite(one.loud) || !Number.isFinite(one.pitch)) continue;
    for (const x of w.slice(4)) {
      const [k, v] = x.split('=');
      if (k === 'side' || k === 'out') one[k] = +v || 0;
    }
    out.push(one);
  }
  return out;
}

// ---------------------------------------------------------------- time and rank
export function clock(ms, tenths = true) {
  const t = Math.max(0, Math.floor(ms / 100)), s = Math.floor(t / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}${tenths ? `.${t % 10}` : ''}`;
}
export function rank(hits, ms) {
  return hits === 0 && ms < 100000 ? 'S' : hits <= 1 ? 'A' : hits <= 3 ? 'B' : 'C';
}
// Boards rank the highest integer first, so a faster kill is a larger score.
export const rankable = (ms) => int(ms, RULES.minKillMs, RULES.maxKillMs);
export const toScore = (ms) => RULES.maxKillMs + RULES.minKillMs - ms;
export const fromScore = (score) => RULES.maxKillMs + RULES.minKillMs - score;

// ---------------------------------------------------------------- records
export const records = {
  initial: { bestMs: 0, wins: 0, flawless: 0, furthest: 0 },
  legacy: () => null,
  valid: (d) => exact(d, 'bestMs', 'wins', 'flawless', 'furthest') && (d.bestMs === 0 || rankable(d.bestMs)) &&
    int(d.wins, 0, 1e6) && int(d.flawless, 0, d.wins) && int(d.furthest, 0, 100),
  describe: (d) => d.wins ? `Fastest ${d.bestMs ? clock(d.bestMs) : '—'} · ${d.wins} ${d.wins === 1 ? 'victory' : 'victories'} · ${d.flawless} flawless`
    : d.furthest ? `No victory yet · best attempt took ${d.furthest}% of the warden` : 'No duels yet',
};
export function merge(d, run) {
  const out = { ...d };
  const dealt = clampInt((1 - run.health / RULES.health) * 100, 0, 100);
  out.furthest = Math.max(d.furthest, run.won ? 100 : Math.min(99, dealt));
  if (run.won) {
    out.wins = Math.min(1e6, d.wins + 1);
    if (run.hits === 0) out.flawless = Math.min(out.wins, d.flawless + 1);
    if (rankable(run.ms) && (!d.bestMs || run.ms < d.bestMs)) out.bestMs = run.ms;
  }
  return out;
}

// ---------------------------------------------------------------- live state
// r: attempt number, s: 0 fighting 1 won 2 lost, h: golem health, p: phase, k: pips, t: ms, a: assisted
export function encode(n, attempt, assisted = false) {
  const s = n.state === 'won' ? 1 : n.state === 'lost' ? 2 : 0;
  let h = clampInt(n.health, 0, RULES.health), k = clampInt(n.pips, 0, RULES.pips), p = n.phase === 2 ? 2 : 1;
  if (s === 1) { h = 0; p = 2; k = Math.max(1, k); }
  else { h = Math.max(1, h); k = s === 2 ? 0 : Math.max(1, k); }
  if (p === 1) h = Math.max(h, RULES.phaseTwo + 1); else h = Math.min(h, RULES.phaseTwo);
  return { r: clampInt(attempt, 1, 1e6), s, h, p, k, t: clampInt(n.ms, 0, RULES.maxKillMs), a: assisted ? 1 : 0 };
}
export function validState(v) {
  if (!exact(v, 'r', 's', 'h', 'p', 'k', 't', 'a')) return false;
  if (!int(v.r, 1, 1e6) || !int(v.s, 0, 2) || !int(v.h, 0, RULES.health) || !int(v.p, 1, 2) || !int(v.k, 0, RULES.pips) || !int(v.t, 0, RULES.maxKillMs) || !int(v.a, 0, 1)) return false;
  if (v.p === 1 ? v.h <= RULES.phaseTwo : v.h > RULES.phaseTwo) return false;
  return v.s === 1 ? v.h === 0 && v.k > 0 : v.h > 0 && (v.s === 2 ? v.k === 0 : v.k > 0);
}
/** What changed for a rival between two samples worth telling. */
export function news(prev, next) {
  if (!prev || !next || prev.r !== next.r) return null;
  if (prev.s === 0 && next.s === 1) return 'won';
  if (prev.s === 0 && next.s === 2) return 'lost';
  if (prev.p === 1 && next.p === 2) return 'fury';
  return null;
}
export function standings(list) {
  const order = (v) => (v.s === 1 ? -1e9 + v.t : v.s === 2 ? 1e6 + v.h : v.h);
  return [...list].sort((a, b) => order(a.state) - order(b.state) || a.seat - b.seat);
}

// ---------------------------------------------------------------- words
export const LESSONS = {
  slam: 'Crushed by the overhead slam. Roll aside as the fists fall.',
  sweep: 'Caught by the sweeping arm. Roll through it or out of reach.',
  quake: 'Thrown by the quake. Roll into the shockwave as it arrives.',
  fissure: 'Split by the fissure. Roll sideways off the burning line.',
  leap: 'Flattened by the leap. Roll out just before it lands.',
  embers: 'Burned by falling embers. Keep moving between the marks.',
};
export const BANNERS = {
  1: ['Orrum Awakens', 'Warden of the Sunken Ring'],
  2: ['The Core Ignites', 'Orrum’s fury is unleashed'],
  3: ['Warden Felled', 'The ring is silent'],
};
export const CAPTIONS = {
  slam: 'Overhead slam', sweep: 'Sweeping arm', quake: 'Quake', fissure: 'Fissure', leap: 'Leaping crush', embers: 'Ember rain',
};
export function hint(h, keys) {
  switch (h) {
    case 1: return [keys.roll, 'Roll clear of the red mark'];
    case 2: return [keys.strike, 'It is open. Strike!'];
    case 3: return [null, 'Guarded. Wait for an opening'];
    case 4: return [keys.strike, 'Perfect dodge! Next strike hits twice as hard'];
    case 5: return [keys.roll, 'Roll through the shockwave'];
    default: return null;
  }
}

// ---------------------------------------------------------------- preferences
export const DEFAULT_KEYS = { ahead: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', roll: 'Space', strike: 'KeyJ', restart: 'KeyR' };
export const DEFAULTS = { shake: 1, flash: 1, music: 0.8, sfx: 1, muted: false, look: 1, invert: false, lock: true, hints: true, captions: false, buzz: true, hold: false, assist: false, speed: 1, live: true, view: 'auto', big: false, keys: DEFAULT_KEYS };
export function cleanPrefs(raw, calm = false) {
  const p = { ...DEFAULTS, keys: { ...DEFAULT_KEYS } };
  if (calm) { p.shake = 0; p.flash = 0.3; }
  if (!raw || typeof raw !== 'object') return p;
  const num = (k, lo, hi) => { if (Number.isFinite(raw[k])) p[k] = Math.min(hi, Math.max(lo, raw[k])); };
  num('shake', 0, 1); num('flash', 0, 1); num('music', 0, 1); num('sfx', 0, 1); num('look', 0.3, 2.5); num('speed', 0.6, 1);
  for (const k of Object.keys(DEFAULTS)) if (typeof DEFAULTS[k] === 'boolean' && typeof raw[k] === 'boolean') p[k] = raw[k];
  if (['auto', 'high', 'low', 'flat'].includes(raw.view)) p.view = raw.view;
  if (raw.keys && typeof raw.keys === 'object') {
    for (const k of Object.keys(DEFAULT_KEYS)) if (bindable(raw.keys[k])) p.keys[k] = raw.keys[k];
  }
  return p;
}
export const bindable = (code) => typeof code === 'string' && /^(Key[A-Z]|Digit\d|Space|ShiftLeft|ShiftRight|Enter|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Numpad\d)$/.test(code) && !['KeyM', 'KeyP'].includes(code);
export function keyName(code) {
  return ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'" })[code] ?? code.replace(/^(Key|Digit)/, '').replace('Numpad', 'Num ');
}
export function rebind(keys, action, code) {
  const next = { ...keys };
  for (const k of Object.keys(next)) if (next[k] === code) next[k] = keys[action];
  next[action] = code;
  return next;
}
