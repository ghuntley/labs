// How each held thing sits in the hand, and plain stand-ins for when the prop library has none.
// Frames follow the prop library: the origin is the grip; pointed things run along +Z with +Y up; flat things lie in XZ facing +Y;
// bags hang toward -Y from a handle along Z; cups and the like stand upright facing +Z.
import * as THREE from '../vendor/three.js';

// grip: how the hand closes. mode: 'fist' (+Z leaves the fist on the thumb side), 'gun' (+Z along the fingers),
// 'hang' (hangs plumb below the hand), 'up' (stays upright in the fist), 'down' (a cane finding the floor),
// 'pinch' (a flat thing held by its edge), 'ear' (a receiver), 'staff' (held in both hands), 'chest'.
export const GRIPS = {
  knife: ['fist', 0.95], revolver: ['gun', 0.9], shotgun: ['gun', 0.9], cane: ['down', 0.9], syringe: ['fist', 0.8], postcard: ['pinch', 0.5], wallet: ['pinch', 0.6],
  key: ['pinch', 0.7], card: ['pinch', 0.5], book: ['pinch', 0.6], notebook: ['pinch', 0.55], photo: ['pinch', 0.5], papers: ['pinch', 0.5], cup: ['up', 0.6],
  cigarette: ['smoke', 0.45], phone: ['ear', 0.8], suitcase: ['hang', 1], doctorBag: ['hang', 1], crowbar: ['tool', 1], pipe: ['tool', 1], accordion: ['chest', 0.5],
  clipboard: ['pinch', 0.55], flashlight: ['gun', 0.95], bottle: ['up', 0.7], oar: ['staff', 1], teddy: ['up', 0.6], map: ['pinch', 0.5], magnifier: ['fist', 0.9],
  umbrella: ['shade', 1], briefcase: ['hang', 1], broom: ['staff', 1], pencil: ['smoke', 0.7], pad: ['pinch', 0.4], stick: ['tool', 0.9],
};
// What a pose puts in an empty hand.
export const IMPLIED = { holdPhone: 'phone', read: 'papers', write: 'pencil', smoke: 'cigarette', drink: 'cup', sweep: 'broom', playDrums: 'stick' };
// And what the other hand holds meanwhile.
export const IMPLIED_L = { write: 'pad', playDrums: 'stick' };

const mats = new Map();
function mat(R, c, rough = 0.6, metal = 0) {
  const k = c + ':' + rough + metal; if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal })); return mats.get(k);
}
export function disposeHeld() { for (const m of mats.values()) m.dispose(); mats.clear(); for (const g of geos) g.dispose(); geos.clear(); }
const geos = new Set();

// [shape, size..., x, y, z, colour] ; boxes w h d ; cylinders r h along Z ('z') or Y ('y')
const B = (w, h, d, x, y, z, c, m) => ['b', w, h, d, x, y, z, c, m], Z = (r, l, x, y, z, c, m, r2) => ['z', r, l, r2 ?? r, x, y, z, c, m], Y = (r, l, x, y, z, c, m, r2) => ['y', r, l, r2 ?? r, x, y, z, c, m], S = (r, x, y, z, c, sy = 1) => ['s', r, sy, 0, x, y, z, c];
const WOOD = 0x5a3a22, STEEL = 0x8a8e94, IRON = 0x2a2a2c, PAPER = 0xd8d0b8, LEATHER = 0x4a2c1a, BRASS = 0xa08040;
const flat = (w, l, c = PAPER, t = 0.002) => [B(w, t, l, 0, 0, l / 2 - 0.02, c)];
const SHAPES = {
  knife: [Z(0.013, 0.11, 0, 0, 0, IRON), B(0.05, 0.012, 0.012, 0, 0, 0.06, BRASS, 1), B(0.004, 0.03, 0.17, 0, 0.004, 0.15, STEEL, 1)],
  revolver: [B(0.03, 0.1, 0.04, 0, -0.01, 0, WOOD), B(0.025, 0.04, 0.08, 0, 0.05, 0.03, IRON, 1), Z(0.02, 0.04, 0, 0.055, 0.04, IRON, 1), Z(0.009, 0.12, 0, 0.065, 0.12, IRON, 1)],
  shotgun: [B(0.04, 0.1, 0.3, 0, -0.03, -0.17, WOOD), B(0.045, 0.06, 0.14, 0, 0.02, 0.05, IRON, 1), Z(0.013, 0.6, 0.013, 0.04, 0.42, IRON, 1), Z(0.013, 0.6, -0.013, 0.04, 0.42, IRON, 1), B(0.045, 0.035, 0.2, 0, 0.015, 0.24, WOOD)],
  cane: [Z(0.012, 0.9, 0, 0, 0.45, 0x1a1410), S(0.025, 0, 0, -0.01, STEEL)],
  syringe: [Z(0.014, 0.12, 0, 0, 0.04, 0x9ab0a0), Z(0.016, 0.015, 0, 0, -0.02, BRASS, 1), Z(0.016, 0.015, 0, 0, 0.1, BRASS, 1), Z(0.002, 0.07, 0, 0, 0.14, STEEL, 1), Z(0.004, 0.06, 0, 0, -0.05, STEEL, 1)],
  postcard: flat(0.14, 0.09, 0xc8b890), card: flat(0.09, 0.05), photo: flat(0.09, 0.12, 0x8a8478), papers: flat(0.21, 0.28, PAPER, 0.006), map: flat(0.4, 0.3, 0xc0b088),
  wallet: [B(0.1, 0.02, 0.09, 0, 0, 0.03, LEATHER)], key: [B(0.004, 0.02, 0.06, 0, 0, 0.03, BRASS, 1), B(0.006, 0.03, 0.05, 0, -0.03, 0, 0x7a1a1a)],
  book: [B(0.15, 0.035, 0.22, 0, 0, 0.08, 0x4a1e1a)], notebook: [B(0.09, 0.015, 0.14, 0, 0, 0.05, 0x1e1e22)], clipboard: [B(0.23, 0.008, 0.32, 0, 0, 0.13, WOOD), B(0.2, 0.004, 0.27, 0, 0.006, 0.13, PAPER)],
  cup: [Y(0.042, 0.085, 0, 0, 0, 0xd8d4c8, 0, 0.03)], cigarette: [Z(0.004, 0.07, 0, 0, 0.02, 0xe8e4dc)],
  phone: [Z(0.014, 0.18, 0, 0, 0, 0x111111), S(0.03, 0, -0.025, 0.09, 0x111111), S(0.03, 0, -0.025, -0.09, 0x111111)],
  suitcase: [B(0.18, 0.4, 0.6, 0, -0.24, 0, LEATHER), B(0.02, 0.02, 0.12, 0, -0.02, 0, IRON)], briefcase: [B(0.09, 0.3, 0.42, 0, -0.19, 0, 0x2a1a12), B(0.02, 0.02, 0.1, 0, -0.02, 0, IRON)],
  doctorBag: [B(0.2, 0.24, 0.42, 0, -0.17, 0, 0x1a1412), B(0.02, 0.02, 0.14, 0, -0.03, 0, IRON)],
  crowbar: [Z(0.011, 0.7, 0, 0, 0.25, 0x3a2020, 1), B(0.02, 0.08, 0.02, 0, 0.03, 0.6, 0x3a2020, 1)], pipe: [Z(0.018, 0.7, 0, 0, 0.25, 0x55504a, 1)],
  accordion: [B(0.3, 0.36, 0.18, 0, 0, 0.12, 0x1a1a1a), B(0.06, 0.38, 0.2, 0.17, 0, 0.12, 0x6a1418), B(0.06, 0.38, 0.2, -0.17, 0, 0.12, 0x6a1418)],
  flashlight: [Z(0.018, 0.2, 0, 0, 0.05, IRON, 1), Z(0.028, 0.05, 0, 0, 0.17, STEEL, 1, 0.018)], bottle: [Y(0.038, 0.2, 0, 0, 0, 0x1e3020), Y(0.014, 0.08, 0, 0.14, 0, 0x1e3020)],
  oar: [Z(0.02, 2.2, 0, 0, 0.9, WOOD), B(0.14, 0.015, 0.5, 0, 0, 2.1, WOOD)], teddy: [S(0.09, 0, -0.01, 0.03, 0x8a6038, 1.2), S(0.065, 0, 0.12, 0.03, 0x8a6038), S(0.025, 0.05, 0.17, 0.03, 0x8a6038), S(0.025, -0.05, 0.17, 0.03, 0x8a6038)],
  magnifier: [Z(0.012, 0.11, 0, 0, 0, WOOD), Y(0.05, 0.01, 0, 0, 0.11, BRASS, 1)], umbrella: [Z(0.008, 0.9, 0, 0, 0.4, IRON), Z(0.02, 0.25, 0, 0, 0.75, 0x141416, 0, 0.5)],
  pad: [B(0.13, 0.006, 0.19, 0, -0.004, 0.075, 0x3a2a20), B(0.124, 0.01, 0.18, 0, 0.004, 0.075, PAPER), ...[0.03, 0.06, 0.09, 0.12].map((z) => B(0.09, 0.001, 0.004, 0, 0.0095, z, 0x6a6458))],
  broom: [Z(0.014, 1.2, 0, 0, 0.3, WOOD), B(0.28, 0.05, 0.3, 0, 0, 1.0, 0x9a8048)], pencil: [Z(0.004, 0.12, 0, 0, 0.01, 0x8a6a20)], stick: [Z(0.006, 0.36, 0, 0, 0.1, 0xb08a58, 0, 0.008)],
};

export function standIn(R, id) {
  const g = new THREE.Group();
  for (const [t, a, b, c, x, y, z, colr, m] of SHAPES[id] || [B(0.05, 0.05, 0.1, 0, 0, 0, 0x777777)]) {
    let geo;
    if (t === 'b') geo = new THREE.BoxGeometry(a, b, c);
    else if (t === 's') { geo = new THREE.SphereGeometry(a, 10, 8); geo.scale(1, b, 1); }
    else { geo = new THREE.CylinderGeometry(a, c, b, 10); if (t === 'z') geo.rotateX(Math.PI / 2); }
    geos.add(geo);
    const mesh = new THREE.Mesh(geo, mat(R, colr, m ? 0.35 : 0.7, m ? 0.8 : 0)); mesh.position.set(x, y, z); mesh.castShadow = true; g.add(mesh);
  }
  g.userData.standIn = true; g.name = id;
  return g;
}
export function freeStandIn(g) { g.traverse((o) => { if (o.geometry) { o.geometry.dispose(); geos.delete(o.geometry); } }); }

// The library's receiver trails a cord the way its cups face, which would cross the cheek; leave it off.
export function cordless(obj) {
  if (obj.userData.standIn) return obj;
  obj.updateMatrixWorld(true);
  const inv = obj.matrixWorld.clone().invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), made = [];
  obj.traverse((m) => {
    const g = m.geometry; if (!g?.attributes.position || !g.index) return;
    M.multiplyMatrices(inv, m.matrixWorld); const P = g.attributes.position, I = g.index.array, far = new Uint8Array(P.count); let any = false;
    for (let i = 0; i < P.count; i++) if (v.fromBufferAttribute(P, i).applyMatrix4(M).y < -0.06) { far[i] = 1; any = true; }
    if (!any) return;
    const c = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]);
    const keep = [], groups = g.groups.length ? g.groups : [{ start: 0, count: I.length, materialIndex: 0 }];
    for (const gr of groups) {
      const s = keep.length;
      for (let i = gr.start; i < Math.min(I.length, gr.start + gr.count); i += 3) if (!far[I[i]] && !far[I[i + 1]] && !far[I[i + 2]]) keep.push(I[i], I[i + 1], I[i + 2]);
      if (g.groups.length) c.addGroup(s, keep.length - s, gr.materialIndex);
    }
    c.setIndex(keep); c.userData = g.userData; c.boundingSphere = g.boundingSphere; c.boundingBox = g.boundingBox;
    m.geometry = c; made.push(c);
  });
  const gone = obj.userData.dispose;
  obj.userData.dispose = () => { for (const c of made) { for (const k in c.attributes) c.deleteAttribute(k); c.dispose(); } gone?.(); };
  return obj;
}
