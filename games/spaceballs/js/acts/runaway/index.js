// Act: runaway. Pure data and simulation only.
const PI = Math.PI;
export const sets = {
  // The capture bay of Spaceball One, where the princess's car rises through the floor.
  bay: {
    look: 'bridge', amb: 'bridge', bounds: [-12, -14, 12, 14], room: [-12, 0.2, -14, 12, 9, 14], cam: { dist: 5 },
    walls: [{ box: [-11, 0, 2, 28], y0: -1, y1: 1.2 }, { box: [11, 0, 2, 28], y0: -1, y1: 1.2 }],
    marks: { helmetIn: [0.8, 0, -13, 0], sandurzIn: [-0.9, 0, -13.5, 0], helmet: [0.6, 0, -3, 0], sandurz: [-1.2, 0, -3.6, 0.2], lead: [-3, 0, 0, 0.6], carSide: [-2.1, 0, 3.6, PI / 2],
      ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => ['guard' + (i + 1), [(i % 2 ? 1 : -1) * (5.5 + (i >> 1) % 2), 0, -4 + (i >> 1) * 3.2, 0]])) },
    shots: { est: { pos: [7, 4.5, -11], at: [0, 1.2, 2], fov: 55 }, lift: { pos: [4, 5, -3], at: [0, -0.5, 4], fov: 50 } },
  },
};
export const models = { crawl: { size: [10, 10, 10], st: { k: 0, logo: 0 }, marks: {} } };
export const plays = {};
export const chapters = {
  arrival: () => import('./arrival.js').then(m => m.default),
  runaway: () => import('./runaway.js').then(m => m.default),
  debt: () => import('./debt.js').then(m => m.default),
  beam: () => import('./beam.js').then(m => m.default),
  gunners: () => import('./gunners.js').then(m => m.default),
  deal: () => import('./deal.js').then(m => m.default),
  jam: () => import('./jam.js').then(m => m.default),
  rescue: () => import('./rescue.js').then(m => m.default),
  ludicrous: () => import('./ludicrous.js').then(m => m.default),
};
