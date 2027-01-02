import { room, block, N, S, E } from '../../../core/kit.js';

// Interrogation room x -2.6..2.6, z -2.6..2.6, ceiling 3. Door on the north wall behind Smith, one-way mirror on
// the west wall. Neo sits south facing north. The CCTV wall stands apart at x = 30, facing +Z.
export const PAGES = [
  { title: 'ANDERSON, THOMAS A.', label: 'Thomas Anderson', lines: ['Occupation: programmer', 'Employer: Metacortex', 'Taxes: filed, on time', 'Record: none', 'Notes: assists landlady'], stamp: 'COVER' },
  { title: 'ALIAS: NEO', label: 'Alias: Neo', lines: ['Intrusion: 41 counts', 'Forged credentials', 'Contraband software', 'Contact: unknown parties', 'Status: monitored'], stamp: 'ACTIVE' },
  { title: 'SURVEILLANCE LOG', label: 'Surveillance log', lines: ['02:10  leaves apartment', '02:40  underground club', '03:15  contact observed', 'Contact: unidentified', 'Recommendation: acquire'], stamp: 'PRIORITY' },
];

export default {
  id: 'awk-interrogation', look: 'interrogation', ambience: 'hum', floor: 0, floorMat: 'tile', bounds: [-5, -2, -8, 36, 6, 8],
  colliders: [
    ...room(-2.6, -2.6, 2.6, 2.6, 3, { gaps: [{ side: 'n', at: 1.2, w: 1.1, h: 2.2 }] }),
    ...room(0.2, -5.2, 2.2, -2.8, 3, { skip: 's' }),
    block(0, 0, 2.0, 0.76, 1.0, { mat: 'metal', cam: false }),
  ],
  anchors: { start: [0, 0, 0.9, N], neo: [0, 0, 0.9, N], smith: [0, 0, -0.9, S], outside: [1.2, 0, -3.6, S], outside2: [0.8, 0, -4.3, S], outside3: [1.6, 0, -4.8, S],
    door_in: [1.2, 0, -2.0, N], brown: [-0.95, 0, 2.05, 2.7], jones: [-1.7, 0, -1.6, 0.8], table: [0, 0.76, 0, E],
    hold1: [-0.55, 0, 0.72, N], hold2: [-0.55, 0, -0.72, S], hold3: [0.3, 0, -0.8, -0.5] },
  props: {
    chair_n: { kind: 'chair', pos: [0, 0, 0.9], yaw: N, size: [0.5, 0.9, 0.5], mat: 'metal' },
    chair_s: { kind: 'chair', pos: [0, 0, -0.9], yaw: S, size: [0.5, 0.9, 0.5], mat: 'metal' },
    door: { kind: 'door', pos: [1.2, 0, -2.7], yaw: S, size: [1.1, 2.2, 0.06], mat: 'metal' },
    dossier: { kind: 'dossier', pos: [-0.12, 0.76, -0.22], yaw: N, size: [0.26, 0.09, 0.32], visible: false },
    case: { kind: 'case', pos: [0.82, 0.76, -0.36], yaw: 0.4, size: [0.1, 0.04, 0.2], visible: false },
    bug: { kind: 'bug', pos: [0, 1.3, 0], size: [0.05, 0.05, 0.2], visible: false, mat: 'metal' },
  },
  // A bright, hard-lit box. Exposure stays in a narrow band so the walls hold their level from shot to shot.
  env: { interior: true, reverb: 'small', finish: { imperfect: 0.6, weather: 0.2, wear: 0.3, damp: 0, dust: 0.15 }, hdri: { id: 'office', mix: 0.2 }, contact: 1.2, grounding: 1.2, giBox: [-3, -0.5, -5.4, 3, 3.3, 3], probes: [{ pos: [0, 1.6, 0], box: [-2.6, 0, -2.6, 2.6, 3, 2.6] }],
    ambient: { sky: '#d0e4c4', ground: '#7a886e', intensity: 0.6 }, key: 0.26, autoExposure: [-0.4, 0.4], exposure: -0.3, autoLight: false, fill: { key: 0.1, rim: 0.25 },
    charLimit: 0.9, bounce: 0.7, fog: { density: 0.004, color: '#80907a' },
    vol: { density: 0.006, lights: 0.4, ambient: 0.02, noise: 0.3 }, vignette: 0.32, ao: 1.1, levels: 0.5, grade: { contrast: 1.16, strength: 0.7, sat: 0.85 } },
  layout: { cctv: [30, 1.6, 0], cam: [-2.35, 2.8, 2.35], mirror: [-2.57, 1.55, 0], mirrorSize: [2.6, 1.2] },
};
