// Static models from the baked kits.
import * as THREE from './three.js';
import { loadKit, subGeometry, wakeKit } from './assets.js';
import { kitMaterial } from './materials.js';
import { PROPS } from '../proptable.js';

const ready = new Map();
const span = g => g.reduce((s, x) => s + x[2], 0);

export async function loadProps(names) {
  const kits = new Set();
  for (const n of names) if (PROPS[n]) kits.add(PROPS[n][0]);
  await Promise.all([...kits].map(async k => {
    const kit = await loadKit(k);
    for (const o of Object.values(kit.objs)) {
      const had = ready.get(o.name); if (had) { had.mat = kitMaterial(kit); continue; }
      const hi = subGeometry(o.geo, o.groups[0][1], span(o.groups));
      const lo = o.lod ? subGeometry(o.geo, o.lod[0][1], span(o.lod)) : hi;
      ready.set(o.name, { o, hi, lo, mat: kitMaterial(kit), size: hi.boundingSphere.radius });
    }
  }));
}
export const propInfo = n => ready.get(n);

// A movable instance. Models with a turret get a `head` pivot.
export function makeProp(n, o = {}) {
  const P = ready.get(n); if (!P) return new THREE.Group();
  wakeKit(P.o.kit)?.catch(() => {});
  const mat = o.hull ? (P.hull ||= kitMaterial(P.o.kit, { own: true, hull: o.hull })) : o.own || o.color ? kitMaterial(P.o.kit, { own: true, actor: !!o.own, color: o.color, glow: o.glow }) : P.mat;
  const g = new THREE.Group(); g.userData.mat = mat;
  const mk = geo => { const m = new THREE.Mesh(geo, mat); m.castShadow = o.shadow !== false; m.receiveShadow = true; return m; };
  const piv = P.o.pivots[1];
  if (piv && P.o.groups.length > 1 && !o.lo) {
    const [a, b] = P.o.groups;
    g.add(mk(subGeometry(P.o.geo, a[1], a[2])));
    const head = new THREE.Group(); head.position.set(...piv);
    const h = mk(subGeometry(P.o.geo, b[1], b[2])); h.position.set(-piv[0], -piv[1], -piv[2]); head.add(h); g.add(head); g.userData.head = head;
  } else g.add(mk(o.lo ? P.lo : P.hi));
  if (o.s) g.scale.setScalar(o.s);
  return g;
}
