// Every shared piece of gameplay, by the name scenes pass to g.play(name, options).
// All accept { goal, soft (no retry on failure), weight (score multiplier), why }.
import { Timing, Hold, Balance, Rhythm, Steady, Tug, Sequence } from './small.js';
import { Talk } from './talk.js';
import { stubWalk, stubAct, stubHold } from './stub.js';

export const GAMES = {
  // small
  timing: Timing, hold: Hold, balance: Balance, rhythm: Rhythm, steady: Steady, tug: Tug, sequence: Sequence,
  // talk
  talk: Talk,

  // chase: outrun pursuers along a route, vaulting and dodging. { route: pathName|[pts], chasers: [id|model], buddy: id, lead, loot, traffic, crowd, pace, end: 'escape'|'caught' }
  chase: stubWalk,
  // dash: get somewhere against the clock through a crowd. { to, sec, crowd, stumble, meter }
  dash: stubWalk,
  // football: five-a-side. { mates: [ids], rivals: [models], sec, need, keeper, onGoal, onFoul, moments: [{ who, kind: 'foul'|'miss'|'blast'|'nutmeg', fn }] }
  football: stubAct,
  // sneak: take things unseen. { items: [{ at, label, prop, sfx, over }], guards: [{ id|model, route|[at], sight, fov }], exit, need, sec, noise }
  sneak: stubWalk,
  // carry: haul something awkward to a place. { prop, to, helper, sec }
  carry: stubWalk,
  // brawl: a pub rammy. { foes: [id|model], mode: 'fight'|'dodge'|'escape', to, sec, waves, props }
  brawl: stubAct,
  // swim: dive through open water. { targets: [pts], surface, air, currents }
  swim: stubWalk,
  // aim: through a scope at targets. { from, targets: [{ at|prop|id, move, r, avoid }], n, zoom, sway, sfx, onHit }
  aim: stubAct,
  // pool: { table: at, mode: 'pot'|'miss'|'fluke', shots, rival: id, onShot }
  pool: stubAct,
  // dance: { bpm, n, partner, style }
  dance: stubAct,
  // search: rummage through hiding places. { spots: [{ at, label, has, over }], need, sec, watcher }
  search: stubWalk,
  // juggle: keep several demands met. { demands: [{ at, label, every, sfx, over }], sec, strikes }
  juggle: stubAct,
  // endure: hold out against waves of craving or panic. { sec, waves, meter, onWave }
  endure: stubHold,
  // cross: get over a busy road. { to, lanes, traffic, group: [ids] }
  cross: stubWalk,
  // keepy: keep a ball up, or knock it against a wall. { n, wall }
  keepy: stubAct,
  // bingo: mark called numbers. { calls, rigged }
  bingo: stubAct,
  // climb: scramble up and over. { at, n, to }
  climb: stubAct,
  // wreck: smash the room up. { props: [at|model], n, sec }
  wreck: stubAct,
  // trail: herd or lead others somewhere. { group: [ids], to, sec }
  trail: stubWalk,
};
