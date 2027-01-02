import { Mode } from './base.js';
import { Talk, Walk, Eva } from './walk.js';
import { Scan } from './scan.js';
import { Rig } from './rig.js';
import { Drive } from './drive.js';
import { Fly, RUN_PODS } from './fly.js';
import { Guard } from './guard.js';
import { Command } from './command.js';
import { Forest } from './forest.js';
import { Crawl } from './crawl.js';

export const MODES = { talk: Talk, walk: Walk, eva: Eva, scan: Scan, rig: Rig, drive: Drive, fly: Fly, guard: Guard, command: Command, forest: Forest, crawl: Crawl };

// The title backdrop and the shared rescue run.
const SHIPS = ['Infinite Frontier', 'Foghorn', 'Antarctica', 'Ultimate', 'Ganges', 'Columbia', 'Justice', 'Masada', 'Beifang', 'Nelson', 'Green', 'Ark'];
export const SURVEY_BEAT = {
  mode: 'fly', set: 'fleet', o: { kind: 'run' }, goal: 'Rescue the survivors of twelve lifeboats',
  intro: [], outro: [], tasks: Array.from({ length: RUN_PODS }, (_, i) => ({ id: 's' + i, label: `Lifeboat of ${SHIPS[i]}`, say: [] })), i: 200, ci: -1, bi: 0, ch: { n: 0, title: 'Doomsday Run', pov: 'Rescue pilot', beats: [] },
};

class Title extends Mode { get pad() { return {}; } idle() {} }
MODES.title = Title;
export const TITLE_BEAT = { mode: 'title', set: 'title', o: {}, goal: '', intro: [], outro: [], tasks: [{ id: 't', label: '', say: [] }], i: 201, ci: -2, bi: 0, ch: { n: 0, title: '', pov: '', beats: [] } };
