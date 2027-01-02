import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Nt from '../view/nature.js';
import { CELL, WATER, OPEN, POOLS, PILLARS, BRAZIERS, TORCHES, openAt, wetAt, segments } from './catacombs.js';
const PI = Math.PI;

export const build = stage(async S => {
  const G = S.G, R = S.rand;
  const wall = 'stone_rough*#7a6e68', brick = 'brick*#8a6a58', floor = 'flagstone*#6e665e', trim = 's#6e665e', dark = 's#4e4844', iron = 'm#2e2c30';
  G.ao = (x, y, z) => 0.65 + 0.35 * Math.min(1, Math.max(0, y / 3));

  // floors and basin walls
  for (let x = -24; x < 60; x += CELL) for (let z = -50; z < 50; z += CELL) {
    if (!openAt(x + 1, z + 1)) continue;
    if (!wetAt(x + 1, z + 1)) { G.floor(floor, x, z, x + CELL, z + CELL); continue; }
    G.floor(dark, x, z, x + CELL, z + CELL, -2.5);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + 1 + dx * 2, nz = z + 1 + dz * 2; if (wetAt(nx, nz) || !openAt(nx, nz)) continue;
      G.at(x + 1 + dx, -2.5, z + 1 + dz, Math.atan2(-dx, -dz), () => { G.face(wall, [[-1, 0, 0], [1, 0, 0], [1, 2.5, 0], [-1, 2.5, 0]]); G.box(trim, 0, 2.4, -0.2, 2, 0.18, 0.5); });
    }
  }
  for (const p of POOLS) S.water({ kind: 'swamp', y: WATER, pos: [(p[0] + p[2]) / 2, WATER, (p[1] + p[3]) / 2], size: [p[2] - p[0], p[3] - p[1]], color: '#1a2428', ripple: 0.6 });

  // walls with blind arcades, niches and grime
  for (const s of segments()) G.at(s.x, 0, s.z, Math.atan2(-s.dx, -s.dz), () => {
    G.at(0, -2.5, 0, 0, () => A.wall(G, s.h > 7 ? wall : brick, s.len, s.h + 6, [], 0.6));
    G.box(dark, 0, 0, 0.1, s.len, 0.5, 0.2);
    G.box(trim, 0, s.h - 2.2, 0.15, s.len, 0.3, 0.3);
    const n = Math.floor(s.len / 6);
    for (let i = 0; i < n; i++) {
      const x = -s.len / 2 + (i + 0.5) * s.len / n;
      if (TORCHES.some(t => { const w = G.w(x, 0, 0); return Math.hypot(w[0] - t[0], w[2] - t[2]) < 2.2; })) continue;
      if (s.h >= 16) continue;
      A.panel(G, 'f#15110f', x, 0.5, 2.2, 2.8, 0.05, { z: 0.02 }); A.frame(G, trim, x, 0.5, 2.2, 2.8, 0.3, 0.4);
      if (R() < 0.5) for (let k = -2; k <= 2; k++) G.box(iron, x + k * 0.42, 0.5, 0.15, 0.07, 2.5 - Math.abs(k) * 0.2, 0.07, { b: 0 });
      else { G.box(dark, x, 0.5, 0.35, 1.8, 0.7, 0.6); G.box(trim, x, 1.2, 0.35, 2, 0.15, 0.7); }
    }
    for (let i = 0; i < s.len / 5; i++) Nt.wallDecal(S, R.pick(['drip', 'moss', 'crack']), R.range(-s.len / 2 + 1, s.len / 2 - 1), R.range(0, 2), R.range(1.5, 3));
  });

  // vaults
  OPEN.forEach(([x0, z0, x1, z1, h], i) => {
    const w = x1 - x0, d = z1 - z0, alongZ = d >= w, span = alongZ ? w : d, L = alongZ ? d : w, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (i === 6) { // shaft open to the sky
      G.ceil(dark, x0, z0, x1, z1, h + 3); return;
    }
    const rise = Math.min(3, span * 0.35), y0 = h - 2;
    const P = (u, v, k = 0) => { const a = u * PI, o = Math.cos(a) * (span / 2 - k), y = y0 + Math.sin(a) * (rise - k), l = (v - 0.5) * L; return alongZ ? [cx + o, y, cz + l] : [cx + l, y, cz + o]; };
    G.surf(brick, 14, 2, P, { flip: !alongZ, su: span * 1.5, sv: L });
    for (let k = 0; k <= Math.round(L / 6); k++) { const v = k / Math.round(L / 6), pts = []; for (let j = 0; j <= 10; j++) pts.push(P(j / 10, Math.min(0.99, Math.max(0.01, v)), 0.15)); G.tube(trim, pts, 0.3, { seg: 6, steps: 14 }); }
  });
  // fill above openings between rooms of different heights
  for (const [x, z, w, ry, y0, y1] of [[0, 12, 8, PI, 4, 14], [-12, 0, 8, PI / 2, 3, 14], [12, 0, 8, -PI / 2, 4, 14], [40, 0, 8, PI / 2, 4, 12], [48, -10, 8, 0, 4, 12], [48, -34, 8, PI, 4, 20]]) {
    G.at(x, 0, z, ry, () => { A.wall(G, wall, w + 0.4, y1, [{ x: 0, w: 6.4, h: y0 + 2.2, rise: 2.4 }], 1.0, 0, 0.5); for (const f of [0.55, -0.55]) A.frame(G, trim, 0, 0, 6.4, y0 + 2.2, 0.45, 0.3, { rise: 2.4, z: f, b: 0 }); });
  }

  // pillars and ribs across the cistern
  for (const [x, z] of PILLARS) {
    const h = x > 30 ? 6.5 : 8.5;
    A.column(G, trim, x, z, 0.7, h, { cap: dark, bands: [2.5], y: 0 });
    if (wetAt(x, z)) G.cyl(dark, x, -2.5, z, 1.0, 2.5, { seg: 12 });
  }
  const rib = (a, b, y, r = 1.6) => { const pts = []; for (let i = 0; i <= 8; i++) { const u = i / 8; pts.push([a[0] + (b[0] - a[0]) * u, y + Math.sin(u * PI) * r, a[1] + (b[1] - a[1]) * u]); } G.tube(trim, pts, 0.28, { seg: 6, steps: 12 }); };
  for (const c of [-3, 3]) { rib([c, -3], [c, 3], 8.3, 1.2); rib([-3, c], [3, c], 8.3, 1.2); for (const s of [-1, 1]) rib([c, s * 3], [c * 2.67, s * 8], 8.3, 1); }
  for (const c of [-8, 8]) { rib([c, -8], [c, 8], 8.3, 1.5); rib([-8, c], [8, c], 8.3, 1.5); }
  for (const c of [-7, 7]) { rib([43, c], [53, c], 6.4, 1.2); rib([48 + c * 0.714, -7], [48 + c * 0.714, 7], 6.4, 1.4); }
  // gargoyles spouting into the cistern
  for (const [x, z, ry] of [[-3, 3], [3, -3], [-3, -3], [3, 3]].map(([x, z]) => [x, z, Math.atan2(-x, -z)])) await S.glb('gargoyle', x + Math.sin(ry) * 0.5, 3.2, z + Math.cos(ry) * 0.5, ry, 0.9);
  for (const x of [-6, 0]) { G.rod(iron, [x, 1.5, -12], [x, 1.5, -11], 0.5, { seg: 12 }); }

  // stairs down from the library
  G.stairs(trim, -2, 0, 43.5, 4, 1.5, 2.5, 6, { ry: PI });
  G.at(-2, 0, 46, PI, () => { A.panel(G, 'f#0a0808', 0, 1.5, 3.4, 3.2, 0.1, { z: 0.05 }); A.frame(G, trim, 0, 1.5, 3.4, 3.2, 0.3, 0.4); });

  // torches
  for (const [x, y, z, ry] of TORCHES) { G.at(x, y, z, ry, () => A.sconce(G, S, 0, 0), 1.6); }
  for (const [x, y, z, ry] of TORCHES) S.light([x + Math.sin(ry) * 0.8, y + 0.4, z + Math.cos(ry) * 0.8], '#ff8a38', 22, 13, { flicker: 'fire' });

  // braziers the player lights
  const lit = BRAZIERS.map(([x, z], i) => {
    G.lathe(iron, x, 0, z, [[0.45, 0], [0.15, 0.2], [0.1, 0.8], [0.5, 1.0], [0.6, 1.25], [0.5, 1.25], [0, 1.05]], { seg: 12 });
    G.ball('f#1a1410', x, 1.15, z, 0.4, 0.12, 0.4, { seg: 8 });
    const f = S.model('c-blaze', x, 1.15, z, i, 0.3); f.visible = false;
    if (!S.mats.placeholder) f.userData.fire = S.fx?.emit?.('fire', { pos: [x, 1.2, z], scale: 0.8, light: false, visible: false, keep: true });
    S.light([x, 2.4, z], '#ff9040', 22, 18, { flicker: 'fire', name: 'b' + i });
    return f;
  });
  const setB = (i, on) => { const f = lit[i]; if (!f || f.visible === on) return; f.visible = on; f.userData.fire?.set?.({ visible: on }); };
  S.hooks.brazier = i => setB(i, true);
  S.onReset(() => lit.forEach((_, i) => setB(i, false)));
  S.tick(dt => lit.forEach((f, i) => { if (f.visible) f.userData.update?.(dt); const l = S.state['b' + i]; if (l) l.visible = f.visible; }));

  // torch carried by the leader
  S.light([0, -50, 0], '#ff9a48', 18, 15, { flicker: 'fire', name: 'carry', priority: 2 });
  let carrier = null;
  S.hooks.carry = id => { carrier = id; };
  S.onReset(() => { carrier = null; });
  S.tick((dt, t, g) => { const l = S.state.carry; if (!l) return; const a = carrier && g.actor(carrier); const p = a ? a.at(0.6, 3.0, 0.8) : [0, -50, 0]; l.position.set(p[0], p[1], p[2]); });

  // portcullis
  const grate = new S.THREE.Group(), gm = S.make(g => { for (let i = -7; i <= 7; i++) { g.box(iron, 0, 0, i * 0.5, 0.12, 5.5, 0.12, { b: 0 }); g.rot(0, 0, i * 0.5, PI, 0, 0, () => g.cone(iron, 0, -0.3, 0, 0.08, 0.3, { seg: 4 })); } for (let j = 0; j < 6; j++) g.box(iron, 0, 0.5 + j * 0.9, 0, 0.16, 0.12, 7.4, { b: 0 }); });
  grate.add(gm); grate.userData.set = v => { gm.position.y = v * 4.2; }; S.prop('grate', grate);
  // drawbridge, hinged on the far side
  const br = new S.THREE.Group(), bm = S.make(g => { for (let i = 0; i < 16; i++) g.box(i % 2 ? 'w#5a4030' : 'w#4e3628', -0.25 - i * 0.5, -0.15, 0, 0.46, 0.15, 3.8); for (const s of [-1.5, 1.5]) g.box(iron, -4, -0.3, s, 8, 0.15, 0.15); });
  br.add(bm); br.userData.set = v => { bm.rotation.z = -(1 - v) * 1.35; }; br.userData.set(0); S.prop('bridge', br);
  for (const s of [-1, 1]) G.box(trim, 30.4, 0, s * 2.6, 0.8, 6, 0.8);

  // ladder shaft
  G.box(dark, 48, 0, -45.5, 3, 19, 1); for (const s of [-0.5, 0.5]) G.box('w#8a6444', 48 + s, 0, -44.6, 0.16, 19, 0.16);
  for (let y = 0.4; y < 19; y += 0.45) G.box('w#a07a54', 48, y, -44.6, 1.0, 0.1, 0.1, { b: 0 });
  G.at(48, 18.9, -43, 0, () => G.rot(0, 0, 0, PI, 0, 0, () => G.disc('E#ffe0b0', 0, 0, 0, 3, { seg: 20 })));
  for (let i = -3; i <= 3; i++) { G.box(iron, 48 + i * 0.8, 18.7, -43, 0.12, 0.12, 6, { b: 0 }); G.box(iron, 48, 18.7, -43 + i * 0.8, 6, 0.12, 0.12, { b: 0 }); }
  S.shaft([48, 18.5, -43], [48, 0, -42], 3, 5, '#ffe0b0', 0.25);
  S.light([48, 10, -41], '#ffd8a0', 70, 26); S.light([48, 3, -40], '#d8c0a0', 14, 12);
  for (let i = 0; i < 14; i++) A.rock(G, 48 + (i % 2 ? 1 : -1) * R.range(3, 5.5), 0, R.range(-45, -36), R.range(0.5, 1.3), 'r#5a544e');
  for (let y = 4; y < 16; y += 4) for (const [x, z, ry] of [[42, -40, PI / 2], [54, -40, -PI / 2]]) G.at(x, y, z, ry, () => { G.box(trim, 0, 0, 0.3, 12, 0.4, 0.6); A.panel(G, 'f#0e0c0c', 0, 0.6, 2, 2.6, 0.05, { z: 0.03 }); });

  // cold fill from grates overhead
  for (const [x, z, h] of [[0, 0, 11], [48, 0, 9], [26, 0, 6.5]]) { S.light([x, h - 2, z], '#6a80c0', 40, 22); S.shaft([x, h, z], [x + 1, -0.5, z + 1], 1.5, 4, '#7088d0', 0.25); }
  S.light([-16, 3, 0], '#60c0a0', 10, 10);
  for (let i = 0; i < 8; i++) Nt.mushrooms(G, R.range(-19.5, -14), 0, (i % 2 ? 1 : -1) * R.range(2.5, 3.6), 2, 'e#50c0a0');

  // clutter
  for (const [x, z] of [[-11, 10.5], [10.8, -10.8], [36, -3.2], [55, 8.5], [41, 5], [51.2, -15]]) { A.barrel(G, x, 0, z, 1, 'w#4a3628'); A.crate(G, x + 0.3, 0, z + (z > 0 ? -1 : 1) * 0.9, 0.8, x, 'w#5a4430'); }
  for (let i = 0; i < 40; i++) { const r = R.pick(OPEN), x = R.range(r[0] + 1, r[2] - 1), z = R.range(r[1] + 1, r[3] - 1); if (!wetAt(x, z)) Nt.decal(S, R.pick(['puddle', 'moss', 'stain', 'crack']), x, 0, z, R.range(1.5, 3)); }
  for (const [x, z, top] of [[-6, 0, 10], [6, 0, 10], [0, -6, 10.5], [36, 0, 6.6], [48, -24, 6.6]]) for (let k = 0; k < 8; k++) G.rot(x, top - k * 0.3, z, PI / 2, k % 2 ? 0 : 1.57, 0, () => G.ring(iron, 0, 0, 0, 0.15, 0.035, { seg: 8 }));
});
