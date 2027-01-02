// Background crowds: instanced meshes (one draw call, or up to four for big crowds), limbs animated in the vertex shader.
import * as THREE from '../../vendor/three.module.min.js';
import { Model, col, shade, mix, lerp, clamp, rng, PI, TAU, mat } from '../build/geo.js';

// ---------------------------------------------------------------- kinds
const SKINS = ['#e8b898', '#d8a080', '#b87c58', '#8a5a3c', '#f0c8a8', '#c89068'];
const HAIRS = ['#3a2618', '#6a4424', '#1e1814', '#a87a40', '#8a3a1a', '#c8c0b0'];
export const CROWD_KINDS = {
  townsfolk: { body: 'human', variants: ['man', 'woman', 'capped', 'hooded'], cloth: ['#7a5a3a', '#5a6a3a', '#8a3a2a', '#3a5a7a', '#a08050', '#6a4a6a'], cloth2: ['#c8b898', '#4a3a2a', '#8a7a5a', '#d8ccb0'] },
  nobles: { body: 'human', variants: ['lord', 'lady', 'lord2', 'lady'], cloth: ['#7a1a2a', '#1e3a7a', '#5a2a6a', '#1e5a3a', '#a86a1a', '#8a2a5a'], cloth2: ['#d8b050', '#e8e0d0', '#c8a040', '#e0c8d0'], sheen: 1 },
  students: { body: 'human', h: 1.66, variants: ['boy', 'girl', 'boy', 'jock'], cloth: ['#7a1e2a', '#6a1a26', '#8a2a30', '#5a2030'], cloth2: ['#d8b050', '#e0d0b0', '#c8a040'] },
  audience: { body: 'human', variants: ['man', 'woman', 'lord', 'capped'], cloth: ['#6a4a3a', '#4a5a6a', '#7a3a3a', '#5a5a3a', '#6a4a5a', '#8a6a40'], cloth2: ['#b8a888', '#3a2e26', '#a89878'], seated: 1 },
  villains: { body: 'human', variants: ['brute', 'witch', 'thug', 'knightE'], cloth: ['#3a2a3a', '#4a2a20', '#2a3a2a', '#5a1a1a', '#2a2a34'], cloth2: ['#6a5a4a', '#7a2a2a', '#4a4a50'], skins: ['#d8a888', '#a8b888', '#c89878', '#8a6a50'] },
  pirates: { body: 'human', variants: ['pirate', 'pirate2', 'pirate', 'captain'], cloth: ['#a02a2a', '#e0d8c8', '#2a4a7a', '#6a4a2a', '#3a6a5a'], cloth2: ['#c03030', '#e0c040', '#3a2a20', '#2a3a6a'] },
  knights: { body: 'human', variants: ['knight', 'knight', 'guard', 'knight'], cloth: ['#a8acb4', '#9aa0aa', '#b0b0b0'], cloth2: ['#2a4a9a', '#a02a2a', '#c8a040'], metal: 1 },
  guards: { body: 'human', variants: ['guard', 'knight', 'guard', 'guard'], cloth: ['#8a8e96', '#9aa0aa'], cloth2: ['#2a4a9a', '#3a5aa0'], metal: 1 },
  babies: { body: 'baby', variants: ['b0', 'b1', 'b2', 'b0'], cloth: ['#f0ece4', '#e8e4f0', '#f4ece0'], cloth2: ['#e88aa8', '#7aa8d8', '#e8c860'], skins: ['#8c9a34', '#94a03a', '#84922e'] },
  critters: { body: 'critter', variants: ['rabbit', 'squirrel', 'fawn', 'raccoon'], cloth: ['#a08a74', '#b0602a', '#9a6234', '#7a7672'], cloth2: ['#efe8dc'], skins: ['#a08a74'] },
  pigs: { body: 'baby', h: 1.0, variants: ['pig', 'pig', 'pig', 'pig'], cloth: ['#3a5a8a', '#7a4a2a', '#4a6a3a'], cloth2: ['#a03a2a', '#3a3a5a', '#c8a040'], skins: ['#eaa0a0', '#e09898'] },
  dronkeys: { body: 'critter', h: 0.7, variants: ['dronkey', 'dronkey', 'dronkey', 'dronkey'], cloth: ['#b06a4a', '#8a7a5a', '#c8a050', '#9a5a6a'], cloth2: ['#e0c8a0'], skins: ['#a08a74'] },
};
const ALIAS = { town: 'townsfolk', peasants: 'townsfolk', villagers: 'townsfolk', crowd: 'townsfolk', people: 'townsfolk', noble: 'nobles', court: 'nobles', guests: 'nobles', student: 'students', school: 'students', spectators: 'audience', villain: 'villains', pirate: 'pirates', knight: 'knights', soldiers: 'guards', army: 'knights', baby: 'babies', ogres: 'babies', critter: 'critters', animals: 'critters', woodland: 'critters', pig: 'pigs', dronkey: 'dronkeys' };

export const CROWD_ANIMS = ['idle', 'cheer', 'boo', 'panic', 'dance', 'sit', 'walk', 'clap', 'sit_cheer', 'sit_boo', 'cower', 'run', 'mourn', 'fight'];
const ANIM_ALIAS = { celebrate: 'cheer', cheer_once: 'cheer', laugh: 'cheer', laugh_loop: 'cheer', applause: 'clap', angry: 'boo', jeer: 'boo', heckle: 'boo', tantrum: 'boo', panic_run: 'panic', flee: 'panic', scream: 'panic', fear: 'cower', dance2: 'dance', dance_silly: 'dance', party: 'dance', listen: 'idle', talk: 'idle', stand: 'idle', sit_talk: 'sit', sit_eat: 'sit', march: 'walk', stroll: 'walk', sad: 'mourn', idle_sad: 'mourn', cry: 'mourn', fight_idle: 'fight', charge_run: 'run', sit_clap: 'sit_cheer', gasp: 'cower', startled: 'cower' };
const animId = a => { const i = CROWD_ANIMS.indexOf(ANIM_ALIAS[a] || a); return i < 0 ? 0 : i; };

// ---------------------------------------------------------------- geometry
// part ids
const BODY = 0, HEAD = 1, AL = 2, FL = 3, AR = 4, FR = 5, LL = 6, SL = 7, LR = 8, SR = 9, SKIRT = 10, TAIL = 11;
// tint slots
const FIX = 0, SKIN = 1, C1 = 2, C2 = 3, HAIR = 4;

class Kit {
  constructor(det) { this.M = new Model(1); this.M.bone('root', null, [0, 0, 0]); this.M.use(mat('cloth', '#ffffff')); this.A = []; this.det = det; this.part = 0; this.slot = 0; this.mask = 15; this.met = 0; }
  set(part, slot, c = '#ffffff', met = 0) { this.part = part; this.slot = slot; this.met = met; this.M.curC = col(c); return this; }
  only(mask, fn) { const o = this.mask; this.mask = mask; fn(); this.mask = o; }
  tag(b) { for (let i = b; i < this.M.nv; i++) this.A[i] = [this.part, this.slot, this.mask, this.met]; }
  n(k) { return Math.max(4, Math.round(k * this.det)); }
  // vertical loft: rows [[y, rx, rz, zc]]
  loft(rows, o = {}) { const b = this.M.nv, nu = this.n(o.nu || 8), cx = o.x || 0;
    this.M.grid(nu, rows.length - 1, (u, v, i, j) => { const [y, rx, rz = rx, zc = 0, dx = 0] = rows[j], a = lerp(o.a0 ?? -PI, o.a1 ?? PI, u); return { p: [cx + dx + Math.sin(a) * rx, y, zc + Math.cos(a) * rz], c: shade(this.M.curC, o.grad ? lerp(o.grad, 1, v) : 1) }; }, { wrap: o.a0 === undefined, cap0: o.cap0, cap1: o.cap1 }); this.tag(b); }
  ball(c, r, o = {}) { const b = this.M.nv; this.M.ball(c, r, { nu: this.n(o.nu || 8), nv: Math.max(3, Math.round((o.nv || 5) * this.det)), v0: o.v0, v1: o.v1, u0: o.u0, u1: o.u1, a0: o.a0, R: o.R, shape: o.shape }); this.tag(b); }
  limb(a, b_, r0, r1, o = {}) { const b = this.M.nv; this.M.tube([a, b_], [r0, r1], { nu: this.n(o.nu || 6), nv: 1, cap0: o.cap0 ?? true, cap1: o.cap1 ?? true }); this.tag(b); }
  tube(pts, r, o = {}) { const b = this.M.nv; this.M.tube(pts, r, { nu: this.n(o.nu || 5), nv: o.nv || 4, cap0: o.cap0, cap1: o.cap1, up: o.up }); this.tag(b); }
  box(c, s) { const b = this.M.nv, M = this.M; const [x, y, z] = c, [a, h, d] = s;
    const F = [[[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]];
    for (const f of F) { const i = f.map(q => M.v([x + q[0] * a, y + q[1] * h, z + q[2] * d])); M.quad(...i); } this.tag(b); }
  quad(p) { const b = this.M.nv, M = this.M; const i = p.map(q => M.v(q)); M.quad(...i); this.tag(b); }
}

function humanGeo(K, kind) {
  const V = kind.variants, has = (...names) => V.reduce((m, v, i) => m | (names.includes(v) ? 1 << i : 0), 0);
  const J = { hip: 0.92, neck: 1.46, sh: [0.2, 1.38], el: 1.1, knee: 0.5, lx: 0.1, H: 1.75 };
  const dress = has('woman', 'lady', 'witch', 'hooded', 'girl'), pants = 15 & ~dress, armor = has('knight', 'knightE', 'guard'), flesh = 15 & ~armor;
  const met = 0.8;
  const g = (mask, fn) => { if (mask) K.only(mask, fn); };
  // torso
  g(flesh & ~dress, () => { K.set(BODY, C1).loft([[0.78, 0.2, 0.14], [0.98, 0.165, 0.115], [1.22, 0.19, 0.125], [1.38, 0.2, 0.11], [1.46, 0.07, 0.07]], { grad: 0.8 }); K.set(BODY, FIX, '#3a2618').loft([[0.95, 0.175, 0.125], [1.02, 0.175, 0.125]]); });
  g(dress, () => { K.set(BODY, C1).loft([[0.9, 0.17, 0.13], [1.05, 0.125, 0.1], [1.25, 0.16, 0.125, 0.01], [1.38, 0.17, 0.1], [1.45, 0.06, 0.06]]);
    const long = dress & ~has('girl'), short = has('girl');
    g(long, () => { K.set(SKIRT, C1).loft([[0.04, has('lady') ? 0.46 : 0.36, has('lady') ? 0.42 : 0.33], [0.5, 0.28, 0.25], [0.85, 0.2, 0.16], [1.04, 0.13, 0.105]], { grad: 0.7, nu: 10 }); K.set(SKIRT, C2).loft([[0.04, (has('lady') ? 0.46 : 0.36) + 0.01, (has('lady') ? 0.42 : 0.33) + 0.01], [0.12, (has('lady') ? 0.46 : 0.36) - 0.01, (has('lady') ? 0.42 : 0.33) - 0.01]], { nu: 10 }); });
    g(short, () => { K.set(SKIRT, C2, '#8a8a8a').loft([[0.5, 0.3, 0.27], [1.04, 0.13, 0.105]], { grad: 0.7 }); }); });
  g(armor, () => { K.set(BODY, C1, '#ffffff', met).loft([[0.8, 0.21, 0.15], [1.0, 0.17, 0.13], [1.25, 0.22, 0.16], [1.4, 0.22, 0.13], [1.48, 0.08, 0.08]], { grad: 0.75 }); K.set(BODY, C2).loft([[0.6, 0.24, 0.19], [1.0, 0.185, 0.15], [1.3, 0.225, 0.175]], { a0: -0.7, a1: 0.7, nu: 4 }); K.set(BODY, C2).loft([[0.6, 0.24, 0.19], [1.0, 0.185, 0.15], [1.3, 0.225, 0.175]], { a0: PI - 0.7, a1: PI + 0.7, nu: 4 }); });
  // accents
  g(has('lord', 'lord2'), () => { K.set(BODY, FIX, '#e8e4dc').loft([[1.33, 0.27, 0.17], [1.42, 0.24, 0.16], [1.5, 0.09, 0.09]]); K.set(BODY, C2).loft([[0.76, 0.215, 0.155], [0.83, 0.205, 0.148]]); K.set(BODY, C2).box([0, 1.15, 0.125], [0.03, 0.16, 0.012]); });
  g(has('lord2', 'knightE', 'captain'), () => { K.set(BODY, C2, '#909090').loft([[0.3, 0.36, 0.26, -0.06], [1.4, 0.23, 0.15, -0.02]], { a0: PI - 1.2, a1: PI + 1.2, nu: 5 }); K.loft([[1.4, 0.22, 0.14, -0.02], [0.3, 0.35, 0.25, -0.06]], { a0: PI - 1.2, a1: PI + 1.2, nu: 5 }); });
  g(has('lady'), () => { K.set(BODY, C2).loft([[1.3, 0.17, 0.135, 0.01], [1.36, 0.175, 0.125]]); K.set(BODY, C2).loft([[1.02, 0.135, 0.11], [1.08, 0.135, 0.11]]); });
  g(has('woman', 'hooded'), () => { K.set(SKIRT, C2).loft([[0.3, 0.335, 0.31], [1.04, 0.14, 0.12]], { a0: -0.8, a1: 0.8, nu: 4 }); });
  g(has('boy', 'girl', 'jock'), () => { K.set(BODY, C2).loft([[1.36, 0.19, 0.13], [1.47, 0.08, 0.08]]); K.box([0.08, 1.27, 0.125], [0.035, 0.04, 0.012]); });
  g(has('jock', 'brute'), () => { K.set(BODY, C1).loft([[1.15, 0.22, 0.15], [1.36, 0.27, 0.15], [1.47, 0.1, 0.1]]); });
  g(has('brute', 'thug'), () => { K.set(BODY, C2).loft([[1.3, 0.26, 0.17], [1.42, 0.24, 0.16], [1.5, 0.1, 0.1]]); });
  g(has('pirate', 'pirate2'), () => { K.set(BODY, FIX, '#e8e0d0'); for (let i = 0; i < 3; i++) K.loft([[1.06 + i * 0.1, 0.185 + i * 0.008, 0.13], [1.1 + i * 0.1, 0.19 + i * 0.008, 0.132]]); K.set(BODY, C2).loft([[0.93, 0.185, 0.135], [1.04, 0.185, 0.135]]); });
  g(has('captain'), () => { K.set(SKIRT, C1).loft([[0.45, 0.3, 0.24], [1.0, 0.18, 0.13]], { a0: 0.4, a1: TAU - 0.4 }); K.set(BODY, FIX, '#d8b050', 0.6).box([0, 1.2, 0.13], [0.05, 0.15, 0.01]); });
  g(has('man', 'capped'), () => { K.set(BODY, C2).loft([[1.3, 0.2, 0.135], [1.4, 0.2, 0.12], [1.48, 0.08, 0.08]]); });
  // neck & head
  g(flesh, () => { K.set(HEAD, SKIN, '#d0d0d0').loft([[1.42, 0.055], [1.54, 0.05]], { nu: 6 }); K.set(HEAD, SKIN).ball([0, 1.62, 0.01], [0.105, 0.13, 0.12], { nu: 9, nv: 6 });
    K.set(HEAD, SKIN, '#e8d8d0').limb([0, 1.62, 0.11], [0, 1.595, 0.15], 0.022, 0.012, { nu: 4 });
    K.set(HEAD, FIX, '#1a1210'); for (const k of [1, -1]) K.quad([[k * 0.04 - 0.016, 1.625, 0.123], [k * 0.04 + 0.016, 1.625, 0.123], [k * 0.04 + 0.016, 1.65, 0.12], [k * 0.04 - 0.016, 1.65, 0.12]]);
    K.set(HEAD, FIX, '#6a2a24').quad([[-0.03, 1.555, 0.115], [0.03, 1.555, 0.115], [0.03, 1.57, 0.12], [-0.03, 1.57, 0.12]]);
    K.set(HEAD, HAIR).ball([0, 1.645, -0.005], [0.118, 0.125, 0.13], { v0: -0.1, nu: 9, nv: 4, shape: d => [d[0] * 0.12, d[1] * 0.125 - (d[2] < 0.3 ? 0.06 * (0.3 - d[2]) * (1 - d[1]) : 0.02 * d[2] * (1 - d[1])), d[2] * 0.132] }); });
  g(has('woman', 'girl', 'witch', 'pirate2'), () => K.set(HEAD, HAIR).loft([[1.36, 0.13, 0.06, -0.1], [1.55, 0.125, 0.09, -0.06], [1.68, 0.11, 0.1, -0.03]], { grad: 0.8 }));
  g(has('lady'), () => { K.set(HEAD, HAIR).ball([0, 1.78, -0.03], [0.1, 0.1, 0.1], { nu: 7, nv: 4 }); K.set(HEAD, FIX, '#e0b040', 0.8).loft([[1.7, 0.115, 0.125], [1.75, 0.12, 0.13]]); });
  g(has('lord'), () => { K.set(HEAD, C2).loft([[1.69, 0.12, 0.13], [1.74, 0.19, 0.19], [1.79, 0.14, 0.14], [1.81, 0.01, 0.01]]); K.set(HEAD, FIX, '#f0f0f0').limb([0.1, 1.76, 0], [0.22, 1.95, -0.1], 0.03, 0.005, { nu: 4 }); });
  g(has('lord2'), () => K.set(HEAD, FIX, '#e0b040', 0.8).loft([[1.7, 0.115, 0.125], [1.78, 0.13, 0.14]]));
  g(has('capped'), () => K.set(HEAD, C2, '#b0b0b0').loft([[1.68, 0.13, 0.14], [1.76, 0.13, 0.14], [1.84, 0.06, 0.08, -0.08], [1.82, 0.01, 0.01, -0.2]]));
  g(has('hooded'), () => { K.set(HEAD, FIX, '#e4dcc8').ball([0, 1.66, -0.05], [0.13, 0.14, 0.14], { nu: 8, nv: 5 }); });
  g(has('witch'), () => { K.set(HEAD, FIX, '#2a2030').loft([[1.7, 0.3], [1.72, 0.13], [1.9, 0.08, 0.08, -0.03], [2.08, 0.01, 0.01, -0.14]], { nu: 10, cap0: true }); });
  g(has('pirate'), () => { K.set(HEAD, C2).ball([0, 1.66, 0], [0.125, 0.12, 0.137], { v0: 0, nu: 8, nv: 3 }); K.limb([0, 1.66, -0.13], [0.04, 1.5, -0.2], 0.04, 0.01, { nu: 4 }); });
  g(has('pirate2', 'captain'), () => { K.set(HEAD, FIX, '#1e1a18').loft([[1.7, 0.13, 0.14], [1.8, 0.24, 0.2], [1.74, 0.13, 0.14], [1.86, 0.1, 0.11], [1.88, 0.01, 0.01]], { nu: 6 }); });
  g(has('brute', 'pirate'), () => K.set(HEAD, HAIR).ball([0, 1.54, 0.06], [0.09, 0.08, 0.08], { nu: 6, nv: 4 }));
  g(has('thug'), () => K.set(HEAD, FIX, '#2a2420').ball([0, 1.65, -0.05], [0.14, 0.16, 0.15], { nu: 8, nv: 5 }));
  g(has('knight', 'knightE'), () => { K.set(HEAD, C1, '#ffffff', met).loft([[1.46, 0.1, 0.11], [1.6, 0.13, 0.15, 0.01], [1.72, 0.12, 0.13], [1.8, 0.03, 0.03]], { cap1: true }); K.set(HEAD, FIX, has('knightE') ? '#ff5020' : '#101010').box([0, 1.65, 0.135], [0.09, 0.014, 0.02]);
    g(has('knight'), () => K.set(HEAD, C2).tube([[0, 1.78, 0.02], [0, 1.92, -0.05], [0, 1.85, -0.22]], [0.03, 0.06, 0.01]));
    g(has('knightE'), () => { K.set(HEAD, FIX, '#c8b898'); for (const k of [1, -1]) K.tube([[k * 0.1, 1.7, 0], [k * 0.22, 1.75, 0], [k * 0.24, 1.92, 0.03]], [0.04, 0.03, 0.005], { nu: 4, nv: 3 }); }); });
  g(has('guard'), () => { K.set(HEAD, SKIN).ball([0, 1.6, 0.01], [0.1, 0.13, 0.115], { nu: 7, nv: 4 }); K.set(HEAD, C1, '#ffffff', met).loft([[1.66, 0.2, 0.21], [1.7, 0.13, 0.14], [1.8, 0.08, 0.09], [1.84, 0.01, 0.01]], { cap0: true }); K.set(HEAD, C1, '#b0b0b0', 0.5).loft([[1.42, 0.14, 0.13], [1.6, 0.115, 0.12, -0.02], [1.68, 0.12, 0.13]], { a0: 0.9, a1: TAU - 0.9 }); });
  // arms
  for (const [k, A, F] of [[1, AL, FL], [-1, AR, FR]]) {
    const x = J.sh[0] * k;
    for (const [mask, m] of [[flesh, 0], [armor, met]]) g(mask, () => {
      K.set(A, C1, '#f0f0f0', m).ball([x, J.sh[1], 0], m ? 0.11 : 0.07, { nu: 6, nv: 4 }); K.limb([x, J.sh[1], 0], [x, J.el, 0], 0.058, 0.046, { cap0: false });
      K.set(F, C1, '#e8e8e8', m).limb([x, J.el + 0.02, 0], [x, J.el - 0.24, 0], 0.046, 0.036);
      if (m) K.set(F, C1, '#a0a0a0', m); else K.set(F, SKIN); K.ball([x, J.el - 0.3, 0.005], [0.035, 0.06, 0.045], { nu: 5, nv: 3 }); });
    g(has('lord', 'lady', 'lord2'), () => K.set(A, C2).ball([x * 1.05, J.sh[1] - 0.06, 0], [0.09, 0.11, 0.09], { nu: 6, nv: 4 }));
  }
  // props in the right hand
  const hx = -J.sh[0], hy = J.el - 0.3;
  g(has('guard'), () => { K.set(BODY, FIX, '#5a3a20').limb([hx - 0.08, 0.05, 0.12], [hx - 0.08, 2.2, 0.12], 0.018, 0.018, { nu: 4 }); K.set(BODY, FIX, '#c0c4cc', 0.8).limb([hx - 0.08, 2.2, 0.12], [hx - 0.08, 2.45, 0.12], 0.04, 0.003, { nu: 4 }); });
  g(has('pirate', 'knightE', 'thug'), () => K.set(FR, FIX, '#c8ccd4', 0.8).box([hx, hy, 0.4], [0.008, 0.025, 0.35]));
  g(has('knight'), () => K.set(FL, C2).loft([[J.el - 0.45, 0.02, 0.02], [J.el - 0.2, 0.03, 0.2], [J.el + 0.1, 0.03, 0.22]], { x: -hx + 0.07, nu: 6, cap1: true }));
  // legs
  for (const [k, L, S] of [[1, LL, SL], [-1, LR, SR]]) {
    const x = J.lx * k;
    for (const [mask, slot, c, m] of [[pants & flesh, FIX, '#4a3e34', 0], [armor, C1, '#d0d0d0', met], [has('girl'), FIX, '#3a2a2a', 0]]) g(mask, () => {
      K.set(L, slot, c, m).limb([x, J.hip + 0.02, 0], [x, J.knee, 0], 0.085, 0.062, { cap0: false });
      K.set(S, slot, c, m).limb([x, J.knee + 0.02, 0], [x, 0.3, 0], 0.062, 0.052, { cap1: false });
      if (!m) K.set(S, FIX, '#2e2018'); K.limb([x, 0.36, 0], [x, 0.05, 0], 0.064, 0.05, { cap1: false });
      K.ball([x, 0.05, 0.06], [0.055, 0.05, 0.13], { nu: 6, nv: 3 }); });
  }
  return J;
}

function babyGeo(K, kind) {
  const pig = kind.variants[0] === 'pig', V = kind.variants, has = n => V.reduce((m, v, i) => m | (v === n ? 1 << i : 0), 0);
  const J = { hip: 0.14, neck: 0.3, sh: [0.085, 0.27], el: 0.21, knee: 0.08, lx: 0.05, H: 0.5 };
  K.set(BODY, pig ? C1 : SKIN).ball([0, 0.21, 0.005], [0.1, 0.11, 0.09], { nu: 9, nv: 6 });
  K.set(BODY, pig ? C2 : C1).ball([0, 0.15, 0], [0.1, 0.07, 0.092], { nu: 9, nv: 4 });
  K.set(HEAD, SKIN).ball([0, 0.385, 0.01], [0.115, 0.11, 0.105], { nu: 10, nv: 6 });
  for (const k of [1, -1]) {
    K.set(HEAD, FIX, '#f4f0e8').ball([k * 0.042, 0.4, 0.1], 0.022, { nu: 6, nv: 3 }); K.set(HEAD, FIX, '#1a2030').ball([k * 0.042, 0.4, 0.118], 0.012, { nu: 5, nv: 3 });
    K.set(HEAD, SKIN, '#f0e0d0');
    if (pig) K.limb([k * 0.07, 0.46, 0], [k * 0.12, 0.52, 0.02], 0.03, 0.005, { nu: 4 }); else K.limb([k * 0.1, 0.42, 0], [k * 0.16, 0.46, 0], 0.012, 0.025, { nu: 5 });
  }
  K.set(HEAD, SKIN, '#f0d8d0').ball([0, 0.37, 0.115], pig ? [0.04, 0.03, 0.03] : [0.02, 0.016, 0.018], { nu: 6, nv: 3 });
  K.set(HEAD, FIX, '#5a2020').quad([[-0.025, 0.335, 0.103], [0.025, 0.335, 0.103], [0.025, 0.347, 0.108], [-0.025, 0.347, 0.108]]);
  if (pig) K.set(HEAD, C2).loft([[0.47, 0.08], [0.51, 0.07], [0.52, 0.01]]);
  else { K.only(has('b1'), () => K.set(HEAD, FIX, '#7a3a18').ball([0, 0.49, 0.02], [0.03, 0.025, 0.03], { nu: 5, nv: 3 })); K.only(has('b2'), () => { K.set(HEAD, FIX, '#8a3a18').ball([0, 0.5, 0], 0.025, { nu: 5, nv: 3 }); K.set(HEAD, FIX, '#f080b0').ball([0, 0.5, 0.03], [0.04, 0.018, 0.012], { nu: 5, nv: 3 }); }); }
  for (const [k, A, F, L, S] of [[1, AL, FL, LL, SL], [-1, AR, FR, LR, SR]]) {
    const x = J.sh[0] * k; K.set(A, pig ? C1 : SKIN).limb([x, J.sh[1] + 0.01, 0], [x, J.el, 0], 0.03, 0.026); K.set(F, SKIN).limb([x, J.el + 0.01, 0], [x, J.el - 0.06, 0], 0.026, 0.026); K.ball([x, J.el - 0.065, 0], 0.028, { nu: 5, nv: 3 });
    const lx = J.lx * k; K.set(L, pig ? C2 : SKIN).limb([lx, J.hip + 0.01, 0], [lx, J.knee, 0], 0.04, 0.034); K.set(S, SKIN).limb([lx, J.knee + 0.01, 0], [lx, 0.02, 0], 0.034, 0.03); K.ball([lx, 0.02, 0.02], [0.032, 0.022, 0.045], { nu: 5, nv: 3 });
  }
  return J;
}

function critterGeo(K, kind) {
  const V = kind.variants, has = n => V.reduce((m, v, i) => m | (v === n ? 1 << i : 0), 0);
  const J = { hip: 0.16, neck: 0.2, sh: [0.05, 0.14], el: 0.07, knee: 0.07, lx: 0.06, H: 0.4, fz: 0.1, bz: -0.1 };
  K.set(BODY, C1).ball([0, 0.17, 0], [0.1, 0.1, 0.17], { nu: 8, nv: 6 });
  K.set(BODY, C2).ball([0, 0.14, 0.03], [0.085, 0.075, 0.14], { nu: 7, nv: 4 });
  K.set(HEAD, C1).ball([0, 0.27, 0.17], [0.08, 0.075, 0.085], { nu: 8, nv: 5 });
  K.set(HEAD, C2).ball([0, 0.25, 0.24], [0.04, 0.032, 0.04], { nu: 6, nv: 3 });
  K.set(HEAD, FIX, '#201818').ball([0, 0.265, 0.28], 0.013, { nu: 4, nv: 3 });
  for (const k of [1, -1]) { K.set(HEAD, FIX, '#100c0a').ball([k * 0.04, 0.29, 0.235], 0.015, { nu: 5, nv: 3 }); K.set(HEAD, C1);
    const o = (n, f) => { if (has(n)) K.only(has(n), f); };
    o('rabbit', () => K.ball([k * 0.035, 0.42, 0.14], [0.022, 0.1, 0.012], { nu: 5, nv: 4 }));
    o('squirrel', () => K.limb([k * 0.045, 0.32, 0.15], [k * 0.06, 0.39, 0.15], 0.022, 0.004, { nu: 4 }));
    o('fawn', () => K.limb([k * 0.05, 0.31, 0.15], [k * 0.14, 0.36, 0.14], 0.025, 0.008, { nu: 4 }));
    o('raccoon', () => { K.limb([k * 0.05, 0.32, 0.15], [k * 0.07, 0.37, 0.15], 0.025, 0.008, { nu: 4 }); K.set(HEAD, FIX, '#26221f').ball([k * 0.04, 0.285, 0.225], [0.03, 0.022, 0.02], { nu: 5, nv: 3 }); });
    o('dronkey', () => { K.limb([k * 0.04, 0.32, 0.15], [k * 0.08, 0.46, 0.13], 0.025, 0.01, { nu: 4 }); K.set(BODY, C2, '#c0a0a0'); K.quad([[k * 0.05, 0.25, 0.05], [k * 0.25, 0.36, 0.0], [k * 0.22, 0.26, -0.1], [k * 0.05, 0.24, -0.06]]); K.quad([[k * 0.05, 0.24, -0.06], [k * 0.22, 0.26, -0.1], [k * 0.25, 0.36, 0.0], [k * 0.05, 0.25, 0.05]]); });
  }
  const o = (n, f) => { if (has(n)) K.only(has(n), f); };
  o('rabbit', () => K.set(TAIL, C2).ball([0, 0.17, -0.18], 0.04, { nu: 5, nv: 3 }));
  o('fawn', () => K.set(TAIL, C2).ball([0, 0.22, -0.17], 0.025, { nu: 5, nv: 3 }));
  o('squirrel', () => K.set(TAIL, C1).tube([[0, 0.15, -0.14], [0, 0.22, -0.28], [0, 0.4, -0.26], [0, 0.44, -0.16]], [0.03, 0.07, 0.07, 0.02], { nv: 6, nu: 6 }));
  o('raccoon', () => K.set(TAIL, C1, '#a0a0a0').tube([[0, 0.17, -0.14], [0, 0.15, -0.28], [0, 0.2, -0.4]], [0.03, 0.05, 0.02], { nu: 6 }));
  o('dronkey', () => K.set(TAIL, C1).tube([[0, 0.17, -0.14], [0, 0.12, -0.3], [0, 0.15, -0.42]], [0.04, 0.02, 0.005], { nu: 5 }));
  for (const [k, A, F, L, S] of [[1, AL, FL, LL, SL], [-1, AR, FR, LR, SR]]) {
    K.set(A, C1, '#e0e0e0').limb([k * 0.05, 0.15, 0.1], [k * 0.05, 0.0, 0.11], 0.028, 0.022, { nu: 5 });
    K.set(L, C1, '#e0e0e0').limb([k * 0.06, 0.15, -0.1], [k * 0.06, 0.0, -0.1], 0.04, 0.025, { nu: 5 });
  }
  return J;
}

const geoCache = new Map();
function crowdGeo(name, det) {
  const key = name + det; let e = geoCache.get(key); if (e) return e;
  const kind = CROWD_KINDS[name], K = new Kit(det);
  const J = (kind.body === 'baby' ? babyGeo : kind.body === 'critter' ? critterGeo : humanGeo)(K, kind);
  const m = K.M.pack(), n = m.pos.length / 3, g = new THREE.BufferGeometry(), A = new Float32Array(n * 4), C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { A.set(K.A[i] || [0, 0, 15, 0], i * 4); for (let c = 0; c < 3; c++) C[i * 3 + c] = K.M.C[i * 3 + c]; }
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3));
  g.setAttribute('aCCol', new THREE.BufferAttribute(C, 3)); g.setAttribute('aPart', new THREE.BufferAttribute(A, 4)); g.setIndex(new THREE.BufferAttribute(m.index, 1));
  // index lists per variant, for crowds large enough to draw each variant separately
  const per = [0, 1, 2, 3].map(v => { const L = []; for (let i = 0; i < m.index.length; i += 3) if (A[m.index[i] * 4 + 2] & (1 << v)) L.push(m.index[i], m.index[i + 1], m.index[i + 2]); return new THREE.BufferAttribute(new m.index.constructor(L), 1); });
  e = { g, J, tris: m.index.length / 3, per, avg: per.reduce((t, x) => t + x.count, 0) / 12 }; geoCache.set(key, e); return e;
}

// ---------------------------------------------------------------- shader
const f = v => v.toFixed(4);
function glsl(J, critter) {
  return /* glsl */`
attribute vec3 aCCol; attribute vec4 aPart; attribute vec4 aInst; attribute vec3 aT1; attribute vec3 aT2; attribute vec3 aT3; attribute vec4 aT4;
uniform float uCT; uniform vec4 uCA; // anim, prev anim, blend, seat
varying vec3 vCCol; varying float vCMet;
mat3 cRX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 cRY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 cRZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
// pose: body (lean, twist, roll, lift), head (pitch, yaw), arm (raise fwd, raise out, elbow, unused) per side, legs (L, R, kneeL, kneeR)
struct CP { vec4 b; vec2 h; vec3 l; vec3 r; vec4 g; float sx; float drop; };
#define CS ${f(J.H / 1.75)}
CP cPose(float an, float t, float sd) {
  CP p; p.b = vec4(0.); p.h = vec2(0.); p.l = vec3(0.05, 0.1, 0.15); p.r = p.l; p.g = vec4(0.); p.sx = 0.; p.drop = 0.;
  float ph = sd * 6.283, sp = 0.85 + 0.3 * fract(sd * 7.13), v = fract(sd * 3.71);
  int a = int(an + 0.5);
  bool sit = a == 5 || a == 8 || a == 9;
  if (a == 0 || a == 5) { p.h = vec2(0.05 * sin(t * 0.7 + ph), 0.45 * sin(t * 0.31 * sp + ph) * sin(t * 0.17 + ph * 2.)); p.b.z = 0.02 * sin(t * 0.8 + ph); p.b.w = 0.004 * sin(t * 1.7 + ph);
    if (v > 0.7 && a == 0) { p.l = vec3(0.3, 0.0, 1.5); p.r = vec3(0.3, -0.1, 1.5); } else if (v < 0.2) { p.r = vec3(0.5 + 0.1 * sin(t * 2. + ph), 0.15, 1.2); } }
  if (a == 1 || a == 8) { float w = t * 7. * sp + ph; float j = abs(sin(w * 0.5));
    if (v < 0.6 || a == 8) { p.l = vec3(0.2, 2.5 + 0.25 * sin(w), 0.3); p.r = vec3(0.2, 2.5 + 0.25 * sin(w + 1.), 0.3); } else { p.r = vec3(2.6 + 0.3 * sin(w), 0.2, 0.4 + 0.4 * sin(w)); p.l = vec3(0.3, 0.2, 1.2); }
    p.b.w = a == 1 ? j * 0.12 * step(0.3, v) : j * 0.02; p.b.x = -0.08; p.h.x = -0.2; p.b.z = 0.05 * sin(w * 0.5); }
  if (a == 2 || a == 9) { float w = t * 8. * sp + ph; p.b.x = 0.15; p.h.x = -0.1; p.h.y = 0.3 * sin(w * 0.6);
    if (v < 0.5) { p.r = vec3(1.6 + 0.5 * sin(w), 0.1, 0.9 + 0.5 * sin(w + 1.)); p.l = vec3(0.2, 0.3, 1.3); } else { p.r = vec3(1.3, 0.1 + 0.1 * sin(w), 0.1); p.l = vec3(1.2, 0.2, 0.2 + 0.3 * sin(w)); } p.b.y = 0.15 * sin(w * 0.5); }
  if (a == 3) { float w = t * 13. * sp + ph; p.l = vec3(0.3 * sin(w), 2.3 + 0.4 * sin(w * 1.3), 0.4); p.r = vec3(0.3 * cos(w), 2.3 + 0.4 * cos(w * 1.1), 0.4); p.b.w = abs(sin(w * 0.7)) * 0.1; p.b.y = 0.6 * sin(t * 2.3 + ph); p.g = vec4(0.5 * sin(w * 0.7), -0.5 * sin(w * 0.7), 0.6, 0.6); p.h.y = 0.5 * sin(w * 0.4); p.sx = 0.1 * sin(t * 3. + ph); }
  if (a == 4) { float w = t * 5.5 + ph * 0.3; p.b.z = 0.12 * sin(w); p.sx = 0.08 * sin(w); p.b.w = abs(sin(w)) * 0.06; p.b.y = 0.4 * sin(w * 0.5 + ph);
    if (v < 0.4) { p.l = vec3(0.6, 1.2 + 0.9 * sin(w), 0.8); p.r = vec3(0.6, 1.2 - 0.9 * sin(w), 0.8); } else if (v < 0.75) { p.l = vec3(0.5 + 0.5 * sin(w), 0.3, 1.5); p.r = vec3(0.5 - 0.5 * sin(w), 0.3, 1.5); } else { p.l = vec3(0.1, 2.6, 0.5 + 0.4 * sin(w)); p.r = vec3(0.1, 2.6, 0.5 - 0.4 * sin(w)); }
    p.g = vec4(max(0., sin(w)) * 0.5, max(0., -sin(w)) * 0.5, max(0., sin(w)) * 0.7, max(0., -sin(w)) * 0.7); p.h.x = 0.1 * sin(w * 2.); }
  if (a == 6 || a == 11) { float rn = a == 11 ? 1. : 0.; float w = t * mix(6., 11., rn) * sp + ph; float s = sin(w), am = mix(0.45, 0.8, rn);
    p.g = vec4(s * am, -s * am, max(0., -cos(w)) * am * 1.5, max(0., cos(w)) * am * 1.5); p.l = vec3(-s * am, 0.1, 0.2 + rn * 1.2); p.r = vec3(s * am, 0.1, 0.2 + rn * 1.2); p.b.w = abs(cos(w)) * 0.03 * (1. + rn) - 0.02; p.b.x = 0.05 + rn * 0.2; p.b.y = 0.1 * s; }
  if (a == 7) { float w = abs(sin(t * 9. * sp + ph)); p.l = vec3(0.9, -0.25 + 0.3 * w, 0.9); p.r = p.l; p.h.x = -0.05; }
  if (a == 10) { float w = sin(t * 25. + ph) * 0.02; p.b.x = 0.5; p.drop = -0.3 * CS; p.b.w = w; p.g = vec4(1.1, 1.1, 1.9, 1.9); p.l = vec3(2.2, 0.1, 1.6); p.r = p.l; p.h.x = 0.3; }
  if (a == 12) { p.b.x = 0.12; p.h.x = 0.45 + 0.03 * sin(t + ph); p.l = vec3(0.25, -0.12, 0.5); p.r = p.l; }
  if (a == 13) { float w = t * 6. * sp + ph; p.b.x = 0.15; p.b.w = -0.08 + 0.03 * sin(w); p.g = vec4(0.35, -0.35, 0.4, 0.4); p.l = vec3(1.0 + 0.4 * max(0., sin(w)), 0.2, 1.3 - max(0., sin(w))); p.r = vec3(1.0 + 0.4 * max(0., -sin(w)), 0.2, 1.3 - max(0., -sin(w))); p.b.y = 0.3 * sin(w); }
  if (sit) { p.g = vec4(1.5, 1.5, 1.5, 1.5); p.drop = uCA.w + ${f(J.hip * 0.1)} - ${f(J.hip)}; if (a == 5) { p.l = vec3(0.35, 0.1, 0.9); p.r = p.l; } }
  return p;
}
CP cMix(CP a, CP b, float k) { CP p; p.b = mix(a.b, b.b, k); p.h = mix(a.h, b.h, k); p.l = mix(a.l, b.l, k); p.r = mix(a.r, b.r, k); p.g = mix(a.g, b.g, k); p.sx = mix(a.sx, b.sx, k); p.drop = mix(a.drop, b.drop, k); return p; }
void cSkin(inout vec3 P, inout vec3 N) {
  int part = int(aPart.x + 0.5);
  int mask = int(aPart.z + 0.5), vr = int(aInst.y + 0.5);
  if (((mask >> vr) & 1) == 0) { P = vec3(0.); return; }
  float sd = aInst.x, an = aInst.z >= 0. ? aInst.z : uCA.x;
  float k = clamp(uCA.z * 1.6 - fract(sd * 5.3) * 0.6, 0., 1.); k = k * k * (3. - 2. * k);
  CP c = cPose(an, uCT, sd);
  if (k < 1. && aInst.z < 0.) c = cMix(cPose(uCA.y, uCT, sd), c, k);
  float side = (part == 2 || part == 3 || part == 6 || part == 7) ? 1. : -1.;
  ${critter ? `
  float S = ${f(J.H / 1.75)};
  vec3 hip = vec3(0., ${f(J.hip)}, ${f(J.bz)});
  float hop = max(c.b.w, 0.) * S * 2.5 + (c.drop < -0.01 ? -0.04 : 0.);
  mat3 R = mat3(1.);
  if (part == 1) { vec3 o = vec3(0., ${f(J.neck)}, 0.12); R = cRY(c.h.y) * cRX(c.h.x); P = R * (P - o) + o; N = R * N; }
  else if (part == 2 || part == 4) { vec3 o = vec3(0., ${f(J.sh[1])}, ${f(J.fz)}); R = cRX(-(side > 0. ? c.g.x : c.g.y) * 0.8 - min(c.l.x, 1.) * 0.2); P = R * (P - o) + o; N = R * N; }
  else if (part == 6 || part == 8) { vec3 o = vec3(0., ${f(J.sh[1])}, ${f(J.bz)}); R = cRX(-(side > 0. ? c.g.y : c.g.x) * 0.8); P = R * (P - o) + o; N = R * N; }
  else if (part == 11) { vec3 o = vec3(0., 0.17, -0.15); R = cRY(0.3 * sin(uCT * 5. + sd * 20.)); P = R * (P - o) + o; N = R * N; }
  float rear = clamp(c.l.y - 0.5, 0., 1.) * 0.6 + (c.g.z > 1.4 && c.g.x > 1.4 ? 0.7 : 0.);
  if (part != 6 && part != 8) { R = cRX(-rear); P = R * (P - hip) + hip; N = R * N; }
  R = cRY(c.b.y) * cRZ(c.b.z); P = R * P; N = R * N;
  P += vec3(c.sx * S * 2., hop, 0.);
  ` : `
  float S = ${f(J.H / 1.75)};
  vec3 hip = vec3(0., ${f(J.hip)}, 0.);
  mat3 B = cRY(c.b.y) * cRX(c.b.x) * cRZ(c.b.z);
  if (part >= 6 && part <= 9) {
    vec3 o = vec3(side * ${f(J.lx)}, ${f(J.hip)}, 0.), kn = vec3(o.x, ${f(J.knee)}, 0.);
    float th = side > 0. ? c.g.x : c.g.y, kb = side > 0. ? c.g.z : c.g.w;
    mat3 R = cRX(-th);
    if (part == 7 || part == 9) { mat3 K = cRX(kb); P = K * (P - kn) + kn; N = K * N; }
    P = R * (P - o) + o; N = R * N;
  } else if (part == 10) {
    float th = (c.g.x + c.g.y) * 0.5, kb = (c.g.z + c.g.w) * 0.5, d = clamp((${f(J.hip)} - P.y) / ${f(J.hip)}, 0., 1.);
    float sw = (c.g.x - c.g.y) * 0.25 * clamp(P.x / ${f(J.lx * 2)}, -1., 1.);
    vec3 kn = vec3(0., ${f(J.knee)}, 0.);
    if (P.y < kn.y) { mat3 K = cRX(kb); P = K * (P - kn) + kn; N = K * N; }
    mat3 R = cRX(-(th + sw) * smoothstep(0., 0.25, d + 0.05)); P = R * (P - hip) + hip; N = R * N;
  } else {
    if (part == 1) { vec3 o = vec3(0., ${f(J.neck)}, 0.); mat3 R = cRY(c.h.y) * cRX(c.h.x); P = R * (P - o) + o; N = R * N; }
    else if (part >= 2) {
      vec3 a = side > 0. ? c.l : c.r; vec3 o = vec3(side * ${f(J.sh[0])}, ${f(J.sh[1])}, 0.), e = vec3(o.x, ${f(J.el)}, 0.);
      if (part == 3 || part == 5) { mat3 K = cRX(-a.z); P = K * (P - e) + e; N = K * N; }
      mat3 R = cRX(-a.x) * cRZ(side * a.y); P = R * (P - o) + o; N = R * N;
    }
    P = B * (P - hip) + hip; N = B * N;
  }
  P += vec3(c.sx * S, c.b.w * S + c.drop, 0.);
  `}
  P *= aInst.w;
}`;
}

function crowdMaterial(R, J, critter, U, kind) {
  const src = glsl(J, critter);
  let m = new THREE.MeshStandardMaterial({ roughness: kind.sheen ? 0.6 : 0.82, metalness: 0 });
  m.name = 'crowd';
  if (R?.shade) { try { m = R.shade(m, { kind: 'cloth', character: true, wear: 0, grime: 0 }) || m; } catch (e) { console.warn('crowd shade', e); } }
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m), hasPrev = prev && prev !== THREE.Material.prototype.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (hasPrev) prev.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', () => '#include <common>\n' + src + '\nvec3 cP;')
      .replace('#include <beginnormal_vertex>', () => `#include <beginnormal_vertex>\ncP = position; cSkin(cP, objectNormal);
        { int s = int(aPart.y + 0.5); vec3 t = s == 1 ? aT3 : s == 2 ? aT1 : s == 3 ? aT2 : s == 4 ? aT4.rgb : vec3(1.); vCCol = aCCol * t; vCMet = aPart.w; }`)
      .replace('#include <begin_vertex>', () => '#include <begin_vertex>\ntransformed = cP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCCol; varying float vCMet;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vCCol;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.38, vCMet);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vCMet;');
  };
  const key = 'crowd1' + (critter ? 'c' : '') + J.H;
  m.customProgramCacheKey = () => key + (hasPrev && prevKey ? prevKey() : '');
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', () => '#include <common>\n' + src).replace('#include <begin_vertex>', () => '#include <begin_vertex>\n{ vec3 nn = vec3(0., 1., 0.); cSkin(transformed, nn); }'); };
  d.customProgramCacheKey = () => key + 'd';
  return { m, d };
}

// ---------------------------------------------------------------- crowd
// o: {kind, anim, area:[x0,z0,x1,z1], y, yaw, seed, seat, scale, spots:[[x,y,z,yaw]], scaled, shadows, roam, ground, face, staySeated, colors, colors2}
export function createCrowd(R, n, o = {}) {
  n = Math.max(0, Math.floor(n || 0));
  const name = CROWD_KINDS[o.kind] ? o.kind : ALIAS[o.kind] || (/bab/.test(o.kind) ? 'babies' : /crit|animal/.test(o.kind) ? 'critters' : 'townsfolk');
  const kind = CROWD_KINDS[name], q = R?.q || {}, qc = clamp(q.crowd ?? 1, 0.1, 1.5);
  // Thin the drawn members on weaker devices. `count` stays n so callers may address every index.
  const keep = o.scaled || o.fixed ? 1 : o.area ? Math.min(1, qc) : qc >= 1 ? 1 : lerp(0.55, 1, qc);
  const cap = Math.max(1, n), drawn = n === 0 ? 0 : Math.max(1, Math.round(n * keep));
  const slot = new Int32Array(cap).fill(-1); for (let i = 0; i < drawn; i++) slot[Math.floor(i * n / drawn)] = i;
  // big crowds trade a little tessellation for their numbers
  const det = Math.min((q.detail ?? 3) <= 0 ? 0.6 : (q.detail ?? 3) <= 1 ? 0.8 : 1, drawn > 240 ? 0.6 : drawn > 120 ? 0.8 : 1);
  const { g: base, J, tris, per, avg } = crowdGeo(name, det);
  const mk = s => ({ array: new Float32Array(Math.max(1, drawn) * s), s, setXYZ(i, x, y, z) { this.array[i * s] = x; this.array[i * s + 1] = y; this.array[i * s + 2] = z; }, setXYZW(i, x, y, z, w) { this.setXYZ(i, x, y, z); this.array[i * s + 3] = w; } });
  const I = mk(4), T1 = mk(3), T2 = mk(3), T3 = mk(3), T4 = mk(4);
  const r = rng((o.seed || 1) * 7717 + name.length), critter = kind.body === 'critter';
  const H = kind.h || J.H, sc = (H / J.H) * (o.scale || 1);
  const skins = kind.skins || SKINS, cloth = o.colors || kind.cloth, cloth2 = o.colors2 || kind.cloth2;
  const critScale = [0.8, 0.75, 1.5, 0.95];
  for (let i = 0; i < drawn; i++) {
    const v = (i + Math.floor(r() * 4)) % 4, vn = kind.variants[v];
    let s = sc * r.r(0.93, 1.07); if (name === 'critters') s *= critScale[v]; if (vn === 'brute' || vn === 'jock') s *= 1.08;
    I.setXYZW(i, r(), v, -1, s);
    let c1 = col(r.pick(cloth)); if (name === 'critters') c1 = col(cloth[v % cloth.length]);
    if (vn === 'knightE') c1 = col('#4a4a52');
    T1.setXYZ(i, ...shade(c1, r.r(0.8, 1.15))); T2.setXYZ(i, ...col(r.pick(cloth2)));
    T3.setXYZ(i, ...col(vn === 'witch' ? '#9ab078' : r.pick(skins))); T4.setXYZW(i, ...col(r.pick(name === 'students' ? HAIRS.slice(0, 5) : HAIRS)), 0);
  }
  const seat = o.seat ?? (kind.body === 'human' ? 0.45 : 0.02);
  const resolve = a => { let id = animId(a); if (C.seated) { if (id === 1 || id === 7) id = 8; else if (id === 2) id = 9; else if (id === 0 && o.staySeated) id = 5; } return id; };
  const U = { uCT: { value: r() * 10 }, uCA: { value: new THREE.Vector4(0, 0, 1, seat / sc) } };
  const { m, d } = crowdMaterial(R, J, critter, U, kind);
  // One draw call, or one per variant when that saves enough hidden geometry to pay for the extra calls.
  const split = drawn >= 40 && (tris - avg) * drawn > 15000;
  const groups = split ? [[], [], [], []] : [[]];
  for (let i = 0; i < drawn; i++) groups[split ? I.array[i * 4 + 1] : 0].push(i);
  const M4 = new THREE.Matrix4(), P = new Float32Array(Math.max(1, drawn) * 4), home = new Array(drawn), at = new Int32Array(drawn);
  let total = 0;
  const batches = groups.map((list, v) => {
    if (split && !list.length) return null;
    const g = new THREE.BufferGeometry(); g.setIndex(split ? per[v] : base.index); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    const cnt = Math.max(1, list.length), B = { g };
    for (const [nm, src] of [['aInst', I], ['aT1', T1], ['aT2', T2], ['aT3', T3], ['aT4', T4]]) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cnt * src.s), src.s);
      list.forEach((j, i) => a.array.set(src.array.subarray(j * src.s, (j + 1) * src.s), i * src.s)); g.setAttribute(nm, a); if (nm === 'aInst') { a.setUsage(THREE.DynamicDrawUsage); B.I = a; }
    }
    const mesh = B.mesh = new THREE.InstancedMesh(g, m, cnt); mesh.count = list.length; mesh.name = 'crowd:' + name;
    mesh.customDepthMaterial = d; mesh.castShadow = !!q.shadows && (o.shadows ?? (q.detail ?? 3) >= 2); mesh.receiveShadow = !!q.shadows; mesh.frustumCulled = false;
    M4.makeScale(0, 0, 0); for (let i = 0; i < cnt; i++) mesh.setMatrixAt(i, M4);
    list.forEach((j, i) => { home[j] = B; at[j] = i; }); total += g.index.count / 3 * list.length;
    return B;
  }).filter(Boolean);
  const object = split ? new THREE.Group() : batches[0].mesh; object.name = 'crowd:' + name;
  if (split) for (const B of batches) object.add(B.mesh);
  const put = j => { const mesh = home[j].mesh; mesh.setMatrixAt(at[j], M4); mesh.instanceMatrix.needsUpdate = true; };
  const place = (j, x, y, z, yaw) => { P[j * 4] = x; P[j * 4 + 1] = y; P[j * 4 + 2] = z; P[j * 4 + 3] = yaw; M4.makeRotationY(yaw).setPosition(x, y, z); put(j); };
  const C = {
    object, count: n, drawn, kind: name, anim: o.anim || 'idle', t: 0, seated: !!(o.seated ?? (kind.seated && /sit/.test(o.anim || ''))), tris: total,
    set(i, p, yaw = 0) { const j = slot[i]; if (j === undefined || j < 0 || !p) return C; place(j, p[0] ?? p.x, p[1] ?? p.y, p[2] ?? p.z, yaw); return C; },
    // play(anim) for everyone, or play(anim, i) for one member (null returns it to the crowd).
    play(anim, i) {
      if (typeof anim === 'number') [anim, i] = [i, anim];
      if (i !== undefined) { const j = slot[i]; if (j >= 0) { home[j].I.setZ(at[j], anim == null ? -1 : resolve(anim)); home[j].I.needsUpdate = true; } return C; }
      if (anim === C.anim && C._set) return C; C._set = true;
      const id = resolve(anim); C.anim = anim; if (id === 5) C.seated = true; else if (id !== 8 && id !== 9) C.seated = false;
      U.uCA.value.y = U.uCA.value.x; U.uCA.value.x = id; U.uCA.value.z = C.t > 0 ? 0 : 1; if (C.t === 0) U.uCA.value.y = id; return C;
    },
    hide(i, on = true) { const j = slot[i]; if (j >= 0) { if (on) { M4.makeScale(0, 0, 0); put(j); } else place(j, P[j * 4], P[j * 4 + 1], P[j * 4 + 2], P[j * 4 + 3]); } return C; },
    update(dt) {
      C.t += dt; U.uCT.value += dt; if (U.uCA.value.z < 1) U.uCA.value.z = Math.min(1, U.uCA.value.z + dt * 1.8);
      // optional roaming inside `area`
      if (o.roam && o.area) { const id = U.uCA.value.x; if (id === 6 || id === 11 || id === 3) { const [x0, z0, x1, z1] = o.area, sp = (id === 6 ? 1.2 : 3.5) * Math.max(0.4, H / 1.75);
        for (let j = 0; j < drawn; j++) { let yaw = P[j * 4 + 3] + Math.sin(C.t * 0.5 + j) * dt * 0.6, x = P[j * 4] + Math.sin(yaw) * sp * dt, z = P[j * 4 + 2] + Math.cos(yaw) * sp * dt;
          if (x < x0 || x > x1) { yaw = -yaw; x = clamp(x, x0, x1); } if (z < z0 || z > z1) { yaw = PI - yaw; z = clamp(z, z0, z1); } place(j, x, o.ground ? o.ground(x, z) : P[j * 4 + 1], z, yaw); } } }
    },
    dispose() { object.removeFromParent(); for (const B of batches) { B.g.dispose(); B.mesh.dispose(); } m.dispose(); d.dispose(); },
  };
  C.play(C.anim);
  if (o.spots) o.spots.forEach((s, i) => C.set(i, s, s[3] ?? o.yaw ?? 0));
  else if (o.area) { const [x0, z0, x1, z1] = o.area;
    for (let j = 0; j < drawn; j++) { const x = lerp(x0, x1, (j * 0.7548777 + r() * 0.08) % 1), z = lerp(z0, z1, (j * 0.5698403 + r() * 0.08) % 1);
      const yaw = o.face ? Math.atan2(o.face[0] - x, o.face[o.face.length - 1] - z) : o.yaw !== undefined ? o.yaw + r.r(-0.25, 0.25) : o.roam ? r() * TAU : r.r(-0.4, 0.4);
      place(j, x, o.ground ? o.ground(x, z) : o.y || 0, z, yaw); } }
  return C;
}
