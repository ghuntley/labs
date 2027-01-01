// Articulated figures and their procedural animation.
// Model space: +y up, facing +z, feet at the origin.
import { Mesh, MAT, mixc, scalec } from './mesh.js';
import { clamp, lerp, damp, smooth } from '../util.js';

const B = { hips: 0, chest: 1, head: 2, uaL: 3, faL: 4, uaR: 5, faR: 6, thL: 7, shL: 8, thR: 9, shR: 10, tail: 11, prop: 12, hair: 13, ftL: 14, ftR: 15, tail2: 16 };
const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9, 0, 6, 2, 8, 10, 0];
const NB = 17;

export const LOOKS = {
  extractor: { skin: '#c99a7c', hair: '#2a1e18', coat: '#2b3038', shirt: '#e8e4da', tie: '#7a1e22', legs: '#262a31', shoe: '#15110f', build: 1, h: 1.0, style: 'suit', hairS: 'short', scarf: '#b8862e' },
  architect: { skin: '#e0b496', hair: '#4a2c1c', coat: '#6b5640', shirt: '#d8d0c0', tie: null, legs: '#33363d', shoe: '#3a261a', build: 0.9, h: 0.95, style: 'coat', hairS: 'bob', scarf: '#2f9a8c' },
  forger: { skin: '#a8745a', hair: '#15110f', coat: '#3b2c3a', shirt: '#1c1a1e', tie: null, legs: '#1f1d22', shoe: '#120e10', build: 0.92, h: 0.98, style: 'long', hairS: 'long', scarf: '#9a5a8c' },
  pointman: { skin: '#8a5c44', hair: '#1a1512', coat: '#45483a', shirt: '#2a2a2a', tie: null, legs: '#2e3034', shoe: '#1a1612', build: 1.18, h: 1.05, style: 'jacket', hairS: 'crop', scarf: '#b8482c' },
  agent: { skin: '#c8a088', hair: '#1c1a1a', coat: '#1b1d22', shirt: '#cfd2d6', tie: '#101114', legs: '#1a1c20', shoe: '#0c0c0c', build: 1.05, h: 1.02, style: 'suit', hairS: 'short', shades: true },
  gunner: { skin: '#b08a70', hair: '#2a2420', coat: '#3a3f48', shirt: '#8a8f98', tie: '#22252a', legs: '#2a2d33', shoe: '#111', build: 0.98, h: 1.0, style: 'long', hairS: 'hat', hat: '#23262c', gun: true },
  brute: { skin: '#b58c74', hair: '#222', coat: '#2c2f33', shirt: '#3a3d42', tie: null, legs: '#25282c', shoe: '#111', build: 1.4, h: 1.12, style: 'armor', hairS: 'helmet', shield: true },
  mimic: { skin: '#d8d4d0', hair: '#0e0e10', coat: '#d8d2c8', shirt: '#111', tie: '#a01020', legs: '#cfc8bc', shoe: '#111', build: 0.95, h: 1.06, style: 'suit', hairS: 'short', mask: true },
  shade: { skin: '#d9c2b4', hair: '#0d0a0c', coat: '#5e0f1c', shirt: '#5e0f1c', tie: null, legs: '#1a1014', shoe: '#0d0a0c', build: 0.88, h: 1.04, style: 'gown', hairS: 'flow', knife: true },
};
const CIV = [['#6a5e50', '#3a3a40'], ['#46505a', '#2a2c30'], ['#5a3a36', '#33302c'], ['#7a756c', '#4a4640'], ['#3e463f', '#2c2c2c'], ['#4e4652', '#30303a']];
const SKINS = ['#e0b496', '#c99a7c', '#a8745a', '#7a5040', '#d8a888'];
export function civLook(i) {
  const [coat, legs] = CIV[i % CIV.length];
  return { skin: SKINS[(i * 7) % 5], hair: ['#2a1e18', '#6a4a2a', '#111', '#8a8078', '#a07a40'][(i * 3) % 5], coat, shirt: '#cfc8b8', tie: i % 3 ? null : '#333a50', legs, shoe: '#1a1512',
    build: 0.92 + (i % 4) * 0.06, h: 0.94 + (i % 5) * 0.025, style: ['coat', 'suit', 'long', 'jacket'][i % 4], hairS: ['short', 'bob', 'hat', 'long', 'crop'][i % 5], hat: '#2e2a28', umbrella: i % 2 === 0 };
}
export function winterize(L) { return { ...L, coat: L.style === 'armor' ? '#3a4048' : L.gun ? '#4a4038' : '#343c48', legs: '#2a2e34', shirt: '#555', tie: null, style: L.style === 'armor' ? 'armor' : 'jacket', hairS: L.style === 'armor' ? 'helmet' : 'hood', winter: true }; }

function limb(m, len, r0, r1, seg = 7) { // hangs down from the joint
  m.lathe(0, 0, 0, [[r1 * 0.5, -len - r1 * 0.5], [r1, -len], [(r0 + r1) / 2 * 1.04, -len * 0.45], [r0, 0], [r0 * 0.55, r0 * 0.6]], seg);
}

export function buildFigure(L) {
  const m = new Mesh(1500), w = L.build, C = MAT.actor;
  const set = (b, col, mat = C, em = 0) => { m.bone = b; m.set(col, mat, em); };
  const hipW = 0.1 * w, shW = 0.2 * w;
  // pelvis
  set(B.hips, L.legs); m.lathe(0, 0, 0, [[0.08, -0.13], [0.16 * w, -0.06], [0.165 * w, 0.04], [0.15 * w, 0.12]], 9, 0.68);
  // torso
  set(B.chest, L.coat);
  const bulk = L.style === 'armor' ? 1.15 : L.style === 'jacket' ? 1.08 : 1;
  m.lathe(0, 0, 0, [[0.155 * w, -0.04], [0.15 * w * bulk, 0.1], [0.175 * w * bulk, 0.26], [0.195 * w * bulk, 0.38], [0.17 * w, 0.46], [0.07, 0.52]], 10, 0.66);
  if (L.style === 'suit' || L.style === 'long' || L.style === 'coat') {
    set(B.chest, L.shirt); m.tri([-0.06, 0.47, 0.105], [0, 0.24, 0.128 * bulk], [0.06, 0.47, 0.105], [0, 0.2, 1]);
    m.quad([-0.035, 0.3, 0.124], [0.035, 0.3, 0.124], [0.06, 0.46, 0.112], [-0.06, 0.46, 0.112]);
    if (L.tie) { set(B.chest, L.tie); m.quad([-0.018, 0.27, 0.132], [0.018, 0.27, 0.132], [0.014, 0.45, 0.12], [-0.014, 0.45, 0.12]); }
  }
  if (L.style === 'armor') { set(B.chest, scalec(L.coat, 1.5), MAT.actor); m.cbox(0, 0.3, 0.02, 0.36 * w, 0.26, 0.27); set(B.chest, '#c03028', MAT.glow, 1.5); m.cbox(0, 0.36, 0.16, 0.12, 0.025, 0.01); }
  if (L.style === 'jacket') { set(B.chest, scalec(L.coat, 0.7)); m.lathe(0, 0, 0, [[0.165 * w, -0.02], [0.168 * w, 0.05]], 10, 0.7); m.cbox(0.09, 0.3, 0.125, 0.08, 0.09, 0.03); }
  if (L.scarf) { set(B.chest, L.scarf, C, 0.12); m.lathe(0, 0, 0, [[0.1, 0.46], [0.1, 0.5], [0.07, 0.545]], 9, 0.95); }
  // neck & head
  set(B.head, L.skin, MAT.skin); m.cyl(0, -0.04, 0, 0.05, 0.048, 0.12, 7, false);
  m.ball(0, 0.15, 0.01, 0.092, 0.118, 0.105, 10, 8);
  m.ball(0, 0.09, 0.035, 0.07, 0.06, 0.075, 8, 5); // jaw
  m.cbox(0, 0.135, 0.112, 0.022, 0.04, 0.03); // nose
  if (L.mask) { set(B.head, '#f4f0e8', C, 0.3); m.ball(0, 0.145, 0.06, 0.085, 0.105, 0.07, 8, 6); set(B.head, '#ff2030', MAT.glow, 3); m.cbox(0.035, 0.165, 0.128, 0.03, 0.012, 0.01); m.cbox(-0.035, 0.165, 0.128, 0.03, 0.012, 0.01); }
  else if (L.shades || L.winter) { set(B.head, L.winter ? '#ff8a30' : '#08080a', L.winter ? MAT.glow : MAT.glass, L.winter ? 1.5 : 0); m.cbox(0, 0.165, 0.105, 0.15, 0.035, 0.03); }
  else { set(B.head, '#1a1412'); m.cbox(0.036, 0.165, 0.104, 0.024, 0.014, 0.012); m.cbox(-0.036, 0.165, 0.104, 0.024, 0.014, 0.012); }
  set(B.head, L.hair);
  switch (L.hairS) {
    case 'short': m.ball(0, 0.215, -0.012, 0.099, 0.075, 0.108, 10, 6); m.ball(0, 0.16, -0.05, 0.094, 0.09, 0.07, 8, 5); break;
    case 'crop': m.ball(0, 0.205, -0.012, 0.095, 0.075, 0.104, 10, 6); m.ball(0, 0.16, -0.05, 0.09, 0.08, 0.065, 8, 5); break;
    case 'bob': m.ball(0, 0.215, -0.015, 0.106, 0.08, 0.115, 10, 6); m.lathe(0, 0, -0.06, [[0.112, 0.05], [0.115, 0.13], [0.1, 0.22]], 10, 0.75); break;
    case 'long': m.ball(0, 0.215, -0.015, 0.105, 0.08, 0.115, 10, 6); m.ball(0, 0.15, -0.05, 0.1, 0.1, 0.07, 8, 5); set(B.hair, L.hair); m.lathe(0, 0, 0, [[0.05, -0.36], [0.1, -0.2], [0.1, 0], [0.06, 0.06]], 8, 0.6); break;
    case 'flow': m.ball(0, 0.215, -0.015, 0.106, 0.082, 0.118, 10, 6); m.ball(0, 0.15, -0.05, 0.1, 0.1, 0.07, 8, 5); set(B.hair, L.hair); m.lathe(0, 0, 0, [[0.02, -0.75], [0.13, -0.45], [0.13, -0.15], [0.1, 0], [0.06, 0.07]], 8, 0.55); break;
    case 'hat': m.ball(0, 0.16, -0.03, 0.097, 0.09, 0.09, 8, 5); set(B.head, L.hat); m.cyl(0, 0.21, 0.01, 0.19, 0.19, 0.015, 12, 2); m.cyl(0, 0.22, 0.01, 0.115, 0.1, 0.11, 10); break;
    case 'helmet': set(B.head, scalec(L.coat, 1.3)); m.ball(0, 0.17, 0.0, 0.125, 0.13, 0.135, 10, 6); set(B.head, '#ff3020', MAT.glow, 2.5); m.cbox(0, 0.165, 0.125, 0.17, 0.03, 0.03); break;
    case 'hood': set(B.head, L.coat); m.ball(0, 0.165, -0.025, 0.13, 0.145, 0.135, 10, 6); break;
  }
  if (L.scarf && L.hairS !== 'long') { set(B.hair, L.scarf, C, 0.12); m.prism([[-0.035, -0.36], [0.035, -0.36], [0.04, 0], [-0.04, 0]], -0.012, 0.012); }
  // arms
  for (const [ua, fa, s] of [[B.uaL, B.faL, 1], [B.uaR, B.faR, -1]]) {
    set(ua, L.coat); limb(m, 0.29, 0.068 * w * bulk, 0.054 * w);
    if (L.style === 'armor') m.ball(0, 0, 0, 0.11, 0.09, 0.11, 8, 5);
    set(fa, L.style === 'gown' ? L.skin : L.coat, L.style === 'gown' ? MAT.skin : C); limb(m, 0.25, 0.054 * w, 0.043 * w);
    set(fa, L.skin, MAT.skin); m.ball(0, -0.31, 0, 0.038, 0.055, 0.045, 6, 4);
  }
  // legs
  for (const [th, sh, ft] of [[B.thL, B.shL, B.ftL], [B.thR, B.shR, B.ftR]]) {
    set(th, L.legs); limb(m, 0.44, 0.095 * w, 0.068 * w);
    set(sh, L.legs); limb(m, 0.42, 0.068 * w, 0.052 * w);
    set(ft, L.shoe); m.box(-0.05, -0.08, -0.07, 0.05, 0.0, 0.17); m.box(-0.045, 0.0, -0.06, 0.045, 0.03, 0.08);
  }
  // coat skirts, split front/back-ish into two swinging panels
  const tail = { suit: 0.2, coat: 0.42, long: 0.62, gown: 0.85, jacket: 0.08, armor: 0.1 }[L.style] || 0.2;
  if (L.style === 'gown') {
    set(B.tail, L.coat); m.lathe(0, 0, 0, [[0.36, -0.9], [0.27, -0.55], [0.19, -0.2], [0.165, 0.08]], 12, 0.8);
    set(B.tail2, scalec(L.coat, 0.6)); m.lathe(0, 0, -0.05, [[0.42, -0.95], [0.25, -0.5], [0.15, 0]], 10, 0.7);
  } else if (tail > 0.15) {
    for (const [b, s] of [[B.tail, 1], [B.tail2, -1]]) {
      set(b, scalec(L.coat, 0.95));
      m.push([1, 0, 0, s * 0.07 * w, 0, 1, 0, 0, 0, 0, 1, -0.01]);
      m.lathe(0, 0, 0, [[0.125 * w + tail * 0.06, -tail], [0.118 * w, -tail * 0.4], [0.105 * w, 0.1]], 8, 1.05 + tail * 0.2);
      m.pop();
    }
  }
  // props, held in the right hand; +y of the prop runs along the forearm direction reversed by pose
  if (L.gun) { set(B.prop, '#15161a', MAT.metal); m.box(-0.02, -0.62, -0.03, 0.02, -0.28, 0.04); m.box(-0.018, -0.36, -0.1, 0.018, -0.31, 0.0); }
  if (L.knife) { set(B.prop, '#e8e8f0', MAT.glow, 1.2); m.prism([[0, -0.75], [0.025, -0.36], [-0.025, -0.36]], -0.005, 0.005); }
  if (L.shield) {
    set(B.prop, '#3a4048', MAT.metal); m.box(-0.4, -0.75, 0.0, 0.4, 0.55, 0.06);
    set(B.prop, '#9fb4c8', MAT.glass, 0.3); m.box(-0.25, 0.25, 0.06, 0.25, 0.4, 0.07);
    set(B.prop, '#d8a020', C); m.box(-0.4, -0.2, 0.06, 0.4, -0.12, 0.07);
  }
  if (L.umbrella) { set(B.prop, '#111'); m.cyl(0, -0.1, 0, 0.012, 0.012, 1.0, 4, false); set(B.prop, ['#1c1c22', '#5a1a1a', '#1a2a44'][Math.floor(L.h * 100) % 3]); m.lathe(0, 0.72, 0, [[0.62, 0], [0.45, 0.16], [0.2, 0.26], [0, 0.3]], 8); m.lathe(0, 0.72, 0, [[0, 0.28], [0.6, 0.0]], 8); }
  const off = [
    [0, 0.95, 0], [0, 0.08, 0], [0, 0.52, 0],
    [shW, 0.42, 0], [0, -0.29, 0], [-shW, 0.42, 0], [0, -0.29, 0],
    [hipW, -0.04, 0], [0, -0.44, 0], [-hipW, -0.04, 0], [0, -0.44, 0],
    [0, 0.02, 0], [0, -0.3, 0], L.scarf && L.hairS !== 'long' ? [0.04, 0.5, -0.1] : [0, 0.17, -0.07], [0, -0.43, 0], [0, -0.43, 0], [0, 0.02, 0],
  ];
  return { mesh: m, off, look: L };
}


export class Figure {
  constructor(def, gpu) {
    this.def = def; this.gpu = gpu; this.L = def.look;
    this.rot = new Float32Array(NB * 3); this.cur = new Float32Array(NB * 3);
    this.world = new Float32Array(NB * 12); this.bones = new Float32Array(24 * 16);
    this.phase = Math.random() * 6; this.yaw = 1.2; this.roll = 0; this.lean = 0; this.air = 0; this.run = 0; this.sq = 0; this.sqv = 0;
    this.hipY = 0; this.curHip = 0; this.tailV = 0; this.tailA = 0; this.t = Math.random() * 10; this.fall = 0; this.init = false; this.flip = 0;
    this.root = new Float32Array(12);
  }
  R(b, x, y = 0, z = 0) { this.rot[b * 3] = x; this.rot[b * 3 + 1] = y; this.rot[b * 3 + 2] = z; }

  // s: {x,y,z,g,face,speed,vy,ground,st,stT,act,actT, ...}
  update(dt, s) {
    const L = this.L; this.t += dt;
    const sp = Math.abs(s.speed || 0);
    this.run = damp(this.run, s.ground ? clamp(sp / 7, 0, 1.2) : 0, 14, dt);
    this.air = damp(this.air, s.ground || s.st === 'dead' ? 0 : 1, 16, dt);
    this.phase += dt * (sp > 0.3 ? 2.2 + sp * 1.25 : 0);
    // squash spring
    const h = Math.min(dt, 0.033); this.sqv += (-this.sq * 260 - this.sqv * 18) * h; this.sq += this.sqv * h;
    const targetRoll = (s.g || 0) * Math.PI / 2;
    let dr = targetRoll - this.roll; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    this.roll = this.init ? this.roll + dr * (1 - Math.exp(-10 * dt)) : targetRoll;
    const turn = s.face >= 0 ? 1 : -1;
    const wantYaw = turn * (s.yaw ?? 1.2);
    this.yaw = this.init ? damp(this.yaw, wantYaw, 18, dt) : wantYaw;

    const r = this.run, a = this.air, ph = this.phase, t = this.t;
    const sw = Math.sin(ph), cw = Math.cos(ph);
    this.rot.fill(0);
    let hip = 0, k = 22;
    const breathe = Math.sin(t * 2.1) * 0.02;
    // locomotion. Negative x rotation swings a hanging limb forward.
    const amp = 0.25 + 0.75 * Math.min(1, r), mv = clamp(r * 4, 0, 1);
    let thL = -sw * 0.95 * amp * mv, thR = sw * 0.95 * amp * mv;
    let knL = (0.15 + Math.max(0, cw) * 1.3 + 0.2) * amp * mv + 0.04, knR = (0.15 + Math.max(0, -cw) * 1.3 + 0.2) * amp * mv + 0.04;
    let arL = sw * 0.8 * amp * mv, arR = -sw * 0.8 * amp * mv, elL = -0.15 - 1.2 * r, elR = elL;
    let lean = 0.06 + r * 0.24 + breathe, twist = sw * 0.22 * r, spread = 0.08, headX = -lean * 0.6, side = 0;
    hip = -Math.abs(cw) * 0.06 * r + 0.02 * r - 0.02;
    if (a > 0.01) {
      const up = clamp((s.vy || 0) / 10, -1, 1);
      thL = lerp(thL, -1.1 + (1 - up) * 0.3, a); knL = lerp(knL, 1.5 - (up < 0 ? -up * 0.8 : 0), a);
      thR = lerp(thR, 0.25 - (up < 0 ? -up * 0.5 : 0), a); knR = lerp(knR, 0.7, a);
      arL = lerp(arL, 0.6 * up - 0.4, a); arR = lerp(arR, -1.2 * up - 0.6, a); spread = lerp(spread, 0.5 + (up < 0 ? 0.5 : 0), a);
      elL = lerp(elL, -0.6, a); elR = lerp(elR, -0.7, a); lean = lerp(lean, 0.15, a);
    }
    let bodyPitch = 0, guard = s.combat ? 1 : 0;
    this.guard = damp(this.guard || 0, guard, 8, dt);
    const gd = this.guard * (1 - a) * (1 - r * 0.6);
    if (gd > 0.01) { // fighting stance
      arL = lerp(arL, -0.9, gd); elL = lerp(elL, -1.7, gd); arR = lerp(arR, -0.5, gd); elR = lerp(elR, -1.9, gd);
      thL = lerp(thL, -0.4, gd); knL = lerp(knL, 0.45, gd); thR = lerp(thR, 0.3, gd); knR = lerp(knR, 0.35, gd);
      hip -= 0.07 * gd; twist += -0.35 * gd; lean += 0.1 * gd;
    }
    const T = s.stT || 0;
    switch (s.st) {
      case 'strike': {
        k = 45;
        const n = s.act || 0, e = smooth(T / 0.07), back = smooth((T - 0.14) / 0.2), p = e * (1 - back * 0.7);
        if (n === 0) { arL = lerp(-0.9, -1.62, p); elL = lerp(-1.8, -0.05, p); arR = -0.5; elR = -2.0; twist = lerp(0.2, -0.6, p); lean = 0.25; thL = -0.6; knL = 0.5; thR = 0.5; knR = 0.3; hip = -0.1; }
        else if (n === 1) { arR = lerp(-0.3, -1.62, p); elR = lerp(-2, -0.05, p); arL = -0.7; elL = -2.0; twist = lerp(-0.5, 0.65, p); lean = 0.3; thL = -0.7; knL = 0.6; thR = 0.6; knR = 0.2; hip = -0.12; }
        else { // spinning high kick
          thR = lerp(-0.6, -1.9, p); knR = lerp(1.8, 0.05, p); thL = 0.15; knL = 0.25; lean = lerp(0.2, -0.35, p); twist = lerp(-0.8, 0.9, e);
          arL = -0.4; arR = 0.7; spread = 0.7; elL = elR = -0.8; this.spin = (1 - smooth(T / 0.12)) * -2.5;
        }
        break;
      }
      case 'dash': k = 40; lean = 0.75; thL = -1.0; knL = 1.3; thR = 0.9; knR = 0.5; arL = arR = 1.1; elL = elR = -0.3; spread = 0.25; hip = -0.25; headX = -0.6; break;
      case 'hurt': k = 35; lean = -0.4; headX = -0.4; arL = -0.8; arR = -0.3; spread = 0.7; elL = elR = -0.5; thL = -0.5; knL = 0.6; twist = 0.4; hip = -0.08; break;
      case 'cast': k = 35; arL = arR = -1.5; elL = elR = -0.1; spread = s.role === 3 ? 0.1 : 0.6; lean = s.role === 3 ? 0.5 : -0.1; if (s.role === 3) { arL = arR = -1.0 + T * 3; hip = -0.25; thL = -1; knL = 1.2; thR = 0.6; knR = 0.9; } else { thL = -0.4; knL = 0.3; thR = 0.4; } break;
      case 'use': arR = -1.25 + Math.sin(t * 9) * 0.06; arL = -1.15 + Math.cos(t * 8) * 0.06; elL = -0.5; elR = -0.4; lean = 0.22; headX = 0.25; spread = 0.0; break;
      case 'dead': case 'down': this.fall = Math.min(1, this.fall + dt * 3.5); break;
      // foes
      case 'wind': {
        k = 18; const w = s.wind || 0.5, p = smooth(T / (w * 0.6));
        if (s.mode === 'shoot' || s.mode === 'knives') { arR = lerp(-0.3, -1.57 - (s.aimUp || 0), p); elR = 0; arL = L.gun ? lerp(0, -1.45 - (s.aimUp || 0), p) : -0.3; elL = -0.3; twist = 0.3 * p; if (s.mode === 'knives') { arR = lerp(0, 0.8, p); twist = -0.9 * p; spread = 0.5; } thL = -0.35; thR = 0.35; knL = 0.2; }
        else if (s.mode === 'lunge') { lean = 0.7 * p; hip = -0.35 * p; thL = -1.2 * p; knL = 1.6 * p; thR = 0.5; knR = 1.2 * p; arR = 1.0; arL = -1.2; spread = 0.4; }
        else if (s.mode === 'rain' || s.mode === 'blink') { arL = arR = -2.8 * p; spread = 0.5; elL = elR = 0; lean = -0.2 * p; headX = -0.4; }
        else { arR = lerp(-0.5, 0.5, p); elR = -1.9; spread = 0.5 * p + 0.1; arL = -1.3; elL = -0.6; twist = -1.0 * p; lean = -0.12 * p; thL = -0.5; knL = 0.5; thR = 0.45; knR = 0.5; hip = -0.12 * p; if (L.shield) { arL = -1.0; lean = 0.3 * p; } }
        break;
      }
      case 'act': case 'rec': {
        k = s.st === 'act' ? 50 : 10;
        const p = s.st === 'act' ? 1 : 1 - smooth(T / 0.6);
        if (s.mode === 'shoot') { arR = -1.57 - (s.aimUp || 0) - (s.st === 'act' ? 0.25 : 0); elR = 0; if (L.gun) { arL = -1.45; elL = -0.3; } }
        else if (s.mode === 'lunge' && s.st === 'act') { lean = 1.1; arR = -2.6; elR = 0; arL = 1; thL = 0.6; thR = 1.0; knL = 0.3; knR = 0.6; hip = -0.2; headX = -0.8; }
        else if (s.mode === 'knives') { arR = -1.6; elR = 0; twist = 0.7 * p; lean = 0.3 * p; }
        else { arR = lerp(-0.4, -1.65, p); elR = lerp(-1.2, 0, p); arL = -0.4; elL = -1.8; twist = 0.7 * p; lean = 0.4 * p; thL = -0.7 * p; knL = 0.6 * p; thR = 0.6 * p; hip = -0.14 * p; if (L.shield) { arL = -1.5; elL = -0.2; } }
        break;
      }
      case 'stun': lean = 0.45 + Math.sin(t * 5) * 0.08; headX = 0.5; side = Math.sin(t * 4) * 0.15; arL = arR = -0.2; elL = elR = -0.2; knL = knR = 0.6; thL = thR = -0.35; hip = -0.12; spread = 0.15; break;
      case 'held': arL = -0.6; arR = -0.9; spread = 0.6; lean = -0.2; headX = -0.3; thL = -0.3; knL = 0.5; knR = 0.3; elL = -0.5; elR = -0.3; k = 30; break;
      case 'float': arL = -0.5 + Math.sin(t) * 0.3; arR = -2 + Math.sin(t * 1.3) * 0.3; spread = 0.9; thL = -0.5; knL = 0.8; thR = 0.1; knR = 0.4; elL = elR = -0.4; lean = 0; bodyPitch = Math.sin(t * 0.7) * 0.3; k = 6; break;
      case 'sleep': break;
    }
    if (s.st !== 'strike') this.spin = 0;
    if (s.st !== 'dead' && s.st !== 'down') this.fall = Math.max(0, this.fall - dt * 4);
    if (L.gun && s.st !== 'wind' && s.st !== 'act' && s.st !== 'rec') { arR = Math.min(arR, -0.5); elR = -1.0; }
    if (L.shield && s.st !== 'stun' && this.fall === 0) { arL = -1.1; elL = -0.6; }
    const umb = L.umbrella && s.umbrella;
    if (umb) { arR = -0.5; elR = -1.3; }

    if (this.fall > 0) { const f = smooth(this.fall); bodyPitch = -1.5 * f * (s.fallDir || 1); hip = lerp(hip, -0.78, f); arL = lerp(arL, -2.6, f); arR = lerp(arR, -0.4, f); spread = 0.6; thL = lerp(thL, -0.2, f); knL = 0.3; lean *= 1 - f; k = 14; }

    this.R(B.hips, bodyPitch, twist * 0.3, 0);
    this.R(B.chest, lean, twist, side);
    this.R(B.head, headX, -twist * 0.8 + (s.look || 0), 0);
    this.R(B.uaL, arL, 0, spread); this.R(B.uaR, arR, 0, -spread);
    this.R(B.faL, elL); this.R(B.faR, elR);
    this.R(B.thL, thL, 0, 0.03); this.R(B.thR, thR, 0, -0.03);
    this.R(B.shL, knL); this.R(B.shR, knR);
    this.R(B.ftL, -(thL + knL) * 0.7 * (1 - a)); this.R(B.ftR, -(thR + knR) * 0.7 * (1 - a));
    // follow-through on cloth and hair
    const drive = clamp(r * 0.7 + a * clamp(-(s.vy || 0) * 0.05, -0.3, 0.9) + (s.st === 'dash' ? 0.8 : 0), -0.4, 1.4);
    this.tailV += ((drive - this.tailA) * 90 - this.tailV * 9) * Math.min(dt, 0.033); this.tailA += this.tailV * Math.min(dt, 0.033);
    const fl = Math.sin(t * 13) * 0.06 * (r + 0.2);
    if (L.style === 'gown') { this.R(B.tail, this.tailA * 0.35 + (thL + thR) * 0.25, 0, fl); this.R(B.tail2, this.tailA * 0.6 + 0.1, 0, -fl); }
    else { this.R(B.tail, thL * 0.6 + this.tailA * 0.35 + fl, 0, 0.04); this.R(B.tail2, thR * 0.6 + this.tailA * 0.35 - fl, 0, -0.04); }
    this.R(B.hair, 0.12 + this.tailA * 0.6 - lean + fl, 0, 0);

    const f = this.init ? 1 - Math.exp(-k * dt) : 1;
    for (let i = 0; i < NB * 3; i++) this.cur[i] += (this.rot[i] - this.cur[i]) * f;
    this.curHip += (hip - this.curHip) * f;
    this.init = true;
    this.solve(s, umb);
  }

  solve(s, umb) {
    const W = this.world, off = this.def.off, c = this.cur, L = this.L;
    // root: translate * Rz(roll) * Ry(yaw) * scale. (x,y) is the body centre; feet hang 0.85 below... we anchor at centre for clean rolls.
    const sc = L.h * (s.scale || 1), sy = sc * (1 + this.sq), sxz = sc * (1 - this.sq * 0.5);
    const cr = Math.cos(this.roll), sr = Math.sin(this.roll), yaw = this.yaw + (this.spin || 0), cy = Math.cos(yaw), syw = Math.sin(yaw);
    const drop = s.anchor ?? 0.85;
    const ox = s.x + sr * drop, oy = s.y - cr * drop;
    // M = Rz * Ry
    const root = this.root;
    root[0] = cr * cy * sxz; root[1] = -sr * sy; root[2] = cr * syw * sxz; root[3] = ox;
    root[4] = sr * cy * sxz; root[5] = cr * sy; root[6] = sr * syw * sxz; root[7] = oy;
    root[8] = -syw * sxz; root[9] = 0; root[10] = cy * sxz; root[11] = s.z || 0;
    for (let b = 0; b < NB; b++) {
      let px = off[b][0], py = off[b][1], pz = off[b][2];
      let rx = c[b * 3], ry = c[b * 3 + 1], rz = c[b * 3 + 2], par = PARENT[b];
      if (b === B.hair && L.scarf && L.hairS !== 'long') par = B.chest;
      if (b === 0) py += this.curHip;
      let hide = false;
      if (b === B.prop) {
        if (L.shield) { par = B.chest; px = 0.12; py = 0.05; pz = 0.42; rx = s.st === 'stun' || s.guardDown ? 0.9 : -c[3]; ry = s.guardDown ? 1.2 : 0.25; rz = 0; if (s.guardDown) { px = 0.4; pz = 0.1; } }
        else if (L.umbrella) { if (!umb) hide = true; par = B.chest; px = -0.15; py = 0.25; pz = 0.3; rx = -c[3] - 0.1; ry = 0; rz = 0; }
        else { px = 0; py = 0; pz = 0; rx = L.knife ? -0.9 : 0; if (L.knife) { py = -0.3; } }
      }
      const P = par < 0 ? root : W, po = par < 0 ? 0 : par * 12, o = b * 12;
      const cx = Math.cos(rx), sx = Math.sin(rx), cyy = Math.cos(ry), syy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
      // local = Ry * Rx * Rz
      const l0 = cyy * cz + syy * sx * sz, l1 = -cyy * sz + syy * sx * cz, l2 = syy * cx;
      const l3 = cx * sz, l4 = cx * cz, l5 = -sx;
      const l6 = -syy * cz + cyy * sx * sz, l7 = syy * sz + cyy * sx * cz, l8 = cyy * cx;
      const h = hide ? 0 : 1;
      for (let i = 0; i < 12; i += 4) {
        const p0 = P[po + i], p1 = P[po + i + 1], p2 = P[po + i + 2];
        W[o + i] = (p0 * l0 + p1 * l3 + p2 * l6) * h; W[o + i + 1] = (p0 * l1 + p1 * l4 + p2 * l7) * h; W[o + i + 2] = (p0 * l2 + p1 * l5 + p2 * l8) * h;
        W[o + i + 3] = p0 * px + p1 * py + p2 * pz + P[po + i + 3];
      }
      const q = b * 16, O = this.bones;
      O[q] = W[o]; O[q + 1] = W[o + 4]; O[q + 2] = W[o + 8]; O[q + 3] = 0;
      O[q + 4] = W[o + 1]; O[q + 5] = W[o + 5]; O[q + 6] = W[o + 9]; O[q + 7] = 0;
      O[q + 8] = W[o + 2]; O[q + 9] = W[o + 6]; O[q + 10] = W[o + 10]; O[q + 11] = 0;
      O[q + 12] = W[o + 3]; O[q + 13] = W[o + 7]; O[q + 14] = W[o + 11]; O[q + 15] = 1;
    }
  }
  joint(b) { const o = B[b] * 12; return [this.world[o + 3], this.world[o + 7], this.world[o + 11]]; }
}
