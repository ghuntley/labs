// The nightmare hallway that grows as Shrek runs. Runs north from z = 0.
// Prop `hall`.state is the stretch factor; prop `exit` is the far door.
import { N, S } from '../../../core/kit.js';
export const LEN = 30;
export default {
  id: 'c-stretch', look: 'candlelit', ambience: 'dream', floor: 0, floorMat: 'wood', bounds: [-6, -2, -400, 6, 10, 20],
  colliders: [{ min: [-3.4, 0, -400], max: [-2.8, 5, 12], mat: 'wood' }, { min: [2.8, 0, -400], max: [3.4, 5, 12], mat: 'wood' }, { min: [-4, 0, 10], max: [4, 5, 11], mat: 'wood' }, { min: [-4, 4.6, -400], max: [4, 5, 12], tag: 'ceiling' }],
  marks: { start: [0, 0, 0, N], center: [0, 0, -6, N] },
  props: { hall: { kind: 'c-none', pos: [0, 0, 10], size: [6, 5, LEN], state: 1 }, exit: { kind: 'c-none', pos: [0, 0, 10 - LEN], size: [6, 5, 0.5] }, flood: { kind: 'c-none', pos: [0, 0, 8], yaw: N, size: [5, 3, 3] } },
  env: { interior: true, sun: { intensity: 0.6 }, exposure: 1.3, ambient: { intensity: 0.9, color: '#a08a70' }, fog: { density: 0.02, color: '#2a1c10' }, dream: 0.3, reverb: 0.6 },
  cams: [[0, 2.2, 3, 0, 1.8, -20], [1.5, 2, -8, 0, 1.5, 8]],
};
