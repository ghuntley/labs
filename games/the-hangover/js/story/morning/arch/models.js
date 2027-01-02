// Movable things built from the kit: doors, lift doors, loose items, boxes, the crane.
import * as THREE from '../../../../vendor/three.js';
import { Kit } from './kit.js';
import { doorLeaf, cardboard } from './furn.js';

const kits = new WeakMap();
function kitFor(V) { let k = kits.get(V); if (!k) { k = new Kit({ R: V.R, V, root: new THREE.Group(), def: { id: 'models' }, q: V.q, props: V.props }); k.noAO = true; kits.set(V, k); } return k; }
function build(V, fn) {
  const k = kitFor(V), n0 = k.owned.length, g = k.object(fn), mine = k.owned.splice(n0);
  g.userData.dispose = () => mine.forEach(o => o.dispose()); return g;
}

const DOORS = {
  villa: k => ({ m: k.m('wood_dark', '#3a2014'), inset: k.m('wood_panel', '#4a2a18'), handle: k.m('brass') }),
  closet: k => ({ m: k.m('wood_dark', '#4a2c1c'), handle: k.m('chrome') }),
  bath: k => ({ m: k.m('wood_dark', '#3a2418'), handle: k.m('chrome') }),
  steel: k => ({ m: k.m('painted_metal', '#7a4a3a', { wear: 0.6, dirt: 0.5 }), handle: k.m('steel'), panels: false }),
  roof: k => ({ m: k.m('painted_metal', '#7a5a4c', { wear: 0.5, dirt: 0.5, local: true }), handle: k.m('steel'), panels: false }),
  chapel: k => ({ m: k.c('#f0ebe0', 'satin'), handle: k.m('gold') }),
  wood: k => ({ m: k.m('wood_light'), handle: k.m('steel') }),
};
// Hinged door. The leaf spans local X; it swings toward local -Z... opening inward or out by `swing`.
export function door(V, p) {
  const [w, h] = p.size || [1, 2.2], d = p.data || {}, root = new THREE.Group(), k = kitFor(V), st = (DOORS[d.style] || DOORS.wood)(k);
  const leaves = (d.double ? [-1, 1] : [-1]).map(s => {
    const lw = d.double ? w / 2 : w, hinge = new THREE.Group(); hinge.position.x = s * w / 2;
    hinge.add(build(V, k => { doorLeaf(k, lw - 0.01, h, -s * lw / 2, { ...st, left: s > 0 }); if (d.style === 'steel') { k.box(k.m('steel'), lw * 0.7, 0.05, 0.08, -s * lw / 2, 1.0, 0.06); k.box(k.m('steel'), lw - 0.05, 0.25, 0.06, -s * lw / 2, 0.02, 0); }
      if (d.style === 'roof') {
        const cx = -s * lw / 2, st2 = k.m('brushed_metal', '#8a8c8e', { dirt: 0.5 });
        k.box(st2, lw - 0.06, 0.3, 0.058, cx, 0.02, 0, 0.004); k.box(st2, lw * 0.72, 0.06, 0.07, cx, 0.98, -0.07, 0.01);
        for (const e of [-1, 1]) k.box(st2, 0.08, 0.1, 0.08, cx + e * lw * 0.36, 0.96, -0.06, 0.01);
        k.box(st2, 0.2, 0.7, 0.06, cx + lw * 0.15, 1.3, 0, 0.005); k.box(k.c('#1a2024', 'gloss'), 0.14, 0.64, 0.064, cx + lw * 0.15, 1.33, 0, 0);
        k.box(st2, 0.3, 0.07, 0.06, cx - lw * 0.25, h - 0.16, -0.055, 0.01);
        for (const y of [0.3, 1.1, 1.9]) k.cyl(st2, 0.012, 0.12, cx - lw / 2, y, 0.03, { seg: 6 });
      } }));
    root.add(hinge); return { hinge, s };
  });
  const sw = d.swing ?? 1;
  root.userData.update = (dt, t) => { for (const l of leaves) l.hinge.rotation.y = -l.s * sw * t.open * 1.65; };
  root.userData.dispose = () => leaves.forEach(l => l.hinge.children[0].userData.dispose());
  return root;
}
export function liftdoors(V, p) {
  const [w, h] = p.size || [1.4, 2.2], root = new THREE.Group();
  const L = [-1, 1].map(s => { const o = build(V, k => {
    const st = k.m('brushed_metal', '#b8a888', { wear: 0.8, imperfections: 1.2, dirt: 0.5, local: true }), br = k.m('brass', { wear: 1.0, local: true });
    k.box(st, w / 2, h, 0.05, 0, 0, 0, 0.005); for (let i = 1; i < 4; i++) k.box(br, 0.012, h - 0.7, 0.056, (i - 2) * w / 8, 0.4, 0, 0);
    for (const y of [0.3, h - 0.3]) k.box(br, w / 2 - 0.12, 0.02, 0.058, 0, y, 0, 0);
    k.box(k.c('#1c1814', 'matte'), 0.02, h, 0.056, -s * (w / 4 - 0.01), 0, 0, 0);
    k.box(k.c('#8a7c64', 'metal'), w / 2 - 0.02, 0.2, 0.056, 0, 0.01, 0, 0);
  }); root.add(o); return { o, s }; });
  root.userData.update = (dt, t) => { for (const l of L) l.o.position.x = l.s * (w / 4 + t.open * w * 0.48); };
  root.userData.dispose = () => L.forEach(l => l.o.userData.dispose());
  return root;
}
function glasses(k) {
  const f = k.c('#1a1410', 'gloss');
  for (const s of [-1, 1]) { k.torus(f, 0.026, 0.004, s * 0.034, 0.028, 0, { rx: Math.PI / 2, s: [1.15, 1, 0.85] }); k.rod(f, [s * 0.064, 0.035, 0], [s * 0.066, 0.03, -0.13], 0.003, 4); }
  k.rod(f, [-0.008, 0.034, 0], [0.008, 0.034, 0], 0.003, 4);
}
export function item(V, p) {
  const d = p.data || {}, root = new THREE.Group();
  let o = d.item === 'mor-glasses' ? build(V, glasses) : V.props.item(d.item);
  if (!o) o = build(V, k => k.box(k.c('#c0a080'), 0.1, 0.1, 0.1));
  const inner = new THREE.Group(); inner.add(o); inner.scale.setScalar(d.scale || 1);
  const grip = o.userData.grip;
  if (d.lie && d.item !== 'mor-glasses' && (!grip || /flat|hang|swing/.test(grip))) inner.rotation.x = -Math.PI / 2;
  if (d.tilt) inner.rotation.z = d.tilt;
  root.add(inner);
  // rest it on the surface
  const b = new THREE.Box3().setFromObject(inner); if (isFinite(b.min.y)) { inner.position.y -= b.min.y; inner.position.x -= (b.min.x + b.max.x) / 2; inner.position.z -= (b.min.z + b.max.z) / 2; }
  root.userData.dispose = () => o.userData.dispose?.();
  return root;
}
export function box(V, p) {
  const [w, h, d] = p.size || [0.5, 0.4, 0.4];
  return build(V, k => { cardboard(k, 0, 0, 0, w, h, d); for (const s of [-1, 1]) k.box(k.m('cardboard'), w, 0.01, d * 0.45, 0, h, s * (d / 2 + d * 0.18), { rx: s * 0.5, b: 0 }); for (let i = 0; i < 4; i++) k.cyl(k.c(i % 2 ? '#f4f0f0' : '#f0a0c0', 'gloss'), 0.045, 0.1, (i % 2 - 0.5) * 0.2, h - 0.04, (i >> 1) * 0.16 - 0.08); });
}
export function wedge(V) { return build(V, k => k.ext(k.c('#d86a1a', 'matte'), [[-0.15, 0], [0.15, 0], [0.15, 0.12], [0.1, 0.12]], 0.14)); }

// Truck-mounted boom lift. The basket reaches toward local +Z.
export function crane(V, p) {
  const root = build(V, k => {
    const org = k.m('painted_metal', '#e0661a', { wear: 0.5, dirt: 0.4 }), wh = k.m('painted_metal', '#e8e8e4', { wear: 0.3, dirt: 0.4 }), dk = k.c('#1c1c1c', 'matte');
    k.box(dk, 2.2, 0.4, 7.6, 0, 0.6, 0); k.box(wh, 2.5, 0.3, 5.4, 0, 1.0, -1.1, 0.03);
    k.box(wh, 2.4, 2.0, 2.0, 0, 0.9, 2.8, { b: 0.15, seg: 2 }); k.box(k.c('#1a2430', 'gloss'), 2.2, 0.8, 0.05, 0, 1.9, 3.8); for (const s of [-1, 1]) k.box(k.c('#1a2430', 'gloss'), 0.05, 0.7, 1.1, s * 1.2, 1.95, 3.0);
    for (const z of [-2.8, -1.6, 2.8]) for (const s of [-1, 1]) k.cyl(dk, 0.5, 0.4, s * 1.05 + 0.2, 0.5, z, { rz: Math.PI / 2, seg: 16 });
    for (const z of [-3.4, 1.2]) for (const s of [-1, 1]) { k.box(org, 1.2, 0.2, 0.25, s * 1.6, 0.8, z); k.box(k.m('steel'), 0.15, 0.9, 0.15, s * 2.1, 0, z); }
    k.cyl(org, 0.7, 0.8, 0, 1.3, -1.5, { seg: 16 });
    for (let i = 0; i < 6; i++) k.box(k.c(i % 2 ? '#f0f0f0' : '#d02020'), 0.4, 0.15, 0.02, -1 + i * 0.4, 1.08, -3.81, 0);
  });
  const reach = p.data?.reach || [0, 7, 9];
  const arm = build(V, k => {
    const org = k.m('painted_metal', '#e0661a', { wear: 0.5, dirt: 0.4 });
    const a = new THREE.Vector3(0, 2.2, -1.5), b = new THREE.Vector3(...reach), mid = a.clone().lerp(b, 0.5); mid.y += 2.5;
    const seg = (A, B, t) => { const d = B.clone().sub(A), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); k.stack.push(k.M.clone()); k.M.multiply(new THREE.Matrix4().compose(A, q, new THREE.Vector3(1, 1, 1))); k.box(org, t, L, t, 0, 0, 0, 0.03); k.box(k.m('chrome'), 0.1, L * 0.6, 0.1, 0, L * 0.1, t * 0.7); k.pop(); };
    seg(a, mid, 0.45); seg(mid, b, 0.35); k.ball(org, 0.35, mid.x, mid.y, mid.z);
    k.at(b.x, b.y - 0.6, b.z, 0, () => { k.box(org, 1.8, 0.1, 1.0); for (const y of [0.55, 1.05]) { for (const s of [-1, 1]) { k.box(org, 1.8, 0.05, 0.05, 0, y, s * 0.5); k.box(org, 0.05, 0.05, 1.0, s * 0.9, y, 0); } } for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(org, 0.05, 1.1, 0.05, sx * 0.9, 0, sz * 0.5); });
  });
  root.add(arm); const d0 = root.userData.dispose; root.userData.dispose = () => { d0(); arm.userData.dispose(); };
  return root;
}
