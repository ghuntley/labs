// Reusable set pieces that need the stage context.
import * as THREE from '../../../vendor/three.module.min.js';
import * as Pt from './paint.js';
import { archPts } from './geo.js';

// Double doors hinged at both jambs. state 0 closed .. 1 open (swings toward local +Z; negative swings back).
export function doubleDoor(S, id, w, h, o = {}) {
  const g = new THREE.Group(), wood = o.wood || 'w#5a3420', trim = o.trim || 'm#c89838', leaves = [];
  for (const s of [-1, 1]) {
    const lw = w / 2, top = o.arch === false ? h : h - w / 2;
    const pts = [[0, 0], [lw, 0]];
    if (o.arch === false) pts.push([lw, h], [0, h]); else for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 - i / 8 * Math.PI / 2; pts.push([lw - Math.cos(a) * lw, top + Math.sin(a) * lw]); }
    const leaf = S.make(G => {
      const P = s > 0 ? pts.map(p => [-p[0], p[1]]) : pts;
      G.extrude(wood, P, 0.12, 0, 0, 0, { b: 0.02 });
      for (const f of [-1, 1]) {
        for (const [y, hh] of [[0.3, top * 0.36], [0.5 + top * 0.36, top * 0.5 - 0.5]]) G.box(o.panel || 'w#6e4228', -s * lw / 2, y, f * 0.07, lw * 0.66, hh, 0.04);
        G.box(trim, -s * lw / 2, 0.38 + top * 0.36, f * 0.07, lw * 0.8, 0.05, 0.04, { b: 0 });
        G.ball(trim, -s * (lw - 0.15), 1.2, f * 0.12, 0.06);
      }
    });
    leaf.position.x = s * lw; g.add(leaf); leaves.push([leaf, s]);
  }
  g.userData.set = v => { for (const [l, s] of leaves) l.rotation.y = s * v * 1.75; };
  return id ? S.prop(id, g) : g;
}
// Single hinged door, origin at the hinge.
export function singleDoor(S, id, w, h, o = {}) {
  const g = new THREE.Group(), leaf = S.make(G => { G.box(o.wood || 'w#5a3a24', w / 2, 0, 0, w, h, 0.1); for (const y of [0.4, h - 0.6]) G.box('m#2a2a2e', w / 2, y, 0, w * 0.95, 0.1, 0.14, { b: 0 }); for (const f of [-1, 1]) G.ball('m#c89838', w - 0.15, 1.1, f * 0.1, 0.06); o.extra?.(G); });
  g.add(leaf); g.userData.set = v => { leaf.rotation.y = v * (o.swing || 1.7); };
  return S.prop(id, g);
}
// A pair of curtains that part as state goes 0 -> 1.
export function curtains(S, id, w, h, spec = 'c#3a4a9a', o = {}) {
  const g = new THREE.Group(), parts = [];
  for (const s of [-1, 1]) { const c = S.make(G => G.drape(spec, -s * w / 4, 0, 0, w / 2 + 0.05, h, { depth: o.depth || 0.12, folds: Math.round(w * 1.6) })); c.position.x = s * w / 2; g.add(c); parts.push(c); }
  g.userData.set = v => { for (const c of parts) c.scale.x = 1 - v * 0.85; };
  return S.prop(id, g);
}
// Coffered ceiling.
export function coffers(G, x0, z0, x1, z1, y, spec = 'w#5a3a24', panel = 'p#d8c8b0', step = 2.5) {
  G.ceil(panel, x0, z0, x1, z1, y);
  const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step);
  for (let i = 0; i <= nx; i++) G.box(spec, x0 + (x1 - x0) * i / nx, y - 0.3, (z0 + z1) / 2, 0.3, 0.3, z1 - z0, { b: 0 });
  for (let j = 0; j <= nz; j++) G.box(spec, (x0 + x1) / 2, y - 0.28, z0 + (z1 - z0) * j / nz, x1 - x0, 0.28, 0.28, { b: 0 });
}
export const ROYALS = [
  { hair: '#e8e0d8', updo: true, crown: true, cloth: '#8a6aa0', bg: ['#4a5a6a', '#2a3038'] },
  { hair: '#d8d0c0', crown: true, beard: true, cloth: '#7a2030', ruff: true },
  { hair: '#b04a20', long: true, crown: true, cloth: '#3a7a4a', bg: ['#6a5a4a', '#3a2a20'] },
  { hair: '#3a2a1a', cloth: '#2a4a7a', ruff: true, beard: true },
  { frog: true, bg: ['#3a4a3a', '#1a2a1a'] },
];
export const royal = i => Pt.portrait(ROYALS[i % ROYALS.length]);

// Painted view of the hills with the Far Far Away sign, for windows.
export const vista = (night, sign = true) => (x, w, h, r) => {
  Pt.grad(x, w, h, night ? ['#0a1030', '#1e2c5a', '#34406a'] : ['#5a9ad8', '#a8cce8', '#f0dcb0']);
  if (night) { for (let i = 0; i < 80; i++) Pt.circ(x, r() * w, r() * h * 0.5, r() * 1.3, '#fff'); Pt.circ(x, w * 0.75, h * 0.2, h * 0.06, '#f0f0ff'); }
  else for (let i = 0; i < 8; i++) Pt.ell(x, r() * w, h * (0.1 + r() * 0.25), w * 0.1, h * 0.03, 'rgba(255,255,255,0.6)');
  const hill = (b, amp, col, ph) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 40; i++) x.lineTo(w * i / 40, h * b - Math.sin(i / 40 * 5 + ph) * h * amp - Math.sin(i * 0.9 + ph) * h * 0.01); x.lineTo(w, h); x.fill(); };
  hill(0.5, 0.1, night ? '#1a2440' : '#7a9a8a', 1); hill(0.6, 0.12, night ? '#141c30' : '#5a8a3a', 2.5);
  for (let i = 0; i < 500; i++) Pt.circ(x, r() * w, h * (0.55 + r() * 0.45), 2 + r() * h * 0.02, night ? 'rgba(40,60,90,0.4)' : r.pick(['rgba(60,110,40,0.6)', 'rgba(140,160,60,0.5)', 'rgba(200,150,50,0.4)', 'rgba(40,80,40,0.5)']));
  if (sign) Pt.fit(x, 'FAR FAR AWAY', w * 0.5, h * 0.56, w * 0.5, h * 0.09, { color: night ? '#8090b0' : '#fffaf0', font: Pt.BODY, weight: 900 });
  hill(0.85, 0.05, night ? '#0e1424' : '#3e6a2e', 4);
};
// Flicker helper for a named light.
export function flicker(S, name, amt = 0.15) {
  let base; S.tick((dt, t) => { const l = S.state[name]; if (!l || l.intensity === undefined) return; base ??= l.intensity; l.intensity = base * (1 + amt * (Math.sin(t * 11) * 0.5 + Math.sin(t * 7.3) * 0.5)); });
}
export { archPts };
