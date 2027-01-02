// Movable things used by both acts: doors, loose items and small props.
import { Kit, THREE, PI, label } from './kit.js';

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
  root.userData.update = (dt, t) => { for (const [piv, s] of leaves) piv.rotation.y = s * t.open * 1.65 * (d.swing || 1); };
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
  // Dressing for the lost-night snapshots.
  veil(k) {
    const m = k.m('linen', { color: '#ffffff', double: true, opacity: 0.75, local: true, glow: '#ffffff', glowK: 0.15 });
    k.grid(m, 16, 8, (u, v) => { const a = (u - 0.5) * 3.8, r = 0.13 + (1 - v) * 0.42 + Math.sin(u * 40) * 0.02 * (1 - v); return [Math.sin(a) * r, -1.0 * (1 - v) - 0.03, -Math.cos(a) * r - (1 - v) * 0.12]; });
    k.torus('gold', 0, -0.04, 0, 0.115, 0.012); for (let i = -2; i <= 2; i++) k.ball('gold', Math.sin(i * 0.4) * 0.115, -0.01 + (2 - Math.abs(i)) * 0.012, Math.cos(i * 0.4) * 0.115, 0.018);
  },
  chiptower(k) { ['#c02020', '#1e7a48', '#202024', '#e0b020', '#6a3aa0'].forEach((c, i) => { for (let j = 0; j < 6; j++) k.cyl(k.vc('plastic', j % 2 ? c : '#f0f0f0'), Math.sin(i * 1.7) * 0.012, (i * 6 + j) * 0.012, 0, 0.05, 0.012, { seg: 14 }); }); },
  chart(k) {
    k.quad(k.sign('mugchart', 4, 2.6, (c, W, H) => { c.fillStyle = '#c8ccd0'; c.fillRect(0, 0, W, H); c.fillStyle = '#222'; for (let i = 1; i < 11; i++) { const y = H - i * H / 12; c.fillRect(0, y, W, i % 2 ? 2 : 5); if (i % 2 === 0) label(c, `${i / 2 + 2}'`, 30, y - 14, 26, '#222'); } label(c, 'SOUVENIR BOOKING', W / 2, 30, 34, '#a01818'); }, { px: 512 }), 0, 0, 0, 4, 2.6);
  },
  slate(k) { k.box('rubber', 0, 0, 0, 0.4, 0.26, 0.02); k.quad(k.text('BAD IDEA\nDEPT. 4', 0.4, 0.26, { fg: '#fff', bg: '#111', px: 128 }), 0, 0, 0.012, 0.4, 0.26); },
  satchel(k) {
    const m = k.m('leather', { color: '#8a4a22', local: true }), f = k.m('leather', { color: '#6a3416', local: true });
    k.soft(m, 0, 0, 0, 0.36, 0.28, 0.14, 0.03); k.soft(f, 0, 0.12, 0.07, 0.37, 0.17, 0.03, 0.012);
    for (const s of [-0.1, 0.1]) { k.box(f, s, 0.04, 0.085, 0.035, 0.2, 0.012, { b: 0 }); k.box('gold', s, 0.11, 0.095, 0.05, 0.04, 0.01, { b: 0 }); }
    k.tube(f, [[-0.17, 0.26, 0], [-0.1, 0.4, 0], [0.1, 0.4, 0], [0.17, 0.26, 0]], 0.012);
  },
};
export function makeProp(V, p) {
  const k = new Kit({ R: V.R, V, root: new THREE.Group() }), d = p.data || {};
  PROPS[d.kind]?.(k); k.flush();
  k.root.userData.dispose = () => k.done().dispose();
  return k.root;
}
