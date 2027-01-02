import { block, post, mark, pen, SOUTH, NORTH } from './kit.js';
export default {
  meadow: {
    id: 'meadow', light: 'meadow_day', amb: 'meadow', bounds: [-60, -10, -60, 60, 40, 60],
    terrain: { size: [160, 160], hills: { amp: 2.5, scale: 35, seed: 3 }, rim: { height: 14, width: 30 }, shapes: [{ flat: [0, 0, 16, 0], edge: 12 }, { path: [[0, -60], [4, -20], [0, 0], [-6, 30], [0, 60]], width: 3 }] },
    colliders: [...pen(-50, -50, 50, 50), block(8, 6, 2, 1.5, 2, { surface: 'wood' }), post(-8, 8, 0.6, 6, { surface: 'wood' })],
    marks: { start: mark(0, -6, SOUTH), a: mark(2.5, 2, NORTH), b: mark(-2.5, 2, NORTH), c: mark(0, 10, NORTH), d: mark(10, -4, -1.57), center: mark(0, 0) },
    nature: { plants: [{ kind: 'grass', area: [-50, -50, 50, 50], density: 1 }, { kind: 'oak', ring: [0, 0, 24, 50], count: 30 }, { kind: 'flowers', area: [-30, -30, 30, 30], density: 0.3 }] },
  },
  glade: {
    id: 'glade', light: 'duloc_day', amb: 'crowd_arena', bounds: [-30, -5, -30, 30, 30, 30], floor: 0, surface: 'dirt',
    colliders: Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2; return { box: [Math.sin(a) * 18, 1, Math.cos(a) * 18, 5, 2, 0.6], yaw: a, surface: 'wood' }; }),
    marks: { start: mark(0, -8), center: mark(0, 0), a: mark(0, 8, NORTH), b: mark(8, 0, -1.57), c: mark(-8, 0, 1.57), d: mark(6, 8, NORTH), e: mark(-6, 8, NORTH) },
  },
};
