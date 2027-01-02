// Grace's home on Erid.
import * as THREE from 'three';
import { spot, land, spread, crag, rib, arcWall, pane, shaft, halo, glowPool, table, rockGeo, mist, sm } from '../scenery.js';
import { clearMat } from '../rocky.js';
import { rng, TAU } from '../../util.js';

const PI = Math.PI, XENO = '#8a7458:xeno', XENO2 = '#5e5248:xeno';
const GEMS = ['#3a8a7a:gloss', '#a04a6a:gloss', '#c08a30:gloss', '#4a6aa0:gloss', '#8a5aa0:gloss', '#c06040:rock'];

/** The clear dome and the dark, heavy world beyond it. */
function shell(k, R = 16) {
  const g = new THREE.Mesh(new THREE.IcosahedronGeometry(R, 3), clearMat('#e0c8b0', 0.04)); g.scale.y = 0.6; g.renderOrder = 5; g.userData.ownGeo = g.userData.ownMat = true; k.root.add(g);
  for (let i = 0; i < 14; i++) { const a = PI * 0.9 + i / 13 * PI * 1.2; rib(k, XENO2, a, R, 0, { sy: 0.6, w: 0.12, span: 1.3 }); }
  for (const t of [0.25, 0.55]) k.torus(XENO2, 0, Math.sin(t) * R * 0.6, 0, Math.cos(t) * R, 0.1, { seg: 64, cast: false });
  const r = rng(21);
  for (let i = 0; i < 26; i++) { const a = r.r(PI * 1.05, PI * 1.95), d = r.r(R + 8, R + 60); k.put('epylon', Math.cos(a) * d, -1, Math.sin(a) * d, r() * 6, r.r(3, 12), { shadow: false }); }
  for (let i = 0; i < 8; i++) { const a = r.r(PI * 1.1, PI * 1.9), d = r.r(R + 15, R + 50); crag(k, 'basalt', Math.cos(a) * d, -2, Math.sin(a) * d, r.r(5, 12), r.r(8, 25), { seg: 12, rows: 6 }); }
  mist(k, 8, { col: '#a06030', a: 0.3, w: 50, b0: R + 5, b1: R + 50, y: 2, tall: 2 });
  for (let i = 0; i < 3; i++) { const x = -6 + i * 6, s = shaft(2.5, 9, '#ffd8a8', 0.06); s.position.set(x, 9, -3); k.root.add(s); const h = halo(4, '#ffd8a8', 1.2); h.position.set(x, 9, -3); k.root.add(h); }
  k.fog = [20, 110];
}
function garden(k, seed, n = 40) {
  const r = rng(seed), h = k.height || (() => 0);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = r.r(3, 13), x = Math.cos(a) * d, z = Math.sin(a) * d; if (z > 3 || Math.abs(x - Math.sin(z * 0.4) * 1.5) < 1.3 || (seed === 3 && Math.hypot(x + 5, z + 4) < 4)) continue;
    const s = r.r(0.15, 0.7); k.add(r() < 0.5 ? r.pick(GEMS) : r.pick(['tiger', 'rock', 'basalt']), rockGeo(s, i, r.r(0.6, 1.4), 1), { x, y: h(x, z) + s * 0.2, z, ry: r() * 6, ao: false });
  }
  for (let i = 0; i < 5; i++) { const x = r.r(-9, 9), z = r.r(-11, -4); if (Math.abs(x) < 2) continue; for (let j = 0; j < 4; j++) k.add(j % 2 ? 'tiger' : r.pick(GEMS), rockGeo(0.5 - j * 0.1, i * 9 + j, 0.5, 1), { x, y: h(x, z) + 0.2 + j * 0.38, z, ao: false }); }
  spread(k, ['boulder', 'boulder2', 'boulder3'], 12, { r0: 6, r1: 14, s0: 0.6, s1: 1.4, back: true });
}
function path(k) { for (let i = 0; i < 26; i++) { const z = 6 - i * 0.7, x = Math.sin(z * 0.4) * 1.5; k.cyl('basalt:#c0b0a0', x + (i % 2) * 0.3, -0.05, z, 0.4, 0.1, { seg: 7 }); } }

function dome(k, o) {
  if (o.meet) {
    k.box('basalt:#b0a090', 0, -0.4, 0, 14, 0.4, 14, { ao: false });
    arcWall(k, 'tiger', 6, 4.5, { a0: PI * 0.8, a1: PI * 2.2 });
    k.add('#3a2e28:rock', new THREE.CircleGeometry(6.5, 32).rotateX(PI / 2), { y: 4.5, cast: false, shape: { kind: 'sheet' } });
    // the dividing wall, set at an angle
    const ry = PI / 2 - 0.3;
    k.at(0.2, 0, 0, ry, () => {
      k.box(XENO2, 0, 0, 0, 12, 0.35, 0.5); k.box(XENO2, 0, 3.2, 0, 12, 1.3, 0.5);
      for (let i = -3; i <= 3; i++) if (i > 0) k.box(XENO, i * 1.8, 0.35, 0, 0.14, 2.85, 0.3);
      k.box(XENO, 0, 3.1, 0, 12, 0.12, 0.4);
    });
    pane(k, 0.2, 1.75, 0, 12, 2.9, ry, { a: 0.03 });
    k.box(XENO2, 2.3, 0, -0.6, 3.5, 0.5, 3.5, { ry: ry - PI / 2 });
    k.put('epylon', 3.8, 0, -3, 0, 1.4); k.put('epylon', 4.5, 0, 0.5, 1, 1.1); k.put('ebench', 3.2, 0.5, -1.6, 0.5, 0.8);
    // Grace's side: a chair and a few comforts
    k.put('armchair', -2.8, 0, -1.6, 0.8); table(k, -3.4, -0.2, 0.6, 0.6, { h: 0.6 }); k.put('mug', -3.4, 0.6, -0.2); k.put('lamp', -3.8, 0, -2.6, 0, 1.2);
    for (let i = 0; i < 8; i++) k.add(GEMS[i % 6], rockGeo(0.2 + (i % 3) * 0.1, i, 0.8, 1), { x: -4.5 + (i % 4) * 0.5, y: 0.15, z: -3.5 + (i >> 2) * 0.6 - (i % 4) * 0.2, ao: false });
    k.lamp(-2.5, 3, 0.5, '#ffe0c0', 8, 9); k.lamp(2.5, 3, 0.5, '#ff9a50', 9, 9);
    spot(k, 'left', -0.9, 0.6, 1.2); spot(k, 'right', 1.45, -0.25, -1.2, { y: 0.5, lock: true });
    k.touch = [0.25, 1.2, 0.1]; k.wing = [5, -4]; k.height = () => 0;
    k.bakeBox = [[-5.5, 0.08, -5.5], [5.5, 4.3, 3]]; k.rig = { sky: 0.1 };
    k.wide = { y: 1.5, z: -0.5, size: 2.3, half: 4, pitch: 0.12 }; k.swing = 0.6; return;
  }
  land(k, 'gravel:#c8b8a8', 18, { flat: 5, amp: 0.8, hills: 8, far: 150, seed: 4, shape: (x, z, y) => y * sm(1, 3, Math.abs(x - Math.sin(z * 0.4) * 1.5)) });
  shell(k); garden(k, o.path ? 8 : 3); path(k);
  if (!o.path) {
    // Grace's house
    k.at(-5, 0, -4, 0.5, () => {
      k.box('#d8d0c0:plastic', 0, 0, 0, 5, 3, 4); k.box(XENO, 0, 3, 0, 5.4, 0.3, 4.4); k.cyl(XENO2, 0, 3.3, 0, 2.2, 1, { r1: 1, seg: 8 });
      k.box('oak', 0.8, 0, 2.02, 1.1, 2.2, 0.08); k.pic('window:#ffffff:1.4', -1.2, 1.1, 2.03, 1.4, 1.1);
      k.box('concrete', 0.8, 0, 2.5, 2, 0.15, 1); k.box(XENO, 0.8, 2.5, 2.5, 2.2, 0.1, 1.2);
    });
    k.put('eclock', -4.6, 0.8, -1.75, 0.5, 1.5);
    spot(k, 'home', -1.2, -0.5, 0.7);
  } else {
    k.at(3, 0, -11, -0.2, () => { k.cyl(XENO, 0, 0, 0, 4, 3.5, { seg: 8 }); k.cyl(XENO2, 0, 3.5, 0, 4, 2, { r1: 1.5, seg: 8 }); k.box('glow:#ffc080:1.5', 1.43, 0, 3.45, 1.4, 2.4, 0.1, { ry: PI / 8 }); });
    spot(k, 'path', 0.3, 0, 0.5);
  }
  k.lamp(0, 5, 1, '#ffd8b0', 15, 16);
  k.wide = { x: 0, y: 2.2, z: -3, size: 4, half: 7, pitch: 0.1 }; k.shotK = 1.3; k.pitch = 0.1;
}

function school(k) {
  k.box('basalt:#b0a090', 0, -0.4, -2, 20, 0.4, 16, { ao: false });
  k.box('tiger', 0, 0, -9, 20, 7, 0.5); for (const s of [-1, 1]) k.box('tiger', s * 9, 0, -3, 0.5, 7, 12);
  k.floor('#3a2e28:rock', 0, -2, 20, 16, 6.5, { rx: PI, cast: false });
  // tiers for the class, behind the glass on the right
  const kids = [], r = rng(3), n = Math.round(18 * Math.min(1, (k.q?.crowd ?? 1) + 0.2));
  const cx = 2.2, cz = -2.2, ry = -0.55;
  k.at(cx, 0, cz, ry, () => {
    for (let t = 0; t < 4; t++) k.box(t % 2 ? XENO2 : 'basalt', 0, 0, -0.6 - t * 1.1, 9, 0.3 + t * 0.45, 1.1);
    for (let i = -2; i <= 2; i++) k.box(XENO, i * 2.25, 0, 0.4, 0.12, 4, 0.2);
    k.box(XENO, 0, 4, 0.4, 9.2, 0.2, 0.3); k.box(XENO2, 0, 0, 0.4, 9.2, 0.25, 0.3);
  });
  const c = Math.cos(ry), s = Math.sin(ry), W = (x, z) => [cx + x * c + z * s, cz - x * s + z * c];
  { const [x, z] = W(0, 0.4); pane(k, x, 2, z, 9, 4, ry, { a: 0.05 }); }
  for (let i = 0; i < n; i++) { const t = i % 4, per = Math.ceil(n / 4), j = Math.floor(i / 4); const lx = (j - (per - 1) / 2) * (6 / per) + (t % 2) * 0.4 + r.r(-0.15, 0.15), lz = -0.6 - t * 1.1; const [x, z] = W(lx, lz); kids.push([x - cx, 0.3 + t * 0.45, z - cz]); }
  k.kids = kids; spot(k, 'class', cx, cz, 0, { lock: true });
  // the organ
  const ox = -1.7, oz = 0.2, ory = -0.95;
  k.put('organ', ox, 0, oz, ory);
  const fx = Math.sin(ory), fz = Math.cos(ory);
  k.box('walnut', ox + fx * 0.75, 0, oz + fz * 0.75, 0.9, 0.48, 0.4, { ry: ory });
  spot(k, 'keys', ox - 1.3, oz + 0.9, 1.2, { sit: [ox + fx * 0.72, 0, oz + fz * 0.72, ory + PI], clip: 'table' });
  k.pic('board', -5, 1.2, -3.5, 3, 1.25, { ry: 0.7 }); k.box('walnut', -5.04, 1.1, -3.55, 3.2, 1.45, 0.06, { ry: 0.7 });
  for (let i = 0; i < 5; i++) k.put('epylon', -7 + i * 3.5, 0, -8, i, 2 + (i % 2));
  k.lamp(-2, 3.5, 1.5, '#ffe0c0', 10, 10); k.lamp(3, 4, -3, '#ff9a50', 14, 12); k.lamp(0.5, 2.6, -1.2, '#ffc090', 8, 8); k.lamp(4, 2.8, -3.5, '#ffb080', 8, 8);
  glowPool(k, cx, 0.02, cz + 1.5, 6, 3, '#ff9040', 0.15);
  k.bakeBox = [[-8, 0.08, -8.5], [8, 5, 4]];
  k.height = () => 0; k.stage = [0.3, -0.8]; k.noClose = true; k.swing = 0.5; k.shotK = 1.5; k.pitch = 0.2;
  k.wide = { x: 0.3, y: 1.6, z: -1.2, size: 2.8, half: 5, pitch: 0.18 };
}

export const ERID = {
  dome: { mood: 'erid', r: 10, theme: 'erid', amb: 'thrum', weather: 'motes', build: dome },
  school: { mood: 'erid', r: 8, theme: 'hall', amb: 'thrum', weather: 'motes', build: school },
};
