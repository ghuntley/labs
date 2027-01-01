// Articulated figures. Local space: feet at the origin, y down, facing +x.
// An adult stands about 140 units tall.
import { TAU, clamp, lerp } from './util.js';
import { INK, dark, light, mix, limb, blob, poly, circle, ellipse, line, glow, keraunos, lin, rgba } from './paint.js';

const base = { skin: '#d99a6c', hair: '#f4efe6', cloth: '#f3ead8', trim: '#e8b04a', cape: '#2f5fb8', metal: '#e8b04a', build: 1, h: 1, head: 1, beard: 0, hairStyle: 'curls', outfit: 'toga', crown: null, prop: null, eye: '#2a1620' };
const L = o => ({ ...base, ...o });

export const LOOKS = {
  zeus: L({ beard: 2, hairStyle: 'mane', crown: 'laurel', prop: 'bolt', cape: '#2c56b5', build: 1.18, eye: '#bff3ff', glowEye: true }),
  zeusYoung: L({ beard: 1, hair: '#e9dcc4', hairStyle: 'curls', prop: 'bolt', cape: '#2c56b5', build: 1.08, crown: null, eye: '#bff3ff', glowEye: true }),
  youth: L({ hair: '#8a5a34', hairStyle: 'curls', outfit: 'chiton', cloth: '#efe2c6', cape: '#b8452f', build: 0.9, h: 0.9, head: 1.08, prop: 'spark' }),
  cupbearer: L({ hair: '#8a5a34', hairStyle: 'curls', outfit: 'chiton', cloth: '#e9d3a8', cape: '#7a3b6e', build: 0.95, h: 0.95, head: 1.04, prop: 'spark', crown: 'band' }),
  rebel: L({ hair: '#a98058', hairStyle: 'curls', outfit: 'chiton', cloth: '#e8dcc4', cape: '#2c56b5', build: 1.02, h: 1, beard: 0.5, prop: 'spark' }),
  child: L({ hair: '#7a4c2a', hairStyle: 'curls', outfit: 'chiton', cloth: '#f1e4c8', cape: null, build: 0.85, h: 0.62, head: 1.45, prop: null }),

  poseidon: L({ skin: '#c98d62', hair: '#2f6f78', beard: 2, hairStyle: 'mane', cloth: '#3fa7a0', cape: '#1d6f86', trim: '#f0d27a', prop: 'trident', crown: 'coral', build: 1.15 }),
  hades: L({ skin: '#b9a8b8', hair: '#2a2238', beard: 1.5, hairStyle: 'long', outfit: 'robe', cloth: '#3b2f55', cape: '#1f1830', trim: '#9be7c4', metal: '#9aa7c7', prop: 'bident', crown: 'spikes', build: 1.05 }),
  hera: L({ skin: '#e2a982', hair: '#4a2418', hairStyle: 'bun', outfit: 'gown', cloth: '#7b4bb0', cape: '#1f8a78', trim: '#f2c75c', prop: 'scepter', crown: 'tiara', build: 0.88, fem: true }),
  demeter: L({ skin: '#c98a5c', hair: '#c98a2e', hairStyle: 'long', outfit: 'gown', cloth: '#6f9a3c', cape: '#d9a23a', trim: '#fff0b0', prop: 'wheat', crown: 'wheat', build: 0.9, fem: true }),
  hestia: L({ skin: '#e8b48e', hair: '#7a2e1c', hairStyle: 'veil', outfit: 'gown', cloth: '#d9622b', cape: '#f2b04a', trim: '#fff0c0', prop: 'torch', build: 0.88, fem: true }),
  rhea: L({ skin: '#dba27c', hair: '#3a2230', hairStyle: 'veil', outfit: 'gown', cloth: '#8c2f4a', cape: '#d8b56a', trim: '#f2c75c', crown: 'tiara', build: 0.95, h: 1.1, fem: true }),
  metis: L({ skin: '#c99474', hair: '#1f3a5a', hairStyle: 'long', outfit: 'gown', cloth: '#4a7fc0', cape: '#a8d8f0', trim: '#e8f4ff', prop: 'flask', build: 0.86, fem: true }),

  kourete: L({ skin: '#b97a50', hair: '#2a1a14', outfit: 'armor', cloth: '#a8322a', cape: null, metal: '#c98a3a', crown: 'helm', crest: '#c8402e', prop: 'spear', shield: '#c98a3a' }),
  hoplite: L({ skin: '#8f6a5a', hair: '#1a1014', outfit: 'armor', cloth: '#5a1f2a', cape: '#3a1420', metal: '#6e6470', crown: 'helm', crest: '#e0402e', prop: 'spear', shield: '#7a3a34', eye: '#ff6a4a', glowEye: true, build: 1.1 }),
  slinger: L({ skin: '#9a7058', hair: '#1a1014', outfit: 'chiton', cloth: '#6a4a2a', cape: '#3e2a1c', trim: '#e0603a', crown: 'hood', prop: 'sling', eye: '#ffb04a', glowEye: true, build: 0.9 }),
  brute: L({ skin: '#8a7f86', hair: '#3a3038', beard: 1.5, hairStyle: 'wild', outfit: 'pelt', cloth: '#5a4034', cape: null, trim: '#ff7a3a', metal: '#5a5060', prop: 'club', eye: '#ffb04a', glowEye: true, build: 1.6, h: 1.55, head: 0.85 }),
  cyclops: L({ skin: '#b08a78', hair: '#4a3a3a', beard: 1, hairStyle: 'bald', outfit: 'pelt', cloth: '#6a4a3a', cape: null, trim: '#ffb04a', prop: 'hammer', cyclops: true, build: 1.6, h: 1.9, head: 1.0 }),
  cronus: L({ skin: '#9c8a9a', hair: '#d8d0dc', beard: 3, hairStyle: 'mane', outfit: 'robe', cloth: '#3a1f3e', cape: '#6a1a2a', trim: '#e0a040', metal: '#d0a050', crown: 'spikes', prop: 'sickle', eye: '#ffcf5a', glowEye: true, build: 1.35 }),
  atropos: L({ skin: '#cfc6d8', hair: '#e8e4f0', hairStyle: 'veil', outfit: 'gown', cloth: '#2a2440', cape: '#4a3a6a', trim: '#f0c860', metal: '#e8e0f0', prop: 'shears', eye: '#ffe08a', glowEye: true, build: 0.95, fem: true }),
  clotho: L({ skin: '#cfc0c8', hair: '#b8a8c0', hairStyle: 'veil', outfit: 'gown', cloth: '#4a3458', cape: '#6a4a78', trim: '#f0c860', prop: 'spindle', build: 0.9, fem: true }),
  mortal: L({ skin: '#c48a60', hair: '#3a2418', hairStyle: 'short', outfit: 'chiton', cloth: '#c8a878', cape: null, trim: '#8a5a3a', build: 0.9 }),
  mortalF: L({ skin: '#d09a70', hair: '#2a1a14', hairStyle: 'bun', outfit: 'gown', cloth: '#b86a4a', cape: null, trim: '#f0d8a0', build: 0.85, fem: true }),
  tyrant: L({ skin: '#d0a080', hair: '#2a1a14', beard: 1, hairStyle: 'short', outfit: 'robe', cloth: '#a01e3a', cape: '#e0b040', trim: '#ffd860', crown: 'spikes', prop: 'fakebolt', build: 1.15 }),
  roman: L({ skin: '#d09a70', hair: '#4a3020', hairStyle: 'short', outfit: 'robe', cloth: '#f0ece4', cape: '#a3202e', trim: '#a3202e', crown: 'laurel' }),
  tourist: L({ skin: '#e0b090', hair: '#6a4a2a', hairStyle: 'short', outfit: 'modern', cloth: '#3aa0c8', cape: null, legs: '#c8b48a', trim: '#ff6a5a', crown: 'cap', prop: 'phone' }),
  touristF: L({ skin: '#a8704a', hair: '#1a1014', hairStyle: 'bun', outfit: 'modern', cloth: '#f0b43a', cape: null, legs: '#3a4a7a', trim: '#fff', prop: 'phone', build: 0.88, fem: true }),
  kid: L({ skin: '#d8a07a', hair: '#2a1a14', hairStyle: 'short', outfit: 'modern', cloth: '#7a5ae0', cape: null, legs: '#2a3048', trim: '#6ff0ff', prop: 'phone', h: 0.7, head: 1.35, build: 0.85 }),
};

// ---------------------------------------------------------------- posing
// Angles: 0 hangs straight down, positive swings toward the facing side.
const P0 = { lean: 0, bob: 0, tilt: 0, lF: 0.12, kF: 0.05, lB: -0.14, kB: 0.08, aF: 0.25, eF: 0.5, aB: -0.2, eB: 0.4, grip: 0, flow: 0, mouth: 0 };

export function pose(s = {}) {
  const t = s.t || 0, p = { ...P0 };
  const run = clamp(s.run || 0, 0, 1), ph = s.ph || 0;
  const br = Math.sin(t * 2.4);
  p.bob = br * 1.2; p.aF = 0.2 + br * 0.04; p.aB = -0.25 - br * 0.04; p.eF = 0.55; p.flow = 0.12 + br * 0.04;
  if (s.hold === 'bolt') { p.aF = -2.2 + br * 0.05; p.eF = 5.25; p.aB = 1.0; p.eB = 0.35; }
  else if (s.hold) { p.aF = 0.35 + br * 0.04; p.eF = 1.45; }
  if (run > 0.01) {
    const sw = Math.sin(ph), cw = Math.cos(ph);
    const R = {
      lean: 0.2, bob: -Math.abs(cw) * 5 + 2,
      lF: sw * 0.85 + 0.1, kF: 0.25 + Math.max(0, cw) * 1.2,
      lB: -sw * 0.85 + 0.1, kB: 0.25 + Math.max(0, -cw) * 1.2,
      aF: -sw * 0.8, eF: 1.3, aB: sw * 0.8, eB: 1.3, flow: 1,
    };
    if (s.hold === 'bolt') { R.aF = -2.15 - sw * 0.1; R.eF = 5.15; R.aB = 0.6 + sw * 0.5; R.eB = 1.0; }
    else if (s.hold) { R.aF = 0.5 - sw * 0.25; R.eF = 1.4; }
    for (const k in R) p[k] = lerp(p[k], R[k], run);
  }
  if (s.air) {
    const up = clamp(s.vy || 0, -1, 1);
    Object.assign(p, { lean: 0.08 + run * 0.1, bob: 0, lF: 0.9 + up * 0.2, kF: 1.4, lB: -0.35 - up * 0.1, kB: 0.5 + (1 - up) * 0.3, aB: -1.0 - (1 - up) * 0.4, eB: 0.5, flow: 0.6 + (1 - up) * 0.3 });
    if (!s.hold) { p.aF = 1.2 + (1 - up) * 0.5; p.eF = 0.6; }
  }
  if (s.float) {
    Object.assign(p, { lean: 0.05 + run * 0.3, bob: Math.sin(t * 2) * 4, lF: 0.35, kF: 0.7, lB: -0.1, kB: 0.25, flow: 0.7 + run * 0.3 });
  }
  const act = s.act, k = s.k || 0;
  switch (act) {
    case 'throw': { // k: 1 at release → 0 recovered
      const e = k * k;
      const q = Math.min(1, k * 1.8), from = p.aF < 0 ? p.aF + TAU : p.aF, ef = p.eF > 3 ? p.eF - TAU : p.eF;
      p.aF = lerp(from, 1.62 + (s.aim || 0), q); p.eF = lerp(ef, 0.05, q);
      p.aB = lerp(p.aB, -1.1, e); p.lean += 0.18 * e; p.mouth = e;
      if (!s.air) { p.lF = lerp(p.lF, 0.5, e); p.lB = lerp(p.lB, -0.5, e); p.kF = lerp(p.kF, 0.4, e); }
      break;
    }
    case 'raise': { // summon from the sky
      const e = Math.min(1, k * 1.6);
      p.aF = lerp(p.aF < 0 ? p.aF + TAU : p.aF, s.hold === 'bolt' ? 4.05 : 3.25, e); p.eF = lerp(p.eF > 3 ? p.eF - TAU : p.eF, s.hold === 'bolt' ? -0.7 : 0.15, e); p.aB = lerp(p.aB, 1.3, e); p.eB = 0.3;
      p.lean -= 0.12 * e; p.tilt = -0.2 * e; p.mouth = e; p.aloft = s.hold === 'bolt' && p.aF > 2.4; p.flow = Math.max(p.flow, e);
      if (!s.air) { p.lF = 0.35; p.lB = -0.35; }
      break;
    }
    case 'windup': {
      const e = Math.min(1, k * 1.5);
      p.aF = lerp(p.aF, -2.4, e); p.eF = 0.9; p.aB = 1.3; p.eB = 0.3; p.lean = -0.16 * e; p.lF = 0.45; p.kF = 0.3; p.lB = -0.4; p.kB = 0.3; p.bob = 3 * e;
      break;
    }
    case 'thrust': {
      p.aF = 1.57; p.eF = 0; p.aB = -0.9; p.lean = 0.32; p.lF = 0.75; p.kF = 0.6; p.lB = -0.7; p.kB = 0.1; p.bob = 6; p.mouth = 1; p.flow = 1;
      break;
    }
    case 'overhead': { // both arms up, about to slam
      const e = Math.min(1, k * 1.4);
      p.aF = lerp(0.3, 3.3, e); p.eF = 0.5; p.aB = lerp(-0.2, 3.0, e); p.eB = 0.5; p.lean = -0.15 * e; p.tilt = -0.15; p.lF = 0.35; p.lB = -0.35; p.mouth = e;
      break;
    }
    case 'slam':
      p.aF = 1.0; p.eF = 0.1; p.aB = 0.9; p.eB = 0.1; p.lean = 0.5; p.bob = 12; p.lF = 0.9; p.kF = 1.1; p.lB = -0.6; p.kB = 0.7; p.mouth = 1;
      break;
    case 'dash':
      Object.assign(p, { lean: 0.75, bob: 8, lF: 0.5, kF: 1.3, lB: -1.1, kB: 0.3, aF: -1.0, eF: 0.3, aB: -1.3, eB: 0.2, flow: 1.4, tilt: -0.4 });
      break;
    case 'hurt':
      Object.assign(p, { lean: -0.35, tilt: -0.3, aF: 1.9, eF: 0.8, aB: -1.6, eB: 0.6, lF: 0.5, kF: 0.4, lB: -0.1, kB: 0.5, mouth: 1 });
      break;
    case 'kneel':
      Object.assign(p, { lean: 0.35, bob: 30, tilt: 0.35, lF: 1.45, kF: 1.5, lB: 0.05, kB: 1.65, aF: 0.6, eF: 0.3, aB: 0.1, eB: 0.2, flow: 0 });
      break;
    case 'cheer': {
      const b = Math.abs(Math.sin(t * 7));
      Object.assign(p, { aF: 2.7 + b * 0.2, eF: 0.3, aB: -2.6 - b * 0.2, eB: -0.3, bob: -b * 6, mouth: 1, tilt: -0.15 });
      break;
    }
    case 'pray':
      Object.assign(p, { lean: 0.05, bob: 30, tilt: -0.35, lF: 0.5, kF: 2.1, lB: 0.1, kB: 1.7, aF: 2.3 + br * 0.1, eF: 0.3, aB: 2.0 + br * 0.1, eB: 0.3 });
      break;
    case 'bound':
      Object.assign(p, { lean: 0.25, bob: 30, tilt: 0.3 + br * 0.05, lF: 1.45, kF: 1.5, lB: 0.05, kB: 1.65, aF: 1.9, eF: 0.1, aB: -1.9, eB: -0.1 });
      break;
    case 'offer':
      p.aF = 1.35; p.eF = 0.35; p.aB = 1.1; p.eB = 0.5; p.lean = 0.08;
      break;
    case 'cradle':
      p.aF = 0.5; p.eF = 1.5; p.aB = 0.6; p.eB = 1.4; p.tilt = 0.2;
      break;
    case 'clash': {
      const e = k;
      p.aF = lerp(2.4, 1.5, e); p.eF = lerp(1.0, 0.4, e); p.aB = 1.2; p.eB = 0.9; p.bob = -Math.abs(Math.sin(ph)) * 8;
      p.lF = 0.3 + Math.max(0, Math.sin(ph)) * 0.8; p.kF = 0.3 + Math.max(0, Math.sin(ph)) * 1.2; p.lB = -0.3; p.kB = 0.3;
      break;
    }
    case 'guard':
      p.aB = 1.0; p.eB = 0.8; p.aF = 0.2; p.eF = 1.5; p.lean = 0.1;
      break;
    case 'shrug':
      p.aF = -0.75; p.eF = -1.5; p.aB = 0.75; p.eB = 1.5; p.tilt = 0.1 * Math.sin(t * 3); p.mouth = 0.4; p.shrug = true;
      break;
    case 'snip':
      p.aF = 1.6 + (s.aim || 0); p.eF = 0.1; p.aB = -1.2; p.eB = 0.6; p.lean = 0.15 * k; p.grip = k;
      break;
  }
  if (s.talk) p.mouth = Math.max(p.mouth, Math.sin(t * 18) > 0 ? 0.7 : 0.1);
  return p;
}

// ---------------------------------------------------------------- drawing
const dirx = a => Math.sin(a), diry = a => Math.cos(a);

function seg(x, y, a, len) { return [x + dirx(a) * len, y + diry(a) * len]; }

// A shaded limb: dark base, lit front edge.
function flesh(c, x0, y0, x1, y1, r0, r1, col, F, bulge = 1.5) {
  if (F) { limb(c, x0, y0, x1, y1, r0, r1, F, bulge); return; }
  limb(c, x0, y0, x1, y1, r0 + 1.6, r1 + 1.6, INK, bulge);
  limb(c, x0, y0, x1, y1, r0, r1, dark(col, 0.28), bulge);
  const o = r0 * 0.28;
  limb(c, x0 + o, y0 - o * 0.6, x1 + o * 0.7, y1 - o * 0.5, r0 * 0.7, r1 * 0.68, col, bulge * 0.6);
}
function shape(c, fn, col, F, lw = 3.2) {
  fn();
  if (F) { c.fillStyle = F; c.fill(); return; }
  c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
  c.fillStyle = col; c.fill();
}

export const holdOf = (look, prop = look.prop) => (prop === 'bolt' ? 'bolt' : !!prop && prop !== 'spark');

export function drawFigure(c, look, p, o = {}) {
  const F = o.flash || null, t = o.t || 0;
  const B = look.build, S = look.h;
  c.save();
  c.scale(S, S);
  const hipY = -66 + p.bob, thigh = 33, shin = 32, upper = 25, fore = 24;
  const gown = look.outfit === 'gown', robe = look.outfit === 'robe' || gown;
  const skin = look.skin, skinB = dark(skin, 0.25);
  const lw = 7 * B, aw = 6.2 * B * (look.fem ? 0.85 : 1);

  // torso frame
  const lean = p.lean, tl = 44;
  const nx = dirx(Math.PI - lean) * tl, ny = hipY + diry(Math.PI - lean) * tl; // neck base
  const ca = Math.cos(lean), sa = Math.sin(lean);
  const T = (x, y) => [x * ca - y * sa, hipY + x * sa + y * ca]; // torso-local → figure

  const leg = (a, k, front) => {
    const [hx, hy] = T(front ? 5 * B : -5 * B, -2);
    const [kx, ky] = seg(hx, hy, a, thigh), [fx, fy] = seg(kx, ky, a - k, shin);
    const col = look.outfit === 'modern' ? (front ? look.legs : dark(look.legs, 0.25)) : front ? skin : skinB;
    flesh(c, hx, hy, kx, ky, lw * 1.15, lw * 0.85, col, F, 2);
    flesh(c, kx, ky, fx, fy, lw * 0.85, lw * 0.55, col, F, 2);
    if (!F && look.outfit !== 'modern') {
      const g0 = [lerp(kx, fx, 0.3), lerp(ky, fy, 0.3)];
      if (look.outfit === 'armor' || look.prop === 'bolt' || look.prop === 'trident') { limb(c, g0[0], g0[1], lerp(kx, fx, 0.8), lerp(ky, fy, 0.8), lw * 0.8, lw * 0.55, front ? look.metal : dark(look.metal, 0.35), 1); if (front) limb(c, g0[0] + 2, g0[1], lerp(kx, fx, 0.7) + 1.5, lerp(ky, fy, 0.7), 1.6, 1, light(look.metal, 0.5)); }
      else for (let i = 0; i < 3; i++) { const q = 0.55 + i * 0.15; limb(c, lerp(kx, fx, q), lerp(ky, fy, q), lerp(kx, fx, q + 0.03), lerp(ky, fy, q + 0.03), lw * 0.75, lw * 0.72, '#6a4028'); }
    }
    // foot
    const fa = clamp(Math.PI / 2 + (a - k) * 0.6, 0.5, 2.4);
    const [tx, ty] = seg(fx, fy, fa, 12);
    const fc = look.outfit === 'modern' ? '#f4f4f4' : col;
    flesh(c, fx, fy, tx, ty + 1, lw * 0.55, lw * 0.36, fc, F, 0);
    if (!F && look.outfit !== 'modern') { const ox = -diry(fa) * -3, oy = dirx(fa) * 3; line(c, fx + ox - 3, fy + oy, tx + ox, ty + oy + 0.5, '#5a3420', 3); }
  };

  const arm = (a, e, front) => {
    const [sx, sy] = T(front ? (e > 2.5 ? -13 : -7) * B : 11 * B, -38);
    // The near arm hangs from the back shoulder in this three-quarter view.
    const [ex, ey] = seg(sx, sy, a, upper), [hx, hy] = seg(ex, ey, a + e, fore);
    return { sx, sy, ex, ey, hx, hy, ang: a + e };
  };
  const drawArm = (A, front) => {
    const sleeve = look.outfit === 'robe' || look.outfit === 'modern' || (gown && look.hairStyle === 'veil');
    let col = front ? skin : skinB;
    const up = sleeve ? (front ? look.cloth : dark(look.cloth, 0.3)) : col;
    flesh(c, A.sx, A.sy, A.ex, A.ey, aw * 1.15, aw * 0.9, up, F, 2.2 * B);
    flesh(c, A.ex, A.ey, A.hx, A.hy, aw * 0.92, aw * 0.68, look.outfit === 'robe' ? up : col, F, 1.2);
    if (!F && look.outfit !== 'modern' && look.outfit !== 'robe' && look.outfit !== 'pelt') {
      limb(c, lerp(A.ex, A.hx, 0.55), lerp(A.ey, A.hy, 0.55), lerp(A.ex, A.hx, 0.85), lerp(A.ey, A.hy, 0.85), aw * 0.95, aw * 0.82, front ? look.metal : dark(look.metal, 0.3));
    }
    if (!F && front && look.outfit === 'toga') limb(c, lerp(A.sx, A.ex, 0.3), lerp(A.sy, A.ey, 0.3), lerp(A.sx, A.ex, 0.4), lerp(A.sy, A.ey, 0.4), aw * 1.25, aw * 1.2, look.metal);
  };
  const fist = (A, front) => shape(c, () => circle(c, A.hx, A.hy, aw * 0.95), front ? skin : skinB, F, 3);

  const AF = arm(p.aF, p.eF, true), AB = arm(p.aB, p.eB, false);

  // cape
  if (look.cape) {
    const [ax, ay] = T(-8 * B, -42), [bx, by] = T(10 * B, -42);
    const fl = p.flow, len = gown ? 92 : 84, n = 5, top = [], bot = [];
    const wind = o.wind || 0;
    for (let i = 0; i <= n; i++) {
      const u = i / n, wv = Math.sin(t * (5 + fl * 6) - u * 4) * (2 + fl * 6) * u;
      const ang = -(0.12 + fl * 0.8 + wind) * (0.6 + u * 0.5);
      const px = ax + dirx(ang) * len * u - 6 * u, py = ay + diry(ang) * len * u + wv;
      const spread = (10 + u * 26) * B;
      top.push(px - u * 8, py - u * fl * 14);
      bot.push(px + spread * (1 - fl * 0.4) + (1 - u) * (bx - ax), py + 6 + u * 4 + wv * 0.5 - (1 - u) * 6);
    }
    const pts = [...top]; for (let i = n; i >= 0; i--) pts.push(bot[i * 2], bot[i * 2 + 1]);
    shape(c, () => blob(c, pts, null, 0.7), dark(look.cape, 0.15), F);
    if (!F) {
      const inner = []; for (let i = 0; i <= n; i++) inner.push(top[i * 2], top[i * 2 + 1]);
      for (let i = n; i >= 0; i--) inner.push(lerp(top[i * 2], bot[i * 2], 0.55), lerp(top[i * 2 + 1], bot[i * 2 + 1], 0.55));
      blob(c, inner, look.cape, 0.7);
      c.strokeStyle = look.trim; c.lineWidth = 2.5; c.beginPath(); c.moveTo(top[n * 2], top[n * 2 + 1]); c.lineTo(bot[n * 2], bot[n * 2 + 1]); c.stroke();
    }
  }
  // back hair
  const hx = nx + dirx(Math.PI - lean - p.tilt) * 15 * look.head + 2, hy = ny + diry(Math.PI - lean - p.tilt) * 15 * look.head;
  const hs = look.head * 1.0;
  const inHead = fn => { c.save(); c.translate(hx, hy); c.rotate(lean * 0.6 + p.tilt); c.scale(hs, hs); fn(); c.restore(); };
  inHead(() => backHair(c, look, p, t, F));

  drawArm(AB, false);
  if (look.shield) { /* drawn after torso */ } else fist(AB, false);
  if (!gown) leg(p.lB, p.kB, false);
  if (!gown) leg(p.lF, p.kF, true);

  // skirt / robe
  const sway = -p.flow * 10 + Math.sin(t * 6) * p.flow * 2;
  const stride = Math.sin(p.lF) * 14;
  if (robe) {
    const len = gown ? 66 - p.bob * 0.6 : 60 - p.bob * 0.6, wB = (gown ? 27 : 24) * B + Math.abs(stride) * 0.4;
    const hem = [];
    for (let i = 0; i <= 6; i++) { const u = i / 6; hem.push(lerp(wB, -wB, u) + sway * (0.4 + u), hipY + len + Math.sin(u * 9 + t * 5) * 2.5 * (0.4 + p.flow)); }
    const [w1x, w1y] = T(11 * B, -14), [w0x, w0y] = T(-11 * B, -14);
    const pts = [w0x, w0y, w1x, w1y, 17 * B + stride * 0.3, hipY + 14, ...hem, -17 * B + sway * 0.5, hipY + 16];
    shape(c, () => blob(c, pts, null, 0.5), look.cloth, F);
    if (!F) {
      blob(c, [w0x, w0y, lerp(w0x, w1x, 0.4), w1y, 2, hipY + 14, ...hem.slice(6), -17 * B + sway * 0.5, hipY + 16], dark(look.cloth, 0.25), 0.5);
      c.strokeStyle = dark(look.cloth, 0.4); c.lineWidth = 1.8;
      for (let i = 1; i < 6; i += 2) { c.beginPath(); c.moveTo(lerp(-8, 10, 1 - i / 6), hipY); c.quadraticCurveTo(hem[i * 2] * 0.8 + 4, hipY + len * 0.5, hem[i * 2], hem[i * 2 + 1] - 3); c.stroke(); }
      c.strokeStyle = look.trim; c.lineWidth = 4; c.beginPath();
      for (let i = 0; i <= 6; i++) c.lineTo(hem[i * 2] * 0.97, hem[i * 2 + 1] - 5); c.stroke();
    }
  } else if (look.outfit !== 'modern') {
    const len = look.outfit === 'armor' ? 20 : look.outfit === 'pelt' ? 24 : 27, wB = 17 * B + Math.abs(stride) * 0.55;
    const [w1x, w1y] = T(12 * B, -12), [w0x, w0y] = T(-12 * B, -12);
    const hem = [];
    for (let i = 0; i <= 6; i++) { const u = i / 6; hem.push(lerp(wB + 3, -wB, u) + sway * 0.6 + stride * 0.3, hipY + len + (i % 2 ? -4 : 2) + (look.outfit === 'pelt' && i % 2 ? -6 : 0)); }
    const col = look.outfit === 'armor' ? dark(look.cloth, 0.1) : look.cloth;
    shape(c, () => poly(c, [w0x, w0y, w1x, w1y, ...hem]), col, F);
    if (!F) {
      poly(c, [w0x, w0y, lerp(w0x, w1x, 0.35), w1y, ...hem.slice(8)], dark(col, 0.25));
      c.strokeStyle = look.outfit === 'armor' ? look.metal : dark(col, 0.4); c.lineWidth = look.outfit === 'armor' ? 3 : 1.6;
      for (let i = 1; i < 6; i++) line(c, lerp(w1x, w0x, i / 6), w1y + 6, hem[i * 2], hem[i * 2 + 1] - 2, c.strokeStyle, c.lineWidth);
      if (look.outfit !== 'pelt' && look.outfit !== 'armor') { c.strokeStyle = look.trim; c.lineWidth = 3; c.beginPath(); for (let i = 0; i <= 6; i++) c.lineTo(hem[i * 2], hem[i * 2 + 1] - 4); c.stroke(); }
    }
  } else {
    poly(c, [-12 * B, hipY - 10, 12 * B, hipY - 10, 13 * B, hipY + 8, -13 * B, hipY + 8], F || look.legs);
  }

  // neck
  flesh(c, nx, ny + 4, lerp(nx, hx, 0.6), lerp(ny, hy, 0.6), 6.5 * Math.min(B, 1.3), 6 * Math.min(B, 1.3), skinB, F, 0);

  // torso
  c.save(); c.translate(0, hipY); c.rotate(lean);
  const ch = (look.fem ? 14 : 19) * B, wa = (look.fem ? 9.5 : 12.5) * B;
  const torso = [-wa, 0, wa, 0, wa + 2, -14, ch, -32, ch - 3, -42, 6, -47, -8, -47, -ch + 1, -42, -ch, -30, -wa - 1, -14];
  const bare = look.outfit === 'toga' || look.outfit === 'pelt';
  const tcol = bare ? skin : look.outfit === 'armor' ? look.metal : look.cloth;
  shape(c, () => blob(c, torso, null, 0.6), tcol, F);
  if (!F) {
    c.save(); blob(c, torso, null, 0.6); c.clip();
    poly(c, [-40, -60, -ch * 0.55, -60, -wa * 0.2, -24, -wa * 0.5, 10, -40, 10], dark(tcol, 0.28));
    if (bare) {
      c.strokeStyle = dark(skin, 0.4); c.lineWidth = 1.8; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-ch * 0.6, -29); c.quadraticCurveTo(-2, -22, 5, -29); c.quadraticCurveTo(ch * 0.7, -22, ch, -30); c.stroke();
      line(c, 5, -28, 5, -8, dark(skin, 0.35), 1.6);
      for (let i = 0; i < 2; i++) { line(c, -1, -19 + i * 7, 11, -19 + i * 7, dark(skin, 0.3), 1.5); }
      ellipse(c, ch * 0.55, -36, 6 * B, 3.5, light(skin, 0.25));
      if (look.outfit === 'toga') {
        poly(c, [ch + 10, -56, -ch - 10, -6, -ch - 10, 10, ch + 10, 10], look.cloth);
        poly(c, [-ch - 10, -6, -wa * 0.3, -17, -wa * 0.3, 10, -ch - 10, 10], dark(look.cloth, 0.22));
        line(c, ch + 10, -56, -ch - 10, -6, look.trim, 4);
        c.strokeStyle = dark(look.cloth, 0.3); c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(ch, -36); c.lineTo(-6, -8); c.moveTo(ch, -22); c.lineTo(4, -6); c.stroke();
      } else {
        line(c, -ch, -44, ch, -6, look.cloth, 9);
      }
    } else if (look.outfit === 'armor') {
      c.strokeStyle = dark(look.metal, 0.45); c.lineWidth = 2;
      c.beginPath(); c.moveTo(-ch * 0.6, -30); c.quadraticCurveTo(0, -22, 5, -30); c.quadraticCurveTo(ch * 0.7, -22, ch, -30); c.moveTo(5, -28); c.lineTo(5, -10); c.stroke();
      ellipse(c, ch * 0.5, -37, 7, 3, light(look.metal, 0.5));
    } else if (look.outfit === 'modern') {
      c.fillStyle = look.trim; c.fillRect(-30, -30, 60, 6);
    } else {
      c.strokeStyle = dark(look.cloth, 0.35); c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(-6, -44); c.quadraticCurveTo(4, -28, 2, -12); c.moveTo(8, -44); c.quadraticCurveTo(12, -30, 9, -14); c.stroke();
      if (look.outfit === 'chiton') { poly(c, [-40, -60, 2, -60, -40, -22], dark(skin, 0.1)); line(c, 2, -50, -24, -26, look.trim, 3); }
      else { line(c, -10, -45, 6, -36, look.trim, 3); line(c, 6, -36, 16, -45, look.trim, 3); }
      if (look.outfit === 'robe') line(c, 8, -36, 8, 0, look.trim, 4);
    }
    if (look.outfit !== 'modern') { c.fillStyle = look.outfit === 'pelt' ? '#3a2a20' : look.trim; c.fillRect(-40, -13, 80, 6); c.fillStyle = dark(look.trim, 0.4); c.fillRect(-40, -8, 80, 2); }
    c.restore();
    if (look.cape && look.outfit !== 'modern') { circle(c, ch * 0.55, -41, 4.5, INK); circle(c, ch * 0.55, -41, 3.3, look.metal); }
  }
  c.restore();

  if (look.shield) fist(AB, false);
  const prop = o.prop === undefined ? look.prop : o.prop;
  const cocked = prop === 'bolt' && (p.eF > 2.5 || p.aloft);
  if (cocked) drawProp(c, prop, AF, look, p, t, F, o);
  inHead(() => head(c, look, p, t, F, o));

  if (look.shield && !o.noShield) {
    const sx = AB.hx + 6, sy = AB.hy - 4, r = 25;
    shape(c, () => ellipse(c, sx, sy, r * 0.62, r), look.shield, F, 4);
    if (!F) {
      c.strokeStyle = look.metal; c.lineWidth = 3.5; ellipse(c, sx, sy, r * 0.5, r * 0.84); c.stroke();
      ellipse(c, sx + 2, sy, 5, 8, look.metal); ellipse(c, sx - 5, sy - 10, 3, 7, rgba('#ffffff', 0.25));
      if (look.crest === '#e0402e') { c.strokeStyle = '#e8c8a0'; c.lineWidth = 2.5; c.beginPath(); c.arc(sx + 2, sy, 11, -1.2, 1.2); c.stroke(); }
    }
  }

  drawArm(AF, true);
  if (prop && !cocked) drawProp(c, prop, AF, look, p, t, F, o);
  fist(AF, true);
  c.restore();
  return { hx: AF.hx * S, hy: AF.hy * S };
}

function backHair(c, look, p, t, F) {
  const col = look.hair, fl = p.flow, w = Math.sin(t * 5) * 2;
  const st = look.hairStyle;
  if (look.crown === 'helm') return;
  if (st === 'mane') {
    const d = 6 + fl * 16;
    const locks = [[-14, -8, 10], [-17 - d * 0.3, 4, 10], [-18 - d * 0.7, 15 + w * 0.5, 9], [-17 - d, 25 + w, 7], [-8 - d * 0.5, 22, 8], [-6, 10, 10]];
    if (!F) for (const [x, y, r] of locks) circle(c, x, y, r + 1.8, INK);
    for (const [x, y, r] of locks) circle(c, x, y, r, F || dark(col, 0.16));
    if (!F) for (const [x, y, r] of locks) { c.strokeStyle = dark(col, 0.42); c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, r * 0.6, 0.5, 3.4); c.stroke(); }
  } else if (st === 'long') {
    const d = 6 + fl * 18;
    shape(c, () => blob(c, [6, -17, -12, -16, -19, 0, -20 - d * 0.5, 22, -16 - d, 42 + w, -4 - d * 0.5, 36, 2, 10]), dark(col, 0.15), F);
  } else if (st === 'veil') {
    const d = 6 + fl * 20, v = look.cape || look.cloth;
    shape(c, () => blob(c, [10, -16, -6, -21, -19, -10, -22 - d * 0.4, 14, -24 - d, 44 + w, -6 - d * 0.4, 40, 6, 14], null, 0.8), dark(v, 0.2), F);
  } else if (st === 'bun') {
    shape(c, () => circle(c, -15, -8, 9), dark(col, 0.1), F);
  } else if (st === 'wild') {
    shape(c, () => poly(c, [8, -16, -6, -26, -12, -18, -26, -20, -20, -8, -30, 0, -20, 4, -24, 16, -8, 12]), col, F);
  }
}

function head(c, look, p, t, F, o) {
  const skin = look.skin, col = look.hair;
  // skull and face in profile-three-quarter, with a strong Greek nose
  const face = look.fem
    ? [-11, -6, -6, -14, 5, -15, 12, -9, 13, -3, 16, 3, 13, 5, 13, 9, 10, 14, 3, 15, -6, 10, -11, 3]
    : [-12, -6, -7, -15, 5, -16, 12.5, -10, 13.5, -4, 18, 4, 14, 5.5, 14.5, 10, 12, 16, 3, 17, -7, 11, -12, 3];
  if (look.cyclops) { face[10] = 15; face[12] = 15; }
  shape(c, () => blob(c, face, null, 0.55), skin, F);
  if (!F) {
    c.save(); blob(c, face, null, 0.55); c.clip();
    ellipse(c, -9, 6, 11, 16, dark(skin, 0.25));
    c.restore();
    ellipse(c, -3, 3, 3, 4.2, dark(skin, 0.2));
    // eye
    const blink = !look.glowEye && ((t + 1.3) % 3.7) < 0.12;
    if (look.cyclops) {
      circle(c, 8, -3, 6.5, INK); circle(c, 8, -3, 5.3, '#fff8e8'); circle(c, 10, -3, 2.8, '#3a6a9a'); circle(c, 10.5, -3, 1.4, INK);
      line(c, 1, -11, 15, -10, dark(look.hair, 0.2), 3.5);
    } else if (look.glowEye) {
      poly(c, [5, -4, 13, -3, 12, 0, 6, -0.5], INK);
      poly(c, [6.5, -3.2, 12.5, -2.6, 11.5, -0.8, 7, -1.2], look.eye);
      glow(c, 10, -2, 12, look.eye.length === 7 ? look.eye : '#ffffff', 0.8);
    } else if (blink || o.shut) line(c, 6, -1.5, 11.5, -1.5, INK, 1.6);
    else {
      ellipse(c, 9, -2, 3.6, 2.3, '#fffaf0'); circle(c, 10.3, -2, 1.8, look.eye);
      if (look.fem) line(c, 5, -4, 12.5, -4.6, INK, 1.5);
    }
    if (!look.cyclops) {
      const angry = look.glowEye || p.mouth > 0.5 || o.angry;
      line(c, 4.5, angry ? -8.5 : -7, 13.5, angry ? -5 : -7.5, look.hair === '#f4efe6' || look.beard > 1 ? dark(col, 0.35) : dark(col, 0.2), look.fem ? 1.6 : 2.8);
    }
    if (look.beard < 1) {
      if (p.mouth > 0.3) ellipse(c, 10.5, 10, 3, 1.5 + p.mouth * 2.2, '#5a1a20');
      else line(c, 8, 10, 12.5, 9.6, look.fem ? '#a8404a' : dark(skin, 0.5), 1.7);
    }
  }
  // beard
  if (look.beard >= 1) {
    const b = look.beard, L2 = 14 + b * 9, fl = p.flow * 6, w = Math.sin(t * 4) * 1.2;
    const pts = [-5, -2, 0, 6, 8, 7, 16, 7, 18, 13, 15 - fl * 0.3, L2 - 4, 9 - fl + w, L2 + 6, 4 - fl, L2, -3 - fl * 0.5, L2 - 6, -7, 10];
    shape(c, () => blob(c, pts, null, 0.8), col, F);
    if (!F) {
      blob(c, [-5, -2, 0, 6, 4, 12, 6 - fl, L2 + 3, 4 - fl, L2, -3 - fl * 0.5, L2 - 6, -7, 10], dark(col, 0.2), 0.8);
      c.strokeStyle = dark(col, 0.42); c.lineWidth = 1.4;
      c.beginPath();
      for (let i = 0; i < 3; i++) { const x = 3 + i * 5; c.moveTo(x, 14); c.quadraticCurveTo(x + 3, L2 - 6, x - 1 - fl * 0.7, L2 - 1 + (i === 1 ? 4 : -2)); }
      c.stroke();
      if (p.mouth > 0.3) ellipse(c, 12, 12.5, 3.6, 1.5 + p.mouth * 2.6, '#4a1420');
      blob(c, [7, 9, 13, 5.5, 19, 8, 18, 12, 13, 10, 8, 12.5], light(col, 0.15), 0.8);
    }
  } else if (look.beard > 0 && !F) {
    c.globalAlpha *= 0.45; blob(c, [-4, 4, 4, 10, 14, 11, 12, 16, 3, 17, -6, 11], col); c.globalAlpha /= 0.45;
  }
  // front hair
  const st = look.hairStyle;
  if (look.crown === 'helm') {
    const cr = look.crest || '#c33';
    shape(c, () => blob(c, [14, -16, 6, -32, -12, -32, -26, -18, -28, 2, -20, -10, -8, -20]), cr, F);
    shape(c, () => blob(c, [-14, 12, -15, -6, -8, -17, 5, -19, 15, -11, 17, -3, 15, 12, 10, 13, 9, 3, 4, 1, 3, 12, -4, 13], null, 0.5), look.metal, F);
    if (!F) {
      poly(c, [5, -4, 17, -4, 17, 0, 12, 1, 12, 13, 9.5, 13, 9.5, 1, 5, 0], INK);
      if (look.glowEye) { circle(c, 12, -2, 1.8, look.eye); glow(c, 12, -2, 10, look.eye, 0.9); }
      c.strokeStyle = light(look.metal, 0.5); c.lineWidth = 2.5; c.beginPath(); c.arc(0, -3, 13, -2.2, -0.9); c.stroke();
      line(c, -14, -6, 16, -7, dark(look.metal, 0.4), 2);
    }
    return;
  }
  if (look.crown === 'hood') {
    shape(c, () => blob(c, [-16, 16, -18, -6, -8, -20, 8, -20, 18, -8, 10, -8, 2, -2, 2, 16], null, 0.7), look.cape || look.cloth, F);
    return;
  }
  if (st === 'mane' || st === 'curls' || st === 'wild') {
    const n = st === 'curls' ? 7 : 8, cs = [];
    for (let i = 0; i < n; i++) { const a = -0.75 - (i / (n - 1)) * 2.9; cs.push([Math.cos(a) * 12.5 - 1.5, Math.sin(a) * 13 - 3, (st === 'curls' ? 6.3 : 7.5) - (i === 0 ? 1.5 : 0)]); }
    if (F) { for (const [x, y, r] of cs) circle(c, x, y, r, F); }
    else {
      for (const [x, y, r] of cs) circle(c, x, y, r + 1.7, INK);
      circle(c, -3, -6, 11, col);
      for (const [x, y, r] of cs) circle(c, x, y, r, col);
      for (const [x, y, r] of cs) { c.strokeStyle = dark(col, 0.35); c.lineWidth = 1.4; c.beginPath(); c.arc(x, y, r * 0.55, 0.2, 3.6); c.stroke(); }
      circle(c, 2, -15, 3.5, light(col, 0.4));
    }
  } else if (st === 'long' || st === 'bun' || st === 'short') {
    shape(c, () => blob(c, [14, -7, 10, -16, 0, -19, -12, -14, -15, -2, -11, 9, -5, 6, -3, -4, 4, -10]), col, F);
    if (!F) { c.strokeStyle = light(col, 0.3); c.lineWidth = 2; c.beginPath(); c.arc(-1, -4, 12, -2.1, -1.1); c.stroke(); }
  } else if (st === 'veil') {
    const v = look.cape || look.cloth;
    shape(c, () => blob(c, [15, -8, 9, -18, -4, -21, -16, -12, -18, 4, -12, 18, -4, 14, -3, -2, 4, -10]), v, F);
    if (!F) { blob(c, [12, -9, 4, -12, -3, -4, -4, 6, 0, -2, 5, -8], col); c.strokeStyle = look.trim; c.lineWidth = 2.5; c.beginPath(); c.moveTo(15, -8); c.quadraticCurveTo(0, -14, -4, 14); c.stroke(); }
  } else if (st === 'bald' && !F) ellipse(c, 2, -11, 6, 3, light(skin, 0.3));

  // crowns
  const g = look.metal;
  if (look.crown === 'laurel' || look.crown === 'wheat' || look.crown === 'band') {
    const lc = F || (look.crown === 'wheat' ? '#f0c850' : look.crown === 'band' ? look.cape : '#f2c14e');
    if (look.crown === 'band') { line(c, -14, -9, 13, -11, lc, 4); line(c, -14, -9, -26 - p.flow * 8, -4 + Math.sin(t * 9) * 3, lc, 3); }
    else for (let i = 0; i < 6; i++) {
      const u = i / 5, x = lerp(-14, 12, u), y = -10 - Math.sin(u * Math.PI) * 4 - u * 2;
      if (!F) ellipse(c, x, y - 2, 6, 3.4, INK, -0.7);
      ellipse(c, x, y - 2, 5, 2.4, lc, -0.7);
    }
  } else if (look.crown === 'tiara') {
    shape(c, () => poly(c, [-8, -14, -6, -24, 0, -19, 5, -29, 9, -19, 14, -22, 13, -12]), g === '#e8b04a' ? '#f2c75c' : g, F, 2.5);
    if (!F) circle(c, 5, -18, 2.2, '#3ad0b0');
  } else if (look.crown === 'spikes') {
    shape(c, () => poly(c, [-13, -11, -16, -30, -7, -19, -3, -36, 3, -20, 10, -34, 11, -19, 19, -27, 14, -10]), g, F, 2.5);
  } else if (look.crown === 'coral') {
    c.lineCap = 'round';
    for (const [w, cc] of F ? [[4, F]] : [[6.5, INK], [3.5, '#ff8a6a']]) {
      c.strokeStyle = cc; c.lineWidth = w; c.beginPath();
      c.moveTo(-6, -14); c.lineTo(-9, -28); c.moveTo(-8, -22); c.lineTo(-15, -26); c.moveTo(3, -15); c.lineTo(4, -32); c.moveTo(4, -24); c.lineTo(11, -30); c.stroke();
    }
  } else if (look.crown === 'cap') {
    shape(c, () => { c.beginPath(); c.arc(0, -8, 14, Math.PI, 0); c.lineTo(24, -7); c.lineTo(24, -5); c.lineTo(-14, -6); c.closePath(); }, look.trim, F);
  }
}

function drawProp(c, prop, A, look, p, t, F, o) {
  c.save(); c.translate(A.hx, A.hy);
  const m = F || look.metal;
  // shaft props stay roughly upright unless thrusting
  const thrust = p.eF < 0.2 && p.aF > 1.2 && p.aF < 2.3;
  const along = Math.atan2(diry(A.ang), dirx(A.ang));
  const upright = thrust ? along : p.aF < -1.5 || p.aF > 2.5 ? along : -Math.PI / 2 + 0.12 + p.lean;
  const shaft = (a, b, col = '#7a5232', w = 4) => { c.lineCap = 'round'; if (!F) line(c, -a, 0, b, 0, INK, w + 3); line(c, -a, 0, b, 0, F || col, w); };
  switch (prop) {
    case 'bolt': case 'fakebolt': {
      const real = prop === 'bolt';
      c.rotate(p.aloft ? -Math.PI / 2 - 0.3 : p.shrug ? -1.9 : thrust ? along : p.aF > 2.4 ? -Math.PI / 2 - 0.15 : p.eF > 2.5 ? -0.42 + Math.sin(t * 3) * 0.05 : -1.05 + Math.sin(t * 3) * 0.05);
      if (real && !F) glow(c, 0, 0, 56 + Math.sin(t * 20) * 6, o.boltCol || '#58b8ff', 0.7);
      const len = o.boltLen || 96;
      if (p.aloft) c.translate(len * 0.28, 0); else if (p.shrug) c.translate(len * 0.2, 0); else if (p.eF > 2.5) c.translate(10, -3); else if (p.aF > 2.4) c.translate(len * 0.22, 0);
      keraunos(c, len, len * 0.17);
      c.lineJoin = 'miter'; c.strokeStyle = F || (real ? (o.boltCol ? dark(o.boltCol, 0.45) : '#1d4fa8') : INK); c.lineWidth = 4.5; c.stroke();
      c.fillStyle = F || (real ? light(o.boltCol || '#58b8ff', 0.55) : '#c8a040'); c.fill();
      if (real && !F) { keraunos(c, len * 0.86, len * 0.08); c.fillStyle = '#ffffff'; c.fill(); }
      break;
    }
    case 'spark':
      if (!F) { glow(c, 4, 0, 26 + Math.sin(t * 17) * 4, '#58b8ff', 0.9); circle(c, 4, 0, 4.5, '#f0fbff'); }
      break;
    case 'trident': case 'bident': {
      c.rotate(upright); shaft(50, 62, prop === 'trident' ? '#c8a050' : '#4a4458');
      c.translate(62, 0); c.lineCap = 'round'; c.lineJoin = 'round';
      const pr = prop === 'trident' ? [-11, 0, 11] : [-8, 8];
      for (const [w, cc] of F ? [[4, F]] : [[7, INK], [4, m]]) {
        c.strokeStyle = cc; c.lineWidth = w; c.beginPath(); c.moveTo(0, pr[0]); c.lineTo(0, pr[pr.length - 1]);
        for (const y of pr) { c.moveTo(0, y); c.lineTo(y === 0 ? 28 : 22, y); } c.stroke();
      }
      for (const y of pr) { const e = y === 0 ? 28 : 22; poly(c, [e + 9, y, e - 2, y - 5, e - 2, y + 5], m); }
      break;
    }
    case 'spear':
      c.rotate(thrust || p.aF < -1.5 ? (thrust ? along : 0) : p.eF > 1.45 && p.aF < 0.3 ? -0.1 : upright); shaft(44, 70);
      shape(c, () => poly(c, [68, -6, 92, 0, 68, 6]), look.metal === '#6e6470' ? '#c8c0c8' : look.metal, F, 3);
      break;
    case 'scepter':
      c.rotate(upright); shaft(50, 58, '#e8b04a');
      shape(c, () => circle(c, 64, 0, 8), '#2ab8a0', F); if (!F) { circle(c, 64, 0, 4, '#2a3a9a'); glow(c, 64, 0, 22, '#40e0c0', 0.5); }
      break;
    case 'wheat':
      c.rotate(upright + 0.3);
      for (let i = -1; i <= 1; i++) { c.save(); c.rotate(i * 0.22); line(c, -14, 0, 34, 0, F || '#c89a30', 2.5); for (let j = 0; j < 5; j++) ellipse(c, 22 + j * 5, (j % 2 ? 3 : -3), 5, 2.6, F || '#f6d060', j % 2 ? 0.5 : -0.5); c.restore(); }
      break;
    case 'torch':
      c.rotate(upright); shaft(16, 30, '#6a4028', 5);
      if (!F) { glow(c, 40, 0, 50, '#ff9a3a', 0.8); const f = Math.sin(t * 20) * 3; blob(c, [30, -7, 42, -8, 56 + f, 0, 42, 8, 30, 7], '#ff8a2a'); blob(c, [31, -4, 40, -4, 48 + f, 0, 40, 4, 31, 4], '#ffe9a0'); }
      break;
    case 'club': case 'hammer':
      c.rotate(p.aF > 2.4 || p.lean > 0.4 || thrust ? along : p.aF > 2 ? -1.9 : -1.2);
      if (prop === 'club') { shape(c, () => limb(c, -10, 0, 62, 0, 5, 15), '#6a4a34', F); if (!F) for (let i = 0; i < 3; i++) circle(c, 36 + i * 12, i % 2 ? 6 : -6, 3, '#c8b8a0'); }
      else { shaft(14, 56, '#6a4028', 6); shape(c, () => poly(c, [50, -20, 76, -20, 76, 20, 50, 20]), '#5a5460', F); if (!F) { c.fillStyle = '#ff9a3a'; c.fillRect(50, -20, 26, 4); } }
      break;
    case 'sickle': {
      c.rotate(thrust ? along - 0.5 : p.aF < -1.5 ? along + 0.6 : p.aF > 2.4 ? along : -Math.PI / 2 + 0.1); shaft(56, 80, '#2a1a24', 5);
      shape(c, () => { c.beginPath(); c.moveTo(84, -4); c.bezierCurveTo(96, 40, 60, 78, 14, 74); c.bezierCurveTo(50, 62, 70, 36, 70, 2); c.closePath(); }, '#e6dcef', F);
      if (!F) { c.strokeStyle = '#a3263a'; c.lineWidth = 3; c.beginPath(); c.moveTo(80, 4); c.bezierCurveTo(86, 38, 60, 64, 30, 70); c.stroke(); circle(c, 78, 0, 6, look.metal); }
      break;
    }
    case 'shears': {
      c.rotate(along); c.scale(1.15, 1.15);
      const open = 0.12 + (1 - (p.grip || 0)) * 0.4;
      for (const s of [-1, 1]) {
        c.save(); c.rotate(s * open);
        shape(c, () => poly(c, [4, -s * 1, 52, 0, 8, s * 7]), '#e8e4f4', F, 2.5);
        c.strokeStyle = F || INK; c.lineWidth = 5.5; circle(c, -6, -s * 7, 6); c.stroke();
        c.strokeStyle = m === look.metal ? '#f0c860' : m; c.lineWidth = 3; c.stroke();
        c.restore();
      }
      break;
    }
    case 'spindle':
      line(c, 0, -20, 0, 20, F || '#c8a070', 3); ellipse(c, 0, 8, 8, 5, F || '#f0c860'); break;
    case 'flask':
      shape(c, () => blob(c, [-3, -14, 3, -14, 4, -6, 10, 4, 0, 10, -10, 4, -4, -6]), '#7ae08a', F); if (!F) glow(c, 0, 2, 22, '#7ae08a', 0.6); break;
    case 'cup':
      shape(c, () => poly(c, [-12, -16, 12, -16, 6, -6, 2, -5, 2, 2, 7, 5, -7, 5, -2, 2, -2, -5, -6, -6]), '#f0c050', F, 3);
      if (!F) { ellipse(c, 0, -16, 12, 3, '#8ae07a'); glow(c, 0, -18, 24, '#8ae07a', 0.6); } break;
    case 'sling':
      if (!F) { const a = t * 18; c.strokeStyle = '#d8c8a0'; c.lineWidth = 1.5; const r = p.aF < -1 ? 18 : 4; const x = Math.cos(a) * r, y = p.aF < -1 ? Math.sin(a) * 6 - 14 : 16; line(c, 0, 0, x, y, '#d8c8a0', 1.5); circle(c, x, y, 5, '#ffb04a'); }
      break;
    case 'phone':
      c.fillStyle = F || INK; c.fillRect(0, -12, 6, 14); if (!F) { c.fillStyle = '#9fe8ff'; c.fillRect(4, -11, 2, 12); glow(c, 8, -5, 14, '#9fe8ff', 0.5); } break;
  }
  c.restore();
}

// ---------------------------------------------------------------- the infant
export function drawBaby(c, s = {}) {
  const t = s.t || 0, F = s.flash, run = s.run || 0, ph = s.ph || 0, wail = s.wail || 0;
  const skin = '#f2b892', cloth = '#f7efdd', hair = '#9a6236';
  const hop = Math.abs(Math.sin(ph)) * 8 * run;
  const sw = Math.sin(ph) * 7 * run;
  c.save();
  if (s.roll) { c.translate(0, -28); c.rotate(s.roll); c.translate(0, 28); }
  c.translate(0, -hop - (s.air ? 2 : 0)); c.rotate(run * 0.1 - wail * 0.12);
  const br = Math.sin(t * 3) * 0.8;
  // feet
  flesh(c, -6, -8, -12 - sw, -5, 6, 5.5, dark(skin, 0.15), F, 0);
  flesh(c, -4, -24, wail ? -20 : -14, wail ? -40 : -14, 5, 4.6, dark(skin, 0.15), F, 0);
  // swaddled body
  const body = [-15, -8, -16, -22, -6, -33 - br, 8, -33 - br, 16, -22, 15, -8, 0, -3];
  shape(c, () => blob(c, body), cloth, F);
  if (!F) {
    c.save(); blob(c, body); c.clip();
    ellipse(c, -14, -14, 12, 22, dark(cloth, 0.18));
    c.strokeStyle = '#e3a23c'; c.lineWidth = 3.2;
    c.beginPath(); c.moveTo(-18, -26); c.quadraticCurveTo(0, -14, 18, -22); c.moveTo(-18, -14); c.quadraticCurveTo(0, -4, 18, -12); c.stroke();
    c.restore();
  }
  flesh(c, 6, -8, 13 + sw, -5, 6.5, 5.8, skin, F, 0);
  // head
  c.save(); c.translate(3, -50 + br); c.rotate(-wail * 0.18 + (s.look || 0) * 0.1);
  shape(c, () => { c.beginPath(); c.ellipse(0, 0, 21, 19, 0, 0, TAU); }, skin, F);
  if (!F) {
    c.save(); c.beginPath(); c.ellipse(0, 0, 21, 19, 0, 0, TAU); c.clip(); ellipse(c, -20, 8, 14, 22, dark(skin, 0.16)); c.restore();
    circle(c, -12, 4, 5, dark(skin, 0.12)); circle(c, -12, 4, 2.4, dark(skin, 0.3));
    ellipse(c, 0, 8, 4.5, 3, 'rgba(255,105,105,0.4)'); ellipse(c, 17, 8, 3, 2.6, 'rgba(255,105,105,0.4)');
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (wail > 0.1) {
      c.strokeStyle = INK; c.lineWidth = 2.6; c.beginPath();
      c.moveTo(0, -5); c.lineTo(6, -2); c.lineTo(0, 1); c.moveTo(17, -5); c.lineTo(12, -2); c.lineTo(17, 1); c.stroke();
      ellipse(c, 9.5, 10, 5.5, 3.5 + wail * 3.5, '#6e1626'); ellipse(c, 9.5, 13, 3.2, 2, '#ff7a8a');
    } else if (s.shut || (t % 3.1) < 0.12) {
      c.strokeStyle = INK; c.lineWidth = 2.2; c.beginPath(); c.arc(3, -1, 3.2, 0.2, 2.9); c.moveTo(17.5, 0); c.arc(14.5, -1, 3, 0.2, 2.9); c.stroke();
      c.strokeStyle = '#9a4034'; c.lineWidth = 1.8; c.beginPath(); c.arc(9.5, 8, 3, 0.3, 2.8); c.stroke();
    } else {
      for (const [x, r] of [[3, 3.6], [14.5, 3.1]]) { ellipse(c, x, -1, r, 4.8, '#1c1830'); circle(c, x + 0.6, 0.5, r * 0.6, '#3a8ae0'); circle(c, x + 1.2, -2.8, 1.5, '#fff'); }
      c.strokeStyle = '#9a4034'; c.lineWidth = 1.8; c.beginPath(); c.arc(9.5, 8, 3.2, 0.3, 2.8); c.stroke();
    }
  }
  // golden-brown curls and one electric forelock
  const curls = [[-17, -8, 7], [-11, -15, 8], [-2, -18, 8], [8, -17, 7], [15, -12, 5]];
  if (!F) for (const [x, y, r] of curls) circle(c, x, y, r + 1.7, INK);
  for (const [x, y, r] of curls) circle(c, x, y, r, F || hair);
  if (!F) {
    for (const [x, y, r] of curls) { c.strokeStyle = dark(hair, 0.35); c.lineWidth = 1.4; c.beginPath(); c.arc(x, y, r * 0.5, 0, 3.5); c.stroke(); }
    const zap = wail > 0.1 ? 1 : 0.45 + 0.2 * Math.sin(t * 9);
    glow(c, 4, -30, 16 + zap * 18, '#58b8ff', zap);
    c.save(); c.translate(4, -31); c.rotate(-1.3); keraunos(c, 20 + zap * 8, 4); c.fillStyle = '#eaf8ff'; c.strokeStyle = '#2a6ad0'; c.lineWidth = 1.5; c.stroke(); c.fill(); c.restore();
  }
  c.restore();
  if (wail > 0.1) flesh(c, 8, -25, 24, -36 - wail * 5, 5.2, 4.8, skin, F, 0);
  else flesh(c, 6, -24, 17 - sw * 0.5, -15 + (s.air ? -12 : 0), 5.4, 4.8, skin, F, 0);
  c.restore();
}

export function drawStone(c, x, y, s = 1, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
  shape(c, () => blob(c, [-26, 0, -18, -16, 6, -18, 26, -6, 24, 10, 0, 16, -20, 12]), '#f6eedc');
  blob(c, [4, -17, 22, -14, 30, -2, 24, 10, 8, 6, 2, -6], '#8a8490');
  c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
  ellipse(c, 16, -8, 6, 3, '#b0aab8');
  c.strokeStyle = '#e0a040'; c.lineWidth = 3; c.beginPath(); c.moveTo(-12, -16); c.quadraticCurveTo(-4, 0, -12, 14); c.moveTo(0, -17); c.quadraticCurveTo(8, 0, 2, 15); c.stroke();
  c.restore();
}
