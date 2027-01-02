// City airspace for the helicopter rescue. The office sits at the same coordinates as in gov-office.
import { AIR, OFFICE as O, N, E, W } from '../layout.js';
import { city } from '../city.js';
import { officeColliders, officeAnchors, officeProps, sprinklers } from './gov-office.js';

const L = AIR.land, P = AIR.plant, G = AIR.glass, y = L.y, cx = (L.x0 + L.x1) / 2;
const c = (min, max, o = {}) => ({ min, max, mat: 'concrete', ...o });

const colliders = [
  ...officeColliders(),
  c([O.x0 - 0.2, -1, O.bay.z - 0.2], [O.corr.x1 + 0.2, 0, O.corr.z1 + 0.2], { mat: 'water', tag: 'floor' }),
  // landing roof
  c([L.x0, AIR.street, L.z0], [P.x1, y, L.z1], { tag: 'floor' }),
  c([P.x0, y, P.z0], [P.x1, y + P.h, P.z1], { mat: 'metal' }),
  c([L.x0, y, L.z0], [L.x1, y + 0.35, L.z0 + 0.6]),
  c([L.x0, y, L.z0], [L.x0 + 0.6, y + 0.35, L.z1]),
  c([L.x0, y, L.z1 - 0.6], [L.x1, y + 0.35, L.z1]),
  c([L.x0 - 0.5, y, L.z0 - 0.5], [L.x1, y + 6, L.z0], { clip: true }),
  c([L.x0 - 0.5, y, L.z0], [L.x0, y + 6, L.z1], { clip: true }),
  c([L.x0 - 0.5, y, L.z1], [L.x1, y + 6, L.z1 + 0.5], { clip: true }),
  c([L.x1, y, L.z0], [L.x1 + 0.5, y + 6, L.z1], { clip: true }),
  // glass tower
  c([G.x - G.w / 2, AIR.street, G.z - G.d], [G.x + G.w / 2, G.top, G.z], { mat: 'glass' }),
  ...city().filter(b => Math.abs(b.x) < 160 && b.z < 100 && b.z > -600).map(b => c([b.x - b.w / 2, AIR.street, b.z - b.d / 2], [b.x + b.w / 2, b.top, b.z + b.d / 2], { mat: 'glass', tag: 'tower' })),
];

const door = (P.z0 + P.z1) / 2 - 4;
export default {
  id: 'gov-air', look: 'rooftop', ambience: 'helicopter', floor: null, floorMat: 'concrete',
  bounds: [-400, AIR.street - 10, -700, 400, 200, 300], killY: AIR.street,
  colliders,
  anchors: {
    start: [cx, y, L.z1 - 8, N],
    ...Object.fromEntries(Object.entries(officeAnchors).filter(([k]) => k !== 'start')),
    office: officeAnchors.start,
    land: [cx - 1, y, L.z1 - 9, N], land2: [cx + 2, y, L.z1 - 7, N],
    edge: [cx, y, L.z0 + 1.0, N],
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
    crack: { kind: 'marker', pos: [cx, y - 12, L.z0], hidden3d: true },
    plantdoor: { kind: 'door', pos: [P.x0, y, door], yaw: W, size: [1.4, 2.4, 0.1], mat: 'metal' },
    harness: { kind: 'harness', pos: [cx + 0.4, y, door + 1.2], size: [0.6, 0.1, 0.6], mat: 'fabric', visible: false },
    wreckfire: { kind: 'marker', pos: AIR.impact, hidden3d: true },
  },
  emitters: sprinklers().slice(0, 4),
  env: { interior: false, sky: 'overcast', sun: { dir: [0.5, 0.65, 0.55], color: '#f4f6dc', intensity: 3 }, fog: { color: '#c4d2bc', density: 0.0011 }, wind: [4, 0, 2], reverb: 'open', far: 2400 },
  variants: {
    after: { ambience: 'wind_high', emitters: [{ fx: 'smoke', pos: [G.x, y - 30, G.z + 8], scale: 12 }, { fx: 'fire', pos: [G.x, y - 40, G.z + 6], scale: 8 }],
      props: { facade: { kind: 'marker', pos: AIR.impact, hidden3d: true, state: 1 }, heli: { kind: 'heli', model: 'b212', pos: [G.x, AIR.street, G.z + 10], size: [3, 4, 13], visible: false } } },
  },
};
