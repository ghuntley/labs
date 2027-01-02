// Story props that chapters drop into any set at run time.
import { SHARED } from './scene.js';
import { P } from './props.js';
import { crag } from './land.js';
import { star, circle, rrect, shield } from './geo.js';
const PI = Math.PI, TAU = PI * 2;

Object.assign(SHARED, {
  stack(g, v = {}) { const r = v.r || 4; crag(g, 0, -6, 0, r, v.h || 18, { col: '#8a7c70', seed: v.seed || 3 }); crag(g, r * 0.8, -6, r * 0.5, r * 0.5, (v.h || 18) * 0.6, { col: '#7a6e64', seed: 9 }); g.use('soft', '#e8f0f4').torus(r * 1.1, 0.5, 0, 0.1, 0, { seg: 16, tube: 5, sy: 0.4 }); },
  buoy(g) { g.use('paint', '#c8302a').lathe([[0, -0.5], [1.2, 0], [1.2, 0.8], [0.5, 1.4], [0.3, 4], [0, 4.2]], 0, 0, 0, { seg: 10 }); g.use('paint', '#f0e8d8').cyl(1.22, 0.3, 0, 0.3, 0, { open: true, seg: 10 }); g.use('glow', '#ffd070').ball(0.6, 0, 4.6, 0); g.with({ mat: 'glow', col: '#ffc860' }, () => g.torus(5, 0.15, 0, 0.3, 0, { seg: 32, tube: 4 })); },
  bottleBig(g) { g.push(0, 0, 0, 0, 3); P.bottle(g, { col: '#2e7a3a' }); g.use('gold').cyl(0.02, 0.06, 0, 0.25, 0, { seg: 8 }); g.pop(); },
  target2(g) { g.push(0, 0, 0, 0, 1, PI / 2); ['#f4ecd8', '#c8281e', '#f4ecd8', '#c8281e'].forEach((c, i) => g.use('plain', c).cyl(0.8 - i * 0.2, 0.06, 0, i * 0.012 - 0.03, 0, { bev: 0, bottom: true, seg: 20 })); g.pop(); },
  // a toy ship on a float, for bottle practice
  toyboat(g) { g.use('wood').lathe([[0, -0.3], [0.6, -0.1], [0.8, 0.4], [0.7, 0.4], [0, 0.3]], 0, 0, 0, { sx: 0.5, sz: 1.6, seg: 12 }); g.cyl(0.04, 1.8, 0, 0.3, 0, { seg: 5 }); g.use('cloth', '#f0e6cc').grid(4, 4, (u, v) => [(u - 0.5) * 1.3, 1.9 - v * 1.1, Math.sin(u * PI) * 0.2]); g.use('paint', '#c8281e').cyl(0.82, 0.1, 0, 0.25, 0, { sx: 0.5, sz: 1.6, open: true, seg: 12 }); },
  driftwood(g) { g.use('worn', '#b8a890').tube([[-0.7, 0.08, 0], [0, 0.12, 0.05], [0.7, 0.1, -0.05]], t => 0.09 - t * 0.04, { seg: 7, cap: true }); g.tube([[0.2, 0.1, 0], [0.45, 0.3, 0.15]], t => 0.04 - t * 0.03, { seg: 5 }); },
  debris(g) { for (let i = 0; i < 5; i++) g.use('worn').box(1.6 - i * 0.15, 0.06, 0.25, Math.sin(i * 2) * 0.4, i * 0.05, Math.cos(i * 3) * 0.4, { ry: i * 1.1, rz: 0.1 * (i % 3) }); },
  glint(g, v = {}) { g.use('glow', v.col || '#ffd860').extrude(star(0.3, 0.12, 4), 0.06, 0, 0, 0, { bev: 0 }); g.at(0, 0, 0, PI / 2, () => g.extrude(star(0.3, 0.12, 4), 0.06, 0, 0, 0, { bev: 0 })); },
  orb(g, v = {}) { g.use('glow', v.col || '#c090ff').ball(v.r || 0.25, 0, 0, 0); },
  urn(g, v = {}) { g.push(0, 0, 0, 0, 1.5); P.vase(g, v); g.pop(); },
  leafpile(g, v = {}) { g.use('litter', v.col).blob(0.8, 0, 0.05, 0, { sy: 0.6, det: 2, amp: 0.3, floor: 0 }); },
  bottles(g) { P.crate(g, { s: 0.8 }); for (let i = 0; i < 4; i++) g.at(-0.25 + i * 0.17, 0.8, (i % 2) * 0.2 - 0.1, () => P.bottle(g, { col: ['#2e6a3a', '#6a3a1a', '#3a4a7a'][i % 3] })); },
  pumpkin(g) { g.use('soft', '#e07a1a').lathe([[0, 0], [0.25, 0.03], [0.36, 0.25], [0.25, 0.47], [0, 0.45]], 0, 0, 0, { seg: 20, wob: a => Math.cos(a * 10) * 0.06 }); g.use('wood', '#5a6a2a').cyl(0.04, 0.14, 0, 0.43, 0, { seg: 5 }); },
  gifts(g) { [['#c03a4a', 0.6, 0, 0], ['#3a6ac0', 0.4, 0.05, 0.5], ['#e0b040', 0.3, -0.4, 0]].forEach(([c, s, x, y]) => { g.use('plain', c).box(s, s * 0.85, s, x, y, 0); g.use('cloth1', '#fff0d0').box(s + 0.01, s * 0.86, 0.06, x, y, 0, { bev: 0 }); g.box(0.06, s * 0.86, s + 0.01, x, y, 0, { bev: 0 }); }); },
  shell(g) { g.use('gloss', '#f0c8b0').lathe([[0, 0], [0.15, 0.05], [0.12, 0.2], [0.05, 0.32], [0, 0.4]], 0, 0, 0, { seg: 10, wob: (a, y) => Math.sin(y * 40 + a) * 0.12 }); },
  firewood(g) { for (let i = 0; i < 3; i++) g.at((i - 1) * 0.14 * (i === 2 ? 0 : 1.4), i === 2 ? 0.16 : 0, 0, PI / 2, () => P.log(g, { len: 0.8, r: 0.1 })); g.use('rope'); g.push(0, 0.15, 0, 0, 1, PI / 2); g.torus(0.22, 0.02, 0, 0, 0, { seg: 10, tube: 4 }); g.pop(); },
  crystal(g, v = {}) { for (let i = 0; i < 5; i++) { const a = i * 1.3; g.at(Math.sin(a) * 0.12 * (i ? 1 : 0), 0, Math.cos(a) * 0.12 * (i ? 1 : 0), a, () => g.rot(i ? 0.4 : 0, 0, 0, () => g.with({ mat: 'gloss', col: v.col || '#80d0ff', glow: 1.2 }, () => g.lathe([[0.08, 0], [0.09, i ? 0.25 : 0.45], [0, i ? 0.38 : 0.62]], 0, 0, 0, { seg: 6, flat: true })))); } },
  toadstool(g, v = {}) { P.mushroom(g, { s: 2, col: v.col || '#60d0e0', glow: 0.8 }); },
  scroll(g) { g.push(0, 0.08, 0, 0, 1, 0, PI / 2); g.use('paper').cyl(0.07, 0.5, 0, -0.25, 0, { bottom: true, seg: 10 }); g.use('cloth1', '#b02a2a').cyl(0.075, 0.05, 0, -0.02, 0, { open: true, seg: 10 }); g.use('wood').cyl(0.02, 0.64, 0, -0.32, 0, { bottom: true, seg: 6 }); g.pop(); },
  tome(g, v = {}) { g.use('leather', v.col || '#4a2a6a').box(0.4, 0.12, 0.52); g.use('paper').box(0.38, 0.09, 0.48, 0.02, 0.015, 0, { bev: 0 }); g.use('gold'); g.at(0, 0.125, 0, () => g.rot(-PI / 2, 0, 0, () => g.extrude(star(0.12, 0.05), 0.012, 0, 0, 0, { bev: 0 }))); },
  opentome(g) { for (const s of [-1, 1]) g.rot(0, 0, s * 0.15, () => { g.use('leather', '#4a2a6a').box(0.34, 0.02, 0.46, s * 0.17, 0, 0); g.use('paper').box(0.3, 0.05, 0.42, s * 0.16, 0.02, 0); g.with({ mat: 'glow', col: '#a0c0ff' }, () => { for (let i = 0; i < 5; i++) g.box(0.2, 0.005, 0.015, s * 0.16, 0.072, -0.14 + i * 0.07, { bev: 0 }); }); }); },
  key(g) { g.use('gold'); g.push(0, 0.2, 0, 0, 1, PI / 2); g.torus(0.08, 0.02, 0, 0, 0, { seg: 12, tube: 5 }); g.pop(); g.box(0.3, 0.03, 0.03, 0.22, 0.185, 0); g.box(0.04, 0.08, 0.03, 0.33, 0.12, 0); g.box(0.04, 0.06, 0.03, 0.26, 0.14, 0); },
  pebble(g) { P.rock(g, 0.2, { det: 1, flat: false }); },
  boulder(g) { P.rock(g, 1, { det: 2 }); },
  branch(g) { g.use('bark').tube([[0, 1.6, -2], [0, 1.8, 0], [0, 1.7, 2]], t => 0.1 - t * 0.07, { seg: 6 }); for (let i = 0; i < 5; i++) g.use('leaf', i % 2 ? '#c0501e' : '#d88a1e').blob(0.4, Math.sin(i * 2) * 0.3, 1.8 + Math.cos(i) * 0.2, -0.5 + i * 0.6, { det: 1, sy: 0.7 }); },
  hurdle(g) { P.log(g, { len: 5, r: 0.4 }); },
  plank(g, v = {}) { g.use('worn').box(0.7, 0.1, v.len || 5, 0, -0.05, 0); },
  net(g) { // hanging net bag, origin at its bottom
    g.use('rope'); const R = t => 1.5 * Math.sin(Math.min(1, t * 1.25) * PI * 0.62 + 0.2) * (t > 0.6 ? 1 - (t - 0.6) * 2.3 : 1) ;
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.tube(Array.from({ length: 9 }, (_, k) => { const t = k / 8; return [Math.sin(a + t) * R(t), t * 3, Math.cos(a + t) * R(t)]; }), 0.025, { seg: 3, n: 10 }); g.tube(Array.from({ length: 9 }, (_, k) => { const t = k / 8; return [Math.sin(a - t) * R(t), t * 3, Math.cos(a - t) * R(t)]; }), 0.025, { seg: 3, n: 10 }); }
    for (let k = 1; k < 8; k++) g.torus(R(k / 8), 0.02, 0, k / 8 * 3, 0, { seg: 16, tube: 3 });
    g.tube([[0, 3, 0], [0, 12, 0]], 0.05, { seg: 5 });
  },
  cannonball(g) { g.use('iron', '#333336').ball(0.25, 0, 0, 0); },
  wreckage(g) { for (let i = 0; i < 9; i++) g.use(i % 3 ? 'fine' : 'worn', i % 3 ? '#4a2a1a' : undefined).box(0.3 + (i % 4) * 0.3, 0.06, 0.2 + (i % 2) * 0.2, Math.sin(i * 2.4) * (0.3 + i * 0.12), (i % 3) * 0.06, Math.cos(i * 2.4) * (0.3 + i * 0.12), { ry: i, rz: (i % 3) * 0.2 }); for (let i = 0; i < 8; i++) g.use('gloss', '#f0e8d8').box(0.03, 0.02, 0.14, Math.sin(i * 5) * 1.3, 0, Math.cos(i * 3) * 1.3, { ry: i * 2, bev: 0 }); },
  marshmallow(g) { g.use('wood').tube([[0, 0, 0], [0, 0.3, 1.4]], 0.015, { seg: 4 }); g.use('soft', '#f4e4c8').ball(0.06, 0, 0.3, 1.4); },
  appleBig(g) { g.push(0, 0, 0, 0, 2.5); P.apple(g); g.use('leaf', '#5a9a2a').ball(0.03, 0.03, 0.13, 0, { sy: 0.3, rows: 3 }); g.pop(); },
  basket(g) { g.use('wicker').lathe([[0, 0], [0.25, 0], [0.35, 0.35], [0.32, 0.35], [0.23, 0.04], [0, 0.04]], 0, 0, 0, { seg: 14 }); g.tube([[-0.33, 0.33, 0], [0, 0.7, 0], [0.33, 0.33, 0]], 0.02, { seg: 5 }); for (let i = 0; i < 6; i++) g.at(Math.sin(i) * 0.15, 0.25, Math.cos(i) * 0.15, () => P.apple(g), 1.4); },
  // generic bits reused later
  anchor(g) { // bolted floor plate, ring and a few slack links
    g.use('iron', '#44444a').cyl(0.2, 0.04, 0, 0, 0, { seg: 14, r2: 0.18 });
    for (let i = 0; i < 6; i++) g.ball(0.022, Math.sin(i * 1.047) * 0.14, 0.04, Math.cos(i * 1.047) * 0.14, { rows: 3, seg: 6, half: true });
    g.push(0, 0.1, 0, 0, 1, PI / 2); g.torus(0.08, 0.02, 0, 0, 0, { seg: 12, tube: 5 }); g.pop();
    for (let i = 0; i < 7; i++) { const a = i * 0.5; g.push(0.14 + Math.cos(a) * 0.12, 0.015 + (i % 2) * 0.012, Math.sin(a) * 0.12, -a, 1, (i % 2) * 1.2); g.torus(0.035, 0.012, 0, 0, 0, { seg: 8, tube: 4, sx: 1.5 }); g.pop(); }
  },
  slipper(g) { g.with({ mat: 'gloss', col: '#bfe8ff', glow: 0.5 }, () => { g.ball(0.12, 0, 0.08, 0.05, { sx: 0.7, sy: 0.5, sz: 1.6 }); g.cone(0.03, 0.14, 0, 0, -0.1, { seg: 6 }); g.box(0.12, 0.03, 0.3, 0, 0.12, -0.02, { rx: 0.3 }); }); },
  braid(g, v = {}) { // plaited hair hanging from a sill
    const L = v.len || 6, n = Math.round(L / 0.16), P0 = t => [Math.sin(t * 5) * 0.08, -L * t, 0.15 + t * 0.75];
    g.use('soft', '#d8a840').tube([[0, 0, -0.5], [0, 0.05, 0], P0(0.03)], 0.09, { seg: 6 });
    for (let i = 0; i < n; i++) { const t = i / n, [x, y, z] = P0(t), s = i % 2 ? 1 : -1, r = 0.11 - t * 0.04; g.use('soft', i % 2 ? '#e0b048' : '#c89838').at(x + s * r * 0.45, y, z, () => g.rot(0, 0, s * 0.6, () => g.ball(r, 0, 0, 0, { sy: 1.5, sx: 0.8, sz: 0.8, rows: 4 }))); }
    const [x, y, z] = P0(0.93); g.use('cloth1', '#c04a8a').torus(0.08, 0.03, x, y, z, { tube: 4 });
  },
  hairpile(g) {
    const pts = Array.from({ length: 40 }, (_, i) => { const a = i * 0.55, r = 0.95 - i * 0.02 + Math.sin(i * 1.7) * 0.12; return [Math.sin(a) * r, 0.08 + i * 0.011, Math.cos(a) * r * 0.8]; });
    pts.forEach(([x, y, z], i) => { const [x2, , z2] = pts[Math.min(39, i + 1)] ; for (let k = 0; k < 2; k++) g.use('soft', k ? '#e0b048' : '#c89838').at(x + (x2 - x) * k * 0.5, y, z + (z2 - z) * k * 0.5, Math.atan2(x2 - x, z2 - z) + (k ? 0.5 : -0.5), () => g.ball(0.1, 0, 0, 0, { sz: 1.5, sy: 0.8, rows: 4 })); });
    g.use('soft', '#d0a040').tube(pts, 0.07, { seg: 5, n: 40 });
  },
  // A hanging cloud sturdy enough to stand on. Origin at the standing surface.
  cloudpad(g) {
    g.use('soft', '#f0ecf8'); g.blob(1.3, 0, -0.45, 0, { sy: 0.4, det: 2, amp: 0.15, seed: 2 });
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; g.use('soft', i % 2 ? '#e4def4' : '#f4f0fa').blob(0.55 + (i % 3) * 0.12, Math.sin(a) * 1.25, -0.45 + (i % 2) * 0.1, Math.cos(a) * 1.05, { sy: 0.75, det: 1, amp: 0.15, seed: i }); }
    g.use('rope'); for (const s of [-1, 1]) g.tube([[s * 1.1, -0.3, 0], [s * 1.1, 14, 0]], 0.02, { seg: 3 });
  },
  // A post for chaining an ogre to.
  stake(g) { g.use('wood', '#5a3a26').box(0.4, 3.4, 0.4); g.use('iron'); for (const y of [0.4, 2.2, 3.1]) g.box(0.46, 0.14, 0.46, 0, y, 0); g.push(0, 2.3, 0.28, 0, 1, PI / 2); g.torus(0.14, 0.035, 0, 0, 0, { seg: 10, tube: 4 }); g.pop(); g.use('wood', '#5a3a26').box(0.9, 0.2, 0.9); },
  // A wooden sword bent by dragon fire, and a sword tucked under an arm.
  bent(g) { g.use('iron', '#40383a').tube([[0, 0.2, 0], [0, 0.6, 0], [0.1, 0.85, 0], [0.35, 0.85, 0], [0.45, 0.6, 0]], 0.03, { seg: 5 }); g.use('gold').box(0.3, 0.04, 0.05, 0, 0.2, 0); g.use('leather').cyl(0.025, 0.2, 0, 0, 0, { seg: 6 }); },
  // Tiny knitted jumper worn by a cat.
  knit(g, v = {}) { g.use('cloth1', v.col || '#e88aa8').ball(0.13, 0, 0, 0, { sy: 0.95, sz: 1.5, rows: 6 }); g.use('cloth1', '#fff4e0'); for (const z of [-0.08, 0.06]) { g.push(0, 0, z, 0, 1, PI / 2); g.torus(0.122, 0.018, 0, 0, 0, { seg: 12, tube: 4 }); g.pop(); } },
  yarn(g, v = {}) { g.use('cloth1', v.col || '#e88aa8').ball(0.14, 0, 0.13, 0, { rows: 6 }); g.use('wood'); for (const s of [-1, 1]) g.tube([[s * -0.15, 0.02, 0], [s * 0.18, 0.36, 0.03]], 0.012, { seg: 4 }); },
  oven(g) { g.use('brick', '#a85a40').box(1.6, 0.9, 1.2); g.use('brick', '#b86a48').ball(0.75, 0, 0.9, 0, { half: true, sy: 0.9, sz: 0.8 }); g.use('dark').box(0.6, 0.4, 0.1, 0, 0.95, 0.56, { bev: 0 }); g.use('glow', '#ff8a30').box(0.45, 0.12, 0.05, 0, 0.97, 0.6, { bev: 0 }); g.use('brick', '#8a4a38').box(0.35, 1.2, 0.35, 0, 1.3, -0.3); },
  stall(g, v = {}) { P.table(g, { w: 1.8, d: 0.8, h: 0.9 }); g.use('cloth1', v.col || '#f0e0e8').box(1.9, 0.04, 0.9, 0, 0.9, 0, { bev: 0 }); g.box(1.9, 0.35, 0.03, 0, 0.58, 0.45, { bev: 0 }); },
  // A prompter's hatch.
  hatch(g) { g.use('dark').box(1.2, 0.03, 1.2, 0, 0.01, 0, { bev: 0 }); g.use('plank', '#6a5a3a').box(1.2, 1.1, 0.06, 0, 0, -0.62, { rx: -0.2 }); },
  // A confetti cannon.
  popper(g) { g.use('wood').box(0.7, 0.3, 0.7); g.along([0, 0.3, 0], [0, 1.2, 0.4], l => { g.use('paint', '#c02a4a').cyl(0.22, l, 0, 0, 0, { r2: 0.3, seg: 12 }); g.use('gold').cyl(0.31, 0.08, 0, l - 0.1, 0, { seg: 12 }); g.cyl(0.26, 0.08, 0, l * 0.4, 0, { seg: 12 }); }); },
  display(g) { g.use('fine', '#7a4a2a').box(1.6, 0.9, 0.9); g.use('gold').box(1.7, 0.06, 1, 0, 0.9, 0); for (const x of [-0.5, 0.5]) { g.use('gloss').cyl(0.22, 0.03, x, 0.96, 0, { seg: 14 }); g.use('soft', x < 0 ? '#f0a0b0' : '#f8f0e0').cyl(0.14, 0.16, x, 0.99, 0, { seg: 12 }); } },
  glasscase(g) { g.use('clear').box(1.6, 0.8, 0.9, 0, 0.96, 0); g.use('brass'); for (const x of [-0.8, 0.8]) for (const z of [-0.45, 0.45]) g.box(0.04, 0.8, 0.04, x, 0.96, z, { bev: 0 }); g.box(1.64, 0.04, 0.94, 0, 1.76, 0, { bev: 0 }); },
  booth(g) { g.use('paint', '#8a2a3a').box(2, 1.1, 1); g.use('gold').box(2.1, 0.08, 1.1, 0, 1.1, 0); for (const s of [-1, 1]) { g.use('paint', '#2a4a8a').box(0.15, 1.6, 1, s * 0.95, 1.1, 0); g.at(s * 0.65, 1.15, 0.4, () => P.curtain(g, 0.5, 1.5, { col: '#a01a2a' })); } g.use('dark').box(1.8, 1.6, 0.05, 0, 1.1, -0.48, { bev: 0 }); g.use('paint', '#8a2a3a').extrude([[-1.2, 0], [1.2, 0], [0, 0.7]], 1.1, 0, 2.7, 0); g.use('gold').extrude(star(0.2, 0.09), 0.05, 0, 2.98, 0.57, { bev: 0 }); },
  bars(g, v = {}) { const w = v.w || 1.8, h = v.h || 1.6; g.use('iron'); for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.25) g.box(0.04, h, 0.04, x, 0, 0, { bev: 0 }); for (const y of [0.05, h - 0.1]) g.box(w, 0.06, 0.06, 0, y, 0, { bev: 0 }); },
  jumper(g) { g.use('cloth1', '#e88aa8').box(0.3, 0.3, 0.08); for (const s of [-1, 1]) g.box(0.1, 0.24, 0.07, s * 0.2, 0.08, 0, { rz: s * 0.5 }); g.use('cloth1', '#fff0f0').box(0.31, 0.05, 0.09, 0, 0.12, 0, { bev: 0 }); },
  bread(g) { g.use('wicker').cyl(0.35, 0.15, 0, 0, 0, { r2: 0.42 }); for (let i = 0; i < 4; i++) g.use('soft', '#c8883a').ball(0.13, Math.sin(i * 1.6) * 0.17, 0.2, Math.cos(i * 1.6) * 0.17, { sx: 1.4, sy: 0.7 }); },
  mop(g) { g.use('wood').cyl(0.02, 1.5, 0, 0.2, 0, { seg: 5 }); g.use('cloth1', '#d8d0c0').lathe([[0.16, 0], [0.05, 0.3], [0, 0.3]], 0, 0, 0, { seg: 10, wob: a => Math.sin(a * 9) * 0.15 }); },
  whetstone(g) { g.use('wood').box(0.5, 0.6, 0.4); g.at(0, 0.85, 0, () => { g.push(0, 0, 0, 0, 1, 0, PI / 2); g.use('rubble', '#9a9088').cyl(0.3, 0.12, 0, -0.06, 0, { bottom: true }); g.pop(); }); },
  birdhouse(g) { g.use('wood').cyl(0.04, 1.3, 0, 0, 0, { seg: 6 }); g.use('paint', '#d8b060').box(0.35, 0.35, 0.35, 0, 1.3, 0); g.use('paint', '#a03a2a').extrude([[-0.25, 0], [0.25, 0], [0, 0.22]], 0.45, 0, 1.65, 0); g.use('dark').box(0.1, 0.1, 0.02, 0, 1.45, 0.18, { bev: 0 }); },
  punchbag(g) { g.use('wood'); g.box(0.15, 2.6, 0.15, -0.7, 0, 0); g.box(1, 0.12, 0.12, -0.3, 2.5, 0); g.use('rope').tube([[0, 2.5, 0], [0, 1.9, 0]], 0.02); g.use('canvas', '#a8886a').lathe([[0, 0.8], [0.25, 0.85], [0.3, 1.3], [0.25, 1.85], [0, 1.95]], 0, 0, 0, { seg: 12 }); },
  pillow(g) { g.use('cloth1', '#f0e8f4').box(0.7, 0.2, 0.45, 0, 0, 0, { bev: 0.09 }); },
  lipstick(g) { g.use('gold').cyl(0.04, 0.14, 0, 0, 0, { seg: 8 }); g.use('gloss', '#d01030').cyl(0.03, 0.08, 0, 0.14, 0, { seg: 8 }); },
  script(g) { g.use('paper').box(0.3, 0.04, 0.4); g.use('paint', '#8a1a2a').box(0.31, 0.01, 0.41, 0, 0.04, 0, { bev: 0 }); },
  sandbag(g) { g.push(0, 0, 0, 0, 2); P.sandbag(g); g.pop(); },
  goblet(g) { g.use('gloss', '#cfe8ff').lathe([[0, 0], [0.08, 0], [0.02, 0.03], [0.015, 0.14], [0.09, 0.2], [0.1, 0.32], [0.09, 0.32], [0, 0.2]], 0, 0, 0, { seg: 12 }); },
  rose(g) { g.use('leaf').cyl(0.01, 0.4, 0, 0, 0, { seg: 4 }); g.use('soft', '#d0102a').ball(0.06, 0, 0.42, 0); },
  acorn(g) { g.use('gloss', '#a86a2a').ball(0.1, 0, 0.1, 0, { sy: 1.2 }); g.use('bark').ball(0.11, 0, 0.15, 0, { half: true, sy: 0.7 }); },
  ticket(g) { g.use('paper', '#f0d890').box(0.4, 0.02, 0.2); g.use('matte', '#a01a2a').box(0.3, 0.025, 0.04, 0, 0, 0, { bev: 0 }); },
  sausage(g) { g.use('gloss', '#a04a2a').tube([[-0.2, 0.05, 0], [0, 0.06, 0.05], [0.2, 0.05, 0]], t => 0.05 * Math.sin(0.2 + t * 2.7), { seg: 8 }); },
  megaphone(g) { g.push(0, 0, 0, 0, 1, PI / 2); g.use('brass').lathe([[0.04, 0], [0.06, 0.1], [0.25, 0.6], [0.24, 0.6], [0.03, 0.05]], 0, 0, 0, { seg: 14 }); g.pop(); },
  rubble(g) { for (let i = 0; i < 9; i++) g.use('rubble', '#7a7470').box(0.3 + (i % 3) * 0.15, 0.25, 0.3, Math.sin(i * 2.4) * (0.3 + i * 0.1), i < 3 ? 0.2 : 0, Math.cos(i * 2.4) * (0.3 + i * 0.1), { ry: i, rz: (i % 2) * 0.3 }); },
  winch(g) { g.use('wood'); for (const s of [-1, 1]) { g.box(0.16, 1.1, 0.5, s * 0.6, 0, 0, { taperZ: 0.4, taper: 1 }); g.box(0.2, 0.12, 0.9, s * 0.6, 0, 0); } g.push(0, 0.9, 0, 0, 1, 0, PI / 2); g.use('fine').cyl(0.18, 1.1, 0, -0.55, 0, { bottom: true }); g.use('rope').cyl(0.24, 0.7, 0, -0.35, 0, { bottom: true }); g.use('iron').cyl(0.04, 1.7, 0, -0.85, 0, { seg: 6 }); g.pop(); g.use('iron').box(0.05, 0.4, 0.06, 0.85, 0.88, 0); g.use('wood').box(0.3, 0.06, 0.06, 1, 1.22, 0); },
  die(g, v = {}) { g.use('gloss', v.col || '#f4ecd8').box(0.3, 0.3, 0.3, 0, -0.15, 0, { bev: 0.04 }); g.use('dark'); for (const [x, y] of [[-0.07, -0.07], [0.07, 0.07], [0, 0]]) { g.box(0.04, 0.04, 0.01, x, y - 0.02, 0.15, { bev: 0 }); g.box(0.04, 0.01, 0.04, x, 0.148, y, { bev: 0 }); g.box(0.01, 0.04, 0.04, 0.15, y - 0.02, x, { bev: 0 }); } },
  ball(g, v = {}) { g.use('leather', v.col || '#a8642a').ball(0.2, 0, 0, 0); g.use('dark').torus(0.2, 0.008, 0, 0, 0, { tube: 3 }); g.push(0, 0, 0, 0, 1, PI / 2); g.torus(0.2, 0.008, 0, 0, 0, { tube: 3 }); g.pop(); },
  pompom(g, v = {}) { g.use('cloth1', v.col || '#c02a2a').blob(0.25, 0, 0, 0, { det: 2, amp: 0.5 }); g.use('cloth1', '#e8c040').blob(0.2, 0.08, 0.1, 0.05, { det: 1, amp: 0.5 }); },
  papers(g) { for (let i = 0; i < 6; i++) g.use('paper').box(0.3, 0.01, 0.4, Math.sin(i * 3) * 0.5, i * 0.004, Math.cos(i * 5) * 0.5, { ry: i * 1.7, bev: 0 }); },
  bookstack(g) { P.books(g); },
  signboard(g, v = {}) { g.use('wood'); for (const x of [-0.6, 0.6]) g.box(0.08, 1.6, 0.08, x, 0, 0); g.use('paint', v.col || '#e8dcc0').box(1.4, 0.8, 0.05, 0, 0.9, 0.05); g.use('paint', v.ink || '#a02a20').extrude(star(0.25, 0.11), 0.02, 0, 1.3, 0.08, { bev: 0 }); },
  cushion(g, v = {}) { g.use('velvet', v.col || '#8a1a2a').box(0.6, 0.16, 0.6, 0, 0, 0, { bev: 0.07 }); g.use('gold'); for (const x of [-1, 1]) for (const z of [-1, 1]) g.ball(0.04, x * 0.3, 0.08, z * 0.3, { rows: 4 }); },
  lever(g) { g.use('iron').box(0.4, 0.3, 0.6); g.along([0, 0.2, 0], [0, 1.1, 0.35], l => { g.use('wood').cyl(0.03, l, 0, 0, 0, { seg: 6 }); g.use('gloss', '#c02a20').ball(0.08, 0, l, 0); }); },
  balloon(g, v = {}) { g.use('gloss', v.col || '#e03a4a').ball(0.3, 0, 0, 0, { sy: 1.2 }); g.use('cloth1', '#eeeeee').tube([[0, -0.35, 0], [0.05, -0.8, 0], [0, -1.3, 0]], 0.006, { seg: 3 }); },
  tomato(g) { g.use('gloss', '#d02a1a').ball(0.12, 0, 0.1, 0, { sy: 0.85 }); g.use('leaf').cyl(0.06, 0.02, 0, 0.2, 0, { seg: 5 }); },
  pie(g) { g.use('iron').cyl(0.18, 0.06, 0, 0, 0, { r2: 0.22 }); g.use('soft', '#d8a050').torus(0.2, 0.04, 0, 0.07, 0, { tube: 5 }); g.use('soft', '#fff6e8').ball(0.18, 0, 0.07, 0, { half: true, sy: 0.6 }); },
  cake(g) { g.use('soft', '#f4d8e0').cyl(0.3, 0.25, 0, 0, 0); g.use('soft', '#fff8f0').cyl(0.2, 0.2, 0, 0.25, 0); g.use('gloss', '#d01a2a').ball(0.05, 0, 0.49, 0); },
  coinbag(g) { g.push(0, 0, 0, 0, 0.6); P.sack(g, { col: '#8a6a4a' }); g.pop(); g.use('gold').cyl(0.08, 0.03, 0, 0.15, 0.15); },
  letter(g) { g.use('paper').box(0.36, 0.02, 0.24); g.use('gloss', '#b01a1a').cyl(0.04, 0.02, 0, 0.015, 0, { seg: 8 }); },
  hat(g, v = {}) { g.use('cloth1', v.col || '#2a2a3a').lathe([[0, 0.02], [0.3, 0], [0.3, 0.02], [0.16, 0.04], [0.15, 0.25], [0, 0.26]], 0, 0, 0, { seg: 16 }); g.use('cloth1', '#c8a040').cyl(0.165, 0.05, 0, 0.05, 0, { open: true }); },
  sword(g) { g.use('steel').box(0.07, 0.9, 0.015, 0, 0.25, 0, { taper: 0.6, taperZ: 1 }); g.use('gold').box(0.3, 0.04, 0.05, 0, 0.22, 0); g.use('leather').cyl(0.025, 0.2, 0, 0.03, 0, { seg: 6 }); g.use('gold').ball(0.04, 0, 0.02, 0); },
  shieldBig(g, v = {}) { g.at(0, 0.5, 0, () => P.shield(g, v)); },
  poster(g, v = {}) { g.use('paper').box(0.6, 0.8, 0.01, 0, 0, 0, { bev: 0 }); g.use('matte', v.col || '#7a2a6a').extrude(shield(0.3, 0.36), 0.01, 0, 0.25, 0.01, { bev: 0 }); },
  cage(g, v = {}) { const r = v.r || 1.2, h = v.h || 2.4; g.use('iron'); g.cyl(r, 0.1, 0, 0, 0, { seg: 16, bottom: true }); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.tube([[Math.sin(a) * r, 0, Math.cos(a) * r], [Math.sin(a) * r, h, Math.cos(a) * r], [Math.sin(a) * r * 0.6, h + r * 0.5, Math.cos(a) * r * 0.6], [0, h + r * 0.65, 0]], 0.025, { seg: 4, n: 8 }); } for (const y of [h * 0.5, h]) g.torus(r, 0.035, 0, y, 0, { seg: 20, tube: 4 }); g.torus(0.15, 0.03, 0, h + r * 0.65 + 0.1, 0, { tube: 4 }); },
  lock(g) { g.use('brass').box(0.2, 0.18, 0.08); g.push(0, 0.18, 0, 0, 1, PI / 2); g.use('iron').torus(0.07, 0.018, 0, 0, 0, { seg: 10, tube: 4 }); g.pop(); },
  flat(g, v = {}) { // painted stage flat
    const w = v.w || 3, h = v.h || 4; g.use('paint', v.col || '#6a8ac0').extrude(v.kind === 'tree' ? [[-0.3, 0], [0.3, 0], [0.3, 1.5], ...circle(1.4, 14, 0, 2.7).slice(11), ...circle(1.4, 14, 0, 2.7).slice(0, 10)] : v.kind === 'tower' ? [[-w / 2, 0], [w / 2, 0], [w / 2, h], [w / 4, h], [w / 4, h - 0.4], [-w / 4, h - 0.4], [-w / 4, h], [-w / 2, h]] : rrect(w, h, 0.3), 0.06);
    g.use('wood').beam([0, 0, -1], [0, h * 0.6, -0.05], 0.08);
  },
});
