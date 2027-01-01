// The whole adventure is a set of flags. Inventory is derived, so it can never drift out of step.
import { ROOMS } from './world.js';

// Append only: positions are the save format.
export const FLAGS = ['intro', 'mitt', 'gauntlet', 'cutlass', 'lorenzo', 'isolde', 'sardine', 'feather', 'read', 'gate',
  'heft', 'cake', 'idol', 'lantern', 'glowcap', 'filled', 'lensset', 'wisp', 'boarded', 'log', 'biscuit', 'parrot', 'chest',
  'snubbed', 'beaten', 'reclaimed', 'won', 'lesson1', 'lesson2', 'askedSword',
  'metMags', 'metLorenzo', 'metSaffron', 'metIsolde', 'metFigaro', 'metGloam',
  'coin0', 'coin1', 'coin2', 'coin3', 'coin4', 'gullTalk', 'joked'];
const INDEX = Object.fromEntries(FLAGS.map((f, i) => [f, i]));
export const WORDS = 2;

// [item, flag that grants it, flag that consumes it]
const CARRY = [['lens', null, null], ['mitt', 'mitt', null], ['gauntlet', 'gauntlet', 'cutlass'], ['cutlass', 'cutlass', null],
  ['favor', 'lorenzo', 'isolde'], ['knot', 'isolde', null], ['sardine', 'sardine', 'feather'], ['feather', 'feather', 'gate'],
  ['cake', 'cake', 'idol'], ['idol', 'idol', 'boarded'], ['lantern', 'lantern', 'filled'], ['glowcap', 'glowcap', 'filled'],
  ['glowlantern', 'filled', 'wisp'], ['wisp', 'wisp', 'boarded'], ['biscuit', 'biscuit', 'parrot'], ['idol', 'reclaimed', 'won']];

// Keys stay alphabetical: the save service returns them sorted.
export const fresh = () => ({ backs: 0, f: [0, 0], hints: 0, jabs: 0, losses: 0, room: 0, secs: 0, seen: 1 });
export const pack = s => ({ backs: s.backs, f: [...s.f], hints: s.hints, jabs: s.jabs, losses: s.losses, room: s.room, secs: s.secs, seen: s.seen });

export function has(s, f) {
  const i = INDEX[f];
  if (i === undefined) throw new Error('unknown flag ' + f);
  return (s.f[i >> 5] & (1 << (i & 31))) !== 0;
}
export function set(s, f) {
  const i = INDEX[f];
  if (i === undefined) throw new Error('unknown flag ' + f);
  s.f[i >> 5] = (s.f[i >> 5] | (1 << (i & 31))) >>> 0;
}
export const inventory = s => CARRY.filter(([, a, b]) => (!a || has(s, a)) && (!b || !has(s, b))).map(c => c[0]);
export const roomId = s => ROOMS[s.room];
export const count = m => { let n = 0; for (let v = m >>> 0; v; v &= v - 1) n++; return n; };
export const coins = s => [0, 1, 2, 3, 4].filter(i => has(s, 'coin' + i)).length;
export const secrets = s => (has(s, 'log') ? 1 : 0) | (has(s, 'parrot') ? 2 : 0) | (has(s, 'chest') ? 4 : 0);

const MILESTONES = ['mitt', 'gauntlet', 'cutlass', 'lorenzo', 'isolde', 'sardine', 'feather', 'gate', 'cake', 'idol',
  'lantern', 'glowcap', 'filled', 'wisp', 'boarded', 'log', 'parrot', 'chest', 'beaten', 'won'];
export const progress = s => MILESTONES.filter(f => has(s, f)).length; // 0..20
export const MAX_PROGRESS = MILESTONES.length;

// Renown: finishing is most of it; curiosity, a sharp tongue and few hints fill the rest.
export const MAX_SCORE = 5000;
export function score(s) {
  const parts = {
    deeds: progress(s) * 150,
    wit: Math.min(8, count(s.backs)) * 50,
    coins: coins(s) * 100,
    nerve: Math.max(0, 600 - s.losses * 100),
    nous: Math.max(0, 500 - s.hints * 50),
  };
  return { parts, total: Object.values(parts).reduce((a, b) => a + b, 0) };
}

const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
export function validState(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return false;
  const keys = ['room', 'f', 'jabs', 'backs', 'seen', 'hints', 'losses', 'secs'];
  return Object.keys(s).length === keys.length && keys.every(k => Object.hasOwn(s, k)) &&
    int(s.room, 0, ROOMS.length - 1) && Array.isArray(s.f) && s.f.length === WORDS && s.f.every(w => int(w, 0, 0xffffffff)) &&
    int(s.jabs, 0, 0xffff) && int(s.backs, 0, 0xffff) && int(s.seen, 0, 63) && int(s.hints, 0, 999) && int(s.losses, 0, 999) && int(s.secs, 0, 359999);
}
