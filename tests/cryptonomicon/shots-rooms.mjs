// Fixed comparison shots of the interiors. LIST=tests/cryptonomicon/shots-rooms.mjs node tests/cryptonomicon/shots.mjs
import { CHAPTERS } from '../../games/cryptonomicon/core/story.js';

const at = (ch, i) => { const c = CHAPTERS[ch], s = c.scenes[i]; return { set: s.set, v: s.v, era: c.era, seed: s.seed }; };
const cam = (from, to, fov = 62) => ({ from, at: to, fov, hide: true });

export const SHOTS = [
  ['01-lobby', at(4, 0), null, 0, cam([3.5, 2.6, 8], [-1, 2.4, -8])],
  ['02-palace', at(36, 0), null, 0, cam([4.5, 3, 12.5], [-1, 3, -12])],
  ['03-study', at(14, 2), null, 0, cam([2.5, 2, 4.6], [-1, 1.4, -5.5])],
  ['04-meet', { ch: 12, step: 4, talk: true }, 2],
  ['05-hut', at(16, 0), null, 0, cam([1.8, 1.9, 8.8], [-0.8, 1.3, -10])],
  ['06-hypo', at(5, 1), null, 0, cam([-1.5, 1.9, 1], [0.5, 1.2, -10])],
  ['07-hotel', at(31, 0), null, 0, cam([2.5, 2, 4.2], [-2.5, 1.1, -4])],
  ['08-hack', at(18, 0), null, 0, cam([3.5, 2, 4.8], [-3, 1.1, -3])],
  ['09-parlor', at(57, 2), null, 0, cam([-3.5, 2, 4.6], [3, 1.2, -3])],
  ['10-airport', at(2, 0), null, 0, cam([5, 2.6, 13.5], [-2, 2.4, -14])],
  ['11-cabin', at(2, 1), null, 0, cam([0.5, 1.8, 8.5], [-0.2, 1.2, -10])],
  ['12-church', at(85, 1), null, 0, cam([1, 2.6, 14], [-0.5, 4.5, -16])],
  ['13-sub', at(43, 1), null, 0, cam([0.6, 1.8, 8.8], [-0.4, 1.4, -10], 68)],
  ['14-vault', at(73, 1), null, 0, cam([2.5, 2.6, 9], [-0.5, 2.4, -6])],
  ['15-crypt', at(44, 0), null, 0, cam([1.2, 2.4, 14], [-2.5, 2, -10])],
  ['16-jail', at(86, 1), null, 0, cam([-3.5, 2.2, 9], [1, 1.5, -8])],
];
