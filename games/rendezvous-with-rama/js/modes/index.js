import { Talk } from './base.js';
import { Walk, Eva } from './walk.js';
import { Scan } from './scan.js';
import { Rig } from './rig.js';
import { Stairs } from './stairs.js';
import { Sail } from './sail.js';
import { Fly, SURVEY } from './fly.js';
import { Ship, Fall } from './ship.js';

export const MODES = { talk: Talk, walk: Walk, eva: Eva, scan: Scan, rig: Rig, stairs: Stairs, sail: Sail, fly: Fly, ship: Ship, fall: Fall };

// The shared expedition outside the story.
export const SURVEY_BEAT = {
  mode: 'fly', set: 'air', o: { kind: 'survey', light: 'day', sea: 'green' }, goal: 'Survey all twelve stations of Rama',
  intro: [], outro: [], tasks: SURVEY.map(([label], i) => ({ id: 's' + i, label, say: [] })), i: 200, ci: -1, bi: 0, ch: { n: 0, title: 'Sky-bike survey', pov: 'A survey pilot', beats: [] },
};
