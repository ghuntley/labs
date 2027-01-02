// City airspace for the helicopter rescue. The office sits at the same coordinates as in gov-office.
import { AIR, OFFICE as O, N, E, W } from '../layout.js';
import { city } from '../city.js';
import { AIR_ENV } from '../looks.js';
import { SHARED } from '../clutter.js';
import { officeColliders, officeAnchors, officeProps, sprinklers } from './gov-office.js';

const L = AIR.land, P = AIR.plant, G = AIR.glass, y = L.y, cx = (L.x0 + L.x1) / 2, cz = (L.z0 + L.z1) / 2;
const c = (min, max, o = {}) => ({ min, max, mat: 'concrete', ...o });

const colliders = [
  ...officeColliders(),
  c([O.x0 - 0.2, -1, O.bay.z - 0.2], [O.corr.x1 + 0.2, 0, O.corr.z1 + 0.2], { mat: 'water', tag: 'floor' }),
  // landing roof
  c([L.x0, AIR.street, L.z0], [P.x1, y, L.z1], { tag: 'floor' }),
  c([P.x0, y, P.z0], [P.x1, y + P.h, P.z1], { mat: 'metal' }),
  // clutter on the flanks (art/air.py)
  ...[[L.x0 + 2.6, 3.5, 2.2, 0.8, 3.2], [L.x0 + 2.6, 10.5, 2.2, 0.8, 3.2], [L.x0 + 1.8, -2.65, 0.6, 1, 2.3], [L.x1 - 2.2, 12.5, 2.6, 1.3, 1.8], [L.x1 - 0.45, 6.5, 0.6, 1.7, 1.5], [L.x1 - 0.45, 1.5, 0.6, 1.5, 1.1],
    [L.x1 - 1.5, -12.5, 0.9, 1.6, 0.9], [L.x1 - 1.6, -15, 1, 1.6, 0.8], [L.x0 + 2.2, 14.6, 1.1, 0.4, 1.1]].map(([x, z, w, h, d]) => c([x - w / 2, y, cz + z - d / 2], [x + w / 2, y + h, cz + z + d / 2], { mat: 'metal' })),
  c([L.x0, y, L.z0], [L.x1, y + 0.35, L.z0 + 0.6]),
  c([L.x0, y, L.z0], [L.x0 + 0.6, y + 0.35, L.z1]),
  c([L.x0, y, L.z1 - 0.6], [L.x1, y + 0.35, L.z1]),
  c([L.x0 - 0.5, y, L.z0 - 0.5], [L.x1, y + 6, L.z0], { clip: true }),
  c([L.x0 - 0.5, y, L.z0], [L.x0, y + 6, L.z1], { clip: true }),
  c([L.x0 - 0.5, y, L.z1], [L.x1, y + 6, L.z1 + 0.5], { clip: true }),
  c([L.x1, y, L.z0], [L.x1 + 0.5, y + 6, L.z1], { clip: true }),
  // the tower around the office stops stray rounds
  c([-22, AIR.street, -6.2], [22, -1, 34], { mat: 'metal' }), c([-22, O.cove + 0.3, -6.2], [22, AIR.tower.top, 34], { mat: 'metal' }),
  c([-22, -1, -6.2], [O.x0 - 0.2, O.cove + 0.3, 34], { mat: 'metal' }), c([O.corr.x1 + 0.2, -1, -6.2], [22, O.cove + 0.3, 34], { mat: 'metal' }),
  // glass tower
  c([G.x - G.w / 2, AIR.street, G.z - G.d], [G.x + G.w / 2, G.top, G.z], { mat: 'glass' }),
  ...city().filter(b => Math.abs(b.x) < 160 && b.z < 100 && b.z > -600).map(b => c([b.x - b.w / 2, AIR.street, b.z - b.d / 2], [b.x + b.w / 2, b.top, b.z + b.d / 2], { mat: 'glass', tag: 'tower' })),
];

const door = (P.z0 + P.z1) / 2 - 4;
export default {
  id: 'gov-air', look: 'rooftop', assets: ['assets/rescue/air.glb', 'assets/rescue/office.glb', 'assets/rescue/wreck.glb', 'assets/rescue/heli.glb'], view: () => import('../view/gov-air.view.js'), ambience: 'helicopter', floor: null, floorMat: 'concrete',
  bounds: [-400, AIR.street - 10, -700, 400, 200, 300], killY: AIR.street,
  colliders,
  anchors: {
    start: [cx, y, L.z1 - 8, N],
    ...Object.fromEntries(Object.entries(officeAnchors).filter(([k]) => k !== 'start')),
    office: officeAnchors.start,
    land: [cx - 1, y, L.z1 - 9, N], land2: [cx + 2, y, L.z1 - 7, N],
    edge: [AIR.edgeX, y, L.z0 + 1.0, N],
    embrace: [cx, y, L.z0 + 3.2, E], embrace2: [cx + 0.7, y, L.z0 + 3.2, W],
    sage: [cx - 1.5, y, L.z0 + 6.5, 2.64],
    plantdoor: [P.x0 - 0.8, y, door, W],
    ag1: [cx + 1, y, door + 1, W], ag2: [cx + 3.5, y, door - 1.5, W + 0.6], ag3: [cx + 3.8, y, door + 3.2, W - 0.6],
    ag_edge: [cx - 3, y, L.z0 + 1.6, N],
  },
  props: {
    ...officeProps({ chair2: true, wet: 1 }),
    heli: { kind: 'heli', model: 'b212', pos: AIR.hover.slice(0, 3), yaw: AIR.hover[3], size: [3, 4, 13], mat: 'metal', state: 1 },
    rope: { kind: 'marker', pos: [0, 0, 0], hidden3d: true },
    facade: { kind: 'marker', pos: AIR.impact, hidden3d: true },
    crack: { kind: 'marker', pos: [AIR.edgeX, y - 10, L.z0], hidden3d: true },
    plantdoor: { kind: 'door', pos: [P.x0, y, door], yaw: W, size: [1.4, 2.4, 0.1], mat: 'metal' },
    harness: { kind: 'harness', pos: [cx + 0.4, y, door + 1.2], size: [0.6, 0.1, 0.6], mat: 'fabric', visible: false },
  },
  emitters: sprinklers().slice(0, 4),
  env: { ...AIR_ENV, dress: SHARED['gov-air'] },
  variants: {
    after: { ambience: 'wind_high', emitters: [{ fx: 'embers', pos: [G.x, AIR.impact[1], G.z + 6], size: [24, 20, 10] }],
      props: { facade: { kind: 'marker', pos: AIR.impact, hidden3d: true, state: 1 }, heli: { kind: 'heli', model: 'b212', pos: [G.x, AIR.street, G.z + 10], size: [3, 4, 13], visible: false } } },
  },
};
