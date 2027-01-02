// Hand items and free-standing shared models.
import * as THREE from '../../vendor/three.js';
import { ITEMS, MODELS, MODEL_SIZE } from '../core/catalog.js';
import { ITEM_DATA } from './itemdata.js';
import { instance } from './store.js';

const ITEM_FILE = 'assets/props/items.glb', LABELS = 'assets/props/labels.webp';
const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

// An invisible stand-in that gives callers the right bounds before the mesh arrives.
const ghosts = new Map(); let ghostMat = null;
function ghost(key, b) {
  let g = ghosts.get(key);
  if (!g) {
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b, 3));
    g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])); g.computeBoundingSphere(); g.userData.shared = true; ghosts.set(key, g);
  }
  ghostMat ||= new THREE.MeshBasicMaterial({ visible: false });
  const m = new THREE.Mesh(g, ghostMat); m.visible = false; m.userData.hgIgnore = true; m.name = 'bounds'; return m;
}

export class Models {
  constructor(R, store, mats) { this.R = R; this.store = store; this.mats = mats; this.live = new Set(); }

  files(id) { return ITEM_DATA[id] ? ITEM_FILE : null; }
  has(id) { return !!this.files(id); }
  tex() { return this.store.texture(LABELS); }
  load(id) { const f = this.files(id); if (!f) return Promise.resolve(); const e = this.store.file(f); e.pin = f === ITEM_FILE; return Promise.all([e.p, this.tex().p]); }

  bind(small) {
    const M = this.mats, tex = this.tex().tex;
    const kit = small ? M.kit({ wear: 0.35, dirt: 0.2, grime: 8, bump: 0.6, dust: 0 }) : M.kit({ wear: 0.5, dirt: 0.35, grime: 2.5 });
    const decal = tex ? M.decal('labels', tex, { dirt: 0.08 }) : kit;
    const glass = M.glass({ color: '#c8d8dc', opacity: 0.12 });
    return g => (g === 'decal' ? decal : g === 'glass' ? glass : kit);
  }

  // Calls fn(node) once the file and labels are in.
  when(id, fn) {
    const e = this.store.file(this.files(id)), t = this.tex();
    const go = () => { const n = e.nodes[id]; if (n) fn(n); else if (e.gltf) console.warn('props: missing', id); };
    if (e.gltf && t.tex) go(); else this.store.track(Promise.all([e.p, t.p]).then(go));
  }

  // ------------------------------------------------------------ items
  item(id) {
    const d = ITEM_DATA[id]; if (!d) return null;
    const root = new THREE.Group(); root.name = 'item:' + id;
    root.userData.item = id; root.userData.grip = d[0]; root.userData.radius = d[1];
    let gone = false, g = null;
    this.when(id, n => {
      if (gone) return; g?.removeFromParent();
      const { root: o } = instance(n, this.bind(true), { shadow: Math.max(d[5] - d[2], d[6] - d[3], d[7] - d[4]) > 0.08 }); root.add(o);
    });
    if (!root.children.length) root.add(g = ghost(id, d.slice(2)));
    root.userData.dispose = () => { gone = true; root.removeFromParent(); };
    return root;
  }
}
