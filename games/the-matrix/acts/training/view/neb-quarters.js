import { stage, THREE } from './kit.js';

// Prop `door`: state 0 open (slid aside), 1 closed.
export async function build(ctx) {
  const S = await stage(ctx, 'neb-quarters');
  const night = S.variant === 'night', base = night ? 0.6 : 1;
  S.ambient({ sky: 0x9aa8a0, ground: 0x22241e, hemi: 0.8, env: 0.35, bg: 0x05080c, fog: [0x0a0e10, 0.04] });
  // One warm lamp by the bunk and a cool shaft through the grille. The corridor is lit in cold pools.
  const quiet = { volumetric: 0.3, fxShare: 0.3 };
  const warm = S.light([-1.6, 1.8, 0.8], 0xffd0a8, 2.6, 4.5, quiet), warmC = new THREE.Color(0xffd0a8), coldC = new THREE.Color(0xa8cce0);
  S.light([0.4, 1.35, -1.6], 0xe8dcd0, 0.8, 3, { priority: 0.7, ...quiet });
  if (night) S.light([0.3, 1.9, 0.6], 0xe8e8ec, 2.5, 5, { fixed: true, only: 'chars', userData: { twin: true } });
  S.light([0.8, 2.4, -0.5], 0xb8d4dc, 9, 6, { target: [-0.6, 0, -0.4], angle: 0.85, penumbra: 0.8, shadow: true, ...quiet });
  for (const x of [-8, -4, 0, 4, 8]) S.light([x, 2.1, 3.8], 0x98c8dc, 7, 5, { target: [x, 0, 3.0], angle: 1.05, penumbra: 0.9, priority: x ? 0.8 : 1, fixed: true, ...quiet });
  // Cool spill along the corridor walls between the lamps.
  for (const x of [-6, -2, 2.4, 6]) S.light([x, 1.9, 3.4], 0x88c0d8, 6, 4.5, { priority: 0.8, fixed: true, only: 'world', ...quiet });
  S.sprite([-1.85, 1.75, 0.8], 0xffb070, 0.6, 0.25);
  const gl = [-8, -4, 0, 4, 8].map(x => S.sprite([x, 2.0, 4.05], 0xa8d4e0, 0.7, 0.2));
  S.blob([-1.3, 0, -0.5], 1.5, 2.6, 0.7); S.blob([1.3, 0, -1.3], 0.8, 0.8, 0.5);
  S.beam([0.8, 2.56, -0.6], [-0.3, 0, -0.5], { size: [0.7, 0.6], spread: 1.8, color: 0xb4d4dc, intensity: 0.3, soft: 0.6, noise: 0.7 });
  for (const x of [0, -4, 4]) S.beam([x, 2.0, 4.05], [x, 0, 3.2], { r0: 0.08, radius: 0.8, color: 0xa8d4e0, intensity: 0.25 });
  // The corridor is lit colder than the bunk, and so is the morning Tank comes by.
  const cold = { bands: [[0.4, 1.1], [0.45, 1.1], [0.58, 1.1], [0.75, 1.08], [0.92, 1.02]], strength: 0.9, balance: [0.9, 1.0, 1.1], contrast: 1.18, sat: 0.9, skin: 0.6, warm: -0.1, teal: 0.5 };
  const cool = { color: '#c8e0ec', rimColor: '#70b8d8', from: null };
  S.shotLight({ key: 0.95, rim: 0.9, color: '#f0e8e0', rimColor: '#90c0d0', from: [-1.6, 1.8, 0.8], zone: p => (p[2] > 2.1 ? cool : null) });
  S.relight({ grade: cold }, (c, g) => c.cold || (g?.reframed && g.reframed === g.chapter && g.cam.look[2] > 2.3));
  const door = S.pivot('door'), leaf = door?.children[0], x0 = leaf?.position.x;
  S.motes([0, 1.3, 0], [3.5, 2.4, 3.5], 80, 0xffe0c0, 0.01, 0.4);
  let cur = base;
  const apply = p => { S.setPower(p); for (const g of gl) g.material.opacity = g.userData.o * p; };
  S.onReset(() => { cur = base; apply(cur); });
  S.on((dt, rdt, g, c) => { warm?.l.color?.copy(c.cold ? coldC : warmC); const w = c.power ?? base; cur = dt ? cur + (w - cur) * Math.min(1, dt * 5) : w; apply(cur); });
  apply(base);
  return S.done({ onProp(p) { if (p.id === 'door' && leaf) leaf.position.x = x0 - (1 - Math.min(1, Math.max(0, p.state))) * 1.15; } });
}
