// Every shared piece of gameplay, by the name scenes pass to g.play(name, options).
//
// All accept { goal, hint, soft (carry on after a failure), weight (score multiplier; 0 also silences the fanfare), why (failure text), cam }.
// Every option is optional; missing places and people are filled in around the player.
// Callbacks (onX, fn) may be a function, a generator function or a line reference. A generator or a
// returned wait (g.say(...)) holds the game until it finishes. `barks` is a line reference for chatter.
import { Timing, Hold, Balance, Rhythm, Steady, Tug, Sequence } from './small.js';
import { Talk } from './talk.js';
import { Chase, Dash } from './run.js';
import { Football } from './football.js';
import { Sneak, Carry, Search, Juggle, Trail } from './sneak.js';
import { Brawl, Wreck, Cross } from './brawl.js';
import { Swim, Aim, Pool } from './aim.js';
import { Dance, Endure, Keepy, Bingo, Climb } from './games.js';

export const GAMES = {
  // Short moments. Shared: { verb, label, anim, act, face, cam, side, sfx, burst, at, onHit, onMiss, misses }
  timing: Timing,     // { n, period, zone }
  hold: Hold,         // { sec, onFill }
  balance: Balance,   // { sec, zone, left, right, meter, onLean }
  rhythm: Rhythm,     // { bpm, n, lanes, gap, pass }
  steady: Steady,     // { sec, meter, alarm, warn, onFill, onStir }
  tug: Tug,           // { sec, onFill }
  sequence: Sequence, // { n, len, keys }
  // { rounds: [{ ask, q, opts: [{ say | text, v, reply, flag }], limit }], mode: 'score'|'rope', meter, need, zone, limit, left, right, start, onPick }
  talk: Talk,

  // Outrun pursuers along a route. { route: pathName | [pts] (default 'run'), to, chasers: [id|model], buddy, lead (m), loot: false | [props],
  //   traffic: true | { road (one-way path, default 'road'), speed, off, n, models }, crowd: n | false, pace, width, obstacles: false, end: 'escape'|'caught', barks: ref | { trip, close, all }, beats: [{ at: 0..1, fn | say }] }
  chase: Chase,
  // Get there against the clock through a crowd. { to, via: [pts], sec, speed, crowd: n | false, models, stumble (cramps), stumbleText, meter, gait, r, onLeg, barks: ref | { bump, cramp } }
  dash: Dash,
  // Five-a-side on the `pitch` set. { mates: [ids], keeper, rivals: [ids|models], sec, need (goals; ends there), first (ends at this many, default 3), stop: false, skill, lock (no switching), names: [us, them],
  //   onGoal(us, scorer), onFoul(who), moments: [{ who, kind: 'foul'|'miss'|'blast'|'nutmeg'|'score'|'pass', at (sec), label, fn | say }] }
  football: Football,
  // Take things unseen. { items: [{ at, label, prop, propAt, dy, sfx, over, tag, show, fn }], guards: [{ id | model, at, route, sight, fov, speed, still, sweep, sleep, hear, anim }],
  //   exit, exitGoal, need, sec, noise, lures, take (sec), verb, onTake, barks: { huh, caught } }
  sneak: Sneak,
  // Haul something awkward. { prop, s, h, to, helper, sec, speed, drops, label, dropSfx, barks }
  carry: Carry,
  // A pub rammy. { foes: [id | model | { id, at, hp, heavy, throws, fn }], mode: 'fight'|'dodge'|'escape', to, sec, survive, waves, cap, hp, foeHp, allies, props: false | [models | { prop, at }], leave, onKo, barks }
  brawl: Brawl,
  // Dive through open water. { targets: [pt | { at, prop, over, fn }], from, surface (y), air (sec), currents: true | [{ at, r, push: [x,y,z] }], exit: pt | false, exitGoal, prop, bubbles: false, dress, stay, onGet }
  swim: Swim,
  // Through a scope at objects. { from, h, targets: [{ at, prop, h, s, obj (existing prop), id + off: [left, up, fwd] (a thing near someone), move: m | { x, y, speed }, r, avoid, fx, sfx, over, fn, keep }],
  //   n, zoom, sway, sfx, misses, sec, scope: false, verb, onHit, onMiss, barks }. People and animals are never targets.
  aim: Aim,
  // Pub pool. { table: at (default 'pool'), mode: 'pot'|'miss'|'fluke', shots, limit, rival, assist, bare, onShot({ good, potted, foul, n, done }), barks: { good, bad } }
  pool: Pool,
  // { bpm, n, partner, style: 'loose'|'stiff'|'wild' | [anims], pass, meter, onHit, barks }
  dance: Dance,
  // Rummage. { spots: [{ at, label, has, text, over, sfx, found (prop), fn }], need, sec, time, watcher, meter, found, verb, barks }
  search: Search,
  // Keep several demands met. { demands: [{ at, who, label, every, patience, sfx, okSfx, prop, call, over, act, fn }], sec, strikes, need, patience, serve, onServe, barks, missBarks }
  juggle: Juggle,
  // Hold out against waves. Keeps a seated or lying pose. { sec, waves, meter, verb, push, anim, grade, orbs: false, orb, labels: [text], kind, side, onWave(i), onTick(v, pressure), barks }
  endure: Endure,
  // Cross a busy road. { to, lanes, kerb, width, span, traffic: k | [models] | { models, speed, gap }, group: [ids], gait, speed, hits, barks }
  cross: Cross,
  // { n, wall: true | at, dist, flat, prop, drops, reset, onKick, barks }
  keepy: Keepy,
  // { calls: n | [numbers], need, every, rigged: true | text, lines: { number: ref }, hints, onCall(n, i), onWin, barks }
  bingo: Bingo,
  // { at (facing the wall), n, height (how far the feet rise; keep it about 1.5 m under the wall top), to (land there), stay, slips, holds: false, onStep, barks }
  climb: Climb,
  // { props: [model | at | { at, prop, dy, hp, tag, show, fx, sfx, label, fn }], n, sec, leave, onSmash, barks }
  wreck: Wreck,
  // Lead stragglers somewhere. { group: [ids], to, via, sec, speed, lazy, gait, sulks, verb, moans: ref | { id: ref }, replies: { id: ref }, onLeg, barks }
  trail: Trail,
};

// Where ?game=<name> is tried when no set is named.
export const HOME = { chase: 'princes', dash: 'leith', football: 'pitch', sneak: 'shop', carry: 'carehome', brawl: 'volley', swim: 'deep', aim: 'park', pool: 'volley', dance: 'club', search: 'tommyflat', juggle: 'agency', endure: 'bedroom', cross: 'london', keepy: 'estate', bingo: 'bingo', climb: 'yard', wreck: 'hotel', trail: 'moor' };
