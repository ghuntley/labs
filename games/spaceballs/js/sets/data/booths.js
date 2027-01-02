import { N, shot } from './util.js';

// Small backdrops for people seen only on a screen.
const booth = (id, look, marks = {}) => ({
  look, amb: 'none', booth: id, bounds: [-4, -4, 4, 4], room: [-4, 0.2, -4, 4, 4, 4],
  marks: { host: [0, 0, -1, N], side: [1.6, 0, -0.6, -0.3], side2: [-1.6, 0, -0.6, 0.3], front: [0, 0, 1, N], back: [0.9, 0, -1.8, N], ...marks },
  // inset on the news backdrop: -1 follows the story, 0 hides it, 1 shows it
  props: { fx: { at: [0, 0, 0], size: [1, 1, 1], st: { lights: 1, inset: -1 } } },
  shots: { est: shot([0, 1.5, 3.2], [0, 1.3, -1], 45), close: shot([0, 1.6, 0.9], [0, 1.5, -1], 36), wide: shot([0, 1.6, 3.8], [0, 1.3, -1], 55), side: shot([1.2, 1.6, 1.2], [1.6, 1.5, -0.6], 36), side2: shot([-1.2, 1.6, 1.2], [-1.6, 1.5, -0.6], 36) },
});

export const lair = booth('lair', { base: 'lair', sun: 0xffd8b8, iblTint: [1.1, 0.9, 0.8] }, { side: [1.45, 0, -0.4, -0.35], side2: [-1.45, 0, -0.4, 0.35] });
export const news = booth('news', { base: 'studio', sun: 0xf0f4ff });
export const royal = booth('royal', 'palace');
export const comms = booth('comms', 'control', { side: [1.1, 0, -0.8, -0.2], side2: [-1.1, 0, -0.8, 0.2] });
