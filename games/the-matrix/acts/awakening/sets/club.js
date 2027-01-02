import { room, block, pillar, N, S, E, W } from '../../../core/kit.js';

// Underground club. x -12..12, z -9..9. Bar along the west wall, stage north, alcove in the east wall.
export const PILLARS = [[-5, -3], [5, -3], [-5, 4], [5, 4]];
export const CAGES = [[-2.5, -6.5], [3, -6.5], [8.5, -5]];
export default {
  id: 'awk-club', look: 'club', ambience: 'club', floor: 0, floorMat: 'concrete', bounds: [-14, -2, -12, 16, 8, 14],
  colliders: [
    ...room(-12, -9, 12, 9, 5.5, { mat: 'concrete', gaps: [{ side: 'e', at: 1, w: 3.2, h: 3 }, { side: 's', at: -2, w: 2.4, h: 3 }] }),
    ...room(12.2, -0.6, 14.4, 2.6, 3, { skip: 'w', mat: 'concrete' }),
    ...room(-3.2, 9.2, -0.8, 12.5, 3, { skip: 'n', mat: 'concrete' }),
    block(-9.6, 0, 0.8, 1.1, 8, { mat: 'metal' }), { min: [-12, 0, -4.2], max: [-10, 3, 4.2], clip: true },
    block(0, -8.2, 8, 0.8, 1.6, { mat: 'metal' }),
    ...PILLARS.map(([x, z]) => pillar(x, z, 0.35, 5.5, { mat: 'metal' })),
    block(10.3, 6.9, 0.7, 5.5, 0.7, { mat: 'brick' }), block(11.75, -4.4, 0.5, 5.5, 9, { clip: true }), block(11.75, 5.8, 0.5, 5.5, 6.4, { clip: true }),
    ...CAGES.map(([x, z]) => block(x, z, 1.6, 2.6, 1.6, { mat: 'metal', cam: false, shot: false })),
  ],
  anchors: { start: [-2, 0, 11, N], floor: [0, 0, 0.5, N], bar: [-8.5, 0, 1, W], bartender: [-10.8, 0, 0, E], choi: [-8.6, 0, -1.2, 1.2], dujour: [-8.5, 0, -2.2, 1.4],
    alcove: [9.4, 0, 6.0, -2.15], meet: [8.52, 0, 5.43, 0.99], arrive: [2.5, 0, 1.5, E], watch: [6.4, 0, 0.4, 0.5], cage: [6.8, 0, -4, 2] },
  props: {},
  emitters: [],
  env: { interior: true, reverb: 'hall', finish: { imperfect: 1, weather: 1.15, wear: 1.2, damp: 0.5, dust: 0.4 }, hdri: { id: 'club', mix: 0.35 }, contact: 0.8, fog: { density: 0.03, color: '#081a18' }, vol: { density: 0.02, lights: 0.5, ambient: 0.08, noise: 0.7 },
    ambient: { sky: '#3a7a70', ground: '#1a1410', intensity: 0.18 }, autoExposure: [-1, 1.6], key: 0.05, bloom: 0.12, grade: { teal: 0.9, warm: 0.1, sat: 1.0, contrast: 1.15 } },
  layout: { pillars: PILLARS, cages: CAGES, floor: [-8, -7, 11.2, 7.8], pier: [10.3, 6.9], meet: [8.96, 5.72], watch: [6.4, 0.4] },
};
