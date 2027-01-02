// Government tower roof. Access hut to the south, raised helipad to the north.
import { block } from '../../../core/kit.js';
import { ROOF as R, N, S, W } from '../layout.js';

const P = R.pad, c = (min, max, o = {}) => ({ min, max, mat: 'concrete', ...o });
const [hx, hy, hz, hyaw] = R.heli;
const colliders = [
  c([-R.x, -3, R.z0], [R.x, 0, R.z1], { tag: 'floor' }),
  c([-P.x, -3, P.z0], [P.x, P.y, P.z1], { tag: 'climb' }),
  // parapets
  c([-R.x - 0.4, -3, R.z0 - 0.4], [-R.x, 0.9, R.z1 + 0.4], { tag: 'cover' }),
  c([R.x, -3, R.z0 - 0.4], [R.x + 0.4, 0.9, R.z1 + 0.4], { tag: 'cover' }),
  c([-R.x, -3, R.z1], [R.x, 0.9, R.z1 + 0.4], { tag: 'cover' }),
  c([-R.x, -3, R.z0 - 0.4], [-P.x, 0.9, R.z0], { tag: 'cover' }),
  c([P.x, -3, R.z0 - 0.4], [R.x, 0.9, R.z0], { tag: 'cover' }),
  // invisible keepers
  c([-R.x - 0.4, 0.9, R.z0 - 0.4], [-R.x, 6, R.z1 + 0.4], { clip: true }),
  c([R.x, 0.9, R.z0 - 0.4], [R.x + 0.4, 6, R.z1 + 0.4], { clip: true }),
  c([-R.x, 0.9, R.z1], [R.x, 6, R.z1 + 0.4], { clip: true }),
  c([-R.x, 0.9, R.z0 - 0.4], [-P.x, 6, R.z0], { clip: true }),
  c([P.x, 0.9, R.z0 - 0.4], [R.x, 6, R.z0], { clip: true }),
  c([-P.x - 0.4, P.y, P.z0 - 0.4], [-P.x, 7, P.z1], { clip: true }),
  c([P.x, P.y, P.z0 - 0.4], [P.x + 0.4, 7, P.z1], { clip: true }),
  c([-P.x, P.y, P.z0 - 0.4], [P.x, 7, P.z0], { clip: true }),
  // stairs up to the pad (ramp rises toward local +Z, so turn it north)
  ...[R.steps, R.steps2].map(s => ({ ramp: [s.x, 0, R.z0 + s.len / 2, s.w, P.y, s.len], yaw: N, mat: 'concrete' })),
  block(R.hut.x, R.hut.z, R.hut.sx, R.hut.h, R.hut.sz, { mat: 'metal', tag: 'cover' }),
  // plant
  block(12.5, 11, 3, 1.6, 2.2, { mat: 'metal', tag: 'cover' }),
  block(13, 4, 1.6, 1.1, 3, { mat: 'metal', tag: 'cover' }),
  block(-13, -3, 1.8, 1.2, 2.6, { mat: 'metal', tag: 'cover' }),
  block(-12.5, 6, 2.4, 1.0, 1.4, { mat: 'concrete', tag: 'vault' }),
  block(9.25, 14.5, 7.3, 1.1, 0.9, { mat: 'metal', tag: 'cover' }),
  block(-15.4, 0, 1.2, 0.9, 6.6, { mat: 'metal' }),
  block(15.4, 6.8, 1.2, 0.7, 7, { mat: 'metal' }),
  block(15.2, -9, 0.8, 1.5, 0.8, { mat: 'metal', cam: false }), block(-15.2, -9.5, 1, 1.6, 0.8, { mat: 'metal', cam: false }),
  block(1.5, 15.3, 0.8, 1.6, 1, { mat: 'metal', cam: false }), block(-11, 15.2, 0.9, 1.4, 0.9, { mat: 'metal', cam: false }),
  // parked helicopter body (nose toward +X)
  { box: [hx + 1.0, hy + 1.5, hz, 6.2, 3, 2.6], mat: 'metal', id: 'heli' },
  { box: [hx - 5, hy + 1.8, hz, 6, 1.2, 0.8], mat: 'metal', id: 'heli', cam: false },
];

export default {
  id: 'gov-roof', look: 'rooftop', assets: ['assets/rescue/roof.glb', 'assets/rescue/heli.glb'], view: () => import('../view/gov-roof.view.js'), ambience: 'wind_high', floor: null, floorMat: 'concrete',
  bounds: [-30, -10, -45, 30, 30, 30], killY: -12,
  colliders,
  anchors: {
    start: [-5.5, 0, 8.8, N - 0.3], start2: [-7, 0, 9.2, N - 0.4],
    door: [R.hut.x, 0, R.hut.z - R.hut.sz / 2 - 0.6, N],
    s1: [-1, 0, 4, -0.8], s2: [-9, 0, 2, 0.5], s3: [3, 0, 7, W], s4: [-2, 0, -3, -0.3], s5: [6, 0, 1, -1], s6: [-8, 0, -5, 0.2], s7: [8, 0, -6, -0.6], s8: [1, 0, -8, 0],
    duel: [R.duel[0], 0, R.duel[2], N],
    agent: [R.duel[0] + 0.5, 0, R.duel[2] - 10, S],
    agent_near: [R.duel[0] + 0.4, 0, R.duel[2] - 1.6, S],
    flank: [R.duel[0] + 1.5, 0, R.duel[2] - 1.7, W],
    wait: [-6, 0, 5, N - 0.6],
    steps: [R.steps2.x, 0, R.z0 + 3.2, N],
    steps_top: [R.steps2.x, P.y, R.z0 - 1, N],
    steps_l: [R.steps.x, 0, R.z0 + 3.2, N],
    board: [hx + 0.3, P.y, hz + 2.2, N], board2: [hx + 2.2, P.y, hz + 2.3, N],
    pad_edge: [1.0, P.y, R.z0 - 0.8, S],
    pad_foot: [1.0, 0, R.z0 + 1.2, S],
  },
  props: {
    heli: { kind: 'heli', model: 'b212', pos: [hx, hy, hz], yaw: hyaw, size: [3, 4, 13], mat: 'metal', state: 0 },
    hutdoor: { kind: 'door', pos: [R.hut.x, 0, R.hut.z - R.hut.sz / 2], yaw: N, size: [1.2, 2.3, 0.1], mat: 'metal', state: 1 },
    debris: { kind: 'marker', pos: [0, 0, 0], hidden3d: true },
  },
  emitters: [{ fx: 'smoke', pos: [R.hut.x + 0.5, 2.4, R.hut.z - 2.2], scale: 1.5 }, { fx: 'wind_debris', pos: [0, 1, 0], size: [30, 3, 30] }],
  env: { interior: false, sky: 'overcast', sun: { dir: [0.45, 0.7, -0.55], color: '#f4f6dc', intensity: 3 }, fog: { color: '#c4d2bc', density: 0.0011 }, wind: [3, 0, 1.5], reverb: 'outdoor' },
  variants: {
    calm: { emitters: [], props: { hutdoor: { kind: 'door', pos: [R.hut.x, 0, R.hut.z - R.hut.sz / 2], yaw: N, size: [1.2, 2.3, 0.1], mat: 'metal', state: 0 } } },
  },
};
