// Movable things used by both acts: doors, loose items and small props.
import { Kit, THREE, PI } from './kit.js';

const DOORS = {
  flat: ['painted_metal', '#4a4e58'], white: ['plastic', '#ece8e0'], station: ['painted_metal', '#2a5a8a'], dark: ['wood_dark'], grand: ['wood_dark', '#3a2416'],
};
function leaf(k, w, h, d) {
  const [s, c] = DOORS[d.style] || DOORS.white, m = k.m(s, { ...(c ? { color: c } : {}), local: true, rough: 0.45 });
  k.box(m, w / 2, 0, 0, w - 0.01, h - 0.01, 0.05, { b: 0.008 });
  for (const f of [1, -1]) k.at(w / 2, 0, f * 0.025, f > 0 ? 0 : PI, () => {
    if (d.style === 'grand') {
      k.box(k.m('emissive', { color: '#ffcf90', glowK: 0.5 }), 0, 0.5, 0, w - 0.3, h - 0.8, 0.01, { b: 0 });
      for (let i = -3; i <= 3; i++) for (const a of [-0.6, 0.6]) k.box('iron', 0, 0.6 + (i + 3) * 0.3, 0.012, 0.02, 0.5, 0.012, { rz: a, b: 0 });
      for (const x of [-0.25, 0.25]) k.box('iron', x * w, 0.5, 0.012, 0.025, h - 0.8, 0.015, { b: 0 });
    } else if (d.style === 'station') k.box('tinted_glass', 0, 1.3, 0, 0.3, 0.6, 0.012, { b: 0 });
    else { k.panel(m, 0, 0.2, -0.02, w - 0.2, 0.8, { cols: 1 }); k.panel(m, 0, 1.15, -0.02, w - 0.2, h - 1.35, { cols: 1 }); }
    k.ball('brass', f * (w / 2 - 0.1), 1.0, 0.05, 0.035);
    if (d.num && f > 0) k.quad(k.text(d.num, 0.3, 0.14, { fg: '#f0d890', bg: '#2a2420', px: 128 }), 0, 1.6 + (d.style === 'station' ? 0.35 : 0), 0.03, 0.26, 0.12);
  });
}
export function makeDoor(V, p) {
  const k = new Kit({ R: V.R, V, root: new THREE.Group() }), [w, h] = p.size || [1.1, 2.15], d = p.data || {}, root = k.root, leaves = [];
  const add = (lw, s) => { const piv = new THREE.Group(); piv.position.x = -s * w / 2; root.add(piv); const g = k.group(() => leaf(k, lw, h, d), piv); if (s < 0) g.scale.x = -1; leaves.push([piv, s]); };
  if (d.double) { add(w / 2, 1); add(w / 2, -1); } else add(w, 1);
  root.userData.update = (dt, t) => { for (const [piv, s] of leaves) piv.rotation.y = s * t.open * 1.65; };
  root.userData.dispose = () => k.done().dispose();
  return root;
}
export function makeItem(V, p) {
  const d = p.data || {}, root = new THREE.Group(), it = V.props.item(d.item);
  if (it) { const hold = new THREE.Group(); hold.add(it); hold.scale.setScalar(d.scale || 1); if (d.lie) { hold.rotation.x = -PI / 2 + (d.tilt || 0); } root.add(hold);
    const b = new THREE.Box3().setFromObject(hold); if (isFinite(b.min.y)) hold.position.y -= b.min.y; }
  return root;
}
const PROPS = {
  vetkit(k) { k.box(k.m('plastic', '#b8281e'), 0, 0, 0, 0.4, 0.26, 0.15, { b: 0.02 }); k.box(k.m('plastic', '#8a1a14'), 0, 0.26, 0, 0.16, 0.05, 0.03); for (const s of [-1, 1]) { k.box(k.m('plastic', '#ffffff'), 0, 0.07, s * 0.077, 0.05, 0.13, 0.005, { b: 0 }); k.box(k.m('plastic', '#ffffff'), 0, 0.11, s * 0.077, 0.13, 0.05, 0.005, { b: 0 }); } },
  stool(k) { k.cyl('chrome', 0, 0, 0, 0.2, 0.03); k.cyl('chrome', 0, 0, 0, 0.03, 0.6); k.cyl(k.m('leather', '#6a1a1a'), 0, 0.58, 0, 0.22, 0.1); },
  seat(k, [w, h, d], o) { k.box(k.m(o.mat || 'wood_dark'), 0, h - 0.08, 0, w, 0.08, d); for (const x of [-1, 1]) for (const z of [-1, 1]) k.box('wood_dark', x * (w / 2 - 0.05), 0, z * (d / 2 - 0.05), 0.05, h - 0.08, 0.05); },
};
export function makeProp(V, p) {
  const k = new Kit({ R: V.R, V, root: new THREE.Group() }), d = p.data || {};
  (PROPS[d.kind] || PROPS.seat)(k, p.size || [0.5, 0.5, 0.5], d); k.flush();
  k.root.userData.dispose = () => k.done().dispose();
  return k.root;
}
