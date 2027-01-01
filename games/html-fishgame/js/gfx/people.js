// Stylised islanders: Salty Mae behind the counter and the other anglers.
import * as THREE from 'three';
import { Kit, RigDef, makeRig, mixc, mulc } from './kit.js';
import { surface } from './mat.js';
import { gunModel } from './guns.js';
import { GUNS } from '../content.js';
import { clamp, lerp, damp, sstep, sat, TAU } from '../util.js';

export const LOOKS = [
  { shirt: '#ff7a45', pat: '#ffe08a', pants: '#3a5a8a', skin: '#e8b088', hat: 'bucket', hatC: '#e8d8a8', hair: '#5a3a20' },
  { shirt: '#f2c230', pat: null, pants: '#34506e', skin: '#d89a70', hat: 'sou', hatC: '#f2c230', hair: '#d8d8d8', beard: '#e8e8e8', coat: 1 },
  { shirt: '#2fbf9a', pat: '#ffffff', pants: '#e8dcc0', skin: '#a86a48', hat: 'cap', hatC: '#ff5a6a', hair: '#2a1a14', tail: 1 },
  { shirt: '#5a8ae8', pat: '#bfe0ff', pants: '#6a5a48', skin: '#f0c0a0', hat: 'straw', hatC: '#e8c878', hair: '#c8783a' },
  { shirt: '#c85ad8', pat: '#ffd0f0', pants: '#2e3a50', skin: '#7a4a32', hat: 'bandana', hatC: '#ffcf3a', hair: '#1a1210', tail: 1 },
  { shirt: '#e84a4a', pat: '#ffffff', pants: '#c8b088', skin: '#c88a60', hat: 'bucket', hatC: '#4a7a5a', hair: '#2a2018', beard: '#2a2018' },
  { shirt: '#48c0e8', pat: '#fff4a0', pants: '#f0f0f0', skin: '#e0a888', hat: 'cap', hatC: '#2a4a8a', hair: '#e8c060' },
];
const MAE = { shirt: '#f4f0e6', stripe: '#2a4a8a', pants: '#4a4038', skin: '#d89870', hat: 'captain', hatC: '#f4f0e6', hair: '#c8c8d0', apron: '#c8452f', mae: 1, wide: 1.22 };

function buildPerson(L, detail = 1) {
  const k = new Kit({ skin: true, detail }), D = new RigDef();
  const W = L.wide || 1, skin = () => k.mat(L.skin, 'flat', { r: 0.55 });
  D.add('root', null, 0, 0, 0);
  const hips = D.add('hips', 'root', 0, 0.92, 0), spine = D.add('spine', 'hips', 0, 1.0, 0), chest = D.add('chest', 'spine', 0, 1.2, 0), head = D.add('head', 'chest', 0, 1.5, 0);
  const torsoW = (x, y) => (y < 1.08 ? [hips, spine, sstep(0.95, 1.08, y)] : [spine, chest, sstep(1.1, 1.28, y)]);
  // torso profile
  const prof = L.mae ? [[0.17, 0.86], [0.215, 0.95], [0.235, 1.08], [0.225, 1.2], [0.215, 1.32], [0.19, 1.4], [0.1, 1.46], [0.05, 1.48]] : [[0.15, 0.86], [0.165, 0.95], [0.16, 1.08], [0.175, 1.22], [0.19, 1.33], [0.175, 1.4], [0.09, 1.455], [0.05, 1.47]];
  const rad = y => { for (let i = 0; i < prof.length - 1; i++) if (y <= prof[i + 1][1]) { const t = sat((y - prof[i][1]) / (prof[i + 1][1] - prof[i][1])); return lerp(prof[i][0], prof[i + 1][0], t); } return 0.05; };
  k.boneFn(torsoW);
  const tp = (y0, y1, inf = 0, a0 = 0, arc = TAU) => (u, v) => { const y = lerp(y0, y1, v), a = a0 + u * arc, r = rad(y) + inf; const bust = L.mae ? 1 + 0.12 * Math.exp(-(((y - 1.27) / 0.07) ** 2)) * Math.max(0, -Math.sin(a)) : 1; return [Math.cos(a) * r * 1.08, y, -Math.sin(a) * r * 0.74 * bust]; };
  if (L.stripe) { for (let i = 0; i < 12; i++) { const y0 = 0.98 + i * 0.041; k.mat(i % 2 ? L.stripe : L.shirt, 'cloth', { s: 3, r: 0.85 }).grid(k.seg(18, 10), 1, tp(y0, Math.min(1.475, y0 + 0.041)), { wrap: true, su: 1, sv: 0.05 }); } }
  else { k.mat(L.shirt, 'cloth', { s: 3, r: L.coat ? 0.4 : 0.85 }).grid(k.seg(18, 10), 10, tp(L.coat ? 0.8 : 0.96, 1.475), { wrap: true, su: 1, sv: 0.6 }); }
  if (L.pat) { // hibiscus-ish flowers dotted on the shirt
    k.mat(L.pat, 'cloth', { s: 3 });
    for (let i = 0; i < 16; i++) { const y = 1.02 + ((i * 0.381) % 1) * 0.36, a = i * 2.4, r = rad(y) + 0.002; const x = Math.cos(a) * r * 1.08, z = -Math.sin(a) * r * 0.74; k.push(x, y, z, Math.atan2(x, z * 1.9)); for (let p = 0; p < 5; p++) k.ball(Math.cos(p * 1.257) * 0.018, Math.sin(p * 1.257) * 0.018, 0, 0.016, 0.016, 0.006, 5); k.pop(); }
  }
  if (L.coat) { k.mat('#3a3a3a', 'flat'); for (let i = 0; i < 4; i++) k.box(0.03, 1.05 + i * 0.09, rad(1.05 + i * 0.09) * 0.74 + 0.005, 0.04, 0.015, 0.015); }
  // pelvis + belt
  k.bone(hips); k.mat(L.pants, 'cloth', { s: 3 }).grid(k.seg(16, 10), 4, (u, v) => { const y = lerp(0.8, 1.0, v), a = u * TAU, r = (v === 0 ? 0.08 : rad(Math.max(0.9, y)) * (v < 0.3 ? 0.93 : 1.0)) + 0.004; return [Math.cos(a) * r * 1.08, y, -Math.sin(a) * r * 0.76]; }, { wrap: true });
  if (!L.mae && !L.coat) { k.mat('#5a3a22', 'skin').grid(16, 1, tp(0.965, 1.005, 0.012), { wrap: true }); k.mat('#e0b040', 'metal', { m: 1, r: 0.3 }).box(0, 0.985, rad(0.98) * 0.74 + 0.016, 0.05, 0.04, 0.012, 0.004); }
  if (L.apron) {
    k.boneFn(torsoW); k.mat(L.apron, 'cloth', { s: 3, r: 0.8 });
    const ap = (u, v) => { const y = lerp(0.62, 1.36, v), wdt = y > 1.12 ? lerp(0.75, 0.5, sat((y - 1.12) / 0.08)) : 1.15, a = -Math.PI / 2 + (u - 0.5) * 2 * wdt, r = (y < 0.95 ? 0.225 + (0.95 - y) * 0.12 : rad(y)) + 0.016; const bust = 1 + 0.12 * Math.exp(-(((y - 1.27) / 0.07) ** 2)); return [Math.cos(a) * r * 1.08, y, -Math.sin(a) * r * 0.76 * bust]; };
    k.sheet(10, 12, ap, { su: 0.6, sv: 0.8 });
    k.mat('#f4e6c8', 'cloth', { s: 3 }).grid(4, 2, (u, v) => { const p = ap(0.3 + u * 0.4, 0.3 + v * 0.16); return [p[0], p[1], p[2] + 0.008]; });
    k.mat('#e0b040', 'metal', { m: 1, r: 0.3 }); for (let i = 0; i < 4; i++) { const p = ap(0.36 + i * 0.09, 0.47); k.cyl(p[0], p[1] - 0.01, p[2] + 0.004, 0.008, 0.006, 0.05, 6); }
    k.mat(L.apron, 'cloth'); for (const s of [1, -1]) k.tube([[s * 0.1, 1.35, 0.15], [s * 0.11, 1.45, 0.03], [s * 0.08, 1.4, -0.13]], 0.014, 5);
  }
  // neck & head
  k.bone(chest); skin(); k.cyl(0, 1.42, 0, 0.055 * W, 0.05 * W, 0.14, 10);
  if (!L.mae) { k.mat(L.coat ? mulc(L.shirt, 0.85) : '#e84a3a', 'cloth', { s: 3 }); k.push(0, 1.455, 0.005, 0, 0.15, 0, [1, 1, 0.85]); k.torus(0, 0, 0, 0.075, 0.025, 12, 6); k.pop(); }
  k.bone(head);
  const hy = 1.63, hs = L.mae ? 1.12 : 1.08;
  k.push(0, hy, 0.01, 0, 0, 0, hs);
  skin();
  k.grid(k.seg(18, 10), k.seg(14, 8), (u, v) => { const th = v * Math.PI, ph = u * TAU, s = Math.sin(th), y = -Math.cos(th); let x = Math.cos(ph) * s, z = -Math.sin(ph) * s; const jaw = y < 0 ? 1 - (-y) * (L.mae ? 0.12 : 0.25) : 1; const cheek = L.mae ? 1 + 0.1 * Math.exp(-(((y + 0.3) / 0.25) ** 2)) : 1; return [x * 0.118 * jaw * cheek, y * 0.14, z * 0.128 * (y < 0 && z > 0 ? 1.02 : jaw * 0.4 + 0.6)]; }, { wrap: true });
  for (const s of [1, -1]) k.ball(s * 0.118, -0.005, 0, 0.02, 0.032, 0.016, 8);
  k.mat(mixc(L.skin, '#e0604a', 0.25), 'flat', { r: 0.5 }).ball(0, -0.018, 0.13, L.mae ? 0.03 : 0.024, L.mae ? 0.028 : 0.03, 0.03, 10);
  if (L.mae) { k.mat(mixc(L.skin, '#ff5a5a', 0.3), 'flat', { r: 0.6 }); for (const s of [1, -1]) k.ball(s * 0.07, -0.035, 0.098, 0.026, 0.018, 0.014, 8); k.mat('#f0c040', 'metal', { m: 1, r: 0.25 }); for (const s of [1, -1]) { k.push(s * 0.125, -0.055, 0, 0, 0, Math.PI / 2); k.torus(0, 0, 0, 0.02, 0.005, 10, 4); k.pop(); } }
  // eyes
  for (const s of [1, -1]) {
    if (L.mae && s < 0) { k.mat('#1a1a1a', 'skin', { r: 0.5 }).ball(s * 0.045, 0.018, 0.118, 0.03, 0.028, 0.014, 10); continue; }
    k.mat('#ffffff', 'flat', { r: 0.2 }).ball(s * 0.044, 0.018, 0.108, 0.022, 0.026, 0.016, 10);
    k.mat(L.mae ? '#2a6a8a' : '#4a2e1a', 'flat', { r: 0.2 }).ball(s * 0.043, 0.016, 0.121, 0.014, 0.016, 0.006, 8);
    k.mat('#111', 'flat', { r: 0.1 }).ball(s * 0.043, 0.016, 0.125, 0.008, 0.009, 0.004, 6);
    k.mat('#fff', 'flat', { e: 1 }).ball(s * 0.043 + 0.005, 0.023, 0.129, 0.003, 0.003, 0.002, 4);
  }
  if (L.mae) { k.mat('#1a1a1a', 'flat'); const on = (x, y, z) => { const l = Math.hypot(x / 0.118, y / 0.14, z / 0.128); return [(x / l) * 1.03, (y / l) * 1.03, (z / l) * 1.03]; };
    k.tube([on(-0.03, 0.035, 0.12), on(0.0, 0.075, 0.11), on(0.04, 0.1, 0.08)], 0.006, 4, { sub: 6 }); k.tube([on(-0.07, 0.02, 0.1), on(-0.11, 0.03, 0.05), on(-0.12, 0.04, -0.02), on(-0.08, 0.04, -0.1)], 0.006, 4, { sub: 8 }); }
  k.mat(L.mae ? '#8a8a90' : mulc(L.hair, 0.8), 'flat'); for (const s of [1, -1]) k.limb([s * 0.022, 0.056 + (L.mae && s > 0 ? 0.008 : 0), 0.122], [s * 0.068, 0.058 + (L.mae && s > 0 ? 0.014 : -0.004), 0.104], 0.008, 0.007, 5);
  // hair
  k.mat(L.hair, 'bark', { s: 6, r: 0.7 });
  k.ball(0, 0.03, -0.018, 0.126, 0.125, 0.13, 14, { t0: 0.42 });
  k.ball(0, -0.01, -0.05, 0.115, 0.1, 0.095, 12);
  if (L.mae) { k.ball(0, 0.06, -0.15, 0.07, 0.07, 0.065, 10); for (const s of [1, -1]) for (let i = 0; i < 3; i++) k.ball(s * 0.115, 0.05 - i * 0.035, 0.02 - i * 0.03, 0.035, 0.035, 0.035, 8); }
  if (L.tail) k.tube([[0, 0.04, -0.12], [0, 0.0, -0.2], [0, -0.14, -0.2], [0, -0.22, -0.17]], t => 0.045 * (1 - t * 0.7), 8);
  if (L.beard) { k.mat(L.beard, 'bark', { s: 6 }); k.grid(14, 6, (u, v) => { const a = lerp(-Math.PI * 0.98, -Math.PI * 0.02, u), th = lerp(0.02, 0.47 - Math.abs(u - 0.5) * -0.25 - 0.12 * Math.exp(-(((u - 0.5) / 0.15) ** 2)), v) * Math.PI, s = Math.sin(th); return [Math.cos(a) * s * 0.128, -Math.cos(th) * 0.165 - 0.005, -Math.sin(a) * s * 0.142]; }); for (const s of [1, -1]) k.limb([0, -0.048, 0.138], [s * 0.05, -0.065, 0.118], 0.014, 0.008, 6); }
  // hats
  const hc = L.hatC;
  k.push(0, 0.075, -0.005, 0, -0.12);
  if (L.hat === 'bucket') { k.mat(hc, 'cloth', { s: 4 }); k.lathe([[0.2, -0.035], [0.135, 0.0], [0.128, 0.07], [0.1, 0.1], [0.001, 0.105]], 18); k.lathe([[0.13, 0.0], [0.2, -0.037]], 18); k.mat(mulc(hc, 0.6), 'cloth').cyl(0, 0.005, 0, 0.137, 0.135, 0.022, 18, false); }
  if (L.hat === 'straw') { k.mat(hc, 'thatch', { s: 5 }); k.lathe([[0.27, -0.02], [0.2, 0.0], [0.13, 0.01], [0.12, 0.09], [0.07, 0.115], [0.001, 0.11]], 20); k.lathe([[0.12, 0.0], [0.2, -0.006], [0.27, -0.024]], 20); k.mat('#d8402f', 'cloth').cyl(0, 0.012, 0, 0.133, 0.13, 0.03, 20, false); }
  if (L.hat === 'sou') { k.mat(hc, 'skin', { r: 0.35, s: 3 }); k.grid(20, 8, (u, v) => { const a = u * TAU, back = Math.max(0, Math.sin(a)); const r = v < 0.3 ? lerp(0.21 + back * 0.07, 0.135, v / 0.3) : 0.135 * Math.cos(((v - 0.3) / 0.7) * 1.57) + 0.001; const y = v < 0.3 ? lerp(-0.04 - back * 0.07, 0.0, v / 0.3) : Math.sin(((v - 0.3) / 0.7) * 1.57) * 0.12; return [Math.cos(a) * r, y, -Math.sin(a) * r]; }, { wrap: true }); k.sheet(20, 1, (u, v) => { const a = u * TAU, back = Math.max(0, Math.sin(a)), r = lerp(0.21 + back * 0.07, 0.135, v); return [Math.cos(a) * r, lerp(-0.042 - back * 0.07, -0.002, v), -Math.sin(a) * r]; }); }
  if (L.hat === 'cap' || L.hat === 'captain') {
    if (L.hat === 'cap') { k.mat(hc, 'cloth', { s: 4 }).ball(0, -0.01, 0, 0.134, 0.115, 0.142, 16, { t0: 0.5 }); k.push(0, 0.0, 0.11, 0, 0.12); k.ball(0, 0, 0.06, 0.1, 0.012, 0.1, 12); k.pop(); k.mat('#fff', 'flat').ball(0, 0.05, 0.128, 0.03, 0.022, 0.01, 8); }
    else { k.push(0, 0.01, 0, 0, -0.05, 0.1); k.mat(hc, 'cloth', { s: 4 }).lathe([[0.128, -0.02], [0.132, 0.03], [0.175, 0.075], [0.165, 0.095], [0.001, 0.1]], 20); k.mat('#1e2a48', 'cloth', { s: 4 }).cyl(0, -0.02, 0, 0.132, 0.136, 0.05, 20, false); k.mat('#15151a', 'flat', { r: 0.2 }).ball(0, -0.012, 0.11, 0.11, 0.014, 0.09, 12); k.mat('#f0c040', 'metal', { m: 1, r: 0.25 }); k.torus(0, 0.0, 0, 0.136, 0.007, 20, 4); k.push(0, 0.045, 0.148, 0, -0.5); k.ball(0, 0, 0, 0.026, 0.03, 0.01, 8); k.pop(); k.pop(); }
  }
  if (L.hat === 'bandana') { k.mat(hc, 'cloth', { s: 4 }).ball(0, -0.03, -0.01, 0.134, 0.13, 0.142, 16, { t0: 0.55 }); k.ball(0, -0.01, -0.15, 0.03, 0.03, 0.03, 6); for (const s of [1, -1]) k.limb([0, -0.01, -0.15], [s * 0.06, -0.12, -0.19], 0.02, 0.01, 5); }
  k.pop(); k.pop();
  // mouth on its own bone so it can flap
  const mouth = D.add('mouth', 'head', 0, hy - 0.068 * hs, 0.01 + 0.118 * hs); k.bone(mouth);
  k.push(0, hy - 0.068 * hs, 0.01 + (L.beard ? 0.128 : 0.116) * hs, 0, 0.25, 0, hs);
  k.mat('#5a1a1a', 'flat', { r: 0.5 }).ball(0, 0, 0, 0.034, 0.014, 0.012, 10);
  k.mat('#ffffff', 'flat', { r: 0.3 }).box(0, 0.006, 0.008, 0.044, 0.009, 0.008, 0.003);
  if (L.mae) k.mat('#f0c040', 'metal', { m: 1, r: 0.2 }).box(0.012, 0.006, 0.0125, 0.009, 0.009, 0.002);
  k.pop();

  // arms
  const sx = (L.mae ? 0.235 : 0.205), sy = 1.385, A1 = 0.27, A2 = 0.25, ar = L.mae ? 1.3 : 1;
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R', x = s * sx;
    const a = D.add('arm' + n, 'chest', x, sy, 0), f = D.add('fore' + n, 'arm' + n, x, sy - A1, 0), h = D.add('hand' + n, 'fore' + n, x, sy - A1 - A2, 0);
    k.bone(a); k.mat(L.shirt, 'cloth', { s: 3, r: L.coat ? 0.4 : 0.85 });
    k.ball(x - s * 0.01, sy - 0.01, 0, 0.068 * ar, 0.068 * ar, 0.068 * ar, 10);
    const sleeve = L.coat ? A1 : L.mae ? 0.13 : 0.15;
    k.limb([x, sy - 0.02, 0], [x, sy - sleeve, 0], 0.064 * ar, 0.058 * ar, 10);
    if (L.mae) { k.mat(L.stripe, 'cloth', { s: 3 }).cyl(x, sy - 0.09, 0, 0.083, 0.085, 0.04, 10, false); k.mat(L.shirt, 'cloth').torus(x, sy - 0.15, 0, 0.07, 0.022, 12, 6); }
    if (!L.coat) { skin(); k.limb([x, sy - 0.1, 0], [x, sy - A1, 0], 0.05 * ar, 0.043 * ar, 8); }
    k.bone(f); if (L.coat) k.mat(L.shirt, 'cloth', { r: 0.4, s: 3 }); else skin();
    k.limb([x, sy - A1, 0], [x, sy - A1 - A2 + 0.02, 0], 0.045 * ar * (L.coat ? 1.2 : 1), 0.036 * ar * (L.coat ? 1.25 : 1), 8, 0.08);
    if (L.mae && s > 0) { // anchor tattoo
      k.mat('#2a5a8a', 'flat'); const ty = sy - A1 - 0.1;
      const on = (dz, dy) => [x + Math.sqrt(Math.max(0, 0.0585 ** 2 - dz * dz)) , ty + dy, dz];
      k.tube([on(0, 0.035), on(0, 0), on(0, -0.035)], 0.005, 4, { sub: 3 }); k.tube([on(-0.02, 0.018), on(0, 0.018), on(0.02, 0.018)], 0.005, 4, { sub: 3 }); k.tube([on(-0.028, -0.015), on(0, -0.036), on(0.028, -0.015)], 0.005, 4, { sub: 5 });
    }
    if (L.mae || s < 0) { k.mat(L.mae ? '#f0c040' : '#3a2a20', L.mae ? 'metal' : 'skin', L.mae ? { m: 1, r: 0.3 } : {}).torus(x, sy - A1 - A2 + 0.05, 0, 0.038 * ar, 0.009, 10, 5); }
    k.bone(h); skin(); const hy2 = sy - A1 - A2 - 0.035;
    k.ball(x, hy2, 0, 0.036 * ar, 0.05 * ar, 0.046 * ar, 10); k.limb([x - s * 0.01, hy2 + 0.01, 0.035 * ar], [x - s * 0.02, hy2 - 0.025, 0.058 * ar], 0.016 * ar, 0.014 * ar, 6);
  }
  // legs
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R', x = s * 0.095 * W;
    const a = D.add('leg' + n, 'hips', x, 0.9, 0), b = D.add('shin' + n, 'leg' + n, x, 0.5, 0), c = D.add('foot' + n, 'shin' + n, x, 0.1, 0);
    const shorts = !L.mae && !L.coat;
    k.bone(a); k.mat(L.pants, 'cloth', { s: 3 }).limb([x, 0.88, 0], [x, shorts ? 0.6 : 0.5, 0], 0.088 * W, 0.075 * W, 10);
    if (shorts) { skin(); k.limb([x, 0.62, 0], [x, 0.5, 0], 0.058, 0.054, 8); }
    k.bone(b); if (shorts) skin(); else k.mat(L.pants, 'cloth', { s: 3 });
    k.limb([x, 0.5, 0], [x, 0.14, 0], shorts ? 0.054 : 0.07 * W, shorts ? 0.042 : 0.06 * W, 8, 0.08);
    const boot = L.coat || L.mae ? '#2e3a30' : '#7a4a2a';
    if (!shorts) { k.mat(L.mae ? '#3a2a22' : boot, 'skin', { r: 0.4 }).cyl(x, 0.08, 0, 0.068 * W, 0.074 * W, 0.26, 10); }
    k.bone(c); k.mat(shorts ? '#f4f0e8' : L.mae ? '#3a2a22' : boot, 'skin', { r: 0.5 }).box(x, 0.055, 0.05, 0.115 * W, 0.1, 0.26, 0.04, { steps: 2 });
    k.mat(shorts ? L.hatC : '#1a1a1a', 'flat', { r: 0.7 }).box(x, 0.015, 0.05, 0.122 * W, 0.03, 0.268, 0.012);
  }
  // a creel on the back for anglers
  if (!L.mae) { k.bone(chest); k.mat('#b08a50', 'thatch', { s: 5 }).box(0, 1.2, -0.19, 0.28, 0.26, 0.15, 0.04, { steps: 2 }); k.mat('#6a4a2a', 'skin').box(0, 1.31, -0.19, 0.3, 0.05, 0.17, 0.02); for (const s of [1, -1]) k.tube([[s * 0.1, 1.3, -0.13], [s * 0.12, 1.44, 0], [s * 0.12, 1.3, 0.135], [s * 0.15, 1.12, 0.1], [s * 0.12, 1.1, -0.12]], 0.014, 4); }
  return { def: D, geo: k.geometry(), L };
}

const models = new Map();
const model = (key, L, d) => { if (!models.has(key)) models.set(key, buildPerson(L, d)); return models.get(key); };

let rodGeo = null;
function rodGeometry() {
  if (rodGeo) return rodGeo;
  const k = new Kit(); k.mat('#c8a060', 'wood').rod([0, 0, -0.3], [0, 0, 0.1], 0.02, 0.02, 6); k.mat('#2a6a8a', 'flat', { r: 0.4 }).rod([0, 0, 0.1], [0, 0.05, 1.9], 0.014, 0.004, 5);
  k.mat('#c0c0c8', 'metal', { m: 1, r: 0.3 }); k.push(0, -0.06, 0.05, 0, 0, Math.PI / 2); k.cyl(0, -0.025, 0, 0.04, 0.04, 0.05, 10); k.pop();
  return (rodGeo = k.geometry());
}

const _t = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3(), _g = new THREE.Vector3(), _m = new THREE.Matrix4();
const P0 = { lean: 0, twist: 0, side: 0, drop: 0, hx: 0, hy: 0, hz: 0, aLx: 0, aLz: 0.12, aLy: 0, eL: 0.15, aRx: 0, aRz: 0.12, aRy: 0, eR: 0.15, lL: 0, lR: 0, kL: 0, kR: 0, fall: 0, mouth: 0, rod: 0.6 };

export class Person {
  constructor(look = 0, o = {}) {
    const mae = look === 'mae';
    this.M = mae ? model('mae', MAE, o.detail ?? 1) : model('p' + (look % LOOKS.length), LOOKS[look % LOOKS.length], o.detail ?? 0.8);
    this.mae = mae;
    this.mat = surface({ char: true, rim: 0.3 });
    this.rig = makeRig(this.M.def, this.M.geo, this.mat); this.b = this.rig.b;
    this.rig.mesh.castShadow = true;
    this.root = new THREE.Group(); this.root.add(this.rig.mesh);
    this.P = { ...P0 }; this.Q = { ...P0 }; this.t = Math.random() * 20; this.walk = 0; this.mv = 0; this.kick = 0; this.talk = 0; this.gest = null; this.gt = 0;
    for (const n of ['armL', 'armR']) this.b[n].rotation.order = 'YXZ';
    this.b.head.rotation.order = 'YXZ';
    if (!mae) {
      this.prop = new THREE.Group(); this.root.add(this.prop);
      this.rod = new THREE.Mesh(rodGeometry(), this.mat); this.rod.castShadow = true; this.prop.add(this.rod);
      this.gunI = -1; this.tip = new THREE.Vector3(); this.flashAt = new THREE.Vector3();
    }
  }
  setGun(i) {
    if (i === this.gunI || this.mae) return; this.gunI = i;
    if (this.gun) { this.gun.mesh.removeFromParent(); }
    const G = gunModel(GUNS[i].id, 0.6); this.G = G; this.gun = makeRig(G.def, G.geo, this.mat); this.gun.mesh.scale.setScalar(1.25); this.gun.mesh.castShadow = true; this.prop.add(this.gun.mesh);
  }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); }
  gesture(g, dur = 1.6) { this.gest = g; this.gt = dur; this.gd = dur; }

  apply(dt, rate = 12) {
    const P = this.P, Q = this.Q, b = this.b, k = damp(rate, dt);
    for (const c in P0) P[c] += (Q[c] - P[c]) * k;
    const sw = Math.sin(this.walk) * this.mv, br = Math.sin(this.t * 2.2);
    b.hips.position.y = 0.92 - P.drop + Math.abs(Math.cos(this.walk)) * 0.04 * this.mv - 0.02 * this.mv;
    b.spine.rotation.set(P.lean * 0.5 + this.mv * 0.08, P.twist * 0.5 + sw * 0.08, P.side * 0.5);
    b.chest.rotation.set(P.lean * 0.5 + br * 0.012, P.twist * 0.5, P.side * 0.5);
    b.chest.scale.set(1 + br * 0.008, 1, 1 + br * 0.012);
    b.head.rotation.set(P.hx - P.lean * 0.5, P.hy, P.hz);
    b.mouth.scale.set(1, 0.6 + P.mouth * 1.8 + (this.talk > 0 ? Math.abs(Math.sin(this.t * 17) * Math.sin(this.t * 7.3)) * 1.8 : 0), 1);
    const armSw = this.hold ? 0 : 0.6;
    b.armL.rotation.set(P.aLx + sw * armSw, -P.aLy, P.aLz); b.armR.rotation.set(P.aRx - sw * armSw, P.aRy, -P.aRz);
    b.foreL.rotation.set(-P.eL - this.mv * 0.3 * (this.hold ? 0 : 1), 0, 0); b.foreR.rotation.set(-P.eR - this.mv * 0.3 * (this.hold ? 0 : 1), 0, 0);
    for (const s of [1, -1]) {
      const n = s > 0 ? 'L' : 'R', ph = this.walk + (s > 0 ? 0 : Math.PI), th = -Math.sin(ph) * 0.65 * this.mv - (s > 0 ? P.lL : P.lR), kn = Math.max(0, Math.cos(ph)) * 0.9 * this.mv + (s > 0 ? P.kL : P.kR) + 0.03;
      b['leg' + n].rotation.set(th, 0, s * 0.04); b['shin' + n].rotation.x = kn; b['foot' + n].rotation.x = -(th + kn) * 0.7;
    }
    this.rig.mesh.rotation.x = -P.fall * 1.45; this.rig.mesh.position.y = P.fall * 0.15;
  }

  // ---- Salty Mae
  updateKeeper(dt, lookAt, near) {
    this.t += dt; this.talk -= dt; this.gt -= dt; if (this.gt <= 0) this.gest = null;
    const Q = Object.assign(this.Q, P0), t = this.t; this.hold = true;
    // idle: wipe the counter, or lean on it when a customer is close
    this.att = lerp(this.att || 0, near ? 1 : 0, damp(4, dt));
    const w = Math.sin(t * 3), cyc = (t % 14) / 14, wiping = cyc < 0.45 ? 1 - this.att : 0;
    this.wipe = lerp(this.wipe || 0, wiping, damp(3, dt));
    Q.lean = 0.12 + this.att * 0.12 + this.wipe * 0.15;
    Q.aLx = -0.75; Q.eL = 0.75; Q.aLz = 0.25; Q.aRx = -0.75 - this.wipe * 0.2 + Math.cos(t * 3) * 0.12 * this.wipe; Q.eR = 0.75 - this.wipe * 0.3; Q.aRz = 0.25; Q.aRy = w * 0.35 * this.wipe;
    Q.side = Math.sin(t * 0.7) * 0.03;
    if (lookAt) { const dx = lookAt.x - this.root.position.x, dz = lookAt.z - this.root.position.z; let a = Math.atan2(dx, dz) - this.root.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); const d = Math.hypot(dx, dz); const on = d < 14 ? 1 : 0; Q.hy = clamp(a, -1.1, 1.1) * on; Q.twist = clamp(a, -1, 1) * 0.3 * on; Q.hx = clamp(-Math.atan2(lookAt.y - this.root.position.y - 1.75, d), -0.4, 0.4) * on; }
    if (this.wipe > 0.5) Q.hx = 0.35;
    if (!near && cyc > 0.7 && cyc < 0.85) { Q.hy = Math.sin(t * 1.5) * 0.7; }
    const g = this.gest, u = g ? 1 - this.gt / this.gd : 0;
    if (g === 'wave') { Q.aRx = -0.3; Q.aRz = 2.3; Q.eR = 0.5 + Math.sin(t * 12) * 0.35; Q.aRy = 0; Q.mouth = 0.6; Q.hz = 0.1; }
    if (g === 'cheer') { Q.aLz = Q.aRz = 2.5; Q.aLx = Q.aRx = -0.2; Q.eL = Q.eR = 0.3; Q.mouth = 1; Q.drop = -Math.abs(Math.sin(u * 9)) * 0.06; Q.lean = -0.1; Q.hx = -0.2; }
    if (g === 'give') { const e = Math.sin(sat(u * 1.2) * Math.PI); Q.aRx = -0.75 - e * 0.75; Q.eR = 0.75 - e * 0.6; Q.aRy = 0.2; Q.lean = 0.2 + e * 0.15; Q.mouth = 0.5; Q.hx += Math.sin(u * 12) * 0.08; }
    if (g === 'no') { Q.hy += Math.sin(u * 22) * 0.35 * (1 - u); Q.aLz = Q.aRz = 0.6; Q.eL = Q.eR = 1.5; Q.aLx = Q.aRx = -0.4; Q.lean = 0; }
    if (g === 'duck') { Q.drop = 0.55; Q.lL = Q.lR = 1.3; Q.kL = Q.kR = 2.0; Q.lean = 0.5; Q.aLx = Q.aRx = -2.4; Q.eL = Q.eR = 1.8; Q.aLz = Q.aRz = 0.3; }
    if (this.talk > 0 && !g) { Q.aRx = -0.9 + Math.sin(t * 5) * 0.15; Q.eR = 1.2; Q.aRy = -0.3; Q.hz = Math.sin(t * 3) * 0.06; }
    this.apply(dt, 10);
  }

  // ---- anglers (bots and live peers). a: {x,y,z,yaw,pitch,pose,moving,gun}
  updateAngler(a, dt) {
    this.t += dt; this.gt -= dt; if (this.gt <= 0) this.gest = null;
    this.kick = Math.max(0, this.kick - dt * 8);
    const sp = this.px === undefined || dt <= 0 ? 0 : Math.hypot(a.x - this.px, a.z - this.pz) / dt; this.px = a.x; this.pz = a.z;
    this.spd = lerp(this.spd || 0, Math.min(sp, 12), damp(10, dt));
    this.mv = lerp(this.mv, sat(this.spd / 4), damp(10, dt)); this.walk += dt * (4 + this.spd * 1.5);
    this.root.position.set(a.x, a.y, a.z); this.root.rotation.y = a.yaw;
    if (a.pose !== this.pose) { this.pose = a.pose; this.pt = 0; } this.pt += dt;
    const Q = Object.assign(this.Q, P0), t = this.t, pose = a.pose; let rate = 12, item = 'rod'; this.hold = true;
    const rodHold = () => { Q.aRx = -0.55; Q.eR = 1.0; Q.aRy = 0.25; Q.aLx = -0.75; Q.eL = 0.9; Q.aLy = 0.55; Q.rod = 0.75; };
    switch (pose) {
      case 'run': item = this.lastItem || 'rod'; if (item === 'gun') this.gunPose(Q, a, true); else { rodHold(); Q.rod = 1.1; } break;
      case 'idle': rodHold(); Q.hy = Math.sin(t * 0.5) * 0.4; break;
      case 'cast': { rodHold(); const u = this.pt; rate = 20; if (u < 0.3) { Q.aRx = -2.6; Q.eR = 0.6; Q.rod = 2.2; Q.lean = -0.15; Q.twist = -0.4; Q.aLx = -1.2; } else { Q.aRx = -1.3; Q.eR = 0.3; Q.rod = 0.35; Q.lean = 0.2; Q.twist = 0.2; } break; }
      case 'fish': rodHold(); Q.rod = 0.55 + Math.sin(t * 1.3) * 0.03; break;
      case 'reel': rodHold(); Q.rod = 0.95 + Math.sin(t * 7) * 0.08; Q.lean = -0.18; Q.aRx = -0.8; Q.aLx = -0.7 + Math.sin(t * 16) * 0.15; Q.eL = 1.0 + Math.cos(t * 16) * 0.25; Q.lL = 0.35; Q.kL = 0.3; Q.lR = -0.25; Q.kR = 0.2; Q.drop = 0.05; break;
      case 'yank': rodHold(); rate = 22; Q.aRx = -2.5; Q.aLx = -2.3; Q.eR = Q.eL = 0.4; Q.rod = 1.9; Q.lean = -0.3; break;
      case 'cheer': item = null; this.hold = false; Q.aLz = Q.aRz = 2.6; Q.eL = Q.eR = 0.3 + Math.sin(t * 10) * 0.2; Q.mouth = 1; Q.drop = -Math.abs(Math.sin(t * 7)) * 0.12; break;
      case 'shoot': item = 'gun'; this.gunPose(Q, a, false); rate = 18; break;
      case 'help': item = null; Q.drop = 0.4; Q.lL = 1.4; Q.kL = 1.5; Q.lR = 0.1; Q.kR = 1.7; Q.lean = 0.5; Q.aLx = Q.aRx = -1.2 + Math.sin(t * 8) * 0.1; Q.eL = Q.eR = 0.3; break;
      case 'down': item = null; this.hold = false; Q.fall = 1; Q.aLz = 1.2; Q.aRz = 1.0 + Math.sin(t * 6) * 0.4; Q.aRx = -0.8; Q.lL = 0.5; Q.kL = 0.9; Q.mouth = 0.6; rate = 8; break;
      default: this.hold = false; item = null;
    }
    if (this.gest && pose !== 'down') { const u = 1 - this.gt / this.gd; if (this.gest === 'wave' || this.gest === 0) { Q.aLz = 2.4; Q.aLx = 0; Q.aLy = 0; Q.eL = 0.4 + Math.sin(t * 12) * 0.4; Q.mouth = 0.8; } else { Q.drop -= Math.abs(Math.sin(u * 9)) * 0.25; Q.aLz = 2.5; Q.mouth = 1; } }
    if (item) this.lastItem = item;
    this.apply(dt, rate);
    // props, with both hands solved onto their grips
    this.setGun(a.gun || 0);
    this.rod.visible = item === 'rod'; this.gun.mesh.visible = item === 'gun';
    const P = this.P, by = this.b.hips.position.y - 0.92;
    let gR = null, gL = null;
    if (item === 'rod') {
      const up = sat((P.rod - 1) * 1.1);
      this.prop.position.set(-0.1, 1.08 + by + up * 0.55, 0.3 - up * 0.12); this.prop.rotation.set(-P.rod, 0.1, 0, 'YXZ'); this.tip.set(0, 0.05, 1.9);
      gR = [0, 0, -0.05]; gL = pose === 'reel' ? [0.07, -0.07 + Math.sin(t * 16) * 0.04, 0.05 + Math.cos(t * 16) * 0.04] : [0, 0, -0.24];
      if (pose === 'cast' || this.gest) gL = null;
    } else if (item === 'gun') {
      const run = pose === 'run', heavy = this.G.heavy, pis = this.gunI === 0, pit = run ? -0.5 : clamp(a.pitch || 0, -0.8, 0.8), S = 1.25;
      const reach = pis ? 0.46 : heavy ? 0.3 : 0.24, piv = heavy ? 1.02 : 1.36;
      this.prop.position.set(heavy ? -0.2 : pis ? -0.02 : -0.13, piv + by + Math.sin(pit) * reach * (heavy ? 0.5 : 1), 0.05 + Math.cos(pit) * reach - this.kick * 0.04 - (pis ? 0 : 0.02));
      this.prop.rotation.set(-pit - this.kick * 0.08, run ? 0.4 : 0.08, 0, 'YXZ');
      if (this.gun.b.spin) this.gun.b.spin.rotation.z += dt * (a.firing ? 30 : 2);
      this.tip.set(...this.G.muzzle).multiplyScalar(S);
      gR = (this.G.gripR || [0, -0.03, -0.01]).map(v => v * S); gL = this.gest ? null : this.G.gripL.map((v, i) => (i === 2 ? Math.min(v, 0.27) : v) * S);
      if (heavy) gL = [0, 0.17 * S, 0.16 * S];
    }
    this.root.updateMatrixWorld(true);
    if (gR) this.reach('R', this.prop.localToWorld(_t.set(...gR)));
    if (gL) this.reach('L', this.prop.localToWorld(_t.set(...gL)));
    this.prop.localToWorld(this.tip);
  }
  // Two-bone IK: put the palm of arm n on a world point.
  reach(n, target) {
    const arm = this.b['arm' + n], fore = this.b['fore' + n], s = n === 'L' ? 1 : -1, L1 = 0.27, L2 = 0.285;
    const ch = this.b.chest; ch.updateMatrixWorld(true);
    const tl = ch.worldToLocal(_a.copy(target)).sub(arm.position);
    let d = tl.length(); const dir = tl.divideScalar(d || 1); d = clamp(d, 0.08, L1 + L2 - 0.002);
    const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - along * along));
    const pole = _b.set(s * 0.7, -1, -0.25); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const up = _c.copy(dir).multiplyScalar(along).addScaledVector(pole, h); // elbow
    const lo = _d.copy(dir).multiplyScalar(d).sub(up).normalize(); up.normalize();
    // upper arm: -Y along `up`, and the elbow must bend about local X so the forearm folds toward +Z
    const yax = _e.copy(up).negate(), zax = _f.copy(lo).addScaledVector(yax, -lo.dot(yax));
    if (zax.lengthSq() < 1e-6) zax.set(0, 0, 1).addScaledVector(yax, -yax.z); zax.normalize();
    const xax = _g.crossVectors(yax, zax);
    arm.quaternion.setFromRotationMatrix(_m.makeBasis(xax, yax, zax));
    fore.rotation.set(-Math.acos(clamp(up.dot(lo), -1, 1)), 0, 0);
  }
  gunPose(Q, a, run) {
    const p = run ? -0.4 : clamp(a.pitch || 0, -0.8, 0.8), i = a.gun || 0;
    Q.twist = -0.5; Q.hy = 0.5; Q.hx = -p * 0.7; Q.lean = 0.08 - this.kick * 0.05;
    if (i === 4) { Q.aRx = 0.25; Q.eR = 1.5; Q.aRz = 0.25; Q.aLx = -0.9; Q.aLy = 0.75; Q.eL = 0.5; Q.twist = -0.2; Q.drop = 0.06; Q.kL = Q.kR = 0.3; Q.lL = 0.3; return; }
    if (i === 0) { Q.twist = 0; Q.hy = 0; Q.aRx = Q.aLx = -1.5 - p; Q.aRy = Q.aLy = 0.28; Q.eR = Q.eL = 0.08; Q.aRz = Q.aLz = 0; return; }
    Q.aRx = -0.75 - p; Q.eR = 1.5; Q.aRz = 0.35; Q.aRy = 0.5;
    Q.aLx = -1.35 - p; Q.eL = 0.35; Q.aLy = 0.75; Q.aLz = 0.0;
    Q.lL = 0.25; Q.kL = 0.25; Q.lR = -0.15; Q.kR = 0.2; Q.drop = 0.04;
  }
}
