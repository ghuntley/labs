import { MISSIONS } from './missions.js';
import { Deal } from './deal.js';
import { Auction, Hype, Land } from './market.js';
import { Industry } from './industry.js';
import { Heat, Trace, Spin, Pull, Billiards, Align, Chop } from './forge.js';
import { Fly } from './fly.js';
import { Command } from './command.js';
import { Ops } from './ops.js';
import { Sort, Track, Search, Leads } from './scan.js';
import { Outfit, Rings, Route } from './rig.js';
import { Frontier, frontier } from './free.js';

export const ENGINES = { deal: Deal, auction: Auction, hype: Hype, land: Land, industry: Industry, heat: Heat, trace: Trace, spin: Spin, pull: Pull, billiards: Billiards, align: Align, chop: Chop, fly: Fly, command: Command, ops: Ops, sort: Sort, track: Track, search: Search, leads: Leads, outfit: Outfit, rings: Rings, route: Route };
export const FAMILY = { deal: 'Trade', auction: 'Trade', hype: 'Trade', land: 'Trade', industry: 'Industry', heat: 'Forge', trace: 'Forge', spin: 'Forge', pull: 'Forge', billiards: 'Forge', align: 'Forge', chop: 'Work', fly: 'Flight', command: 'Battle', ops: 'Operations', sort: 'Survey', track: 'Survey', search: 'Survey', leads: 'Survey', outfit: 'Engineering', rings: 'Engineering', route: 'Engineering' };
export { MISSIONS };
export function createMission(id, o = {}) {
  if (id === 'free') return new Frontier(id, frontier(o.seed || 1), o);
  const def = o.def || MISSIONS[id]; if (!def) throw new Error('unknown mission ' + id);
  return new ENGINES[def.kind](id, def, o);
}
// Runs a mission to its end on autopilot.
export function autoplay(id, o = {}, max = 900) {
  const m = createMission(id, o), dt = 1 / (o.hz || 30);
  while (!m.over && m.t < max) { m.step(dt, m.drive(dt)); m.events.length = 0; }
  return m;
}
