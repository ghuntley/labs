// Enemy, boss, minion and companion models.
import { Mesh, MAT, spline } from './mesh.js';
import { B, humanoid, custom, loft, smoothRings } from './rig.js';
import { kit } from './models.js';
import { clamp } from './util.js';

const { M, GOLD, body, hair, beard, facewear, scalp, skirt, belt, collar, pauldron, lerp3, add3 } = kit;
const PI = Math.PI, S = Math.sin, C = Math.cos;

// ---------------------------------------------------------------- humanoid foes
function person(o, dress) {
  const sk = humanoid({ h: o.h || 1, w: o.w || 1, sh: o.sh, leg: o.leg, arm: o.arm, armOut: o.armOut ?? 0.02, hipW: o.hipW, aux: o.aux });
  const m = new Mesh(6000), skinC = o.skin || '#c89878';
  const d = { sk, q: o.q ?? 0.5, skinC, hairC: o.hairC || '#2a1c14', skinM: mm => M.skin(mm, skinC), angry: true, ...o };
  for (const k of ['top', 'pants', 'boots', 'gloves', 'sleeveM']) if (typeof o[k] === 'string' || Array.isArray(o[k])) { const c = o[k]; d[k] = k === 'boots' || k === 'gloves' ? mm => M.leather(mm, c) : mm => M.cloth(mm, c); }
  d.extra = (mm, d) => dress(mm, d, sk);
  body(m, d);
  return { mesh: m, sk, hold: o.hold || 'fists', style: o.style || {}, height: (sk.J[B.head][1] + 0.32 * sk.h), act: o.act || 'punch', shield: !!o.shield };
}
const inHand = (m, sk, fn, tilt = 1.25, s = 1.15, left = false) => { const b = left ? B.off : B.prop, P = sk.J[b]; m.bind(b); m.push().at(P[0], P[1], P[2], 0, tilt, 0, s); fn(m); m.pop(); };
const onChest = (m, d, y, out, fn, x = 0) => { m.bind(B.chest); m.push().at(x, d.sk.Y(y), d.front(y, x) + out); fn(m); m.pop(); };
const onBack = (m, d, y, out, fn) => { m.bind(B.chest); m.push().at(0, d.sk.Y(y), -d.torsoAt(y).rb - out); fn(m); m.pop(); };
const onHead = (m, d, fn) => { m.bind(B.head); m.push().at(d.hc[0], d.hc[1], d.hc[2], 0, 0, 0, d.hs); fn(m); m.pop(); };
const chain = (m, d, c = GOLD, r = 0.012) => { M.metal(m, c, 0.3); m.bind(B.chest); const pts = []; for (let i = 0; i <= 10; i++) { const a = (i / 10 - 0.5) * 2.4, y = 1.47 - C(a * 1.2) * 0.14, x = S(a) * 0.11; pts.push([x, d.sk.Y(y), Math.max(0.06, d.front(y, x)) + (d.topInf || 0.01) + 0.02]); } m.tube(pts, r, 5); };
const tie = (m, d, c, shirt = '#e0dcd4') => { const f = (w0, w1, y0, y1, z) => { d.tbind(); loft(m, [0, 0.33, 0.66, 1].map(u => { const y = y0 + (y1 - y0) * u; return { p: [0, d.sk.Y(y), d.front(y) + (d.topInf ?? 0.012) + z], rx: (w0 + (w1 - w0) * u) * d.sk.h, rz: 0.01 }; }), 6, { axis: [0, 1, 0] }); m.skinFn = null; }; M.cloth(m, shirt); f(0.005, 0.08, 1.15, 1.47, 0.008); M.cloth(m, c, 0.5); f(0.028, 0.016, 1.14, 1.45, 0.02); };
const shades = (m, d, c) => onHead(m, d, m => { c ? M.glow(m, c, 3) : M.flat(m, '#08080a', 0.1, 0.5); m.rbox(0, 0.014, 0.098, 0.15, 0.036, 0.03, 0.01); });
const veins = (m, d, c) => { M.glow(m, c, 3.5); d.tbind(); for (let i = 0; i < 5; i++) { const x0 = (i - 2) * 0.06, pts = []; for (let k = 0; k < 5; k++) { const y = 1.05 + k * 0.09, x = x0 * (0.6 + k * 0.25) + S(k * 2 + i) * 0.02; pts.push([x, d.sk.Y(y), d.front(y, x) + 0.012]); } m.tube(pts, 0.007, 3); } m.skinFn = null; };
const bat = (m, c = '#8a6a48') => { M.wood(m, c); m.lathe(0, -0.12, 0, [[0, 0], [0.025, 0.01], [0.018, 0.05], [0.02, 0.3], [0.042, 0.6], [0.04, 0.78], [0, 0.8]], 8); };
const rifle = (m, c = '#ff3020') => { M.flat(m, '#1e2024', 0.4, 0.5); m.rbox(0, 0.15, 0.06, 0.06, 0.6, 0.1, 0.015); m.rbox(0, -0.22, 0.04, 0.05, 0.2, 0.12, 0.015); m.rbox(0, 0.2, -0.04, 0.04, 0.07, 0.14, 0.01); M.metal(m, '#444444'); m.cyl(0, 0.45, 0.07, 0.016, 0.25, 6); M.glow(m, c, 4); m.box(0, 0.25, 0.115, 0.03, 0.12, 0.02); };
const gunHold = (m, sk, fn) => inHand(m, sk, mm => { mm.push().at(0, 0, 0, PI); fn(mm); mm.pop(); }, PI * 0.92, 1.1);

const HUMANS = {
  repo: () => person({ skin: '#b98a6a', w: 1.12, girth: 1.12, belly: 0.3, top: '#c8641c', sleeve: 0.3, sleeveM: m => M.cloth(m, '#2a2a2c'), pants: '#33363c', boots: '#1e1a18', gloves: '#1a1a1a', hold: 'melee', act: 'smash', muscle: 1, armR: 1.15, style: { wide: 0.06, hunch: 0.12 } }, (m, d, sk) => {
    m.mat(MAT.flat, '#d0d0d0', { r: 0.3, m: 0.5, e: 0.1 }); d.shell(1.15, 1.19, 0.02); d.shell(1.3, 1.34, 0.02); belt(m, d, 1.02, '#1a1a1a');
    M.leather(m, '#222222'); d.shell(1.36, 1.47, 0.022);
    onHead(m, d, m => { M.cloth(m, '#26262a'); m.lathe(0, 0.03, -0.01, [[0.09, 0], [0.092, 0.05], [0.07, 0.11], [0, 0.14]], 12, { sz: 1.17 }); });
    beard(m, d, 3, '#2a1c14'); shades(m, d, '#ff5020');
    inHand(m, sk, m => { M.metal(m, '#70757a', 0.4); m.cyl(0, -0.15, 0, 0.025, 0.8, 6); m.rbox(0, 0.68, 0, 0.07, 0.16, 0.2, 0.02); m.rbox(0, 0.82, 0.08, 0.06, 0.06, 0.16, 0.01); M.paint(m, '#b02020'); m.cyl(0, -0.1, 0, 0.03, 0.3, 6); });
  }),
  clamper: () => person({ skin: '#d8a888', w: 0.95, top: '#3c4a5c', pants: '#2a2e36', boots: '#151515', hold: 'gun', act: 'shoot', topInf: 0.02 }, (m, d, sk) => {
    M.cloth(m, '#d8d020', 0.7); d.shell(1.05, 1.42, 0.032, { a0: PI / 2 + 0.15, arc: PI * 2 - 0.3 });
    onHead(m, d, m => { M.cloth(m, '#1e2634'); m.lathe(0, 0.05, 0, [[0.09, 0], [0.115, 0.07], [0.11, 0.085], [0, 0.09]], 12, { sz: 1.12 }); m.lathe(0, 0.05, 0.04, [[0.14, -0.01], [0.08, 0.01]], 10, { a0: 0.3, arc: PI - 0.6 }); M.metal(m, GOLD); m.box(0, 0.07, 0.118, 0.03, 0.03, 0.01); });
    beard(m, d, 2, '#3a2a1a');
    gunHold(m, sk, m => { M.paint(m, '#e0b020'); m.rbox(0, 0.18, 0.07, 0.1, 0.45, 0.14, 0.02); M.metal(m, '#666666'); for (const s of [-1, 1]) m.rbox(s * 0.07, 0.48, 0.07, 0.03, 0.2, 0.16, 0.01); m.cyl(0, 0.38, 0.07, 0.05, 0.1, 8); });
    onBack(m, d, 1.25, 0.08, m => { M.paint(m, '#e0b020'); m.push().at(0, 0, 0, 0, PI / 2); m.torus(0, 0, 0, 0.16, 0.035, 12, 5); m.pop(); });
  }),
  bootman: () => person({ skin: '#8d5a3b', h: 1.15, w: 1.3, girth: 1.25, chest: 1.15, belly: 0.5, armR: 1.3, top: '#4a4e54', pants: '#3a3a3a', boots: '#151515', bootR: 1.3, gloves: '#222222', hold: 'heavy', act: 'smash', style: { wide: 0.1, hunch: 0.25, cadence: 0.8 }, armOut: 0.08,
    helmet: (m, c, h) => { m.push().at(c[0], c[1], c[2], 0, 0, 0, h * 1.15); M.paint(m, '#d8a018', 0.45, 0.4); m.lathe(0, -0.14, 0, [[0.1, 0], [0.125, 0.05], [0.125, 0.18], [0.09, 0.26], [0, 0.28]], 12); M.glow(m, '#ff4010', 5); m.box(0, 0.13, 0.118, 0.17, 0.035, 0.03); M.metal(m, '#444444'); for (let i = -2; i <= 2; i++) m.box(i * 0.035, 0.02, 0.125, 0.015, 0.09, 0.02); m.pop(); } }, (m, d, sk) => {
    for (const s of [1, -1]) { pauldron(m, d, s, x => M.paint(x, '#d8a018', 0.45, 0.4), 1.35, 2); const i = s > 0 ? B.foreL : B.foreR, E = lerp3(sk.J[i], sk.J[i + 1], 0.6); m.bind(i); M.paint(m, '#d8a018', 0.45, 0.4); m.rbox(E[0], E[1] - 0.08, E[2], 0.24, 0.36, 0.26, 0.04); M.flat(m, '#151515'); m.box(E[0], E[1] - 0.1, E[2], 0.25, 0.06, 0.27); }
    M.metal(m, '#5a5e64', 0.5); d.shell(1.12, 1.42, 0.05, { a0: 0.3, arc: PI - 0.6 });
    onBack(m, d, 1.3, 0.1, m => { M.rust(m); for (const s of [1, -1]) { m.cyl(s * 0.14, -0.2, 0, 0.07, 0.75, 8); M.glow(m, '#ff6010', 4); m.disc(s * 0.14, 0.56, 0, 0.05, 8); M.rust(m); } });
  }),
  fiend: () => person({ skin: '#c8b8b0', w: 0.92, girth: 0.88, top: null, pants: '#e8e0e8', shorts: true, boots: null, hold: 'reach', act: 'claw', eyes: '#50ffc0', style: { hunch: 0.5, cadence: 1.25, stride: 1.1, tilt: 0.3 }, arm: 1.1 }, (m, d, sk) => {
    veins(m, d, '#40ffb0');
    const robe = x => M.cloth(x, '#e6d6e0', 1); robe(m); d.shell(0.98, 1.47, 0.03, { a0: PI / 2 + 0.7, arc: PI * 2 - 1.4 }); skirt(m, d, 0.42, { mat: robe, open: 0.8, rags: 0.09, inf: 0.035 });
    for (const s of [1, -1]) { const i = s > 0 ? B.armL : B.armR; m.bind(i); robe(m); m.tube([add3(sk.J[i], 0, 0.04, 0), sk.J[i], lerp3(sk.J[i], sk.J[i + 1], 0.8)], [0.05, 0.085, 0.08], 8); m.bind(i + 1); M.glow(m, '#40ffb0', 4); m.torus(...lerp3(sk.J[i + 1], sk.J[i + 2], 0.6), 0.05, 0.012, 8, 4); }
    hair(m, d, 2, '#d8c8a0'); chain(m, d);
    onBack(m, d, 1.32, 0.05, m => { for (let i = 0; i < 3; i++) { m.push().at((i - 1) * 0.09, (i % 2) * 0.1, 0, 0, -0.9 + i * 0.2, (i - 1) * 0.5); M.glow(m, '#40ffb0', 3); m.cyl(0, 0.03, 0, 0.025, 0.14, 6); M.metal(m, '#cccccc'); m.cyl(0, 0.17, 0, 0.008, 0.08, 4); m.cyl(0, 0.25, 0, 0.025, 0.01, 6); m.pop(); } });
  }),
  dripper: () => person({ skin: '#e0c0b0', w: 0.92, h: 1.05, fem: 1, top: '#e8ecec', pants: '#7ab8b0', boots: '#e8e8e8', gloves: '#60c8c0', hold: 'staff', act: 'cast', style: { cadence: 0.9 } }, (m, d, sk) => {
    skirt(m, d, 0.5, { mat: x => M.cloth(x, '#e8ecec'), open: 0.25, flare: 1.35 }); M.cloth(m, '#40b8a8'); d.shell(1.0, 1.05, 0.025);
    hair(m, d, 4, '#1a1a1a'); facewear(m, d, 1); onHead(m, d, m => { M.flat(m, '#f0f0f0'); m.box(0, 0.09, 0.03, 0.16, 0.07, 0.08, 0.01); M.glow(m, '#40ffb0', 4); m.box(0, 0.118, 0.072, 0.05, 0.014, 0.005); m.box(0, 0.1, 0.072, 0.014, 0.05, 0.005); });
    inHand(m, sk, m => { M.metal(m, '#c0c4c8', 0.3); m.cyl(0, -0.8, 0, 0.014, 1.9, 6); m.rod([-0.18, 1.08, 0], [0.18, 1.08, 0], 0.012); for (const s of [-1, 1]) { M.glow(m, s > 0 ? '#50ff90' : '#c060ff', 3); m.rbox(s * 0.15, 0.9, 0, 0.13, 0.22, 0.05, 0.025); M.flat(m, '#aaddcc', 0.3); m.tube(spline([[s * 0.15, 0.8, 0], [s * 0.1, 0.5, 0.05], [0, 0.3, 0.02]], 3), 0.007, 3); } }, 0.25, 1);
  }),
  hacker: () => person({ skin: '#c07a58', h: 1.25, w: 1.5, sh: 0.25, girth: 1.3, chest: 1.35, armR: 1.75, legR: 0.85, leg: 0.85, arm: 1.2, handS: 1.4, muscle: 1, neck: 1.9, headS: 0.82, top: null, pants: '#20242c', shorts: true, boots: '#e8e8e8', hold: 'heavy', act: 'smash', style: { wide: 0.12, hunch: 0.3, cadence: 0.75 }, armOut: 0.16, eyes: '#ffa030' }, (m, d, sk) => {
    veins(m, d, '#ff7020');
    for (const s of [1, -1]) { onChest(m, d, 1.35, -0.03, m => { d.skinM(m); m.sphere(0, 0, 0, 0.17, 0.12, 0.1, 10, 6); }, s * 0.15); const i = s > 0 ? B.armL : B.armR; m.bind(i, B.chest, 0.7); d.skinM(m); m.sphere(sk.J[i][0] + s * 0.03, sk.J[i][1], 0, 0.17, 0.16, 0.17, 10, 7); m.bind(B.chest); m.sphere(s * 0.17, sk.Y(1.47), -0.04, 0.17, 0.1, 0.12, 8, 6);
      m.bind(i + 1); M.glow(m, '#ff7020', 4); const E = lerp3(sk.J[i + 1], sk.J[i + 2], 0.75); m.torus(E[0], E[1], E[2], 0.105, 0.02, 10, 4); }
    M.cloth(m, '#e8e8e8'); d.shell(1.0, 1.2, 0.015); belt(m, d, 1.04, '#111111', 0.03);
    onHead(m, d, m => { M.cloth(m, '#e02020'); m.lathe(0, 0.04, 0, [[0.088, 0], [0.088, 0.035]], 12, { sz: 1.2 }); });
    onBack(m, d, 1.3, 0.08, m => { M.flat(m, '#e8e8f0', 0.3); m.cyl(0, -0.25, -0.05, 0.17, 0.45, 12); M.glow(m, '#ff7020', 2.5); m.cyl(0, -0.1, -0.05, 0.175, 0.15, 12, 0.175, false); });
  }),
  pod: () => person({ skin: '#a8c8e0', w: 0.92, fem: 1, top: m => M.flat(m, '#d8e4f0', 0.25, 0.5), sleeve: 0, pants: m => M.flat(m, '#c0d0e4', 0.3, 0.4), boots: '#f0f4ff', bootH: 0.55, hold: 'cast', act: 'cast', eyes: '#80e0ff', gloves: null }, (m, d, sk) => {
    hair(m, d, 3, '#f0f0ff'); facewear(m, d, 3);
    m.mat(MAT.flat, '#a0e0ff', { r: 0.1, e: 0.8, m: 0.3 });
    for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1, A = sk.J[s > 0 ? B.armL : B.armR]; m.bind(B.chest); m.push().at(A[0] * (0.5 + (i % 3) * 0.25), A[1] + 0.03, -0.06 + (i % 3) * 0.05, 0, -0.4 + (i % 3) * 0.3, -s * (0.3 + (i % 4) * 0.2)); m.lathe(0, 0, 0, [[0.035, 0], [0.03, 0.12], [0, 0.2 + (i % 3) * 0.08]], 5); m.pop(); }
    inHand(m, sk, m => { M.metal(m, '#333333'); m.cyl(0, -0.1, 0, 0.012, 0.6, 5); m.push().at(0, 0.62, 0, 0, PI / 2); M.glow(m, '#c0f0ff', 2.5); m.torus(0, 0, 0, 0.13, 0.018, 16, 5); m.pop(); M.flat(m, '#111111', 0.2); m.rbox(0, 0.62, 0, 0.07, 0.13, 0.015, 0.005); }, 0.9);
  }),
  bloat: () => person({ skin: '#b8b890', h: 1.0, w: 1.25, girth: 1.5, belly: 2.6, chest: 1.1, leg: 0.7, arm: 0.8, legR: 1.0, top: null, pants: '#5a6a8a', shorts: true, boots: null, hold: 'heavy', act: 'shout', style: { swagger: 0.25, wide: 0.15, cadence: 1.3 }, armOut: 0.2, eyes: '#c0ff40', headS: 0.95 }, (m, d, sk) => {
    m.mat(MAT.flat, '#7a8a28', { r: 0.15, e: 0.35 }); const z = d.front(1.08);
    m.bind(B.spine); m.sphere(0, sk.Y(1.1), z * 0.62, 0.36, 0.36, 0.3, 14, 10);
    M.glow(m, '#d0ff50', 3); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.12 + (i % 3) * 0.08; m.sphere(C(a) * r, sk.Y(1.1) + S(a) * r, z * 0.62 + 0.27 - r * 0.35, 0.04 + (i % 2) * 0.02, 0.04 + (i % 2) * 0.02, 0.03, 6, 4); }
    M.cloth(m, '#f0f0f0'); m.bind(B.chest); m.push().at(0, sk.Y(1.5), 0, 0, 0.1); m.torus(0, 0, 0, 0.13, 0.05, 12, 6); m.pop();
    onHead(m, d, m => { M.cloth(m, '#f0f0f0'); m.sphere(0, 0.09, -0.01, 0.11, 0.09, 0.12, 10, 6); });
  }),
  moonboy: () => person({ skin: '#d0a080', top: '#1c1c22', topInf: 0.03, puff: 1.3, pants: '#8a8070', shorts: true, boots: '#f0f0f0', bootH: 0.9, hold: 'melee', act: 'slash', style: { hunch: 0.15, swagger: 0.08 } }, (m, d, sk) => {
    M.leather(m, '#2c3448', 0.5); for (let i = 0; i < 4; i++) d.shell(1.04 + i * 0.1, 1.13 + i * 0.1, 0.058, { a0: PI / 2 + 0.3, arc: PI * 2 - 0.6 });
    onChest(m, d, 1.3, 0.045, m => { m.push().at(0, 0, 0, 0, PI / 2); M.glow(m, '#ffa020', 3); m.cyl(0, 0, 0, 0.06, 0.01, 10); m.pop(); });
    onHead(m, d, m => { m.push().at(0, 0.04, 0, PI, -0.1); M.cloth(m, '#e8e8e8'); m.lathe(0, 0, 0, [[0.092, 0], [0.09, 0.05], [0.06, 0.1], [0, 0.11]], 12, { sz: 1.15 }); m.box(0, 0, 0.14, 0.15, 0.012, 0.12, 0.005); m.pop(); });
    shades(m, d, '#ff9020'); chain(m, d);
    inHand(m, sk, m => { bat(m, '#c0c0c0'); M.glow(m, '#ff9020', 4); for (let i = 0; i < 3; i++) m.torus(0, 0.55 + i * 0.08, 0, 0.043, 0.008, 8, 3); });
  }),
  shill: () => person({ skin: '#a87858', w: 0.95, top: '#5a2a8a', pants: '#5a2a8a', boots: '#f0f0f0', hold: 'throw', act: 'throw', topInf: 0.02 }, (m, d, sk) => {
    tie(m, d, '#f0c020', '#151515'); hair(m, d, 1, '#e8d070'); shades(m, d); chain(m, d, GOLD, 0.016);
    onHead(m, d, m => { M.flat(m, '#111111'); m.rod([0.09, 0, 0], [0.05, -0.07, 0.11], 0.006, 4); M.glow(m, '#ff3030', 5); m.sphere(0.05, -0.07, 0.115, 0.012, 0.012, 0.012, 5); });
    inHand(m, sk, m => { M.flat(m, '#f0f0f0', 0.8); m.rbox(0, 0.1, 0, 0.2, 0.26, 0.08, 0.01); M.glow(m, '#ff6020', 5); m.sphere(0, 0.27, 0, 0.06, 0.08, 0.06, 6); }, 1.2, 1.2);
    onBack(m, d, 1.25, 0.1, m => { M.leather(m, '#6a4a2a'); m.rbox(0, 0, 0, 0.36, 0.4, 0.2, 0.05); M.glow(m, '#ffa020', 2); for (let i = 0; i < 3; i++) m.cyl(-0.1 + i * 0.1, 0.2, 0, 0.05, 0.1 + i * 0.03, 8); });
  }),
  miner: () => person({ skin: '#c8a890', w: 1.15, girth: 1.25, belly: 1.3, top: '#4a4a50', pants: '#2a3040', boots: '#222222', hold: 'cast', act: 'raise', topInf: 0.03, style: { hunch: 0.2, cadence: 0.8 } }, (m, d, sk) => {
    beard(m, d, 3, '#4a3020');
    onHead(m, d, m => { M.flat(m, '#15151a', 0.3); m.rbox(0, 0.015, 0.1, 0.19, 0.09, 0.1, 0.02); M.glow(m, '#30c0ff', 5); m.box(0, 0.005, 0.152, 0.15, 0.02, 0.005); });
    onBack(m, d, 1.3, 0.16, m => { m.mat(MAT.tech, '#c0c0c0', { m: 0.6, s: 1.5 }); m.box(0, -0.35, 0, 0.6, 0.8, 0.3, 0.02); for (let i = 0; i < 4; i++) { M.glow(m, ['#ff2080', '#20c0ff', '#40ff60', '#ffa020'][i], 4); m.push().at(i % 2 ? 0.14 : -0.14, -0.15 + (i >> 1) * 0.36, -0.16, 0, PI / 2); m.torus(0, 0, 0, 0.1, 0.018, 12, 4); m.pop(); m.box(i % 2 ? 0.305 : -0.305, -0.3, 0, 0.01, 0.7, 0.04); } M.metal(m, '#888888'); m.rod([0.2, 0.45, 0], [0.25, 0.95, 0], 0.01, 4); M.glow(m, '#ff2020', 6); m.sphere(0.25, 0.96, 0, 0.03, 0.03, 0.03, 6); });
    M.flat(m, '#111111'); m.bind(B.chest); for (const s of [1, -1]) m.tube(spline([[s * 0.2, sk.Y(1.5), -0.25], [s * 0.25, sk.Y(1.55), 0], [s * 0.15, sk.Y(1.3), d.front(1.3, 0.15) + 0.06]], 3), 0.018, 4);
  }),
  heir: () => person({ skin: '#e8c0a0', w: 0.95, h: 1.04, top: '#f0ece0', pants: '#f0ece0', boots: '#f0f0f0', bootH: 0.55, gloves: '#f0f0f0', hold: 'melee', act: 'stab', topInf: 0.02 }, (m, d, sk) => {
    m.mat(MAT.metal, GOLD, { r: 0.35, m: 1, s: 3 }); d.shell(1.08, 1.44, 0.03, { a0: PI / 2 - 1.2, arc: 2.0 });
    M.cloth(m, '#8a1020', 0.7); d.shell(1.0, 1.06, 0.035); pauldron(m, d, -1, x => M.metal(x, GOLD, 0.3), 0.9, 1);
    onHead(m, d, m => { M.flat(m, '#2a2a2e', 0.5, 0.6); m.sphere(0, 0, 0.01, 0.108, 0.145, 0.135, 12, 8); M.metal(m, GOLD, 0.3); m.torus(0, -0.02, 0.01, 0.118, 0.01, 14, 4); M.cloth(m, '#c01828'); m.tube(spline([[0, 0.13, 0.02], [0, 0.24, -0.05], [0, 0.22, -0.2], [0, 0.1, -0.28]], 3), [0.02, 0.045, 0.035, 0.005], 6); });
    m.bind(B.chest); M.cloth(m, '#7a0c1c', 0.8); const f = (u, v) => [(u - 0.5) * (0.4 + v * 0.3), sk.Y(1.47) - v * 0.95, -0.15 - v * 0.2 + S(u * 15) * 0.02 * v + (u - 0.5) ** 2 * 0.4];
    const skin = (u, v, p, mm) => mm.bind(B.tail, B.chest, clamp(v * 1.4)); m.patch(8, 6, f, { skin }); m.patch(8, 6, f, { skin, flip: true });
    inHand(m, sk, m => { M.metal(m, '#e0e4e8', 0.2); m.cyl(0, 0.05, 0, 0.012, 1.05, 4, 0.003); M.metal(m, GOLD, 0.25); m.lathe(0, 0.04, 0, [[0.075, 0], [0.07, 0.02], [0.01, 0.06]], 10); m.cyl(0, -0.12, 0, 0.016, 0.16, 6); });
  }),
  guard: () => person({ skin: '#8d5a3b', w: 1.15, girth: 1.1, chest: 1.08, top: '#1a1c20', pants: '#1a1c20', boots: '#0c0c0c', gloves: '#111111', hold: 'gun', act: 'shoot', topInf: 0.02 }, (m, d, sk) => {
    tie(m, d, '#0a0a0a'); M.cloth(m, '#2c3036'); d.shell(1.08, 1.36, 0.045); M.flat(m, '#3a3e44', 0.7); for (let i = -1; i <= 1; i++) onChest(m, d, 1.15, 0.07, m => m.rbox(0, 0, 0, 0.08, 0.11, 0.05, 0.01), i * 0.1);
    onHead(m, d, m => { M.flat(m, '#1c1e22', 0.45, 0.3); m.lathe(0, 0.0, -0.01, [[0.108, -0.02], [0.112, 0.04], [0.09, 0.11], [0.04, 0.145], [0, 0.15]], 12, { sz: 1.15 }); });
    shades(m, d, '#ff2010'); gunHold(m, sk, m => rifle(m));
    for (const s of [1, -1]) pauldron(m, d, s, x => M.flat(x, '#24262a', 0.5, 0.3), 0.95, 1);
  }),
  hoa: () => person({ skin: '#e8b8a0', w: 1.05, girth: 1.15, belly: 0.5, fem: 1, top: '#d86a9a', pants: '#d8ccb0', boots: '#f4f4f4', bootH: 0.92, hold: 'cast', act: 'shout', sleeve: 0.35, style: { swagger: 0.1 } }, (m, d, sk) => {
    M.hair(m, '#e8d8a0'); m.bind(B.head); scalp(m, d, 0.03, { front: 0.35, side: -0.75, back: -0.5, wave: 0.02, vol: (a, v) => 0.03 * (1 - v) + (C(a) > 0.3 ? 0.02 : 0) });
    onHead(m, d, m => { M.flat(m, '#f8f8f8', 0.4); m.lathe(0, 0.06, 0.02, [[0.2, -0.02], [0.1, 0.01]], 12, { a0: 0.2, arc: PI - 0.4 }); });
    facewear(m, d, 3); M.flat(m, '#ffffff', 0.2); m.bind(B.chest); for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.4; m.sphere(S(a) * 0.1, sk.Y(1.46 - C(a) * 0.05), 0.07 + C(a) * 0.07, 0.016, 0.016, 0.016, 5, 3); }
    collar(m, d, x => M.cloth(x, '#f0f0f0'), 0.06, 0.03);
    inHand(m, sk, m => { M.wood(m); m.rbox(0, 0.15, 0, 0.26, 0.34, 0.015, 0.005); M.flat(m, '#ffffff', 0.8); m.box(0, 0.02, 0.01, 0.22, 0.26, 0.005); M.glow(m, '#ff3020', 3); m.box(0, 0.12, 0.014, 0.15, 0.04, 0.004); }, 1.3, 1.3);
    inHand(m, sk, m => { M.paint(m, '#f0f0f0'); m.lathe(0, 0, 0.05, [[0.03, 0], [0.04, 0.08], [0.13, 0.3], [0.12, 0.3]], 10); }, PI * 0.6, 1.1, true);
  }),

  // ---- bosses ----
  tony: () => person({ q: 1, skin: '#b08060', h: 1.6, w: 1.4, girth: 1.35, belly: 1.5, chest: 1.15, armR: 1.35, handS: 1.2, top: '#8a8070', sleeve: 0.4, pants: '#3a3030', boots: '#1a1410', gloves: '#2a1a14', hold: 'melee', act: 'smash', style: { wide: 0.1, hunch: 0.15, cadence: 0.7 }, armOut: 0.12, jaw: 1.25, neck: 1.5 }, (m, d, sk) => {
    M.leather(m, '#5a1a14', 0.5); d.shell(1.0, 1.46, 0.05, { a0: PI / 2 + 0.4, arc: PI * 2 - 0.8 }); skirt(m, d, 0.5, { mat: x => M.leather(x, '#5a1a14', 0.5), open: 0.6, inf: 0.07, rags: 0.05 });
    M.hair(m, '#c8b8a0'); m.bind(B.chest); m.push().at(0, sk.Y(1.47), -0.03, 0, 0.15, 0, 1, 1, 0.9); m.torus(0, 0, 0, 0.3, 0.11, 16, 8); m.pop();
    chain(m, d, GOLD, 0.03); belt(m, d, 0.99, '#1a1a1a', 0.05);
    onChest(m, d, 1.3, 0.06, m => { m.push().at(0, 0, 0, 0, PI / 2); M.metal(m, GOLD, 0.25); m.cyl(0, 0, 0, 0.13, 0.04, 14); m.pop(); });
    hair(m, d, 1, '#151515'); beard(m, d, 2, '#151515'); shades(m, d, '#ffb020');
    onHead(m, d, m => { M.flat(m, '#5a3a20'); m.rod([0.02, -0.065, 0.1], [0.05, -0.07, 0.19], 0.012, 6); M.glow(m, '#ff5010', 8); m.sphere(0.05, -0.07, 0.195, 0.014, 0.014, 0.014, 6); });
    pauldron(m, d, 1, x => M.paint(x, '#d8a018', 0.4, 0.5), 1.3, 3); pauldron(m, d, -1, x => m.mat(MAT.leather, '#1c1c1c', { r: 0.8 }), 1.3, 2);
    inHand(m, sk, m => { // tow hook on a chain-wrapped boom
      M.paint(m, '#d8a018', 0.45, 0.4); m.rbox(0, 0.45, 0, 0.09, 1.3, 0.11, 0.02); M.flat(m, '#151515'); for (let i = 0; i < 4; i++) m.box(0, 0.3 + i * 0.2, 0, 0.1, 0.07, 0.12);
      M.metal(m, '#8a8e94', 0.35); m.tube(spline([[0, 1.05, 0], [0, 1.3, 0.02], [0, 1.42, 0.2], [0, 1.3, 0.36], [0, 1.15, 0.3]], 4), [0.06, 0.07, 0.06, 0.045, 0.01], 8);
      for (let i = 0; i < 8; i++) { m.push().at(0, 0.25 + i * 0.1, 0, i * 1.57, 0.3); m.torus(0, 0, 0, 0.085, 0.018, 8, 4); m.pop(); } }, 1.25, 1.5);
  }),
  vita: () => person({ q: 1, skin: '#d8d0d8', h: 1.55, w: 0.95, leg: 1.1, arm: 1.2, fem: 1, girth: 0.95, top: m => M.cloth(m, '#f0f4f4', 0.7), pants: '#20302e', boots: m => M.metal(m, GOLD, 0.3), bootH: 0.6, gloves: '#40c8a0', hold: 'cast', act: 'cast', eyes: '#40ffb0', style: { cadence: 0.7 }, headS: 0.95 }, (m, d, sk) => {
    skirt(m, d, 0.85, { mat: x => M.cloth(x, '#f0f4f4', 0.7), open: 0.45, flare: 1.9, inf: 0.04 }); collar(m, d, x => M.cloth(x, '#f0f4f4', 0.7), 0.16, 0.08);
    M.metal(m, GOLD, 0.3); d.shell(1.02, 1.1, 0.035); d.shell(1.3, 1.33, 0.03);
    onHead(m, d, m => { M.hair(m, '#f4f4f4'); scalp(m, { ...d, hc: [0, 0, 0], hs: 1 }, 0.02, { vol: (a, v) => 0.06 * v + 0.02 }); m.sphere(0, 0.2, -0.04, 0.09, 0.13, 0.09, 12, 8); M.metal(m, GOLD, 0.25); m.torus(0, 0.12, -0.03, 0.085, 0.012, 14, 4); for (let i = 0; i < 7; i++) { const a = PI * (0.1 + i * 0.133); m.tube([[C(a) * 0.09, 0.08, S(a) * 0.1 - 0.02], [C(a) * 0.16, 0.26 + (i % 2) * 0.06, S(a) * 0.12 - 0.04]], [0.012, 0.001], 4); } });
    // halo of serum tanks
    onBack(m, d, 1.35, 0.12, m => {
      M.metal(m, GOLD, 0.3); m.push().at(0, 0.35, -0.15, 0, PI / 2); m.torus(0, 0, 0, 0.75, 0.03, 28, 6); m.pop(); m.rbox(0, 0, 0, 0.3, 0.5, 0.2, 0.05);
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; m.push().at(C(a) * 0.75, 0.35 + S(a) * 0.75, -0.15, 0, 0, a - PI / 2); M.glow(m, i % 2 ? '#40ffb0' : '#b060ff', 2); m.cyl(0, -0.05, 0, 0.07, 0.32, 10); M.metal(m, GOLD, 0.3); m.cyl(0, -0.1, 0, 0.085, 0.07, 10, 0.085, 2); m.lathe(0, 0.27, 0, [[0.085, 0], [0.02, 0.08], [0.004, 0.3]], 8); m.pop(); }
    });
    for (const s of [1, -1]) inHand(m, sk, m => { M.glow(m, '#40ffb0', 1.5); m.cyl(0, 0, 0, 0.045, 0.3, 8); M.metal(m, '#dddddd', 0.2); m.cyl(0, 0.3, 0, 0.008, 0.35, 4, 0.001); m.cyl(0, -0.1, 0, 0.015, 0.1, 5); }, PI * 0.85, 1.6, s > 0);
  }),
  vane: () => person({ q: 1, skin: '#d8b8a0', h: 1.75, w: 1.35, girth: 1.25, chest: 1.2, armR: 1.4, handS: 1.3, top: m => M.metal(m, GOLD, 0.3), pants: m => M.cloth(m, '#e8e4dc'), boots: m => M.metal(m, GOLD, 0.3), bootH: 0.5, bootR: 1.2, gloves: m => M.metal(m, GOLD, 0.3), sleeveM: m => M.metal(m, '#c8c8d0', 0.3), hold: 'melee', act: 'smash', eyes: '#ffcc40', style: { wide: 0.08, cadence: 0.7 }, armOut: 0.1, topInf: 0.04 }, (m, d, sk) => {
    const gold = x => M.metal(x, GOLD, 0.28);
    for (const s of [1, -1]) { pauldron(m, d, s, gold, 1.6, 3); const i = s > 0 ? B.armL : B.armR; m.bind(i, B.chest, 0.7); gold(m); for (let k = 0; k < 3; k++) m.tube([add3(sk.J[i], s * 0.1, 0.15, (k - 1) * 0.15), add3(sk.J[i], s * (0.35 + (k === 1 ? 0.15 : 0)), 0.6 - Math.abs(k - 1) * 0.15, (k - 1) * 0.25)], [0.07, 0.005], 6); }
    gold(m); d.shell(1.2, 1.44, 0.075, { a0: 0.2, arc: PI - 0.4 }); M.flat(m, '#f4f0e8', 0.3, 0.2); d.shell(1.02, 1.2, 0.06);
    onChest(m, d, 1.32, 0.13, m => { m.push().at(0, 0, 0, 0, PI / 2); M.glow(m, '#ffb030', 6); m.cyl(0, 0, 0, 0.13, 0.05, 16); gold(m); m.torus(0, 0.04, 0, 0.15, 0.035, 16, 6); m.pop(); });
    skirt(m, d, 0.55, { mat: x => M.cloth(x, '#6a0c18', 0.8), open: 0.5, inf: 0.08, flare: 1.5 });
    // grand cape and a crown
    M.cloth(m, '#7a0c1c', 0.85); const f = (u, v) => { const w = 0.9 + v * 1.3; return [(u - 0.5) * w, sk.Y(1.5) - v * sk.Y(1.45), -0.3 - v * 0.75 + S(u * 22) * 0.07 * (0.3 + v) + (u - 0.5) ** 2 * 1.2 * (1 - v * 0.5)]; };
    const skin = (u, v, p, mm) => mm.bind(B.tail, B.chest, clamp(v * 1.5)); m.patch(16, 8, f, { skin, su: 2, sv: 2 }); M.cloth(m, '#c8a040', 0.6); m.patch(16, 8, f, { skin, flip: true, su: 2, sv: 2 });
    M.hair(m, '#f0ece4'); m.bind(B.chest); m.push().at(0, sk.Y(1.49), -0.02); m.torus(0, 0, 0, 0.27, 0.09, 16, 8); m.pop();
    hair(m, d, 1, '#e8e8e8'); beard(m, d, 3, '#e8e8e8');
    onHead(m, d, m => { m.push().at(0, 0.02, 0, 0, 0, 0, 1.25); gold(m); m.lathe(0, 0.05, 0, [[0.085, 0], [0.1, 0.08], [0.09, 0.08]], 16); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; m.tube([[C(a) * 0.095, 0.12, S(a) * 0.095], [C(a) * 0.13, 0.24 + (i % 2) * 0.08, S(a) * 0.13]], [0.02, 0.002], 5); } M.glow(m, '#ff2020', 6); m.sphere(0, 0.09, 0.1, 0.02, 0.025, 0.01, 6); m.pop(); });
    // sunburst halo
    onBack(m, d, 1.45, 0.3, m => { gold(m); m.push().at(0, 0.55, 0, 0, PI / 2); m.torus(0, 0, 0, 0.6, 0.04, 28, 6); m.pop(); for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2, L = i % 2 ? 0.85 : 1.1; m.tube([[C(a) * 0.6, 0.55 + S(a) * 0.6, 0], [C(a) * L, 0.55 + S(a) * L, 0]], [0.05, 0.003], 4); } });
    inHand(m, sk, m => { gold(m); m.cyl(0, -0.5, 0, 0.03, 1.7, 8); for (let i = 0; i < 5; i++) m.torus(0, i * 0.25, 0, 0.04, 0.015, 8, 4); m.push().at(0, 1.4, 0); m.sphere(0, 0, 0, 0.17, 0.17, 0.17, 14, 10); M.glow(m, '#ff9020', 2.2); m.push().at(0, 0, 0, 0, 0.5, 0.4); m.torus(0, 0, 0, 0.27, 0.02, 20, 5); m.pop(); m.push().at(0, 0, 0, 0, -0.6, -0.5); m.torus(0, 0, 0, 0.27, 0.02, 20, 5); m.pop(); m.pop(); }, 1.2, 1.6);
  }),
};

// ---------------------------------------------------------------- machines on the humanoid rig
function mech(o, build) {
  const sk = humanoid(o), m = new Mesh(6000), J = sk.J;
  const limbs = (fn) => { for (const s of [1, -1]) { const a = s > 0 ? B.armL : B.armR, l = s > 0 ? B.thighL : B.thighR; fn(s, a, l); } };
  build(m, sk, J, limbs);
  return { mesh: m, sk, hold: o.hold || 'heavy', style: o.style || { cadence: 0.8, wide: 0.05 }, height: J[B.head][1] + 0.4 * sk.h, act: o.act || 'smash' };
}
const along = (m, A, Bp, fn) => { // orient +y from A to Bp
  const d = [Bp[0] - A[0], Bp[1] - A[1], Bp[2] - A[2]], L = Math.hypot(...d), y = d.map(v => v / L);
  const rz = Math.atan2(-y[0], Math.hypot(y[1], y[2])), rx = Math.atan2(y[2], y[1]);
  m.push().at(A[0], A[1], A[2], 0, rx, rz); fn(L); m.pop();
};

const MECHS = {
  butler: () => mech({ h: 1.2, w: 1.25, armOut: 0.06, hold: 'fists', act: 'punch' }, (m, sk, J, limbs) => {
    const chrome = () => M.metal(m, '#c8ccd2', 0.25), dark = () => M.flat(m, '#17181c', 0.35, 0.4), white = () => M.flat(m, '#e6e6e2', 0.3, 0.1);
    m.bind(B.hips); dark(); m.rbox(0, J[0][1], 0, 0.36, 0.2, 0.24, 0.05);
    m.bind(B.spine); chrome(); m.cyl(0, J[0][1], 0, 0.09, 0.35, 10);
    m.bind(B.chest); dark(); const y = J[2][1];
    loft(m, smoothRings([{ p: [0, y - 0.12, 0], rx: 0.17, rz: 0.13 }, { p: [0, y + 0.05, 0], rx: 0.27, rz: 0.18 }, { p: [0, y + 0.22, 0], rx: 0.31, rz: 0.18 }, { p: [0, y + 0.3, 0], rx: 0.14, rz: 0.1 }], 2), 14, { sq: 0.6, axis: [0, 1, 0] });
    white(); loft(m, [{ p: [0, y - 0.05, 0.165], rx: 0.02, rz: 0.02 }, { p: [0, y + 0.24, 0.185], rx: 0.11, rz: 0.02 }], 6, { axis: [0, 1, 0] });
    M.flat(m, '#a01020', 0.4); for (const s of [1, -1]) { m.push().at(s * 0.05, y + 0.22, 0.21, 0, 0, s * PI / 2); m.lathe(0, -0.05, 0, [[0.005, 0], [0.04, 0.1]], 4); m.pop(); }
    dark(); for (const s of [1, -1]) { m.bind(B.tail); m.push().at(s * 0.1, J[0][1], -0.13, 0, 0.15); m.box(0, -0.6, 0, 0.16, 0.6, 0.03); m.pop(); }
    m.bind(B.head); const hc = add3(J[3], 0, 0.17, 0); chrome(); m.cyl(0, J[3][1] - 0.05, 0, 0.05, 0.12, 8); white(); m.sphere(hc[0], hc[1], hc[2], 0.13, 0.17, 0.15, 14, 10);
    dark(); m.sphere(0, hc[1] + 0.01, 0.07, 0.115, 0.07, 0.1, 12, 6); M.glow(m, '#ff2a1a', 7); m.box(0, hc[1], 0.165, 0.15, 0.025, 0.02);
    M.flat(m, '#111111', 0.3); m.sphere(0, hc[1] + 0.07, -0.02, 0.135, 0.12, 0.15, 12, 6);
    limbs((s, a, l) => {
      m.bind(a); chrome(); m.sphere(...J[a], 0.1, 0.1, 0.1, 10); dark(); along(m, J[a], J[a + 1], L => m.cyl(0, 0.05, 0, 0.07, L - 0.08, 10, 0.06));
      m.bind(a + 1); chrome(); m.sphere(...J[a + 1], 0.065, 0.065, 0.065, 8); along(m, J[a + 1], J[a + 2], L => m.cyl(0, 0.03, 0, 0.06, L - 0.04, 10, 0.075));
      m.bind(a + 2); white(); m.rbox(J[a + 2][0], J[a + 2][1] - 0.08, J[a + 2][2], 0.11, 0.15, 0.13, 0.03);
      m.bind(l); dark(); along(m, J[l], J[l + 1], L => m.cyl(0, 0, 0, 0.09, L, 10, 0.07)); m.bind(l + 1); chrome(); m.sphere(...J[l + 1], 0.075, 0.075, 0.075, 8); dark(); along(m, J[l + 1], J[l + 2], L => m.cyl(0, 0, 0, 0.07, L, 10, 0.055));
      m.bind(l + 2); M.flat(m, '#0a0a0a', 0.15, 0.3); m.rbox(J[l + 2][0], 0.06, 0.06, 0.14, 0.12, 0.32, 0.04);
    });
    // serving-tray riot shield
    m.bind(B.foreL); const E = lerp3(J[5], J[6], 0.5); m.push().at(E[0] + 0.1, E[1] - 0.1, E[2], 0, 0, -2.1); M.metal(m, '#7c8088', 0.45); m.cyl(0, 0.05, 0, 0.42, 0.03, 20, 0.42, 2); M.metal(m, GOLD, 0.3); m.torus(0, 0.08, 0, 0.41, 0.02, 20, 4); m.pop();
  }),
  golem: () => mech({ h: 1.45, w: 1.55, sh: 0.27, leg: 0.8, arm: 1.2, armOut: 0.12, hipW: 1.2, style: { cadence: 0.6, wide: 0.1, hunch: 0.25 } }, (m, sk, J, limbs) => {
    let k = 1; const R = () => ((k = (k * 16807) % 2147483647) / 2147483647);
    const bar = (x, y, z, w, h, d, j = 0.15) => { M.metal(m, R() < 0.8 ? GOLD : '#f0c860', 0.25 + R() * 0.2); m.push().at(x, y, z, (R() - 0.5) * j, (R() - 0.5) * j, (R() - 0.5) * j); m.rbox(0, 0, 0, w, h, d, Math.min(w, h, d) * 0.18); m.pop(); };
    const stack = (A, Bp, n, w) => { for (let i = 0; i < n; i++) { const p = lerp3(A, Bp, (i + 0.5) / n), hh = Math.abs(A[1] - Bp[1]) / n; bar(p[0], p[1], p[2], w * (i % 2 ? 1 : 0.8), hh * 0.95, w * (i % 2 ? 0.8 : 1)); } };
    M.glow(m, '#ff8a20', 4); m.bind(B.spine); m.sphere(0, J[1][1] + 0.1, 0, 0.25, 0.35, 0.2, 8); m.bind(B.chest); m.sphere(0, J[2][1] + 0.1, 0, 0.42, 0.3, 0.26, 8);
    m.bind(B.hips); bar(0, J[0][1], 0, 0.6, 0.25, 0.36);
    m.bind(B.spine); for (let i = 0; i < 2; i++) bar(0, J[1][1] + i * 0.14, 0, 0.5 + i * 0.1, 0.13, 0.36);
    m.bind(B.chest); for (let r = 0; r < 4; r++) for (let i = -1; i <= 1; i++) { if (r === 1 && i === 0) continue; if (r === 2 && i === 0) continue; bar(i * 0.31 * (1 + r * 0.06), J[2][1] - 0.08 + r * 0.16, (R() - 0.5) * 0.05, 0.32, 0.15, 0.52); }
    bar(0, J[2][1] + 0.16, -0.15, 0.34, 0.3, 0.25); M.glow(m, '#ffb040', 7); m.sphere(0, J[2][1] + 0.16, 0.12, 0.14, 0.14, 0.14, 10);
    m.bind(B.head); bar(0, J[3][1] + 0.2, 0.08, 0.34, 0.3, 0.34, 0.05); bar(0, J[3][1] + 0.4, 0.06, 0.24, 0.12, 0.26); M.glow(m, '#fff0a0', 8); for (const s of [1, -1]) m.box(s * 0.08, J[3][1] + 0.2, 0.25, 0.09, 0.04, 0.03);
    limbs((s, a, l) => {
      m.bind(a); bar(J[a][0] + s * 0.05, J[a][1] + 0.05, 0, 0.42, 0.36, 0.46, 0.4); stack(lerp3(J[a], J[a + 1], 0.3), J[a + 1], 2, 0.26);
      m.bind(a + 1); stack(J[a + 1], J[a + 2], 3, 0.32); m.bind(a + 2); bar(J[a + 2][0], J[a + 2][1] - 0.15, J[a + 2][2], 0.44, 0.4, 0.44, 0.3);
      m.bind(l); stack(J[l], J[l + 1], 3, 0.3); m.bind(l + 1); stack(J[l + 1], J[l + 2], 3, 0.32); m.bind(l + 2); bar(J[l + 2][0], 0.09, 0.08, 0.36, 0.18, 0.5, 0.05);
    });
  }),
  ledger: () => mech({ h: 2.0, w: 1.6, sh: 0.3, leg: 0.75, arm: 1.25, armOut: 0.15, hipW: 1.5, hold: 'heavy', act: 'cast', style: { cadence: 0.55, wide: 0.08, stride: 0.7 } }, (m, sk, J, limbs) => {
    const hull = () => m.mat(MAT.panel, '#5a606a', { m: 0.8, r: 0.4, s: 0.8 }), dark = () => M.flat(m, '#15171b', 0.4, 0.6), red = (e = 6) => M.glow(m, '#ff2a1a', e);
    const y = J[2][1];
    m.bind(B.hips); dark(); m.rbox(0, J[0][1], 0, 0.9, 0.4, 0.6, 0.08);
    m.bind(B.spine); M.metal(m, '#777c84'); m.cyl(0, J[0][1], 0, 0.25, 0.6, 12); for (let i = 0; i < 3; i++) m.torus(0, J[1][1] + i * 0.12, 0, 0.3, 0.04, 14, 5);
    m.bind(B.chest); hull(); m.rbox(0, y + 0.25, 0, 1.7, 1.15, 1.0, 0.12, 2); dark(); m.rbox(0, y + 0.25, 0.5, 1.3, 0.8, 0.06, 0.03);
    m.mat(MAT.screen, '#ff3020', { e: 1.3 }); m.quad([-0.6, y - 0.1, 0.54], [0.6, y - 0.1, 0.54], [0.6, y + 0.6, 0.54], [-0.6, y + 0.6, 0.54], [0, 1, 2, 1, 2, 0, 0, 0]);
    m.mat(MAT.tech, '#c0c0c0', { m: 0.6, s: 0.8 }); for (const s of [1, -1]) { m.push().at(s * 0.45, y + 0.2, -0.65); m.box(0, -0.5, 0, 0.6, 1.7, 0.45, 0.03); red(4); for (let i = 0; i < 6; i++) m.box(0, -0.3 + i * 0.25, -0.23, 0.4, 0.04, 0.02); m.mat(MAT.tech, '#c0c0c0', { m: 0.6, s: 0.8 }); m.pop(); }
    M.flat(m, '#0e0e10', 0.5); for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.25; m.tube(spline([[x, y + 0.8, -0.6], [x * 1.4, y + 1.5 + (i % 2) * 0.3, -0.9], [x * 1.8, y + 0.6, -1.4], [x * 2, y - 0.8, -1.3]], 4), 0.045, 5); }
    m.bind(B.head); const hy = y + 1.12; dark(); m.cyl(0, hy - 0.35, 0.1, 0.15, 0.3, 10); hull(); m.rbox(0, hy + 0.1, 0.15, 0.95, 0.6, 0.6, 0.08, 2); M.flat(m, '#050505', 0.1, 0.5); m.rbox(0, hy + 0.1, 0.45, 0.82, 0.46, 0.04, 0.02);
    red(8); m.push().at(0, hy + 0.1, 0.47, 0, PI / 2); m.cyl(0, 0, 0, 0.13, 0.03, 16); m.torus(0, 0.01, 0, 0.19, 0.015, 20, 4); m.pop();
    M.metal(m, '#888888'); for (const s of [1, -1]) { m.rod([s * 0.35, hy + 0.4, 0], [s * 0.5, hy + 0.95, -0.1], 0.02, 5); } red(8); for (const s of [1, -1]) m.sphere(s * 0.5, hy + 0.97, -0.1, 0.05, 0.05, 0.05, 6);
    limbs((s, a, l) => {
      const A = [J[a][0] * 1.25, J[a][1] + 0.1, 0];
      m.bind(a); hull(); m.rbox(A[0], A[1], 0, 0.6, 0.6, 0.75, 0.1, 2); red(5); for (let i = 0; i < 4; i++) m.box(A[0] + ((i % 2) - 0.5) * 0.22, A[1] + ((i >> 1) - 0.5) * 0.22 - 0.05, 0.38, 0.12, 0.12, 0.03);
      dark(); along(m, J[a], J[a + 1], L => m.cyl(0, 0, 0, 0.14, L, 10));
      m.bind(a + 1); M.metal(m, '#888c94'); m.sphere(...J[a + 1], 0.18, 0.18, 0.18, 10); hull(); along(m, J[a + 1], J[a + 2], L => { m.cyl(0, 0.05, 0, 0.24, L + 0.2, 10, 0.3); dark(); for (let i = 0; i < 3; i++) m.cyl(C(i * 2.1) * 0.13, L + 0.2, S(i * 2.1) * 0.13, 0.07, 0.4, 8); red(6); m.torus(0, L * 0.6, 0, 0.275, 0.03, 14, 4); });
      m.bind(l); dark(); along(m, J[l], J[l + 1], L => m.cyl(0, 0, 0, 0.2, L, 10, 0.17)); hull(); m.rbox(...lerp3(J[l], J[l + 1], 0.5), 0.46, 0.5, 0.5, 0.08);
      m.bind(l + 1); M.metal(m, '#888c94'); m.sphere(...J[l + 1], 0.2, 0.2, 0.2, 10); hull(); along(m, J[l + 1], J[l + 2], L => m.cyl(0, 0.05, 0, 0.22, L, 8, 0.3));
      m.bind(l + 2); dark(); m.rbox(J[l + 2][0], 0.13, 0.12, 0.7, 0.26, 1.0, 0.07);
    });
  }),
};

// ---------------------------------------------------------------- small rigs
// Generic critter rig: 0 body, 1 head, 2..5 legs (or wings on 2,3), 6 tail, 7 extra.
function critter(J, build, anim, o = {}) {
  const parent = J.map((_, i) => (i === 0 ? -1 : o.parent?.[i] ?? 0));
  const sk = custom(J, parent, 'critter'), m = new Mesh(2000); m.bind(0); build(m, J);
  return { mesh: m, sk, anim, height: o.height || 1, ...o.extra };
}
const decay = (A, dt) => { A.t += dt; A.flinch = Math.max(0, A.flinch - dt * 5); if (A.act) { A.at += dt; if (A.at > A.adur && !A.loop) A.act = null; } if (A.die >= 0) A.die += dt; return A.act ? S(clamp(A.at / A.adur) * PI) : 0; };
const loco = (A, st, dt, rate = 14) => { A.mv += ((st.speed || 0) - A.mv) * (1 - Math.exp(-12 * dt)); A.ph += dt * rate * (0.4 + A.mv * 0.6) * (A.mv > 0.05 ? 1 : 0); return clamp(A.mv); };

function quadAnim(o = {}) {
  return (P, A, dt, st) => {
    P.clear(); const k = decay(A, dt), mv = loco(A, st, dt, o.rate || 16), t = A.t;
    P.move(0, 0, Math.abs(S(A.ph)) * 0.05 * mv * (o.s || 1) + S(t * 3) * 0.005, k * 0.25 * (o.s || 1));
    P.set(0, S(A.ph * 2) * 0.05 * mv - k * 0.2 - A.flinch * 0.3);
    P.set(1, S(t * 1.3) * 0.08 + k * 0.3, S(t * 0.8) * 0.4 * (1 - mv));
    [0, PI, PI, 0].forEach((off, i) => P.set(2 + i, S(A.ph + off + (i > 1 ? 0.6 : 0)) * 0.75 * mv));
    P.set(6, -0.2 + S(t * 2) * 0.1, S(t * (o.wag || 9)) * 0.5);
    return P;
  };
}
function quadruped(o) {
  const { len = 0.6, hgt = 0.4, r = 0.13, head = 0.11, c = '#806040', c2 = '#403020', snout = 0.1, ear = 0.06, tail = 0.3, tailR = 0.03, legR = 0.035 } = o;
  const y = hgt, J = [[0, y, 0], [0, y + r * 0.6, len * 0.5], [r * 0.6, y - r * 0.3, len * 0.33], [-r * 0.6, y - r * 0.3, len * 0.33], [r * 0.6, y - r * 0.3, -len * 0.33], [-r * 0.6, y - r * 0.3, -len * 0.33], [0, y + r * 0.3, -len * 0.48], [0, y, 0]];
  return critter(J, m => {
    const fur = (cc = c) => M.hair(m, cc);
    fur(); const sp = (z, rr, dy = 0, q = 1) => ({ p: [0, y + dy, z * len], rx: rr * r, rz: rr * r * q });
    // axis +z with side +x gives v = -y; symmetric enough
    loft(m, smoothRings([sp(-0.55, 0.01), sp(-0.48, 0.75), { ...sp(-0.3, 0.95 * (o.hip || 1)), sh: 0.95 }, sp(0, 0.85 * (o.waist || 1)), sp(0.28, 1.08, 0, 1.12), sp(0.45, 0.8, r * 0.2), sp(0.52, 0.01, r * 0.3)], 2), 12, { axis: [0, 0, 1] });
    m.bind(1, 0, 0.6); m.tube([[0, y + r * 0.1, len * 0.36], [0, y + r * 0.9 + (o.neck || 0), len * 0.55]], [r * 0.7, head * 0.75], 8);
    m.bind(1); const H = [0, y + r + head * 0.3 + (o.neck || 0), len * 0.58];
    m.sphere(H[0], H[1], H[2], head, head * 0.92, head * 1.05, 10, 8);
    fur(o.muzzle || c); m.tube([[0, H[1] - head * 0.2, H[2] + head * 0.5], [0, H[1] - head * 0.3, H[2] + head * 0.6 + snout]], [head * 0.55, head * (o.snoutR || 0.3)], 8);
    M.flat(m, '#0c0c0c', 0.2); m.sphere(0, H[1] - head * 0.22, H[2] + head * 0.68 + snout, head * 0.17, head * 0.14, head * 0.13, 6, 4);
    for (const s of [1, -1]) {
      o.eye ? M.glow(m, o.eye, 3) : M.flat(m, '#080808', 0.1); m.sphere(s * head * 0.45, H[1] + head * 0.18, H[2] + head * 0.86, head * 0.13, head * 0.13, head * 0.1, 6, 4);
      fur(o.earC || c2); if (o.roundEar) m.sphere(s * head * 0.65, H[1] + head * 0.75, H[2] - head * 0.1, ear, ear, ear * 0.4, 8, 4); else m.tube([[s * head * 0.55, H[1] + head * 0.6, H[2] - head * 0.15], [s * head * (o.flop ? 1.1 : 0.75), H[1] + head * 0.6 + (o.flop ? -ear : ear), H[2] - head * 0.2]], [head * 0.38, head * 0.06], 5, { flat: 0.5, up: [0, 0, 1] });
    }
    for (let i = 0; i < 4; i++) { if (o.skip === i) continue; m.bind(2 + i); fur(o.legC || c); const j = J[2 + i]; m.tube([[j[0], j[1] + r * 0.3, j[2]], [j[0], j[1] * 0.5, j[2] + (i > 1 ? -0.03 : 0.01) * len * 2], [j[0], 0.02, j[2]]], [legR * 1.7, legR, legR * 0.85], 6); fur(o.paw || o.legC || c); m.sphere(j[0], legR * 0.8, j[2] + legR * 0.6, legR * 1.15, legR * 0.85, legR * 1.5, 6, 4); }
    m.bind(6); const T0 = J[6], pts = o.tailUp ? [T0, [0, T0[1] + tail * 0.5, T0[2] - tail * 0.4], [0, T0[1] + tail, T0[2] - tail * 0.3]] : [T0, [0, T0[1] - tail * 0.1 + (o.tailLift || 0), T0[2] - tail * 0.5], [0, Math.max(0.03, T0[1] - tail * 0.35 + (o.tailLift || 0) * 1.5), T0[2] - tail]];
    const sm = spline(pts, 4);
    if (o.rings) for (let i = 0; i < sm.length - 1; i++) { fur(i % 2 ? c2 : c); const f = q => tailR * (0.6 + 0.6 * S(q * PI * 0.9 + 0.2)); m.tube([sm[i], sm[i + 1]], [f(i / 8), f((i + 1) / 8)], 7, { cap: i === sm.length - 2 }); }
    else { o.tailM ? o.tailM(m) : fur(o.tailC || c); m.tube(sm, q => tailR * (o.bushy ? 0.6 + 0.7 * S(q * PI) : 1 - q * 0.8), 6); }
    o.more?.(m, J, H);
  }, quadAnim({ rate: o.rate, s: hgt * 2, wag: o.wag }), { height: hgt + r + head * 2 });
}

function flyAnim(o = {}) {
  return (P, A, dt, st) => {
    P.clear(); const k = decay(A, dt), mv = loco(A, st, dt); A.fl = (A.fl || A.t) + dt * (o.rate || 22);
    const alt = (o.alt ?? 1.5) + S(A.t * 2.3) * 0.12 - k * 0.7;
    P.move(0, 0, A.die >= 0 ? Math.max(0.1, alt - A.die * 6) : alt, k * 0.5);
    P.set(0, 0.25 * mv + k * 0.6, 0, A.die >= 0 ? Math.min(3, A.die * 8) : S(A.t * 1.7) * 0.12);
    const f = S(A.fl) * (o.amp ?? 0.9); P.set(2, 0, 0, f); P.set(3, 0, 0, -f);
    if (o.spin) { P.set(2, 0, A.t * 40); P.set(3, 0, -A.t * 40); P.set(4, 0, -A.t * 40); P.set(5, 0, A.t * 40); }
    P.set(1, S(A.t * 5) * 0.1 - k * 0.3); P.set(6, S(A.fl) * 0.1);
    return P;
  };
}
function flyer(o) {
  const s = o.s || 1, J = [[0, 0, 0], [0, 0.05 * s, 0.14 * s], [0.05 * s, 0.03 * s, 0.02 * s], [-0.05 * s, 0.03 * s, 0.02 * s], [0, 0, 0], [0, 0, 0], [0, 0, -0.14 * s], [0, 0, 0]];
  return critter(J, m => {
    m.push().at(0, 0, 0, 0, 0, 0, s);
    M.hair(m, o.c); m.sphere(0, 0, 0, 0.085, 0.08, 0.17, 10, 7, (x, y, z) => 1 - Math.max(0, -z) * 0.3);
    m.bind(1); const nk = o.neck || 0; M.hair(m, o.neckC || o.c);
    if (nk) m.tube(spline([[0, 0.02, 0.12], [0, 0.06, 0.12 + nk * 0.6], [0, 0.1, 0.14 + nk]], 3), [0.045, 0.03, 0.03], 6); else m.sphere(0, 0.04, 0.12, 0.055, 0.058, 0.06, 8, 5);
    const hz = 0.17 + nk, hy = nk ? 0.11 : 0.085; M.hair(m, o.headC || o.c); m.sphere(0, hy, hz, 0.048, 0.048, 0.056, 8, 6);
    M.flat(m, o.beak || '#d8a060', 0.4); m.tube([[0, hy - 0.005, hz + 0.04], [0, hy - 0.015, hz + 0.1 + (o.beakL || 0)]], [0.018, 0.003], 5);
    if (o.eye) { M.glow(m, o.eye, 4); for (const q of [1, -1]) m.sphere(q * 0.035, hy + 0.012, hz + 0.025, 0.012, 0.012, 0.012, 5, 3); }
    for (const q of [1, -1]) {
      m.bind(q > 0 ? 2 : 3); const W = o.span || 0.36;
      const f = (u, v) => [q * (0.04 + u * W), 0.03 + S(u * PI) * 0.03, 0.09 - u * 0.08 - v * (0.17 - u * 0.09) + (v > 0.9 ? S(u * 40) * 0.012 : 0)];
      M.hair(m, o.wingC || o.c); const g = (u, v) => f(u, v * 0.72), tip = (u, v) => f(u, 0.7 + v * 0.3);
      for (const fl of [false, true]) { M.hair(m, o.wingC || o.c); m.patch(5, 2, g, { flip: fl }); M.hair(m, o.tipC || '#333338'); m.patch(5, 1, tip, { flip: fl }); }
    }
    m.bind(6); M.hair(m, o.tipC || '#333338'); const tf = (u, v) => [(u - 0.5) * (0.06 + v * 0.1), 0.01, -0.12 - v * 0.15]; m.patch(2, 1, tf); m.patch(2, 1, tf, { flip: true });
    m.pop();
  }, flyAnim(o), { height: (o.alt ?? 1.5) + 0.3 });
}

function rollAnim(o = {}) {
  return (P, A, dt, st) => {
    P.clear(); const k = decay(A, dt), mv = loco(A, st, dt, 20), t = A.t;
    const wind = st.wind || 0;
    if (A.die >= 0) { const u = Math.min(1, A.die * 3); P.move(0, 0, S(u * PI) * 0.4 + (o.hover ? -o.hover * u + 0.15 * u : 0.1 * u), 0); P.set(0, 0.3 * u, u * 2, (o.flip ?? 2.8) * u); P.s[0] = A.die > 6 ? Math.max(0.001, 1 - (A.die - 6)) : 1; return P; }
    P.move(0, (wind ? S(t * 70) * 0.02 : 0), (o.hover ? o.hover + S(t * 3) * 0.08 : Math.abs(S(t * 30)) * 0.012 * mv), k * (o.lunge ?? 0.3));
    P.set(0, mv * (o.tilt ?? 0.08) + k * 0.3 - wind * 0.3 - A.flinch * 0.3, o.wobble ? S(t * 9) * 0.15 * mv : 0, S(t * 2.1) * (o.hover ? 0.08 : 0));
    P.set(1, k * 0.8 - wind * 0.8 + (st.recoil || 0), o.scan ? S(t * 1.5) * 0.6 * (1 - (st.alert || 0)) : 0, 0);
    for (let i = 2; i < 6; i++) if (P.sk.n > i) P.set(i, o.wheel ? A.ph * 1.5 : 0, o.wheel ? 0 : t * (o.spin || 30) * (i % 2 ? 1 : -1), 0);
    if (P.sk.n > 6) P.set(6, 0, o.orbit ? t * 2 : 0, 0);
    return P;
  };
}
const RJ = (y, extra = []) => [[0, y, 0], [0, y, 0], ...extra];

const SMALL = {
  valet: () => critter(RJ(0.5, [[0.3, 0.2, 0], [-0.3, 0.2, 0]]), m => {
    M.paint(m, '#b01820', 0.35, 0.2); m.lathe(0, 0.22, 0, [[0.05, 0], [0.24, 0.05], [0.3, 0.3], [0.27, 0.55], [0.15, 0.68], [0, 0.7]], 14);
    M.metal(m, GOLD, 0.3); for (let i = 0; i < 3; i++) for (const s of [1, -1]) m.sphere(s * 0.08, 0.42 + i * 0.1, 0.285, 0.022, 0.022, 0.015, 5, 3);
    m.bind(1); M.flat(m, '#e8e8e8', 0.3); m.sphere(0, 1.02, 0, 0.19, 0.16, 0.18, 12, 8); M.flat(m, '#0a0a0a', 0.1, 0.5); m.sphere(0, 1.02, 0.07, 0.16, 0.08, 0.13, 10, 6); M.glow(m, '#ffb020', 7); for (const s of [1, -1]) m.sphere(s * 0.065, 1.03, 0.195, 0.03, 0.03, 0.01, 6, 4);
    M.paint(m, '#b01820'); m.cyl(0, 1.14, 0, 0.12, 0.1, 10); M.metal(m, GOLD); m.cyl(0, 1.14, 0, 0.123, 0.025, 10);
    for (const s of [1, -1]) { M.metal(m, '#aaaaaa'); m.tube([[s * 0.27, 0.7, 0], [s * 0.4, 0.6, 0.2], [s * 0.3, 0.62, 0.45]], 0.025, 5); M.flat(m, '#f0f0f0'); m.sphere(s * 0.3, 0.62, 0.48, 0.06, 0.05, 0.07, 6, 4); }
    M.metal(m, '#cccccc', 0.2); m.tube([[0.3, 0.62, 0.5], [0.3, 0.62, 0.85]], [0.03, 0.002], 4);
    for (const [i, s] of [[2, 1], [3, -1]]) { m.bind(i); m.push().at(s * 0.3, 0.2, 0, 0, 0, PI / 2); M.flat(m, '#151515', 0.8); m.cyl(0, -0.05, 0, 0.2, 0.1, 12, 0.2, 2); M.metal(m, '#999999'); m.box(0, -0.055, 0, 0.3, 0.11, 0.05); m.pop(); }
  }, rollAnim({ wheel: 1, wobble: 1, lunge: 0.5 }), { height: 1.25 }),
  vac: () => critter(RJ(0.1), m => {
    m.push().at(0, 0, 0, 0, 0, 0, 1.5);
    M.flat(m, '#1a1b1e', 0.3, 0.4); m.lathe(0, 0.03, 0, [[0, 0], [0.26, 0], [0.28, 0.03], [0.28, 0.09], [0.25, 0.12], [0, 0.125]], 18);
    M.metal(m, '#888c90', 0.3); m.cyl(0, 0.15, -0.05, 0.07, 0.03, 10); M.glow(m, '#ff2010', 7); m.torus(0, 0.155, 0, 0.2, 0.012, 18, 4); m.box(0, 0.07, 0.275, 0.16, 0.03, 0.02);
    m.bind(1); M.flat(m, '#8a8a80', 0.8); m.box(0.05, 0.15, 0.1, 0.1, 0.03, 0.12); M.flat(m, '#111111'); m.box(0.05, 0.155, 0.14, 0.035, 0.03, 0.14);
    M.metal(m, '#e0e4e8', 0.15); m.push().at(0.05, 0.17, 0.2, -PI / 2, 0, PI / 2); m.extrude([[0, -0.01], [0.3, 0.0], [0.0, 0.06]], 0.008); m.pop();
    m.pop();
  }, rollAnim({ lunge: 0.5, wobble: 1 }), { height: 0.5 }),
  sentry: () => critter([[0, 0, 0], [0, 1.15, 0]], m => {
    M.flat(m, '#25282c', 0.45, 0.6); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; m.tube([[0, 0.8, 0], [C(a) * 0.35, 0.55, S(a) * 0.35], [C(a) * 0.6, 0.02, S(a) * 0.6]], [0.06, 0.05, 0.035], 6); m.cyl(C(a) * 0.6, 0, S(a) * 0.6, 0.09, 0.05, 8); }
    M.metal(m, '#777c84'); m.cyl(0, 0.7, 0, 0.1, 0.4, 10);
    m.bind(1); M.paint(m, '#c8c8c0', 0.4, 0.3); m.rbox(0, 1.25, 0, 0.5, 0.36, 0.7, 0.08, 2); M.paint(m, '#d86a18', 0.4); m.box(0, 1.43, -0.05, 0.3, 0.03, 0.5);
    M.flat(m, '#1a1a1c', 0.4, 0.7); for (const s of [1, -1]) { m.push().at(s * 0.31, 1.22, 0.1, 0, PI / 2); m.cyl(0, -0.2, 0, 0.07, 0.4, 8, 0.07, 2); m.cyl(0, 0.2, 0, 0.03, 0.4, 6); m.pop(); }
    m.push().at(0, 1.26, 0.35, 0, PI / 2); m.cyl(0, -0.02, 0, 0.12, 0.05, 12); M.glow(m, '#ff2010', 8); m.cyl(0, 0.03, 0, 0.075, 0.02, 12); m.pop();
  }, rollAnim({ lunge: -0.08, scan: 1, flip: 1.4, tilt: 0 }), { height: 1.6 }),

  // companions and summons
  dog: () => quadruped({ len: 0.85, hgt: 0.58, r: 0.14, waist: 0.72, head: 0.1, snout: 0.15, snoutR: 0.25, c: '#9a8468', c2: '#6a5844', ear: 0.07, flop: 1, tail: 0.45, tailR: 0.022, legR: 0.03, neck: 0.1, skip: 1, rate: 15, wag: 14, more: (m, J) => { m.bind(1); M.cloth(m, '#c02818'); m.push().at(0, J[1][1] + 0.08, J[1][2] + 0.06, 0, 0.9); m.torus(0, 0, 0, 0.085, 0.025, 10, 5); m.pop(); } }),
  cat: () => quadruped({ len: 0.5, hgt: 0.3, r: 0.105, head: 0.095, snout: 0.02, snoutR: 0.35, c: '#c8742e', c2: '#8a4a1a', muzzle: '#e8d0b0', ear: 0.08, tail: 0.38, tailR: 0.028, tailUp: 1, bushy: 1, legR: 0.028, paw: '#e8d0b0', eye: '#c0ff40', rate: 16, wag: 3 }),
  rat: () => quadruped({ len: 0.42, hgt: 0.15, r: 0.1, hip: 1.15, head: 0.075, snout: 0.08, snoutR: 0.2, c: '#7d746c', earC: '#c89890', roundEar: 1, ear: 0.035, tail: 0.45, tailR: 0.016, tailM: m => M.skin(m, '#c89890'), legR: 0.02, legC: '#c89890', rate: 26, wag: 4, more: m => { m.bind(0); M.cloth(m, '#8a1424', 0.6); m.sphere(0, 0.155, 0.07, 0.108, 0.112, 0.11, 10, 6); M.metal(m, GOLD); m.sphere(0, 0.265, 0.08, 0.015, 0.01, 0.015, 5, 3); } }),
  raccoon: () => quadruped({ len: 0.62, hgt: 0.36, r: 0.18, head: 0.14, snout: 0.08, snoutR: 0.25, c: '#77736e', c2: '#2a2826', muzzle: '#cfcac2', ear: 0.07, earC: '#8a8680', tail: 0.45, tailR: 0.075, rings: 1, tailLift: 0.12, legR: 0.042, legC: '#3a3836', rate: 17, wag: 4,
    more: (m, J, H) => { m.bind(1); M.hair(m, '#1a1a1a'); m.sphere(0, H[1] + 0.025, H[2] + 0.07, 0.135, 0.04, 0.085, 10, 5); M.glow(m, '#ffe080', 2.5); for (const s of [1, -1]) m.sphere(s * 0.058, H[1] + 0.028, H[2] + 0.148, 0.014, 0.014, 0.01, 5, 3); } }),
  pigeon: () => flyer({ s: 1.5, c: '#8a90a0', neckC: '#4e7a70', headC: '#6a7084', wingC: '#a0a6b4', tipC: '#3a3c46', beak: '#c8b0a0' }),
  dove: () => flyer({ s: 1.5, c: '#7a8a60', neckC: '#80c040', headC: '#6a7a54', wingC: '#90a070', tipC: '#3a4a26', eye: '#a0ff40' }),
  gull: () => flyer({ s: 1.9, span: 0.46, c: '#f0f0ec', wingC: '#a8b0b8', tipC: '#26282c', beak: '#f0b020', beakL: 0.03, rate: 13, alt: 1.9 }),
  goose: () => flyer({ s: 2.6, span: 0.42, neck: 0.16, c: '#8a7a68', neckC: '#1a1a1a', headC: '#1a1a1a', wingC: '#7a6a58', tipC: '#3a3028', beak: '#e88a20', rate: 14, alt: 0.9 }),
  drone: () => critter(RJ(0, [[0.28, 0.05, 0.28], [-0.28, 0.05, 0.28], [0.28, 0.05, -0.28], [-0.28, 0.05, -0.28]]), (m, J) => {
    M.paint(m, '#d8dce0', 0.35); m.rbox(0, 0, 0, 0.3, 0.14, 0.36, 0.05, 2); M.paint(m, '#e87a20'); m.box(0, 0.07, 0, 0.1, 0.01, 0.3);
    M.card(m); m.box(0, -0.3, 0, 0.2, 0.16, 0.2, 0.01); M.glow(m, '#40e0ff', 6); m.sphere(0, 0, 0.18, 0.05, 0.04, 0.03, 8, 5);
    for (let i = 2; i < 6; i++) { const j = J[i]; m.bind(0); M.flat(m, '#333333', 0.5); m.rod([0, 0, 0], j, 0.02, 5); m.torus(j[0], j[1] + 0.03, j[2], 0.14, 0.012, 12, 4); m.bind(i); M.flat(m, '#999999'); m.box(j[0], j[1] + 0.03, j[2], 0.25, 0.008, 0.03); }
  }, rollAnim({ hover: 1.9, tilt: 0.3, lunge: 0 }), { height: 2.2 }),
};

function still(build, h, anim) {
  return critter([[0, 0, 0], [0, h, 0], [0, h, 0]], build, anim || ((P, A, dt) => { P.clear(); const k = decay(A, dt); const g = Math.min(1, A.t * 5 + (A.grown ? 1 : 0)); P.s[0] = Math.max(0.01, 1 - (1 - g) ** 3 + S(g * PI) * 0.15); P.move(1, 0, 0, -k * 0.08); P.set(1, -k * 0.15, A.aim || 0); P.set(2, 0, A.t * 3); if (A.flinch) P.set(0, 0, 0, S(A.t * 60) * 0.05 * A.flinch); return P; }), { height: h + 0.5 });
}
const TURRET_C = { phys: '#ffd080', fire: '#ff7020', shock: '#60c0ff' };
function turret(mode) {
  const el = mode === 'flame' ? 'fire' : mode === 'tesla' ? 'shock' : 'phys', c = TURRET_C[el];
  return still(m => {
    M.wood(m); for (let i = 0; i < 3; i++) { const a = i * 2.094; m.rod([C(a) * 0.45, 0, S(a) * 0.45], [0, 0.75, 0], 0.035, 5); }
    M.card(m); m.rbox(0, 0.45, 0, 0.4, 0.35, 0.4, 0.02); M.flat(m, '#b0b4b8', 0.4); m.box(0, 0.43, 0, 0.41, 0.06, 0.41);
    m.bind(1);
    if (mode === 'tesla') { M.metal(m, '#c87840', 0.3); for (let i = 0; i < 7; i++) m.torus(0, 0.8 + i * 0.07, 0, 0.13 - i * 0.008, 0.03, 12, 5); M.metal(m, '#c0c4c8', 0.25); m.torus(0, 1.35, 0, 0.2, 0.08, 16, 8); M.glow(m, c, 6); m.sphere(0, 1.42, 0, 0.1, 0.1, 0.1, 8); return; }
    M.paint(m, mode === 'flame' ? '#b02a18' : '#e0a020', 0.4, 0.3); m.rbox(0, 0.92, 0, 0.34, 0.3, 0.5, 0.05);
    m.push().at(0, 0.92, 0.2, 0, PI / 2); M.metal(m, '#666a70'); if (mode === 'flame') { m.cyl(0, 0, 0, 0.07, 0.4, 10, 0.11); M.glow(m, c, 6); m.disc(0, 0.38, 0, 0.09, 10); } else { for (const s of [1, -1]) m.cyl(s * 0.07, 0, 0, 0.035, 0.5, 6); } m.pop();
    if (mode === 'flame') { M.paint(m, '#d8d8d0'); m.push().at(0, 0.95, -0.32, 0, 0, PI / 2); m.cyl(0, -0.2, 0, 0.12, 0.4, 10, 0.12, 2); m.pop(); }
    M.glow(m, c, 5); m.box(0, 1.07, 0.1, 0.12, 0.04, 0.08);
  }, 0.85);
}
Object.assign(SMALL, {
  turret: () => turret(), 'turret-flame': () => turret('flame'), 'turret-tesla': () => turret('tesla'),
  decoy: () => still(m => { M.cloth(m, '#3a2c40', 0.7); m.push().at(0, 0.5, 0, 0, PI, 0, 2.6); m.cyl(0, 0.19, 0, 0.17, 0.012, 16, 0.17, 2); m.lathe(0, 0, 0, [[0, 0], [0.1, 0], [0.095, 0.19]], 14); M.cloth(m, '#c040c0'); m.cyl(0, 0.14, 0, 0.1, 0.035, 14, 0.1, false); m.pop();
    m.bind(2); m.mat(MAT.metal, GOLD, { m: 1, r: 0.3, e: 0.6 }); for (let i = 0; i < 6; i++) { m.push().at(C(i * 1.047) * 0.5, 0.75 + (i % 2) * 0.2, S(i * 1.047) * 0.5, -i * 1.047, PI / 2); m.cyl(0, 0, 0, 0.07, 0.015, 10, 0.07, 2); m.pop(); } }, 0.6),
  shelter: () => still(m => {
    M.card(m, '#b08a5c'); m.box(0, 0, 0, 1.5, 1.1, 1.2, 0.02); M.card(m, '#9a764c');
    for (const s of [1, -1]) { m.push().at(s * 0.4, 1.38, 0, 0, 0, -s * 0.62); m.box(0, 0, 0, 1.05, 0.04, 1.4); m.pop(); }
    m.push().at(0, 1.1, 0); M.card(m, '#a07c50'); m.extrude([[-0.75, 0], [0.75, 0], [0, 0.55]], 1.18); m.pop();
    M.flat(m, '#1a120c', 1); m.box(0.25, 0, 0.6, 0.5, 0.8, 0.02); M.glow(m, '#ffb050', 3); m.box(-0.4, 0.5, 0.605, 0.35, 0.3, 0.02);
    M.flat(m, '#b0b4b8', 0.4); m.box(0, 0.9, 0.61, 1.52, 0.08, 0.01); m.box(-0.2, 0, 0.612, 0.08, 1.1, 0.01);
    M.flat(m, '#b02020', 0.9); m.box(0.25, 0.86, 0.615, 0.4, 0.03, 0.01);
    m.bind(2); M.wood(m); m.rod([0, 1.5, 0], [0, 2.3, 0], 0.02, 4); M.cloth(m, '#e0c020'); m.box(0.2, 2.0, 0, 0.4, 0.26, 0.01);
  }, 0.6, (P, A, dt) => { P.clear(); decay(A, dt); const g = Math.min(1, A.t * 4); P.s[0] = Math.max(0.01, g + S(g * PI) * 0.12); P.set(0, 0, 0, S(A.t * 50) * 0.04 * A.flinch); P.set(2, 0, S(A.t * 2) * 0.5); return P; }),
});

export function foeModel(look) { const f = HUMANS[look] || MECHS[look] || SMALL[look]; if (!f) throw new Error('no model ' + look); return f(); }
export const hasModel = k => !!(HUMANS[k] || MECHS[k] || SMALL[k]);
