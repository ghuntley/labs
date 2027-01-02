// Every challenge by kind, with the controls each one uses.
import { Spark, SPARK_LEVELS } from './spark.js';
import { Network, NET_LEVELS } from './network.js';
import { Brawl, BRAWLS } from './brawl.js';
import { Tumbler, TUMBLERS, Trace, TRACES, Console, CONSOLES, Switch, SWITCHES, Lattice, LATTICES, Beads } from './puzzles.js';

// move: 'stick' steers freely, 'nav' steps a cursor, 'none'. a/b: button labels. keys: number keys pick directly.
export const KINDS = {
  core: { C: Spark, levels: SPARK_LEVELS, move: 'stick', a: 'Claim', b: 'Burst', keys: 'WASD move · Space burst · hold E to claim faster', touch: 'Drag to move · Burst slips through danger' },
  net: { C: Network, levels: NET_LEVELS, move: 'nav', a: 'Reach', keys: 'Click a lit city · arrows and Space work too · click a red city to hold it', touch: 'Tap a lit city to reach it · tap a red one to hold it' },
  brawl: { C: Brawl, levels: BRAWLS, move: 'stick', a: 'Swing', b: 'Dodge', keys: 'WASD move · J or click swing · Space dodge the wind-up', touch: 'Drag to move · dodge when they wind up' },
  tumbler: { C: Tumbler, levels: TUMBLERS, move: 'none', a: 'Set', keys: 'Space or click as the notch meets the gate', touch: 'Tap as the notch meets the gate' },
  trace: { C: Trace, levels: TRACES, move: 'nav', a: 'Pick', keys: 'Click, or arrows and Space', touch: 'Tap a card' },
  console: { C: Console, levels: CONSOLES, move: 'nav', a: 'Send', num: true, keys: 'Press 1-4 or click the lane that matches the front job', touch: 'Tap the lane that matches the front job' },
  switch: { C: Switch, levels: SWITCHES, move: 'nav', a: 'Throw', num: true, keys: 'Press 1-6 or click a threatened line', touch: 'Tap a threatened line before it is caught' },
  lattice: { C: Lattice, levels: LATTICES, move: 'stick', a: 'Faster', point: true, keys: 'WASD or hold the mouse to steer · Space grows faster', touch: 'Drag to steer through the seeds' },
  beads: { C: Beads, levels: { ttt: {} }, move: 'nav', a: 'Play', keys: 'Click a square, or arrows and Space', touch: 'Tap a square' },
};
export function controls(kind, level) {
  const k = KINDS[kind];
  if (kind === 'brawl' && level === 'wall') return { ...k, move: 'none', a: 'Strike', b: null, keys: 'Space or click as the ring closes', touch: 'Tap as the ring closes' };
  if (kind === 'core') {
    const L = SPARK_LEVELS[level];
    if (!L.nodes) return { ...k, a: null, keys: L.rage ? 'WASD move · Space burst through them' : 'WASD move · Space burst', touch: 'Drag to move · tap Burst to dash' };
  }
  return k;
}
export function makeChallenge(kind, level, o = {}) {
  const k = KINDS[kind];
  if (!k || !k.levels[level]) throw new Error(`no challenge ${kind}:${level}`);
  return new k.C(level, o);
}
