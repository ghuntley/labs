// Granite lobby. Enter from the south (+Z), fight north through the colonnade to the lifts.
import { block } from '../../../core/kit.js';
import { LOBBY as L, N, S, E, W } from '../layout.js';
import { LOBBY_GRADE } from '../looks.js';
import { SHARED } from '../clutter.js';

const wall = (min, max, o = {}) => ({ min, max, mat: 'stone', ...o });
const B = L.bank, t = 0.4;
const colliders = [
  // hall side walls, long and flat for wall runs
  wall([-L.x - t, 0, L.z0 - t], [-L.x, L.entryH, L.z1], { tag: 'wallrun' }),
  wall([L.x, 0, L.z0 - t], [L.x + t, L.entryH, L.z1], { tag: 'wallrun' }),
  wall([-L.x, 0, L.z1], [L.x, L.entryH, L.z1 + t], { mat: 'glass' }),
  wall([-L.x, 0, L.z0 - t], [-B.x, L.h, L.z0]),
  wall([B.x, 0, L.z0 - t], [L.x, L.h, L.z0]),
  wall([-B.x, B.h, L.z0 - t], [B.x, L.h, L.z0]),
  wall([-L.x, L.h, L.z0], [L.x, L.h + t, L.gate], { tag: 'ceiling' }),
  wall([-L.x, L.h, L.gate], [L.x, L.entryH, L.gate + t], { tag: 'ceiling' }),
  wall([-L.x, L.entryH, L.gate], [L.x, L.entryH + t, L.z1], { tag: 'ceiling' }),
  // lift bank
  wall([-B.x - t, 0, B.z0 - t], [-B.x, B.h, L.z0]),
  wall([B.x, 0, B.z0 - t], [B.x + t, B.h, L.z0]),
  wall([-B.x, 0, B.z0 - t], [-0.8, B.h, B.z0]),
  wall([0.8, 0, B.z0 - t], [B.x, B.h, B.z0]),
  wall([-0.8, 2.5, B.z0 - t], [0.8, B.h, B.z0]),
  wall([-B.x, B.h, B.z0], [B.x, B.h + t, L.z0], { tag: 'ceiling' }),
  // inside the end lift car
  wall([-1.4, 0, B.z0 - 2.8], [-1.2, 2.6, B.z0], { mat: 'metal' }),
  wall([1.2, 0, B.z0 - 2.8], [1.4, 2.6, B.z0], { mat: 'metal' }),
  wall([-1.4, 0, B.z0 - 3], [1.4, 2.6, B.z0 - 2.8], { mat: 'metal' }),
  wall([-1.4, 2.6, B.z0 - 3], [1.4, 2.8, B.z0], { mat: 'metal', tag: 'ceiling' }),
  // checkpoint
  block(L.xray.x, L.xray.z, L.xray.sx, L.xray.h, L.xray.sz, { mat: 'metal', tag: 'cover' }),
  block(L.desk.x, L.desk.z, L.desk.sx, L.desk.h, L.desk.sz, { mat: 'stone', tag: 'cover' }),
  block(-L.detector.w / 2 - 0.08, L.gate, 0.16, L.detector.h, 0.7, { mat: 'metal', cam: false }),
  block(L.detector.w / 2 + 0.08, L.gate, 0.16, L.detector.h, 0.7, { mat: 'metal', cam: false }),
  block(-1.25, L.gate, 0.8, 1.0, 0.5, { mat: 'metal', cam: false }),
  block(1.15, L.gate, 0.65, 1.0, 0.5, { mat: 'metal', cam: false }),
  block(-5.75, L.gate, 5.5, 1.1, 0.3, { mat: 'glass', tag: 'vault', cam: false }),
  block(6.1, L.gate, 4.8, 1.1, 0.3, { mat: 'glass', tag: 'vault', cam: false }),
];
const props = {
  detector: { kind: 'detector', pos: [L.detector.x, 0, L.gate], size: [1.6, 2.6, 0.7], mat: 'metal' },
  bag: { kind: 'bag', pos: [L.xray.x, 0.78, L.gate + 1.3], size: [0.4, 0.35, 0.7], mat: 'fabric', visible: false },
  revdoor: { kind: 'revdoor', pos: [L.rev.x, 0, L.rev.z], size: [3, 2.6, 3], mat: 'glass' },
  lift: { kind: 'lift', pos: [0, 0, B.z0 - 0.15], size: [1.6, 2.5, 0.1], mat: 'metal' },
  liftcall: { kind: 'marker', pos: [1.3, 1.2, B.z0], hidden3d: true },
  // 0 pristine .. 1 wrecked: rubble, brass and haze accumulate
  wreck: { kind: 'marker', pos: [0, 0, 0], hidden3d: true },
  blast: { kind: 'marker', pos: [0, 0, B.z0], hidden3d: true },
};
const anchors = {
  start: [0.6, 0, 21.5, N], start2: [-0.8, 0, 22, N],
  entrance: [0, 0, 22.5, N],
  approach: [0, 0, 12.5, N], detector: [0, 0, 8.6, N],
  xray_in: [L.xray.x, 0, 12.3, N], xray_out: [L.xray.x, 0, 7.8, S],
  g1: [1.1, 0, 7.6, S - 0.5], g2: [-1.2, 0, 7.4, S + 0.4], g3: [2.8, 0, 8.2, S], g4: [-5.6, 0, 6.8, S + 0.6], g5: [5.8, 0, 7.5, S - 0.6],
  hall: [0, 0, 6, N], hall2: [-1.4, 0, 6.5, N],
  mid: [0, 0, -6, N], mid2: [-2.2, 0, -5, N],
  far: [0, 0, -15, N], far2: [2, 0, -14, N],
  bank: [0, 0, -25, N], bank2: [-1, 0, -24, N],
  liftcall: [0.9, 0, B.z0 + 0.8, N],
  lift_in: [0.5, 0, B.z0 - 1.5, S], lift_in2: [-0.5, 0, B.z0 - 1.5, S],
  civ1: [-5, 0, 17, E], civ2: [5.5, 0, 15, W], civ3: [4, 0, 20, N + 0.6],
};
// Pillars: a solid core plus a breakable stone skin.
L.pillarZ.forEach((z, i) => {
  for (const s of [-1, 1]) {
    const x = s * L.pillarX, id = `p${s < 0 ? 'w' : 'e'}${i}`;
    colliders.push(block(x, z, L.pillarS - 0.1, L.h, L.pillarS - 0.1, { mat: 'stone', tag: 'cover', id }));
    props[id] = { kind: 'pillar', pos: [x, 0, z], size: [L.pillarS, L.h, L.pillarS], mat: 'stone', breakable: true, hp: 1e6 };
    anchors[`c${s < 0 ? 'w' : 'e'}${i}`] = [x, 0, z - 1.3, S];          // cover on the north side
    anchors[`s${s < 0 ? 'w' : 'e'}${i}`] = [x, 0, z + 1.3, N];          // cover on the south side
    anchors[`o${s < 0 ? 'w' : 'e'}${i}`] = [s * 6.8, 0, z, S];          // side aisle
  }
});
L.sideDoors.forEach((z, i) => {
  anchors[`dw${i}`] = [-7.6, 0, z, E]; anchors[`de${i}`] = [7.6, 0, z, W];
});
anchors.n1 = [-1.2, 0, -30, S]; anchors.n2 = [1.2, 0, -32, S]; anchors.n3 = [0, 0, -35, S];
anchors.n4 = [-1, 0, -27, S]; anchors.n5 = [1, 0, -26, S];
// Breakable cladding panels along the hall walls.
[-21.5, -10, 2].forEach((z, i) => {
  for (const s of [-1, 1]) props[`w${s < 0 ? 'w' : 'e'}${i}`] = { kind: 'panel', pos: [s * (L.x - 0.05), 0.6, z], yaw: s < 0 ? E : W, size: [3, 2.4, 0.1], mat: 'stone', breakable: true, hp: 1e6 };
});

export default {
  id: 'gov-lobby', look: 'lobby', assets: ['assets/rescue/lobby.glb'], view: () => import('../view/gov-lobby.view.js'), ambience: 'lobby', floor: 0, floorMat: 'stone',
  bounds: [-12, -2, -44, 12, 10, 28], killY: -20,
  colliders, anchors, props,
  emitters: [{ fx: 'dust_motes', pos: [0, 2.5, -6], size: [14, 4, 30] }],
  env: {
    interior: true, reverb: 'hall',
    sky: { type: 'haze', zenith: '#e8e8c0', horizon: '#fff4cc', gain: 2.6, clouds: 0.2 },
    sun: { dir: [0.18, 0.42, 0.89], color: '#fff4dc', intensity: 3.6, soft: 1.6 },
    ambient: { sky: '#aec2bc', ground: '#404846', intensity: 0.3, fill: 0.35 },
    fog: { color: '#3e4e4c', density: 0.006 },
    vol: { density: 0.012, aniso: 0.6, ambient: 0.15, sun: 1.2, lights: 0.6, noise: 0.5, dist: 50 },
    key: 0.1, ev: [-1, 1.2],
    grade: LOBBY_GRADE,
    fill: { key: 0.35, rim: 0.7, color: '#fff2e4', rimColor: '#deeee8' },
    bloom: 0.08, vignette: 0.4, giBox: [-9, -0.5, -41, 9, 8.2, 25],
    probes: [{ pos: [0, 1.8, -7], box: [-8.5, 0, -24, 8.5, 5.4, 24] }, { pos: [0, 1.8, 16], box: [-8.5, 0, -24, 8.5, 8, 24] }, { pos: [0, 1.6, -31], box: [-2.5, 0, -38, 2.5, 4.2, -24] }],
    reflectors: [{ y: 0, strength: 1, distort: 0.3 }],
    finish: { imperfect: 0.8, weather: 0.5, wear: 0.7 },
    dress: SHARED['gov-lobby'],
  },
  variants: {
    wrecked: { props: { wreck: { ...props.wreck, state: 1 } }, env: { dress: SHARED['gov-lobby:wrecked'] } },
  },
};
