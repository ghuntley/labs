// Every character, built from flat-shaded primitives.
import { RigDef } from './rig.js';

export const LOOKS_P = [
  { coat: '#dcd6cc', trim: '#c8202a', hair: '#d9d2e6', glow: [1.0, 0.86, 0.55], glowHex: '#ffd98a', cape: '#b01c28', dark: '#23232b' },
  { coat: '#d8e4ea', trim: '#1f8fa8', hair: '#2c3a55', glow: [0.4, 0.9, 1.0], glowHex: '#66e5ff', cape: '#1c6f8c', dark: '#1e2530' },
  { coat: '#e6e0d0', trim: '#d88a1c', hair: '#6a2c22', glow: [1.0, 0.6, 0.25], glowHex: '#ff9a40', cape: '#b86a14', dark: '#2a2420' },
  { coat: '#e2dcea', trim: '#8a4ad0', hair: '#1c1a22', glow: [0.78, 0.55, 1.0], glowHex: '#c78cff', cape: '#6a34a8', dark: '#24202c' },
  { coat: '#dfe8dc', trim: '#3aa860', hair: '#c8a060', glow: [0.5, 1.0, 0.6], glowHex: '#80ff99', cape: '#2c8048', dark: '#1f2a22' },
];

function humanoid(d, o) {
  const { skin = '#f0d8cc', leg = '#23232b', body = '#e9e4dc', arm = body, h = 1, bulk = 1 } = o;
  d.bone('root', null, 0, 0, 0);
  d.bone('hips', 'root', 0, 0.98 * h, 0, m => { m.set(o.hips || leg, 'cloth'); m.box(0, -0.1, 0, 0.3 * bulk, 0.2, 0.2 * bulk); o.hipsFn?.(m); });
  d.bone('chest', 'hips', 0, 0.08, 0, m => {
    m.set(body, o.tex || 'cloth'); m.box(0, 0, 0, 0.25 * bulk, 0.26, 0.17 * bulk, { tx: 1.15 }); m.box(0, 0.26, 0, 0.29 * bulk, 0.24, 0.19 * bulk, { tx: 1.2, tz: 1.05 });
    o.chestFn?.(m);
  });
  d.bone('head', 'chest', 0, 0.52, 0, m => {
    m.set(skin); m.box(0, -0.04, 0, 0.09, 0.1, 0.09);
    if (o.headFn) o.headFn(m); else {
      m.set(skin); m.box(0, 0.04, 0.01, 0.17, 0.24, 0.2, { tx: 1.25, tz: 1.1 });
      m.set('#ffffff', 'face'); m.quad([-0.1, 0.07, 0.118], [0.1, 0.07, 0.118], [0.105, 0.26, 0.124], [-0.105, 0.26, 0.124]);
    }
    o.hairFn?.(m);
  });
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    d.bone('arm' + s, 'chest', 0.21 * bulk * k, 0.45, 0, m => { m.set(arm, o.tex || 'cloth'); m.box(0, -0.3, 0, 0.09 * bulk, 0.33, 0.1 * bulk, { tx: 1.25, tz: 1.2, bottom: true }); o.armFn?.(m, k); });
    d.bone('fore' + s, 'arm' + s, 0, -0.29, 0, m => { m.set(o.fore || arm, 'cloth'); m.box(0, -0.26, 0, 0.075 * bulk, 0.27, 0.085 * bulk, { tx: 1.2, tz: 1.2 }); m.set(o.hand || skin); m.cbox(0, -0.31, 0, 0.08, 0.1, 0.09); o.foreFn?.(m, k); });
    d.bone('leg' + s, 'hips', 0.09 * bulk * k, -0.04, 0, m => { m.set(leg, 'cloth'); m.box(0, -0.46, 0, 0.11 * bulk, 0.48, 0.13 * bulk, { tx: 1.3, tz: 1.25 }); o.legFn?.(m, k); });
    d.bone('shin' + s, 'leg' + s, 0, -0.45, 0, m => { m.set(o.shin || leg, 'cloth'); m.box(0, -0.44, 0, 0.09 * bulk, 0.45, 0.1 * bulk, { tx: 1.25, tz: 1.3 }); m.set(o.boot || leg); m.box(0, -0.49, 0.05, 0.11 * bulk, 0.1, 0.24); o.shinFn?.(m, k); });
  }
  return d;
}

const PI = Math.PI;
// A head shared by princess and queen. Faces +z, chin near y=0.03.
function head(m, skin = '#f6e0d6') {
  const R = [[0.03, 0.035, 0.04, 0, 0.035], [0.07, 0.088, 0.09, 0, 0.02], [0.13, 0.12, 0.12, 0, 0.008], [0.2, 0.126, 0.128, 0, 0], [0.27, 0.105, 0.115, 0, -0.005], [0.31, 0.05, 0.06, 0, -0.01]];
  const a0 = PI * 0.18, a1 = PI * 0.82, n = 8;
  m.set(skin); m.loft(R, 8, { a0: a1, a1: a0 + PI * 2 }); m.loft(R.slice(4), n, { a0, a1 });
  // the face is the front of the same shell, projected flat
  m.set('#ffffff', 'face');
  const P = (r, i) => { const a = a0 + ((a1 - a0) * i) / n; return [Math.cos(a) * r[1], r[0], r[4] + Math.sin(a) * r[2]]; };
  const uv = p => [0.5 + p[0] / 0.23, Math.min(0.99, Math.max(0.01, 1 - (p[1] - 0.03) / 0.25))];
  for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) {
    const A = P(R[j], i + 1), B = P(R[j], i), C = P(R[j + 1], i), D = P(R[j + 1], i + 1);
    m.tri(A, B, C, uv(A), uv(B), uv(C)); m.tri(A, C, D, uv(A), uv(C), uv(D));
  }
}
function limb(m, len, r0, r1, r2 = (r0 + r1) / 2, n = 6) { m.loft([[-len, r1, r1], [-len * 0.45, r2, r2 * 1.05], [0, r0, r0], [r0 * 0.6, r0 * 0.6, r0 * 0.6]], n, { bottom: true }); }

export function princess(look = 0) {
  const L = LOOKS_P[look % LOOKS_P.length], d = new RigDef(), G = '#e0b860', skin = '#f6e0d6';
  d.bone('root', null, 0, 0, 0);
  d.bone('hips', 'root', 0, 0.98, 0, m => {
    m.set(L.dark, 'silk'); m.loft([[-0.12, 0.1, 0.08], [0, 0.15, 0.105], [0.1, 0.12, 0.09]], 8);
    // layered, pleated skirt
    m.jit = 0.1;
    m.set(L.trim, 'silk'); m.loft([[-0.47, 0.37, 0.33, 0, -0.02, 0.07], [-0.2, 0.25, 0.21, 0, 0, 0.04], [0.06, 0.135, 0.105]], 12, { caps: false });
    m.set(L.coat, 'silk'); m.loft([[-0.36, 0.345, 0.305, 0, -0.01, 0.08], [-0.14, 0.25, 0.215, 0, 0, 0.05], [0.08, 0.14, 0.11]], 12, { caps: false, rot: 0.26 });
    m.jit = 0;
    m.set(G, 'white', 0.15); m.loft([[-0.375, 0.352, 0.312, 0, -0.01, 0.08], [-0.345, 0.343, 0.303, 0, -0.01, 0.08]], 12, { caps: false, rot: 0.26 });
    // front tabard
    m.set(L.coat, 'silk'); m.quad([-0.09, -0.56, 0.36], [0.09, -0.56, 0.36], [0.07, 0.05, 0.125], [-0.07, 0.05, 0.125]);
    m.tri([-0.09, -0.56, 0.36], [0, -0.66, 0.38], [0.09, -0.56, 0.36]);
    m.set(G, 'white', 0.2); m.quad([-0.015, -0.56, 0.366], [0.015, -0.56, 0.366], [0.012, 0.05, 0.131], [-0.012, 0.05, 0.131]);
  });
  d.bone('chest', 'hips', 0, 0.08, 0, m => {
    m.set(L.coat, 'silk'); m.loft([[-0.02, 0.135, 0.105], [0.1, 0.108, 0.085], [0.24, 0.135, 0.1, 0, 0.008], [0.33, 0.155, 0.118, 0, 0.018], [0.42, 0.165, 0.1], [0.48, 0.09, 0.07]], 10);
    m.set(L.dark, 'silk'); m.loft([[0.0, 0.142, 0.112], [0.1, 0.116, 0.093], [0.2, 0.134, 0.104, 0, 0.006]], 10, { caps: false }); // bodice
    m.set(G, 'white', 0.15); m.loft([[0.0, 0.146, 0.116], [0.035, 0.138, 0.11]], 10, { caps: false }); m.loft([[0.19, 0.137, 0.107, 0, 0.006], [0.215, 0.14, 0.108, 0, 0.008]], 10, { caps: false });
    for (let i = 0; i < 3; i++) m.cbox(0, 0.07 + i * 0.045, 0.1 + i * 0.004, 0.05, 0.014, 0.02);
    m.set(L.trim, 'silk'); m.loft([[0.44, 0.2, 0.14], [0.5, 0.1, 0.09], [0.56, 0.085, 0.08, 0, -0.01]], 10, { caps: false }); // mantle collar
    m.set(G, 'white', 0.2); m.loft([[0.435, 0.204, 0.144], [0.45, 0.19, 0.137]], 10, { caps: false });
    m.set(L.glowHex, 'white', 1); m.gem(0, 0.4, 0.135, 0.03, 0.045);
  });
  d.bone('head', 'chest', 0, 0.52, 0, m => {
    m.set('#e6c4ba'); m.loft([[-0.06, 0.04, 0.04], [0.08, 0.036, 0.038]], 6);
    m.push(0, 0, 0, 0, 0, 0, 1.12);
    head(m, skin);
    m.set(L.hair, 'hair'); m.jit = 0.08;
    m.loft([[0.17, 0.142, 0.15, 0, -0.012], [0.25, 0.138, 0.148, 0, -0.012], [0.31, 0.1, 0.11, 0, -0.015], [0.345, 0.03, 0.04, 0, -0.02]], 10);
    m.loft([[-0.02, 0.15, 0.13, 0, -0.05], [0.1, 0.15, 0.15, 0, -0.03], [0.2, 0.143, 0.152, 0, -0.012]], 8, { a0: PI * 0.92, a1: PI * 2.08 });
    // bangs
    for (let i = -3; i <= 3; i++) { const a = PI / 2 + i * 0.3, len = [0.09, 0.07, 0.05, 0.085, 0.05, 0.07, 0.09][i + 3]; const x = Math.cos(a) * 0.128, z = Math.sin(a) * 0.138;
      m.push(x, 0.27, z, -a + PI / 2, -0.12); m.box(0, -len - 0.03, 0, 0.012, len + 0.05, 0.02, { tx: 5, tz: 1.5, bottom: false }); m.pop(); }
    // side locks
    for (const k of [1, -1]) { m.push(0.128 * k, 0.2, 0.05, 0, 0, 0.05 * k); m.loft([[-0.36, 0.004, 0.004, 0, 0.02], [-0.2, 0.028, 0.04, 0, 0.015], [0, 0.03, 0.055]], 5); m.set(L.trim); m.box(0, -0.2, 0.015, 0.065, 0.03, 0.09); m.set(L.hair, 'hair'); m.pop(); }
    m.jit = 0; m.pop();
  });
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    d.bone('arm' + s, 'chest', 0.185 * k, 0.43, 0, m => {
      m.set(L.coat, 'silk'); limb(m, 0.28, 0.048, 0.036);
      m.loft([[-0.1, 0.06, 0.06], [-0.04, 0.085, 0.085], [0.03, 0.07, 0.07], [0.06, 0.03, 0.03]], 8); // puff sleeve
      m.set(G, 'white', 0.15); m.loft([[-0.115, 0.058, 0.058], [-0.095, 0.064, 0.064]], 8, { caps: false });
    });
    d.bone('fore' + s, 'arm' + s, 0, -0.28, 0, m => {
      m.set(L.dark, 'silk'); limb(m, 0.25, 0.037, 0.03);
      m.set(L.coat, 'silk'); m.loft([[-0.25, 0.058, 0.058], [-0.13, 0.042, 0.042]], 6, { caps: false });
      m.set(L.trim); m.loft([[-0.255, 0.06, 0.06], [-0.235, 0.058, 0.058]], 6, { caps: false });
      m.set('#f4f0ea'); m.ball(0, -0.29, 0, 0.036, 0.05, 0.04, 6, 4);
    });
    d.bone('leg' + s, 'hips', 0.085 * k, -0.04, 0, m => { m.set(L.dark, 'silk'); limb(m, 0.46, 0.075, 0.048, 0.064); });
    d.bone('shin' + s, 'leg' + s, 0, -0.45, 0, m => {
      m.set(L.dark, 'silk'); limb(m, 0.44, 0.048, 0.034, 0.05);
      m.set(L.coat, 'silk'); m.loft([[-0.45, 0.046, 0.052], [-0.3, 0.05, 0.056, 0, -0.005], [-0.12, 0.062, 0.066]], 7, { caps: false });
      m.set(G, 'white', 0.15); m.loft([[-0.13, 0.065, 0.069], [-0.105, 0.066, 0.07]], 7, { caps: false });
      m.set(L.coat, 'silk'); m.box(0, -0.49, 0.045, 0.095, 0.085, 0.21, { tx: 0.8, tz: 0.6, oz: -0.04 });
      m.set(L.dark); m.box(0, -0.495, 0.045, 0.1, 0.02, 0.215);
    });
  }
  d.bone('hair1', 'head', 0, 0.2, -0.13, m => {
    m.set(L.hair, 'hair'); m.jit = 0.1;
    m.loft([[-0.45, 0.2, 0.06, 0, -0.07, 0.12], [-0.2, 0.18, 0.07, 0, -0.05, 0.08], [0.08, 0.12, 0.06, 0, 0]], 8, { bottom: true });
    m.jit = 0;
  });
  d.bone('hair2', 'hair1', 0, -0.43, -0.07, m => {
    m.jit = 0.1;
    for (let i = -2; i <= 2; i++) { const len = 0.5 - Math.abs(i) * 0.07; m.set(L.hair, 'hair'); m.loft([[-len, 0.005, 0.005, i * 0.1, -0.03], [-len * 0.5, 0.05, 0.035, i * 0.09, -0.02], [0.02, 0.055, 0.045, i * 0.075, 0]], 5);
      m.set(L.glowHex, 'white', 0.7); m.loft([[-len - 0.01, 0.004, 0.004, i * 0.1, -0.03], [-len + 0.1, 0.026, 0.02, i * 0.098, -0.028]], 5, { caps: false }); }
    m.jit = 0;
  });
  d.bone('crown', 'head', 0, 0.385, -0.01, m => {
    m.set(G, 'white', 0.5); m.ring(0, 0, 0, 0.13, 0.022, 0.03, 10);
    for (let i = 0; i < 7; i++) { const a = PI / 2 + (i - 3) * 0.62, hh = [0.08, 0.12, 0.16, 0.24][3 - Math.abs(i - 3)];
      m.set(G, 'white', 0.5); m.rod([Math.cos(a) * 0.13, 0.02, Math.sin(a) * 0.13], [Math.cos(a) * 0.15, 0.05 + hh * 0.5, Math.sin(a) * 0.15], 0.018, 0.004, 4);
      m.set(L.glowHex, 'white', 1); m.gem(Math.cos(a) * 0.155, 0.09 + hh * 0.62, Math.sin(a) * 0.155, 0.022, hh * 0.36); }
  });
  // two-part mantle, open at the front
  const cape = (y0, y1, r0, r1, z0, z1) => [[y0, r0, r0 * 0.62, 0, z0, 0.07], [(y0 + y1) / 2, (r0 + r1) / 2, ((r0 + r1) / 2) * 0.62, 0, (z0 + z1) / 2, 0.05], [y1, r1, r1 * 0.62, 0, z1, 0.02]];
  const arc = { a0: PI * 1.02, a1: PI * 1.98 };
  d.bone('cape1', 'chest', 0, 0.47, -0.06, m => { m.jit = 0.12; m.set(L.cape, 'silk'); m.loft(cape(-0.55, 0, 0.36, 0.2, -0.02, 0.06), 8, arc); m.jit = 0; });
  d.bone('cape2', 'cape1', 0, -0.55, -0.02, m => {
    m.jit = 0.12; m.set(L.cape, 'silk'); m.loft(cape(-0.55, 0.01, 0.5, 0.36, -0.06, 0), 8, arc); m.jit = 0;
    m.set(G, 'white', 0.25); m.loft([[-0.56, 0.508, 0.508 * 0.62, 0, -0.06, 0.07], [-0.5, 0.495, 0.495 * 0.62, 0, -0.055, 0.07]], 8, arc);
  });
  d.bone('blade', 'foreR', 0, -0.29, 0, m => {
    m.set(L.dark); m.cbox(0, 0, 0, 0.035, 0.035, 0.24);
    m.set(G, 'white', 0.2); m.gem(0, 0, -0.14, 0.03, 0.03); m.cbox(0, 0, 0.13, 0.04, 0.2, 0.035);
    for (const k of [1, -1]) m.rod([0, 0.09 * k, 0.13], [0, 0.15 * k, 0.22], 0.02, 0.003, 4);
    m.push(0, 0, 0.15, 0, PI / 2);
    m.set(L.glowHex, 'white', 1); m.loft([[0, 0.016, 0.05], [0.9, 0.014, 0.04], [1.25, 0.002, 0.002]], 4);
    m.set('#ffffff', 'white', 1); m.loft([[0, 0.02, 0.016], [1.0, 0.017, 0.012], [1.15, 0.002, 0.002]], 4);
    m.pop();
  });
  d.bone('gun', 'foreL', 0, -0.29, 0, m => {
    m.push(0, 0, 0, 0, PI / 2);
    m.set('#e8e4dc', 'hull'); m.cbox(0, 0.05, 0.1, 0.07, 0.1, 0.34); m.set(L.trim); m.cbox(0, -0.03, 0, 0.055, 0.13, 0.07);
    m.set(G); m.cbox(0, 0.108, 0.1, 0.03, 0.02, 0.3);
    m.set(L.glowHex, 'white', 1); m.cbox(0, 0.06, 0.28, 0.055, 0.055, 0.04);
    m.pop();
  });
  return d;
}

// ------------------------------------------------------------------ foes
const RED = '#ff2a1c', HOT = '#ffb0a0';
export function mite() {
  const d = new RigDef();
  d.bone('root', null, 0, 0, 0);
  d.bone('body', 'root', 0, 0.45, 0, m => {
    m.jit = 0.2; m.set('#5a5e6a', 'hull'); m.ball(0, 0.05, 0, 0.5, 0.3, 0.55, 7, 4);
    m.set('#c0402c', 'rust'); m.ball(0, 0.18, -0.08, 0.42, 0.22, 0.42, 6, 3);
    m.set(RED, 'white', 1); m.cbox(0, 0.4, -0.1, 0.1, 0.06, 0.4);
    m.jit = 0; m.set(RED, 'white', 1); m.cbox(0, 0.05, 0.5, 0.34, 0.1, 0.1); m.cbox(0.2, 0.14, 0.42, 0.08, 0.08, 0.08); m.cbox(-0.2, 0.14, 0.42, 0.08, 0.08, 0.08);
    m.set('#b8bcc0'); for (const k of [1, -1]) m.rod([0.25 * k, -0.05, 0.4], [0.12 * k, -0.1, 0.85], 0.07, 0, 4);
  });
  for (let i = 0; i < 6; i++) {
    const k = i < 3 ? 1 : -1, zz = ((i % 3) - 1) * 0.3;
    d.bone('l' + i, 'body', 0.35 * k, 0, zz, m => { m.set('#6a6e78'); m.rod([0, 0, 0], [0.4 * k, 0.2, zz * 0.5], 0.06, 0.05, 4); m.rod([0.4 * k, 0.2, zz * 0.5], [0.6 * k, -0.45, zz * 0.9], 0.05, 0.01, 4); });
  }
  return d;
}
export function warden() {
  const d = new RigDef();
  humanoid(d, {
    h: 1.05, bulk: 1.35, body: '#6a707c', tex: 'hull', leg: '#44474f', arm: '#6a707c', fore: '#44474f', hand: '#1a1a1e', skin: '#2a2c32', boot: '#1a1a1e',
    chestFn: m => { m.set('#b03428', 'rust'); m.box(0, 0.22, 0.02, 0.46, 0.3, 0.32, { tx: 1.15 }); m.set(RED, 'white', 1); m.cbox(0, 0.36, 0.19, 0.1, 0.16, 0.04); m.set('#5a1010', 'flesh'); m.jit = 0.4; m.ball(0.12, 0.5, -0.12, 0.2, 0.16, 0.18, 6, 3, 0.5); m.jit = 0; },
    hipsFn: m => { m.set('#6a1c1c', 'cloth'); m.box(0, -0.6, 0.15, 0.26, 0.6, 0.03, { tx: 1.2 }); m.box(0, -0.55, -0.15, 0.36, 0.55, 0.03); },
    headFn: m => { m.set('#5a5f68', 'hull'); m.box(0, 0.02, 0, 0.24, 0.34, 0.28, { tx: 0.8, tz: 0.85 }); m.set('#ffffff', 'visor'); m.quad([-0.11, 0.1, 0.145], [0.11, 0.1, 0.145], [0.1, 0.28, 0.135], [-0.1, 0.28, 0.135]); m.set('#7a2420'); m.box(0, 0.34, -0.04, 0.04, 0.22, 0.34, { tz: 0.6 }); },
    armFn: (m, k) => { m.set('#9a9ea8', 'hull'); m.box(0.04 * k, -0.12, 0, 0.26, 0.22, 0.3, { tx: 0.7, tz: 0.8 }); },
    shinFn: m => { m.set('#5a5f68', 'hull'); m.box(0, -0.4, 0.03, 0.16, 0.36, 0.16); },
  });
  d.bone('weapon', 'foreR', 0, -0.31, 0, m => {
    m.set('#2a2420', 'bark'); m.rod([0, 0, -0.9], [0, 0, 1.7], 0.035, 0.035, 4);
    m.set('#a8acb4', 'hull'); m.push(0, 0, 1.35); m.cbox(0, 0.2, 0, 0.04, 0.4, 0.55, { tz: 1.3 }); m.pop();
    m.set(RED, 'white', 1); m.cbox(0, 0.42, 1.35, 0.05, 0.05, 0.72);
    m.set('#a8acb4'); m.rod([0, 0, 1.7], [0, 0, 2.15], 0.06, 0, 4);
  });
  return d;
}
export function eye() {
  const d = new RigDef();
  d.bone('root', null, 0, 0, 0);
  d.bone('body', 'root', 0, 1.5, 0, m => {
    m.jit = 0.15; m.set('#b8bcc0', 'hull'); m.ball(0, 0, 0, 0.5, 0.46, 0.5, 8, 5); m.jit = 0;
    m.set('#1c1d22'); m.push(0, 0, 0.36, 0, Math.PI / 2); m.cyl(0, 0, 0, 0.32, 0.28, 0.16, 8); m.set(RED, 'white', 1); m.cyl(0, 0.16, 0, 0.2, 0.2, 0.03, 8); m.set(HOT, 'white', 1); m.cyl(0, 0.19, 0, 0.08, 0.08, 0.02, 6); m.pop();
    m.set('#2a2c32'); m.rod([0, 0.4, -0.1], [0, 0.95, -0.25], 0.025, 0.015, 3); m.set(RED, 'white', 1); m.cbox(0, 0.97, -0.25, 0.07, 0.07, 0.07);
    m.set('#c8a030', 'hazard'); m.cyl(0, -0.08, 0, 0.52, 0.52, 0.12, 8, { caps: false });
  });
  for (const [s, k] of [['L', 1], ['R', -1]]) d.bone('fin' + s, 'body', 0.5 * k, 0, -0.05, m => { m.set('#3a3d46', 'hull'); m.cbox(0.18 * k, 0, 0, 0.36, 0.06, 0.5); m.set('#23252b'); m.push(0.38 * k, 0, 0); m.cyl(0, -0.15, 0, 0.12, 0.14, 0.3, 6, { bottom: true }); m.set(RED, 'white', 1); m.cyl(0, -0.18, 0, 0.09, 0.09, 0.04, 6, { bottom: true }); m.pop(); });
  d.bone('tail', 'body', 0, -0.4, 0, m => { m.set('#18181a'); m.rod([0, 0, 0], [0.05, -0.5, -0.1], 0.04, 0.03, 3); m.rod([0.05, -0.5, -0.1], [-0.05, -0.9, 0], 0.03, 0.01, 3); });
  return d;
}
export function bulwark() {
  const d = new RigDef();
  humanoid(d, {
    h: 1.0, bulk: 1.9, body: '#596068', tex: 'hull', leg: '#2e3138', arm: '#596068', fore: '#3a3e46', hand: '#22252a', skin: '#2e3138', boot: '#22252a',
    chestFn: m => { m.set('#6a7078', 'hull'); m.box(0, 0.05, 0, 0.62, 0.55, 0.46, { tx: 1.2, tz: 1.1 }); m.set('#ffffff', 'hazard'); m.box(0, 0.08, 0, 0.66, 0.12, 0.5); m.set('#3a3e46', 'rust'); m.cyl(0.2, 0.5, -0.25, 0.1, 0.1, 0.5, 6); m.cyl(-0.2, 0.5, -0.25, 0.1, 0.1, 0.5, 6); m.set('#ff7a20', 'white', 1); m.cbox(0, 0.35, -0.27, 0.3, 0.24, 0.06); },
    headFn: m => { m.set('#3a3e46', 'hull'); m.box(0, 0.05, 0.05, 0.3, 0.24, 0.3, { tx: 0.8 }); m.set(RED, 'white', 1); m.cbox(0, 0.17, 0.21, 0.22, 0.05, 0.04); },
    armFn: (m, k) => { m.set('#c87a20', 'rust'); m.box(0.05 * k, -0.15, 0, 0.36, 0.3, 0.42, { tx: 0.8, tz: 0.8 }); },
  });
  d.bone('shield', 'chest', 0.1, 0.1, 0.62, m => {
    m.set('#7d848c', 'plate'); m.cbox(0, -0.1, 0, 1.5, 1.7, 0.14, { tx: 0.9 });
    m.set('#ffffff', 'hazard'); m.cbox(0, -0.7, 0.08, 1.4, 0.25, 0.03); m.cbox(0, 0.55, 0.08, 1.3, 0.18, 0.03);
    m.set('#3a3e46', 'rust'); m.cbox(0, -0.1, 0.09, 0.2, 1.5, 0.06);
    m.set(RED, 'white', 1); m.cbox(0.4, 0.25, 0.08, 0.4, 0.07, 0.03); m.cbox(-0.4, 0.25, 0.08, 0.4, 0.07, 0.03);
  });
  return d;
}
export function buoy() {
  const d = new RigDef();
  d.bone('root', null, 0, 0, 0);
  d.bone('body', 'root', 0, 0.95, 0, m => {
    m.jit = 0.25; m.set('#7a1c18', 'flesh'); m.ball(0, 0, 0, 0.55, 0.55, 0.55, 8, 5, 0.25); m.jit = 0;
    m.set('#c8c0b0', 'rust'); m.cyl(0, -0.1, 0, 0.62, 0.62, 0.2, 8);
    m.set('#2a2c32');
    for (let i = 0; i < 8; i++) { const a = i * 0.785, y = i % 2 ? 0.3 : -0.3; m.rod([Math.cos(a) * 0.4, y, Math.sin(a) * 0.4], [Math.cos(a) * 0.75, y * 1.9, Math.sin(a) * 0.75], 0.09, 0, 4); }
    m.rod([0, 0.5, 0], [0, 0.95, 0], 0.05, 0.04, 4);
  });
  d.bone('core', 'body', 0, 0, 0, m => { m.set('#ff5020', 'white', 1); m.gem(0, 1.02, 0, 0.14, 0.16, 6); for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.4; m.cbox(Math.cos(a) * 0.5, 0.25, Math.sin(a) * 0.5, 0.16, 0.12, 0.16); m.cbox(Math.cos(a + 0.8) * 0.5, -0.25, Math.sin(a + 0.8) * 0.5, 0.14, 0.1, 0.14); } });
  return d;
}
export function lancer() {
  const d = new RigDef();
  humanoid(d, {
    h: 1.1, bulk: 0.95, body: '#30343c', tex: 'cloth', leg: '#1e2026', arm: '#30343c', hand: '#111', skin: '#c8b8b0', boot: '#111',
    chestFn: m => { m.set('#8a8f98', 'cloth'); m.box(0, 0.3, 0, 0.5, 0.24, 0.34, { tx: 0.6, tz: 0.7 }); },
    hipsFn: m => { m.set('#5a6070', 'cloth'); m.cyl(0, -0.75, 0, 0.36, 0.17, 0.85, 7, { caps: false }); },
    headFn: m => { m.set('#8a8f98', 'cloth'); m.cyl(0, -0.02, -0.02, 0.17, 0.15, 0.26, 6); m.cyl(0, 0.24, -0.02, 0.15, 0, 0.3, 6); m.set('#0c0c10'); m.cbox(0, 0.13, 0.13, 0.16, 0.16, 0.06); m.set(RED, 'white', 1); m.cbox(0.03, 0.14, 0.165, 0.06, 0.06, 0.03); },
  });
  d.bone('weapon', 'chest', -0.15, 0.36, 0.25, m => {
    m.set('#1c1d22', 'hull'); m.cbox(0, 0, 0.5, 0.09, 0.14, 1.1); m.rod([0, 0.02, 1], [0, 0.02, 2.1], 0.035, 0.03, 4);
    m.set('#8a8f98'); m.cbox(0, 0.13, 0.45, 0.06, 0.07, 0.4); m.set(RED, 'white', 1); m.cbox(0, 0.13, 0.66, 0.05, 0.05, 0.03); m.cbox(0, 0.02, 2.1, 0.07, 0.07, 0.07);
    for (let i = 0; i < 3; i++) m.cbox(0, 0.02, 1.2 + i * 0.25, 0.1, 0.1, 0.03);
  });
  return d;
}
export function heron() {
  const d = new RigDef();
  d.bone('root', null, 0, 0, 0);
  d.bone('body', 'root', 0, 1.7, 0, m => {
    m.jit = 0.15; m.set('#c8ccd0', 'hull'); m.push(0, 0, 0, 0, -0.3); m.ball(0, 0, 0, 0.38, 0.36, 0.7, 7, 4); m.pop(); m.jit = 0;
    m.set('#3a3d46', 'plate'); for (const k of [1, -1]) { m.push(0.36 * k, 0.1, -0.1, 0, -0.2, 0.3 * k); m.cbox(0, 0, -0.2, 0.06, 0.5, 1.2, { tz: 0.7 }); m.pop(); }
    m.rod([0, 0, -0.6], [0, -0.2, -1.3], 0.15, 0, 4);
  });
  d.bone('neck', 'body', 0, 0.2, 0.5, m => { m.set('#8a8f98'); m.rod([0, 0, 0], [0, 0.6, 0.25], 0.1, 0.08, 5); m.rod([0, 0.6, 0.25], [0, 1.0, 0.05], 0.08, 0.07, 5); });
  d.bone('head', 'neck', 0, 1.0, 0.05, m => { m.set('#c8ccd0', 'hull'); m.cbox(0, 0.05, 0.1, 0.2, 0.2, 0.36); m.set('#d8a030'); m.rod([0, 0.03, 0.25], [0, -0.05, 1.05], 0.08, 0, 4); m.set(RED, 'white', 1); m.cbox(0, 0.09, 0.2, 0.23, 0.06, 0.08); m.set('#3a3d46'); m.rod([0, 0.12, -0.05], [0, 0.3, -0.5], 0.04, 0, 3); });
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    d.bone('leg' + s, 'body', 0.18 * k, -0.2, 0, m => { m.set('#2a2c32'); m.rod([0, 0, 0], [0, -0.75, -0.25], 0.06, 0.05, 4); });
    d.bone('shin' + s, 'leg' + s, 0, -0.75, -0.25, m => { m.set('#2a2c32'); m.rod([0, 0, 0], [0, -0.75, 0.25], 0.05, 0.04, 4); m.set(RED, 'white', 1); m.cbox(0, 0, 0, 0.1, 0.1, 0.1); m.set('#2a2c32'); m.box(0, -0.78, 0.35, 0.2, 0.05, 0.4); });
  }
  return d;
}
export function dummy() {
  const d = new RigDef();
  d.bone('root', null, 0, 0, 0, m => { m.set('#3a3e46', 'rust'); m.cyl(0, 0, 0, 0.45, 0.4, 0.15, 8); });
  d.bone('body', 'root', 0, 0.15, 0, m => {
    m.set('#55585e'); m.cyl(0, 0, 0, 0.06, 0.06, 0.9, 5);
    m.set('#b8a888', 'cloth'); m.cyl(0, 0.8, 0, 0.22, 0.3, 0.6, 7, { sz: 0.7, bottom: true }); m.ball(0, 1.62, 0, 0.17, 0.2, 0.17, 6, 4);
    m.rod([-0.6, 1.3, 0], [0.6, 1.3, 0], 0.05, 0.05, 4);
    m.set('#c8202a', 'white', 0.4); m.push(0, 1.12, 0.2, 0, Math.PI / 2); m.cyl(0, 0, 0, 0.14, 0.14, 0.03, 8); m.pop();
  });
  return d;
}
export function pylon() {
  const d = new RigDef();
  d.bone('root', null, 0, 0, 0, m => { m.set('#2a2428', 'dark'); m.cyl(0, 0, 0, 0.9, 0.6, 0.5, 6); m.cyl(0, 0.5, 0, 0.4, 0.25, 1.2, 6); });
  d.bone('core', 'root', 0, 2.5, 0, m => { m.set('#ff3040', 'white', 1); m.gem(0, 0, 0, 0.45, 0.8, 6); });
  d.bone('ring', 'root', 0, 2.5, 0, m => { m.set('#c8a050', 'rust', 0.2); m.ring(0, -0.05, 0, 0.85, 0.1, 0.1, 10); for (let i = 0; i < 3; i++) { const a = i * 2.094; m.set('#3a3238', 'dark'); m.gem(Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85, 0.15, 0.4); } });
  return d;
}

// ------------------------------------------------------------------ bosses
export function harbour() {
  const d = new RigDef();
  const Y = '#c8862a', G = '#4a5058', Dk = '#25282e';
  d.bone('root', null, 0, 0, 0);
  d.bone('body', 'root', 0, 4.2, 0, m => {
    m.jit = 0.12;
    m.set(G, 'hull'); m.box(0, -0.8, 0, 3.6, 1.4, 3, { tx: 1.15, tz: 1.1, bottom: true });
    m.set(Y, 'rust'); m.box(0, 0.6, -0.2, 4.4, 2.2, 3.2, { tx: 0.8, tz: 0.85 });
    m.set('#ffffff', 'hazard'); m.box(0, 0.6, -0.2, 4.46, 0.45, 3.26);
    m.set(Dk, 'grate'); m.box(0, 2.8, -0.4, 2.6, 0.5, 2);
    for (const k of [1, -1]) { m.set(Dk, 'rust'); m.cyl(1.1 * k, 2.6, -1.3, 0.35, 0.3, 2.2, 6); m.set(G, 'container'); m.box(2.5 * k, 0.8, -0.2, 1.2, 1.8, 2.4); }
    m.jit = 0; m.set('#ff7a20', 'white', 1); for (let i = -2; i <= 2; i++) m.box(i * 0.5, 1.4, 1.36, 0.25, 0.9, 0.1, { oz: -0.1 });
    m.set(Dk); m.rod([0, 3, -1], [0, 6.5, -1.6], 0.12, 0.05, 4); m.rod([-1.5, 5.2, -1.4], [1.5, 5.2, -1.4], 0.07, 0.07, 3);
    m.set(RED, 'white', 1); m.cbox(0, 6.6, -1.6, 0.3, 0.3, 0.3);
  });
  d.bone('head', 'body', 0, 3.2, 0.9, m => {
    m.set('#b8bcc0', 'hull'); m.push(0, 0.7, 0, 0, Math.PI / 2); m.cyl(0, -0.9, 0, 0.9, 1.15, 1.9, 10, { bottom: true });
    m.set(Dk); m.cyl(0, 1.0, 0, 1.2, 1.2, 0.25, 10);
    m.set('#ffe0a0', 'white', 1); m.cyl(0, 1.25, 0, 0.95, 0.95, 0.05, 10);
    m.set(RED, 'white', 1); m.cyl(0, 1.3, 0, 0.45, 0.45, 0.05, 8); m.pop();
    m.set(Y, 'rust'); m.box(0, 1.75, 0.3, 2.2, 0.25, 2.2);
  });
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    d.bone('arm' + s, 'body', 2.9 * k, 2.0, 0, m => { m.jit = 0.1; m.set(Y, 'rust'); m.cbox(0.5 * k, 0, 0, 1.4, 1.4, 1.6); m.box(0.7 * k, -2.8, 0, 0.8, 2.4, 0.9, { bottom: true }); m.set(Dk); m.rod([1.2 * k, 0, 0.5], [1.0 * k, -2.6, 0.5], 0.12, 0.12, 4); });
    d.bone('fore' + s, 'arm' + s, 0.7 * k, -2.8, 0, m => {
      m.jit = 0.1;
      if (k < 0) { // anchor fist
        m.set(G, 'hull'); m.box(0, -1.6, 0, 1.1, 1.7, 1.2, { bottom: true });
        m.set(Dk, 'rust'); m.box(0, -3.4, 0, 0.6, 2, 0.6); m.cbox(0, -3.3, 0, 0.7, 0.7, 3.6);
        for (const q of [1, -1]) { m.rod([0, -3.4, 1.7 * q], [0, -2.2, 2.5 * q], 0.4, 0.05, 4); }
        m.cbox(0, -1.9, 0, 2.2, 0.4, 0.4);
      } else { // claw crane
        m.set(Y, 'rust'); m.box(0, -2.2, 0, 0.9, 2.3, 0.9, { tx: 1.1, bottom: true });
        m.set('#ffffff', 'hazard'); m.box(0, -2.3, 0, 1.3, 0.5, 1.3, { bottom: true });
        m.set(Dk, 'rust'); for (let i = 0; i < 3; i++) { const a = i * 2.094; m.rod([Math.cos(a) * 0.5, -2.3, Math.sin(a) * 0.5], [Math.cos(a) * 1.1, -3.2, Math.sin(a) * 1.1], 0.22, 0.18, 4); m.rod([Math.cos(a) * 1.1, -3.2, Math.sin(a) * 1.1], [Math.cos(a) * 0.4, -4.1, Math.sin(a) * 0.4], 0.18, 0.03, 4); }
      }
      m.jit = 0;
    });
    for (const [f, q] of [['F', 1], ['B', -1]]) {
      d.bone('leg' + s + f, 'body', 1.5 * k, -0.4, 1.1 * q, m => { m.set(G, 'hull'); m.rod([0, 0, 0], [1.5 * k, 0.6, 1.0 * q], 0.5, 0.4, 5); m.set(Y, 'rust'); m.cbox(1.5 * k, 0.6, 1.0 * q, 1, 1, 1); });
      d.bone('shin' + s + f, 'leg' + s + f, 1.5 * k, 0.6, 1.0 * q, m => { m.set(Dk, 'rust'); m.rod([0, 0, 0], [0.5 * k, -4.2, 0.4 * q], 0.38, 0.28, 5); m.set(Y, 'rust'); m.rod([0.1 * k, -0.6, 0.08 * q], [0.3 * k, -2.4, 0.24 * q], 0.5, 0.42, 5); m.set(G, 'plate'); m.cyl(0.5 * k, -4.4, 0.4 * q, 0.9, 0.6, 0.5, 6); });
    }
  }
  return d;
}
export function reel() {
  const d = new RigDef();
  d.bone('root', null, 0, 0, 0);
  d.bone('body', 'root', 0, 4.5, 0, m => {
    m.jit = 0.2; m.set('#3a2a24', 'flesh'); m.ball(0, 0, 0, 1.9, 2.1, 1.7, 9, 6, 0.2); m.jit = 0;
    // porcelain mask
    m.set('#e8e0d0', 'porcelain'); m.ball(0, 0.2, 1.25, 1.15, 1.5, 0.7, 8, 6);
    m.set('#120c0c'); for (const k of [1, -1]) { m.push(0.45 * k, 0.5, 1.86, 0, 0, 0.25 * k); m.cbox(0, 0, 0, 0.5, 0.16, 0.2); m.pop(); }
    m.set('#ff4a7a', 'white', 1); for (const k of [1, -1]) { m.cbox(0.45 * k, 0.5, 1.95, 0.16, 0.16, 0.1); m.cbox(0.45 * k, 0.05, 1.9, 0.05, 0.7, 0.08); }
    m.set('#120c0c'); m.cbox(0, -0.55, 1.86, 0.4, 0.12, 0.15);
    m.set('#c8a050', 'rust'); m.push(0, 1.9, 0.3, 0, 0.3); for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.6; m.rod([Math.sin(a) * 0.9, Math.cos(a) * 0.3, 0], [Math.sin(a) * 2.2, Math.cos(a) * 2.0 + 0.4, -0.3], 0.12, 0, 4); } m.pop();
  });
  for (const [s, k] of [['L', 1], ['R', -1]]) d.bone('reel' + s, 'body', 2.7 * k, 1.2, -0.4, m => {
    m.push(0, 0, 0, 0, Math.PI / 2);
    m.set('#a8a49a', 'hull'); m.cyl(0, -0.2, 0, 1.9, 1.9, 0.12, 14, { bottom: true }); m.cyl(0, 0.15, 0, 1.9, 1.9, 0.12, 14, { bottom: true });
    m.set('#3a2418', 'noise'); m.cyl(0, -0.1, 0, 1.4, 1.4, 0.28, 12);
    m.set('#15100e'); for (let i = 0; i < 3; i++) { const a = i * 2.094; m.cyl(Math.cos(a) * 1.05, 0.27, Math.sin(a) * 1.05, 0.5, 0.5, 0.03, 8); }
    m.set('#ff4a7a', 'white', 1); m.cyl(0, 0.27, 0, 0.3, 0.3, 0.08, 6);
    m.pop();
  });
  d.bone('halo', 'body', 0, 0, 0, m => {
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; m.push(Math.cos(a) * 3.6, Math.sin(i * 2.1) * 1.2 - 0.5, Math.sin(a) * 3.6, Math.PI / 2 - a);
      m.push(0, 0, 0); m.set('#6a6458', 'hull'); m.cbox(0, 0, 0, 1.1, 0.9, 0.8); m.set('#ffffff', i % 2 ? 'screen' : 'screenRed'); m.quad([-0.45, -0.35, 0.41], [0.45, -0.35, 0.41], [0.45, 0.35, 0.41], [-0.45, 0.35, 0.41]); m.pop(); m.pop(); }
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + 0.5;
    let parent = 'body', x = Math.cos(a) * 1.1, y = -1.5, z = Math.sin(a) * 1.0;
    for (let s = 0; s < 3; s++) {
      const n = `t${i}_${s}`;
      d.bone(n, parent, x, y, z, m => { m.set(s === 2 ? '#ff4a7a' : '#2a1a14', 'white', s === 2 ? 0.9 : 0); m.push(0, 0, 0, -a); m.box(0, -1.1, 0, 0.34 - s * 0.07, 1.12, 0.05, { bottom: true }); m.pop(); });
      parent = n; x = 0; y = -1.08; z = 0;
    }
  }
  return d;
}
export function queen() {
  const d = new RigDef();
  const G = '#d8b060', K = '#1e1822', Rd = '#9a1020', Hr = '#17121c', skin = '#e8dcdc';
  d.bone('root', null, 0, 0, 0);
  d.bone('hips', 'root', 0, 0.98, 0, m => {
    m.jit = 0.14;
    m.set(Rd, 'silk'); m.loft([[-1.35, 0.78, 0.72, 0, -0.1, 0.08], [-0.9, 0.54, 0.5, 0, -0.06, 0.06], [-0.3, 0.26, 0.23], [0.08, 0.14, 0.11]], 14, { caps: false });
    m.set(K, 'silk'); m.loft([[-1.05, 0.69, 0.64, 0, -0.08, 0.08], [-0.6, 0.46, 0.42, 0, -0.04, 0.06], [-0.2, 0.27, 0.24, 0, 0, 0.03], [0.1, 0.15, 0.12]], 14, { a0: PI * 0.62, a1: PI * 2.38, caps: false });
    m.jit = 0;
    m.set(G, 'white', 0.3); m.loft([[-1.07, 0.705, 0.655, 0, -0.08, 0.08], [-1.02, 0.685, 0.635, 0, -0.078, 0.08]], 14, { a0: PI * 0.62, a1: PI * 2.38, caps: false });
    m.loft([[-1.37, 0.795, 0.735, 0, -0.1, 0.08], [-1.33, 0.78, 0.72, 0, -0.1, 0.08]], 14, { caps: false });
    for (let i = 0; i < 5; i++) { const y = -0.2 - i * 0.22, z = 0.2 + i * 0.105; m.gem(0, y, z, 0.04, 0.07); }
  });
  d.bone('chest', 'hips', 0, 0.08, 0, m => {
    m.set(K, 'silk'); m.loft([[-0.02, 0.145, 0.115], [0.12, 0.11, 0.09], [0.26, 0.14, 0.105, 0, 0.01], [0.35, 0.16, 0.12, 0, 0.02], [0.44, 0.17, 0.1], [0.5, 0.08, 0.07]], 10);
    m.set(G, 'white', 0.25); m.loft([[0.02, 0.15, 0.12], [0.06, 0.14, 0.112]], 10, { caps: false }); m.loft([[0.4, 0.172, 0.118, 0, 0.01], [0.425, 0.176, 0.11]], 10, { caps: false });
    m.set('#ff2030', 'white', 1); m.gem(0, 0.33, 0.15, 0.05, 0.08);
    // high fan collar
    m.jit = 0.15; m.set(Rd, 'silk'); m.loft([[0.42, 0.16, 0.12], [0.7, 0.36, 0.24, 0, -0.06, 0.08], [0.95, 0.5, 0.3, 0, -0.12, 0.1]], 10, { a0: PI * 1.0, a1: PI * 2.0 }); m.jit = 0;
    m.set(G, 'white', 0.3); for (let i = 0; i <= 5; i++) { const a = PI + (i / 5) * PI; m.rod([Math.cos(a) * 0.16, 0.42, Math.sin(a) * 0.12], [Math.cos(a) * 0.56, 1.05, -0.12 + Math.sin(a) * 0.34], 0.015, 0.005, 3); }
    for (const k of [1, -1]) m.rod([0.18 * k, 0.46, 0], [0.48 * k, 0.7, -0.02], 0.06, 0, 4);
  });
  d.bone('head', 'chest', 0, 0.52, 0, m => {
    m.set(skin); m.loft([[-0.06, 0.04, 0.04], [0.08, 0.036, 0.038]], 6);
    m.push(0, 0, 0, 0, 0, 0, 1.1);
    head(m, '#f6e0d6');
    m.set(Hr, 'hair'); m.jit = 0.2;
    m.loft([[0.17, 0.142, 0.15, 0, -0.012], [0.25, 0.138, 0.148, 0, -0.012], [0.31, 0.1, 0.11, 0, -0.015], [0.345, 0.03, 0.04, 0, -0.02]], 10);
    m.loft([[-0.05, 0.16, 0.14, 0, -0.05], [0.1, 0.15, 0.15, 0, -0.03], [0.2, 0.143, 0.152, 0, -0.012]], 8, { a0: PI * 0.9, a1: PI * 2.1 });
    for (const k of [1, -1]) { m.push(0.13 * k, 0.22, 0.05); m.loft([[-0.5, 0.005, 0.005, 0, 0.03], [-0.25, 0.03, 0.045, 0, 0.02], [0, 0.03, 0.06]], 5); m.pop(); }
    m.jit = 0;
    // tears of light
    m.set('#ff2030', 'white', 1); for (const k of [1, -1]) m.cbox(0.05 * k, 0.1, 0.128, 0.012, 0.05, 0.01);
    m.gem(0, 0.215, 0.135, 0.015, 0.025);
    m.pop();
  });
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    d.bone('arm' + s, 'chest', 0.19 * k, 0.44, 0, m => { m.set(K, 'silk'); limb(m, 0.29, 0.05, 0.038); m.set(Rd, 'silk'); m.loft([[-0.14, 0.06, 0.06], [-0.05, 0.12, 0.12], [0.04, 0.1, 0.1], [0.08, 0.04, 0.04]], 8, { fold: 0.1 }); });
    d.bone('fore' + s, 'arm' + s, 0, -0.29, 0, m => { m.set(skin, 'silk'); limb(m, 0.26, 0.036, 0.028); m.set(K, 'silk'); m.loft([[-0.34, 0.15, 0.15, 0, 0, 0.1], [-0.12, 0.07, 0.07], [0.02, 0.045, 0.045]], 8, { caps: false }); m.set(G, 'white', 0.3); m.loft([[-0.35, 0.155, 0.155, 0, 0, 0.1], [-0.32, 0.145, 0.145, 0, 0, 0.1]], 8, { caps: false }); m.set('#f0e8e8'); m.ball(0, -0.31, 0, 0.036, 0.055, 0.04, 6, 4); });
  }
  d.bone('hair1', 'head', 0, 0.2, -0.13, m => { m.jit = 0.25; m.set(Hr, 'hair'); m.loft([[-0.8, 0.3, 0.08, 0, -0.12, 0.15], [-0.4, 0.24, 0.08, 0, -0.08, 0.1], [0.08, 0.12, 0.06]], 8, { bottom: true }); m.jit = 0; });
  d.bone('hair2', 'hair1', 0, -0.8, -0.12, m => { m.jit = 0.25; m.set(Hr, 'hair'); for (let i = -2; i <= 2; i++) { const len = 0.85 - Math.abs(i) * 0.12; m.loft([[-len, 0.005, 0.005, i * 0.14, -0.05], [-len * 0.5, 0.07, 0.05, i * 0.13, -0.03], [0.03, 0.08, 0.06, i * 0.11, 0]], 5); } m.jit = 0; });
  d.bone('crown', 'head', 0, 0.34, -0.01, m => { m.set(G, 'white', 0.4); m.loft([[0, 0.12, 0.13], [0.09, 0.15, 0.16]], 10, { caps: false }); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; m.set(i % 2 ? G : '#ff2030', 'white', i % 2 ? 0.4 : 1); m.rod([Math.cos(a) * 0.14, 0.07, Math.sin(a) * 0.15], [Math.cos(a) * 0.22, 0.36 + (i % 2) * 0.16, Math.sin(a) * 0.23], 0.03, 0, 4); } });
  const arc = { a0: PI * 1.05, a1: PI * 1.95 };
  d.bone('cape1', 'chest', 0, 0.48, -0.1, m => { m.jit = 0.14; m.set('#7a0a16', 'silk'); m.loft([[-0.8, 0.6, 0.4, 0, -0.25, 0.08], [-0.4, 0.42, 0.28, 0, -0.1, 0.05], [0, 0.22, 0.14, 0, 0.04]], 10, arc); m.jit = 0; });
  d.bone('cape2', 'cape1', 0, -0.8, -0.25, m => { m.jit = 0.14; m.set('#7a0a16', 'silk'); m.loft([[-1.0, 1.05, 0.75, 0, -0.35, 0.1], [-0.5, 0.8, 0.55, 0, -0.15, 0.09], [0.01, 0.6, 0.4, 0, 0, 0.08]], 10, arc); m.jit = 0; m.set(G, 'white', 0.3); m.loft([[-1.02, 1.07, 0.765, 0, -0.355, 0.1], [-0.95, 1.04, 0.74, 0, -0.33, 0.1]], 10, arc); });
  d.bone('halo', 'chest', 0, 0.75, -0.45, m => {
    m.push(0, 0, 0, 0, Math.PI / 2); m.set(G, 'white', 0.6); m.ring(0, 0, 0, 0.75, 0.05, 0.05, 20); m.ring(0, 0, 0, 0.55, 0.025, 0.03, 16); m.pop();
    m.set('#ff3040', 'white', 1); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, l = i % 2 ? 1.0 : 1.3; m.rod([Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0], [Math.cos(a) * l, Math.sin(a) * l, 0], 0.05, 0, 4); }
  });
  d.bone('blade', 'foreR', 0, -0.31, 0, m => {
    m.set(G, 'white', 0.3); m.cbox(0, 0, 0.1, 0.05, 0.4, 0.06); m.cbox(0, 0, -0.05, 0.05, 0.05, 0.4);
    m.push(0, 0, 0.12, 0, Math.PI / 2); m.set('#ff2a3a', 'white', 1); m.loft([[0, 0.025, 0.09], [1.8, 0.02, 0.06], [2.3, 0.002, 0.002]], 4); m.set('#ffd0d0', 'white', 1); m.loft([[0, 0.03, 0.025], [2.0, 0.002, 0.002]], 4); m.pop();
  });
  return d;
}

// ------------------------------------------------------------------ props with moving parts
export function keeper() {
  const d = new RigDef();
  d.bone('root', null, 0, 0, 0);
  d.bone('body', 'root', 0, 0, 0, m => {
    m.jit = 0.15; m.set('#5a4a3c', 'cloth'); m.cyl(0, 0, 0, 0.75, 0.45, 1.5, 8); m.ball(0, 1.55, -0.05, 0.55, 0.45, 0.5, 8, 4);
    m.set('#7a6a50', 'cloth'); m.cyl(0, 1.2, 0, 0.72, 0.4, 0.55, 8, { caps: false }); m.jit = 0;
    m.set('#3a3030', 'rust'); m.box(0, 0.9, -0.6, 0.7, 0.9, 0.4); m.cyl(0.2, 1.8, -0.6, 0.08, 0.08, 0.8, 5);
  });
  d.bone('head', 'body', 0, 1.85, 0.2, m => { m.set('#6a5a48', 'cloth'); m.ball(0, 0.15, 0, 0.33, 0.36, 0.36, 7, 5); m.set('#111'); m.cbox(0, 0.12, 0.28, 0.36, 0.26, 0.14); m.set('#ffb040', 'white', 1); m.cbox(0.09, 0.14, 0.36, 0.09, 0.07, 0.04); m.cbox(-0.09, 0.14, 0.36, 0.09, 0.07, 0.04); });
  d.bone('staff', 'body', -0.7, 1.0, 0.3, m => {
    m.set('#5a4a3c', 'cloth'); m.rod([0.3, 0.4, -0.2], [0, 0.1, 0.1], 0.14, 0.11, 5);
    m.set('#2a2420', 'bark'); m.rod([0, -1, 0.1], [0, 2.0, 0.1], 0.05, 0.04, 4); m.rod([0, 2.0, 0.1], [0, 2.1, 0.6], 0.04, 0.03, 4);
    m.set('#c8a050', 'rust'); m.cyl(0, 1.75, 0.6, 0.2, 0.05, 0.15, 6); m.set('#ffc060', 'white', 1); m.cyl(0, 1.4, 0.6, 0.13, 0.15, 0.35, 6, { bottom: true });
  });
  return d;
}
export function mote() {
  const d = new RigDef();
  d.bone('root', null, 0, 0, 0, m => { m.set('#e8e4dc', 'hull'); m.gem(0, 0, 0, 0.16, 0.2, 4); m.set('#ffd98a', 'white', 1); m.cbox(0, 0, 0.13, 0.1, 0.06, 0.06); });
  for (const [s, k] of [['L', 1], ['R', -1]]) d.bone('w' + s, 'root', 0.1 * k, 0.03, 0, m => { m.set('#ffe8b0', 'white', 0.9); m.tri([0, 0, 0.08], [0.42 * k, 0.05, 0.18], [0.3 * k, 0, -0.12]); m.tri([0, 0, 0], [0.3 * k, 0, -0.1], [0.14 * k, -0.02, -0.3]); });
  return d;
}
const single = fn => { const d = new RigDef(); d.bone('root', null, 0, 0, 0); d.bone('a', 'root', 0, 0, 0, fn); return d; };
export const ITEMS = {
  key: () => { const d = single(m => { m.set('#50ffe0', 'white', 1); m.gem(0, 0, 0, 0.38, 0.7, 4); }); d.bone('b', 'root', 0, 0, 0, m => { m.set('#e0c070', 'white', 0.5); m.push(0, 0, 0, 0, 1.2); m.ring(0, 0, 0, 0.75, 0.06, 0.06, 12); m.pop(); }); return d; },
  cache: () => single(m => { m.set('#3a3e46', 'hull'); m.box(0, 0, 0, 0.9, 0.5, 0.7); m.set('#ffc040', 'white', 1); for (let i = -1; i <= 1; i++) m.box(i * 0.25, 0.5, 0, 0.12, 0.4 + (i === 0 ? 0.2 : 0), 0.12); m.box(0, 0.2, 0.36, 0.6, 0.08, 0.03); }),
  shard: () => single(m => { m.set('#ffc040', 'white', 1); m.gem(0, 0, 0, 0.16, 0.3, 4); }),
  kit: () => single(m => { m.set('#e8e8e0', 'hull'); m.cbox(0, 0, 0, 0.55, 0.4, 0.4); m.set('#30ff90', 'white', 1); m.cbox(0, 0, 0, 0.3, 0.42, 0.1); m.cbox(0, 0, 0, 0.1, 0.42, 0.3); m.cbox(0, 0, 0, 0.57, 0.1, 0.1); m.cbox(0, 0, 0, 0.1, 0.3, 0.42); m.cbox(0, 0, 0, 0.3, 0.1, 0.42); }),
  glimmer: () => single(m => { m.set('#fff0c0', 'white', 1); m.gem(0, 0, 0, 0.1, 0.16, 4); }),
  memory: () => { const d = single(m => { m.set('#2a2c32', 'dark'); m.box(0, 0, 0, 0.9, 1.9, 0.4, { tx: 0.8 }); m.set('#ffffff', 'glyph'); m.quad([-0.33, 0.5, 0.21], [0.33, 0.5, 0.21], [0.3, 1.7, 0.21], [-0.3, 1.7, 0.21]); }); d.bone('b', 'root', 0, 2.5, 0, m => { m.set('#ff8090', 'white', 1); m.gem(0, 0, 0, 0.15, 0.28, 4); }); return d; },
  crystal: () => single(m => { m.set('#30343c', 'rock'); m.cyl(0, 0, 0, 0.7, 0.5, 0.3, 6); m.set('#60c8ff', 'white', 0.85); m.cyl(0, 0.2, 0, 0.28, 0, 1.5, 5); for (let i = 0; i < 4; i++) { const a = i * 1.57; m.rod([Math.cos(a) * 0.25, 0.2, Math.sin(a) * 0.25], [Math.cos(a) * 0.65, 0.9 + (i % 2) * 0.3, Math.sin(a) * 0.65], 0.18, 0, 5); } }),
  crate: () => single(m => { m.set('#8a7458', 'crate'); m.box(0, 0, 0, 1, 1, 1); }),
  crateKit: () => single(m => { m.set('#b8bcb8', 'crate'); m.box(0, 0, 0, 1, 1, 1); m.set('#30ff90', 'white', 1); m.box(0, 1, 0, 0.6, 0.03, 0.18); m.box(0, 1, 0, 0.18, 0.03, 0.6); m.box(0, 0.42, 0.5, 0.5, 0.16, 0.03); m.box(0, 0.25, 0.5, 0.16, 0.5, 0.03); }),
  pad: () => { const d = single(m => { m.set('#3a3e46', 'plate'); m.cyl(0, 0, 0, 1.7, 1.5, 0.12, 8); m.set('#1c1e22', 'dark'); m.cyl(0, 0.12, 0, 1.2, 1.2, 0.03, 8); for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; m.set('#55585e', 'hull'); m.box(Math.cos(a) * 1.55, 0, Math.sin(a) * 1.55, 0.25, 0.6, 0.25); } });
    d.bone('b', 'root', 0, 0, 0, m => { m.set('#80d8ff', 'white', 1); m.ring(0, 0.15, 0, 1.25, 0.1, 0.03, 8); for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; m.box(Math.cos(a) * 1.55, 0.6, Math.sin(a) * 1.55, 0.18, 0.12, 0.18); } }); return d; },
  lever: () => { const d = single(m => { m.set('#4a4e54', 'hull'); m.box(0, 0, 0, 0.8, 1.0, 0.6, { top: ['#ffffff', 'hazard'] }); }); d.bone('b', 'root', 0, 1.0, 0, m => { m.set('#aaa'); m.rod([0, 0, 0], [0, 0.8, 0], 0.05, 0.05, 4); m.set('#ff3020', 'white', 1); m.ball(0, 0.85, 0, 0.16, 0.16, 0.16, 6, 4); }); return d; },
  target: () => { const d = single(m => { m.set('#4a4e54', 'rust'); m.cyl(0, 0, 0, 0.3, 0.2, 1.2, 6); }); d.bone('b', 'root', 0, 1.7, 0, m => { m.set('#ff3020', 'white', 1); m.gem(0, 0, 0, 0.5, 0.6, 4); m.set('#ddd', 'white', 0.5); m.push(0, 0, 0, 0, Math.PI / 2); m.ring(0, 0, 0, 0.85, 0.1, 0.1, 4, 0.785, 7.068); m.pop(); }); return d; },
  pistol: () => single(m => { m.push(0, 0, 0, 0, 0, 0, 2.2); m.set('#e8e4dc', 'hull'); m.cbox(0, 0.05, 0.1, 0.08, 0.11, 0.36); m.set('#c8202a'); m.cbox(0, -0.05, 0, 0.06, 0.16, 0.08); m.set('#ffd98a', 'white', 1); m.cbox(0, 0.06, 0.29, 0.06, 0.06, 0.04); m.cbox(0, 0.115, 0.1, 0.03, 0.02, 0.25); m.pop(); }),
  plinth: () => single(m => { m.set('#8a9098', 'hull'); m.cyl(0, 0, 0, 0.7, 0.5, 0.8, 6); m.set('#50ffe0', 'white', 1); m.cyl(0, 0.8, 0, 0.4, 0.4, 0.04, 6); }),
  // gates are modelled 4 m wide along x, scaled to fit
  gate: () => { const d = new RigDef(); d.bone('root', null, 0, 0, 0, m => { for (const k of [1, -1]) { m.set('#4a4e54', 'hull'); m.box(2.4 * k, -2, 0, 0.9, 6, 1.2); m.set('#ffffff', 'hazard'); m.box(2.4 * k, 0, 0, 0.95, 0.6, 1.25); } m.set('#3a3e46', 'rust'); m.box(0, 4, 0, 5.8, 0.7, 1.1, { bottom: true }); });
    for (const [s, k] of [['a', 1], ['b', -1]]) d.bone(s, 'root', 0, 0, 0, m => { m.set('#7a8088', 'hull'); m.box(k, 0, 0, 2, 4, 0.4, { top: ['#333', 'plate'] }); m.set('#ffffff', 'hazard'); m.box(k, 0.1, 0.21, 1.9, 0.4, 0.03); m.set('#a32020', 'noise'); m.box(k * 0.9, 1.8, 0.21, 1.6, 0.5, 0.03); });
    d.bone('c', 'root', 0, 4.35, 0.58, m => { m.set('#ff3020', 'white', 1); m.cbox(-0.6, 0, 0, 0.5, 0.35, 0.1); m.cbox(0.6, 0, 0, 0.5, 0.35, 0.1); }); return d; },
  bridge: () => single(m => { m.set('#8a9aa8', 'grate'); m.box(0, -0.3, 0, 1, 0.3, 1, { bottom: true }); m.set('#60e0ff', 'white', 1); m.box(0, 0, 0.47, 1, 0.04, 0.05); m.box(0, 0, -0.47, 1, 0.04, 0.05); }),
  lampcore: () => single(m => { m.set('#ffe0a0', 'white', 1); m.ball(0, 0, 0, 1, 1.2, 1, 8, 5); }),
  dropbox: () => single(m => { m.set('#8a3b2a', 'container'); m.box(0, 0, 0, 4, 2.6, 2.6); m.set('#ffffff', 'hazard'); m.box(0, 2.6, 0, 4.05, 0.1, 2.65); }),
};
