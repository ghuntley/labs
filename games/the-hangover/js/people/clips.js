// Clip lengths that override core/catalog.js. Creature clips are keyed 'tiger.roar'.
// Lengths are the catalogued ones, since story and sound are timed to them. The catalog writes contact
// times as 'name:sec,hit', which its own parser cannot read, so those clips are restated here.
import { CLIPS } from '../core/catalog.js';

const STRIKES = `high_five:1,0.5 shove:0.8,0.35 throw:0.9,0.45 toss_dice:1.2,0.6 catch:0.8,0.4 swing:0.9,0.4 swing_wild:1.1,0.5 punch:0.6,0.25
  haymaker:1,0.5 slap:0.6,0.25 kick:0.8,0.35 tackle:1.2,0.5 grab:0.8,0.4 feed:1.4,0.7 slam_table:1,0.4`;

export const CLIP_INFO = {};
export const HITS = {};
for (const e of STRIKES.split(/\s+/)) {
  const [id, rest] = e.split(':'), [sec, hit] = rest.split(',').map(Number);
  HITS[id] = hit;
  if (CLIPS[id]) CLIP_INFO[id] = { ...CLIPS[id], sec, hit };
}
export const clipOf = name => CLIP_INFO[name] || CLIPS[name];
