// Executive office where Morpheus is held. Morpheus sits at the origin facing the bay (-Z).
import { room, block, pillar } from '../../../core/kit.js';
import { OFFICE as O, AIR, bayPanes, N, S, E, W } from '../layout.js';

const wall = (min, max, o = {}) => ({ min, max, mat: 'plaster', ...o });

export function officeColliders() {
  const b = O.bay, c = O.corr, t = 0.2, d = O.door;
  const out = [
    ...room(O.x0, O.z0, O.x1, O.z1, O.h, { skip: ['n', 'e'], ceiling: false }),
    wall([O.x0 - t, O.cove, O.z0], [O.x1 + t, O.cove + t, O.z1 + t], { tag: 'ceiling' }),
    wall([O.x0 - t, 0, O.z0 - t], [-b.x, O.h, O.z0]),
    wall([b.x, 0, O.z0 - t], [O.x1 + t, O.h, O.z0]),
    // east partition with the door
    wall([O.x1, 0, O.z0], [c.x0, O.h, d.z - d.w / 2], { id: 'partition' }),
    wall([O.x1, 0, d.z + d.w / 2], [c.x0, O.h, O.z1 + t]),
    wall([O.x1, d.h, d.z - d.w / 2], [c.x0, O.h, d.z + d.w / 2]),
    // corridor
    wall([c.x1, 0, c.z0 - t], [c.x1 + t, c.h, c.z1 + t]),
    wall([O.x1, 0, O.z1 + t], [c.x0, c.h, c.z1 + t]),
    wall([O.x1, 0, c.z1], [c.x1 + t, c.h, c.z1 + t]),
    wall([c.x0, 0, c.z0 - t], [c.x1, c.h, c.z0], { mat: 'glass', cam: false }),
    wall([c.x0, c.h, c.z0], [c.x1, c.h + t, c.z1], { tag: 'ceiling' }),
    wall([-b.x, b.top, b.z - t], [b.x, O.h + t, O.z0], { tag: 'ceiling' }),
    // furniture
    block(O.desk.x, O.desk.z, O.desk.sx, O.desk.h, O.desk.sz, { mat: 'stone', tag: 'cover' }),
    block(O.sofa.x, O.sofa.z, O.sofa.sx, O.sofa.h, O.sofa.sz, { mat: 'fabric', tag: 'cover' }),
    block(O.credenza.x, O.credenza.z, O.credenza.sx, O.credenza.h, O.credenza.sz, { mat: 'stone' }),
    block(O.cart.x, O.cart.z, O.cart.sx, O.cart.h, O.cart.sz, { mat: 'metal', cam: false }),
    ...O.lamps.map(([x, z]) => pillar(x, z, 0.2, 1.8, { mat: 'metal', cam: false, shot: false })),
    pillar(0, 0, 0.3, 0.9, { mat: 'metal', cam: false, shot: false, id: 'chair' }),
    // keep walkers inside the bay
    ...bayPanes().map(p => ({ box: [p.x, 1.5, p.z, p.w, 3, 0.1], yaw: p.yaw, clip: true })),
  ];
  return out;
}

export const officeAnchors = {
  start: [0.6, 0, -5.2, S],
  chair: [0, 0, 0, N],
  smith_chair: [O.smithChair[0], 0, O.smithChair[1], S],
  window: [0.4, 0, -6.5, N],
  window_l: [-2.0, 0, -6.3, N + 0.5],
  window_r: [2.0, 0, -6.3, N - 0.5],
  front: [0.3, 0, -2.3, S],
  behind: [0.45, 0, 0.75, N],
  side_r: [1.5, 0, -0.6, W + 0.4],
  side_l: [-1.3, 0, -1.6, E - 0.8],
  inject: [0.75, 0, -0.15, W],
  cart: [-1.0, 0, 0.9, W],
  desk: [-2.3, 0, -3.4, E],
  desk_seat: [-4.15, 0, -3.4, E],
  sofa: [3.0, 0, -2.6, W],
  door_in: [3.8, 0, O.door.z, W],
  door_out: [5.6, 0, O.door.z, W],
  corr_n: [6, 0, -4, S],
  corr_mid: [6, 0, 5, N],
  corr_s: [6, 0, 10.5, N],
  trio_c: [2.0, 0, 1.9, N],
  trio_l: [1.1, 0, 1.5, E - 0.3],
  trio_r: [2.9, 0, 1.5, W + 0.3],
  lean: [0.25, 0, -0.85, S],
  leap: [0, 0, -6.9, N],
  a1: [-1.8, 0, -3.6, N], a2: [1.9, 0, -4.2, N], a3: [-0.9, 0, -1.9, N],
  a4: [2.6, 0, -0.8, N], a5: [-3.2, 0, -1.2, N], a6: [1.4, 0, 1.8, N],
};

export function officeProps(o = {}) {
  const b = O.bay, props = {
    chair: { kind: 'chair', pos: [0, 0, 0], yaw: N, size: [0.6, 0.9, 0.6], mat: 'metal' },
    chair2: { kind: 'chair', pos: [O.smithChair[0], 0, O.smithChair[1]], yaw: S, size: [0.6, 0.9, 0.6], mat: 'metal', visible: !!o.chair2 },
    door: { kind: 'door', pos: [O.x1 + 0.1, 0, O.door.z], size: [0.06, O.door.h, O.door.w], mat: 'wood' },
    tray: { kind: 'tray', pos: [O.cart.x, O.cart.h, O.cart.z], size: [0.5, 0.1, 0.4], mat: 'metal' },
    leads: { kind: 'leads', pos: [0, 0, 0], size: [1, 1, 1] },
    // state drives the room's condition: 0 intact .. 1 shredded
    damage: { kind: 'marker', pos: [0, 0, 0], hidden3d: true, state: o.damage || 0 },
    mood: { kind: 'marker', pos: [0, 0, 0], hidden3d: true, state: 0 },
    wet: { kind: 'marker', pos: [0, 0, 0], hidden3d: true, state: o.wet || 0 },
    holes: { kind: 'marker', pos: [O.x1, 1.2, -2], hidden3d: true, state: 0 },
  };
  bayPanes().forEach((p, i) => {
    props['pane' + i] = { kind: 'pane', pos: [p.x, b.sill, p.z], yaw: p.yaw, size: [p.w, b.top - b.sill, 0.03], mat: 'glass', breakable: true, hp: 20 };
  });
  return props;
}

export const sprinklers = () => O.sprinklers.map(([x, z]) => ({ fx: 'sprinkler', pos: [x, (x > O.x1 ? O.corr.h : O.h) - 0.05, z], size: [3.5, 3, 3.5], radius: 2.2, rate: 0.5 }));

export default {
  id: 'gov-office', look: 'office', assets: ['assets/rescue/office.glb'], view: () => import('../view/gov-office.view.js'), ambience: 'office', floor: 0, floorMat: 'carpet',
  bounds: [-8, -2, -12, 10, 6, 14], killY: -20,
  colliders: officeColliders(),
  anchors: officeAnchors,
  props: officeProps(),
  emitters: [{ fx: 'dust_motes', pos: [0, 1.6, -3], size: [7, 3, 6] }],
  env: { interior: true, sky: 'overcast', sun: { dir: [-0.35, 0.55, -0.75], color: '#e4f0e0', intensity: 2.2 }, fog: { color: '#b9c8bc', density: 0.0012 }, reverb: 'room', ground: AIR.street },
  variants: {
    seated: { props: { chair2: { ...officeProps({ chair2: true }).chair2 } } },
    wet: { ambience: 'sprinklers', floorMat: 'water', emitters: sprinklers(), props: { chair2: officeProps({ chair2: true }).chair2, wet: officeProps({ wet: 1 }).wet }, env: { wet: 1 } },
  },
};
