// Parametric sea creatures. Each is modelled one unit long, nose toward +z,
// with a hidden set of arms and legs for when it decides to stand up.
import { Kit, RigDef, col, mixc, mulc } from './kit.js';
import { rng, sstep, lerp, clamp, TAU, noise, smooth } from '../util.js';

// profile: [halfHeight, halfWidth, centreY] keyframes from tail (t=0) to nose (t=1)
const BODIES = {
  slim: { h: 0.17, w: 0.11, peak: 0.58, ped: 0.04, nose: 0.5, tail: 'fork', tl: 0.2 },
  round: { h: 0.27, w: 0.17, peak: 0.56, ped: 0.065, nose: 0.75, tail: 'fan', tl: 0.22 },
  disc: { h: 0.36, w: 0.13, peak: 0.52, ped: 0.06, nose: 0.55, tail: 'fan', tl: 0.18, pointy: 1 },
  torpedo: { h: 0.22, w: 0.18, peak: 0.58, ped: 0.04, nose: 0.5, tail: 'fork', tl: 0.22 },
  long: { h: 0.14, w: 0.115, peak: 0.55, ped: 0.045, nose: 0.35, tail: 'fork', tl: 0.17 },
  eel: { h: 0.125, w: 0.1, peak: 0.7, ped: 0.035, nose: 0.7, tail: 'none', tl: 0.05, blunt: 1 },
  mahi: { h: 0.25, w: 0.14, peak: 0.76, ped: 0.045, nose: 0.95, tail: 'fork', tl: 0.22, blunt: 1 },
  shark: { h: 0.2, w: 0.19, peak: 0.58, ped: 0.045, nose: 0.5, tail: 'shark', tl: 0.24 },
  ball: { h: 0.36, w: 0.35, peak: 0.52, ped: 0.09, nose: 1, tail: 'fan', tl: 0.2, ball: 1 },
  angler: { h: 0.34, w: 0.31, peak: 0.62, ped: 0.07, nose: 1, tail: 'fan', tl: 0.22, ball: 1 },
};

function profile(B, t) {
  // returns 0..1 fullness
  let f;
  if (B.ball) { const u = (t - 0.08) / 0.92; f = u <= 0 ? 0 : Math.sqrt(Math.max(0, 1 - ((u - B.peak) / (u < B.peak ? B.peak : 1 - B.peak)) ** 2)); return Math.max(f, t < 0.5 ? 0.22 : 0); }
  if (t < B.peak) { const u = t / B.peak; f = B.ped / B.h + (1 - B.ped / B.h) * Math.pow(Math.sin(u * Math.PI / 2), B === BODIES.eel ? 0.6 : 1.5); if (B === BODIES.eel && t < 0.1) f *= 0.4 + t * 6; }
  else { const u = (t - B.peak) / (1 - B.peak); const p = lerp(1.3, 3.2, B.nose); f = Math.pow(Math.max(0, 1 - Math.pow(u, p)), B.pointy ? 0.9 : 0.6); }
  return f;
}

export const isShell = b => b === 'crab' || b === 'lobster' || b === 'isopod';

// How a species carries itself upright.
export function stance(look) {
  const b = look.body;
  if (b === 'crab') return { tilt: 0.25, hip: 0.42, leg: 0.42, head: 0, kind: 'crab' };
  if (b === 'ball') return { tilt: 0.3, hip: 0.3, leg: 0.3, head: -0.2, kind: 'ball' };
  if (b === 'angler') return { tilt: 0.25, hip: 0.3, leg: 0.3, head: -0.2, kind: 'ball' };
  if (b === 'eel') return { tilt: 1.4, hip: 0.26, leg: 0.26, head: -1.0, kind: 'tall', off: 0.14 };
  if (b === 'long') return { tilt: 1.25, hip: 0.28, leg: 0.28, head: -1.0, kind: 'tall', off: 0.12 };
  if (b === 'lobster' || b === 'isopod') return { tilt: 1.25, hip: 0.28, leg: 0.28, head: -0.35, kind: 'tall', off: 0.14 };
  if (b === 'disc') return { tilt: 0.8, hip: 0.36, leg: 0.36, head: -0.55, kind: 'fish', off: 0.14 };
  return { tilt: 1.15, hip: 0.32, leg: 0.32, head: -0.95, kind: 'fish', off: b === 'shark' || b === 'torpedo' || b === 'slim' ? 0.08 : 0.14 };
}

function painter(look, seed) {
  const back = col(look.back), side = col(look.side), belly = col(look.belly), p2 = col(look.pat2 || look.back);
  return (t, a) => {
    // a: -1 belly .. 1 back ; t along body
    let c = a > 0 ? mixc(side, back, sstep(0.15, 0.75, a)) : mixc(side, belly, sstep(0.1, 0.6, -a));
    const m = sstep(-0.7, -0.2, a) * sstep(0.02, 0.15, t) * (1 - sstep(0.78, 0.9, t) * 0.7);
    let k = 0;
    switch (look.pat) {
      case 'bars': k = sstep(0.55, 0.75, Math.sin(t * 34) * 0.5 + 0.5) * 0.85; break;
      case 'stripe': k = sstep(0.16, 0.06, Math.abs(a - 0.12)); break;
      case 'dots': k = sstep(0.62, 0.72, noise(t * 26 + seed, a * 7)) * 0.9; break;
      case 'spots': k = sstep(0.6, 0.7, noise(t * 13 + seed, a * 4.5)) * 0.9; break;
      case 'glowdots': k = sstep(0.12, 0.05, Math.abs(a + 0.25)) * sstep(0.3, 0.7, Math.sin(t * 60)); break;
      case 'scales': k = (Math.sin(t * 60) * Math.sin(a * 14) * 0.5 + 0.5) * 0.35; break;
      case 'zig': k = sstep(0.14, 0.05, Math.abs(a - 0.1 - (Math.abs(((t * 9) % 1) - 0.5) - 0.25) * 1.2)); break;
      case 'scars': k = sstep(0.05, 0.0, Math.abs(((t * 5 + a * 0.8) % 1) - 0.5)) * (noise(t * 6 + seed, a * 2) > 0.55 ? 0.8 : 0); break;
    }
    return k > 0 ? mixc(c, p2, k * m) : c;
  };
}

export function buildFish(sp, detail = 1) {
  const look = sp.look, R = rng(sp.i * 31 + 7);
  const k = new Kit({ skin: true, detail }), D = new RigDef();
  const S = stance(look);
  D.add('root', null, 0, 0, 0);
  const info = { S, look };
  if (look.body === 'crab') crab(k, D, look, R, info);
  else if (look.body === 'lobster' || look.body === 'isopod') crawler(k, D, look, R, info);
  else fish(k, D, look, R, info);
  if (look.body !== 'crab') limbs(k, D, look, S, info);
  info.def = D; info.geo = k.geometry();
  return info;
}

function eye(k, x, y, z, r, sx, look, o = {}) {
  // bulging cartoon eye looking outward/forward
  const yaw = sx * (o.yaw ?? 0.75);
  k.push(x, y, z, yaw, o.pitch ?? -0.1);
  k.mat(o.white || '#fbfbf4', 'flat', { r: 0.15 }).ball(0, 0, 0, r, r * 1.08, r * 0.8, 12);
  k.mat(look.glow && o.glowEye ? look.glow : o.iris || '#f0b020', 'flat', { r: 0.2, e: o.glowEye ? 2.5 : 0 }).ball(0, 0, r * 0.5, r * 0.62, r * 0.66, r * 0.4, 10);
  k.mat('#0c0c10', 'flat', { r: 0.1 }).ball(0, 0, r * 0.72, r * (o.slit ? 0.16 : 0.36), r * 0.42, r * 0.25, 8);
  k.mat('#ffffff', 'flat', { e: 1.5 }).ball(r * 0.2, r * 0.24, r * 0.93, r * 0.13, r * 0.13, r * 0.08, 5);
  k.pop();
}
function brow(k, x, y, z, r, sx, c, yaw = 0.75) {
  k.push(x, y, z, yaw, -0.1);
  k.mat(c, 'skin', { r: 0.5 });
  k.push(0, r * 0.72, r * 0.55, 0, 0, sx * 0.45); k.limb([-r * 0.9, 0, -r * 0.1], [r * 0.9, 0, -r * 0.1], r * 0.27, r * 0.27, 6); k.pop();
  k.pop();
}

function fish(k, D, look, R, info) {
  const B = BODIES[look.body], tail = look.tail || B.tail;
  const z0 = -0.5 + B.tl * 0.75, z1 = 0.5 - (look.bill ? 0.12 : 0), L = z1 - z0;
  const Z = t => z0 + t * L;
  const hh = t => Math.max(0.004, B.h * profile(B, t)), hw = t => Math.max(0.004, B.w * Math.pow(profile(B, t), B.ball ? 1 : 0.85));
  const cy = t => (look.body === 'mahi' ? 0.05 * sstep(0.4, 0.9, t) : look.body === 'shark' ? 0.01 : B.ball ? 0 : 0.015 * Math.sin(t * 3));
  info.B = B; info.Z = Z; info.hh = hh; info.hw = hw;

  // spine
  const J = look.body === 'eel' ? [0.62, 0.45, 0.28, 0.12] : [0.6, 0.42, 0.25, 0.08];
  const headT = B.ball ? 0.6 : look.body === 'eel' || look.body === 'long' ? 0.74 : 0.68;
  const body = D.add('body', 'root', 0, 0, 0);
  const chest = D.add('chest', 'body', 0, 0, Z(J[0]));
  const head = D.add('head', 'chest', 0, cy(headT), Z(headT));
  const names = ['tail1', 'tail2', 'tail3'];
  const tb = names.map((n, i) => D.add(n, i ? names[i - 1] : 'body', 0, 0, Z(J[i + 1] + (i === 0 ? 0.08 : 0.04))));
  const chain = [[headT + 0.06, head], [headT - 0.06, chest], [J[0] - 0.02, chest], [J[1] + 0.1, body], [J[1] - 0.02, tb[0]], [J[2] + 0.02, tb[1]], [J[3], tb[2]]];
  const skinAt = t => { if (t >= chain[0][0]) return [head, head, 0]; for (let i = 0; i < chain.length - 1; i++) { const [ta, a] = chain[i], [tc, c] = chain[i + 1]; if (t <= ta && t >= tc) return [a, c, smooth((ta - t) / (ta - tc))]; } return [tb[2], tb[2], 0]; };
  const tOf = z => (z - z0) / L;
  const follow = () => k.boneFn((x, y, z, w) => skinAt(tOf(w.z)));
  follow();

  const paint = painter(look, R() * 50);
  const mouthT = look.teeth === 2 ? 0.7 : look.body === 'shark' ? 0.8 : 0.86;
  const jawY = t => cy(t) - hh(t) * (look.body === 'angler' ? 0.05 : look.body === 'shark' ? 0.45 : 0.25);
  const hasJaw = !!(look.teeth || look.glove || look.crown || B.ball || look.body === 'torpedo' || look.body === 'mahi' || look.beak);
  const shiny = look.shine ? { r: 0.25, m: 0.6 } : { r: look.body === 'shark' ? 0.5 : 0.36, m: look.body === 'shark' || B.ball ? 0 : 0.15 };
  const tex = look.body === 'shark' || B.ball || look.body === 'eel' ? 'skin' : 'scales';
  k.mat((x, y, z, u, v) => { const t = v / vs, a = y - cy(t); return paint(t, clamp(a / hh(clamp(t, 0, 1)), -1, 1)); }, tex, { ...shiny, s: 1 });
  const vs = tex === 'scales' ? 5 : 2, us = tex === 'scales' ? Math.round(B.h * 16 + 2) : 2;
  const nT = look.body === 'eel' ? 30 : 24, nA = 18;
  // cross-section with a slightly narrower back
  const sec = (t, ang, inset = 1) => {
    const c = Math.cos(ang), s = Math.sin(ang); // s>0 up
    const w = hw(t) * (B.ball ? 1 : 1 - 0.18 * Math.max(0, s)) * inset, h = hh(t) * inset;
    return [c * w, cy(t) + s * h, Z(t)];
  };
  const ring = (u, t) => sec(t, u * TAU - Math.PI / 2);
  // grid u around (from belly, toward +x, up over the back), v along +z
  const g = (u, v) => ring(u, v);
  // winding: at u=0.25 (right side, +x) du = +y, dv = +z => du×dv = +x. outward.
  if (hasJaw) {
    const jaw = D.add('jaw', 'head', 0, jawY(mouthT), Z(mouthT));
    info.jaw = true;
    const upper = (u, v) => { const t = v; let p = ring(u, t); if (t > mouthT) { const lim = lerp(cy(t) - hh(t) * 1.2, jawY(t), sstep(mouthT, mouthT + 0.05, t)); if (p[1] < lim) p = [p[0] * 0.97, lim, p[2]]; } return p; };
    k.grid(k.seg(nA, 10), k.seg(nT, 12), upper, { wrap: true, su: us, sv: vs });
    // re-map: colour fn used v/vs which equals t. good.
    const jEnd = look.body === 'shark' ? 0.95 : 0.995, jw = t => hw(t) * (look.body === 'shark' ? 0.72 : 0.95);
    const lower = (u, v) => { const t = lerp(mouthT - 0.01, jEnd, v), a = lerp(Math.PI, TAU, u), lim = jawY(t) - 0.004; return [Math.cos(a) * jw(t), lerp(lim, Math.min(lim, cy(t) - hh(t)), -Math.sin(a)), Z(t) + (look.body === 'angler' ? 0.03 * v : 0)]; };
    k.bone(jaw);
    k.cf = (x, y, z) => paint(tOf(z), -0.8);
    k.grid(k.seg(10, 6), 8, lower, { su: 1, sv: 0.5 });
    // mouth interior
    k.mat('#7a1424', 'flat', { r: 0.4 });
    k.grid(6, 6, (u, v) => { const t = lerp(mouthT, look.body === 'shark' ? 0.95 : 0.99, v), wdt = hw(t) * (look.body === 'shark' ? 0.7 : 0.93); return [lerp(wdt, -wdt, u), jawY(t) - 0.004 - Math.sin(u * Math.PI) * 0.01, Z(t)]; });
    k.mat('#e8607a', 'skin', { r: 0.4 }).ball(0, jawY(mouthT + 0.08) - 0.005, Z(mouthT + 0.08), hw(mouthT) * 0.4, 0.012, L * 0.06, 8);
    k.bone(head); k.mat('#5a0c1a', 'flat', { r: 0.5 });
    k.grid(6, 6, (u, v) => { const t = lerp(mouthT, 0.99, v), wdt = hw(t) * 0.93; return [lerp(-wdt, wdt, u), jawY(t) + 0.002 + Math.sin(u * Math.PI) * hh(t) * 0.25, Z(t)]; });
    if (look.teeth) {
      const n = look.teeth === 2 ? 9 : 8, big = look.teeth === 2 ? 1.9 : 1;
      k.mat('#fffbe8', 'flat', { r: 0.3 });
      for (let i = 0; i < n; i++) for (const s of [1, -1]) {
        const f = (i + 0.5) / n, t = lerp(mouthT + 0.04, look.body === 'shark' ? 0.93 : 0.985, f), wdt = hw(t) * (look.body === 'shark' ? 0.68 : 0.86);
        const len = (0.022 + B.h * 0.09) * big * (0.7 + 0.6 * ((i * 7) % 3) / 2) * (look.body === 'long' && i > n - 4 ? 1.8 : 1), r = len * 0.3;
        const x = s * wdt * (f > 0.85 ? 0.8 : 1);
        k.bone(head); k.rod([x, jawY(t) + 0.008, Z(t)], [x * 0.97, jawY(t) - len, Z(t) + 0.004], r, 0.001, 5, false);
        k.bone(jaw); const t2 = t - 0.012; k.rod([x * 0.93, jawY(t2) - 0.01, Z(t2)], [x * 0.93, jawY(t2) + len * 0.85, Z(t2)], r, 0.001, 5, false);
      }
    }
  } else {
    k.grid(k.seg(nA, 10), k.seg(nT, 12), g, { wrap: true, su: us, sv: vs });
    // lips
    k.bone(head); k.mat(mulc(look.side, 0.6), 'skin', { r: 0.4 });
    k.push(0, cy(0.97) - hh(0.97) * 0.3, Z(0.985), 0, Math.PI / 2); k.torus(0, 0, 0, 0.022, 0.011, 10, 5); k.pop();
  }
  // gill slits
  if (!B.ball) { follow(); k.mat(mulc(look.back, 0.55), 'flat'); const nG = look.body === 'shark' ? 4 : 1; for (let i = 0; i < nG; i++) for (const s of [1, -1]) { const t = headT - 0.02 - i * 0.025 + (look.body === 'shark' ? -0.04 : 0); const pts = [-0.5, 0, 0.5].map(a => { const p = sec(t + (a === 0 ? -0.02 : 0), s > 0 ? a : Math.PI - a, 1.0); return p; }); k.tube(pts, 0.006, 4, { sub: 5 }); } }

  // ---- fins
  const finC = col(look.fin), finD = mulc(look.fin, 0.65), finL = mixc(look.fin, '#ffffff', 0.25);
  const finMat = () => k.mat((x, y, z, u, v) => mixc(mixc(finD, finC, sstep(0, 0.5, v)), finL, (Math.sin(u * 40) * 0.5 + 0.5) * 0.35 * v), 'flat', { r: 0.45, f: 1 });
  finMat(); follow();
  const top = t => cy(t) + hh(t) * 0.92, bot = t => cy(t) - hh(t) * 0.92;
  // vertical fin between t0..t1 on top (dir 1) or bottom (dir -1); h(u) height
  const vfin = (ta, tb2, h, dir = 1, sweep = 0.08, n = 8) => k.sheet(k.seg(n, 4), 3, (u, v) => { const t = lerp(ta, tb2, u), b = dir > 0 ? top(t) : bot(t); return [0, b + dir * h(u) * v, Z(t) - sweep * v * (0.4 + h(u) * 3)]; });
  const fb = look.body;
  if (fb === 'shark') { k.slab([[Z(0.64), top(0.64) - 0.03], [Z(0.56), top(0.6) + 0.1], [Z(0.47), top(0.55) + 0.19], [Z(0.41), top(0.55) + 0.22], [Z(0.43), top(0.5) + 0.12], [Z(0.42), top(0.45) + 0.04], [Z(0.38), top(0.4) - 0.03]], 0.035, 0.014); vfin(0.14, 0.2, u => 0.05 * Math.sin(u * 3.14), 1); vfin(0.14, 0.2, u => 0.04 * Math.sin(u * 3.14), -1); }
  else if (fb === 'eel') { const cr = look.crest ? 1.5 : 1; vfin(0.02, 0.8, u => 0.06 * cr * (0.6 + 0.4 * Math.sin(u * 3)) , 1, 0.03, 16); if (!look.crest) vfin(0.02, 0.5, u => 0.045 * Math.sin(u * 1.7), -1, 0.03, 10); }
  else if (fb === 'mahi') vfin(0.12, 0.86, u => 0.05 + 0.09 * u * u + 0.02, 1, 0.05, 12), vfin(0.12, 0.5, u => 0.06 * Math.sin(u * 2.5), -1);
  else if (look.sail) { vfin(0.3, 0.68, u => 0.08 + 0.3 * Math.pow(u, 1.6) * (u > 0.93 ? (1 - u) / 0.07 * 0.6 + 0.4 : 1), 1, 0.1, 12); vfin(0.2, 0.32, u => 0.08 * u, -1); }
  else if (fb === 'torpedo' || fb === 'long' || fb === 'slim') { vfin(0.42, 0.6, u => (0.03 + B.h * 0.55) * Math.sin(Math.pow(u, 1.4) * Math.PI) + 0.005, 1, 0.08); vfin(0.2, 0.3, u => 0.06 * Math.sin(u * Math.PI), 1); vfin(0.2, 0.32, u => 0.06 * Math.sin(u * Math.PI), -1); }
  else if (B.ball) { vfin(0.12, 0.3, u => 0.1 * Math.sin(u * Math.PI), 1); vfin(0.12, 0.28, u => 0.08 * Math.sin(u * Math.PI), -1); }
  else { vfin(0.2, 0.72, u => (fb === 'disc' ? 0.16 : 0.11) * Math.sin(Math.pow(u, 0.8) * Math.PI) * (0.85 + 0.15 * Math.sin(u * 30)) + 0.01, 1, 0.07, 14); vfin(0.18, 0.45, u => (fb === 'disc' ? 0.14 : 0.08) * Math.sin(u * Math.PI) + 0.01, -1); }
  if (look.finlets) for (let i = 0; i < 5; i++) for (const d of [1, -1]) { const t = 0.06 + i * 0.03; k.sheet(1, 1, (u, v) => [0, (d > 0 ? top(t) : bot(t)) + d * v * 0.03, Z(t + u * 0.025 * (1 - v)) - v * 0.01]); }

  // tail fin
  k.bone(tb[2]);
  const tz = Z(0.03), tl = B.tl;
  if (tail !== 'none') {
    const shape = { fork: a => 0.5 + 0.6 * Math.pow(Math.abs(a), 1.3), fan: a => 1 - 0.25 * a * a + 0.04 * Math.sin(a * 20), shark: a => (a > 0 ? 0.45 + 0.85 * Math.pow(a, 1.2) : 0.45 + 0.4 * Math.pow(-a, 1.2)) }[tail];
    const spread = tail === 'fan' ? (look.tail ? 1.25 : 0.85) : 0.95, len = tl * (look.tail ? 1.5 : 1.1);
    k.sheet(k.seg(12, 6), 4, (u, v) => { const a = u * 2 - 1, ang = a * spread, r = len * shape(a) * v; const r0 = B.ped * 0.8; return [Math.sin(u * 30) * 0.004 * v, Math.sin(ang) * r + a * r0 * (1 - v), tz - Math.cos(ang) * r * (tail === 'fork' ? 0.9 : 1) + 0.01]; });
  }
  // pectoral fins
  const pt = B.ball ? 0.5 : headT - 0.08, pl = look.spines ? 0.42 : fb === 'shark' ? 0.26 : look.crest ? 0.1 : 0.17;
  for (const s of [1, -1]) {
    const px = s * hw(pt) * 0.9, py = cy(pt) - hh(pt) * 0.3, pz = Z(pt);
    const bi = D.add(s > 0 ? 'finL' : 'finR', 'chest', px, py, pz); k.bone(bi); finMat();
    if (look.spines) { for (let i = 0; i < 7; i++) { const a = -1.1 + i * 0.36; k.sheet(1, 4, (u, v) => { const r = v * pl * (0.75 + 0.25 * Math.sin(i * 1.3 + 1)); const w = (u - 0.5) * 0.07 * Math.sin(v * 3 + 0.3); return [px + s * r * 0.75, py + Math.sin(a) * r * 0.8 + w, pz - r * 0.55 * Math.cos(a * 0.7) - w * 0.5]; }); } }
    else k.sheet(5, 3, (u, v) => { const a = (u - 0.5) * (fb === 'shark' ? 0.7 : 1.3), r = v * pl * (fb === 'shark' ? 1 - Math.abs(u - 0.6) : 0.8 + 0.2 * Math.cos(a * 2)); return [px + s * (Math.cos(a) * r * 0.6), py + Math.sin(a) * r - (fb === 'shark' ? r * 0.45 : 0), pz - Math.cos(a) * r * 0.8]; });
  }

  // ---- face
  k.bone(head);
  const et = look.hammer ? 0.86 : B.ball ? (fb === 'angler' ? 0.8 : 0.76) : fb === 'eel' || fb === 'long' ? 0.86 : fb === 'mahi' ? 0.86 : 0.83;
  const er = clamp(B.h * (B.ball ? 0.27 : 0.36), 0.042, 0.085) * (fb === 'shark' ? 0.85 : 1) * (look.boss ? 0.8 : 1);
  let ex = hw(et) * 0.82, ey = cy(et) + hh(et) * (B.ball ? 0.5 : 0.3), ez = Z(et);
  if (B.ball) { ex = hw(et) * 0.55; ey = cy(et) + hh(et) * 0.55; ez = Z(et) + 0.02; }
  if (look.hammer) {
    k.mat((x, y) => mixc(look.belly, look.back, sstep(-0.02, 0.02, y - cy(0.9))), 'skin', { r: 0.5 });
    k.grid(12, 10, (u, v) => { const a = u * TAU, x = (v * 2 - 1), w = 0.3, th = 0.035 * Math.sqrt(1 - Math.abs(x) ** 6 * 0.9), dz = 0.075 * (1 - 0.3 * Math.abs(x)) * Math.sqrt(Math.max(0.05, 1 - Math.abs(x) ** 8)); return [x * w, cy(0.9) + Math.sin(a) * th, Z(0.9) - Math.abs(x) * 0.05 + Math.cos(a) * dz]; }, { wrap: true, flip: true });
    ex = 0.29; ey = cy(0.9) + 0.01; ez = Z(0.9) - 0.04;
  }
  const eyaw = B.ball ? 0.45 : look.hammer ? 0.9 : 0.72;
  info.eye = [ex, ey, ez];
  const glowEye = !!look.glow && (fb === 'angler' || look.boss || fb === 'long' || look.crown === 'tiara');
  for (const s of [1, -1]) eye(k, s * ex, ey, ez, er, s, look, { yaw: eyaw, glowEye, iris: look.boss ? '#ff3020' : fb === 'shark' ? '#30343c' : '#f0b020', slit: fb === 'eel' });
  // angry brows live on their own bone and only show in a fight
  const bb = D.add('brow', 'head', 0, ey, ez); k.bone(bb);
  for (const s of [1, -1]) brow(k, s * ex, ey, ez, er, s, mulc(look.back, 0.45), eyaw);
  k.bone(head);

  // ---- extras
  if (look.bill) { k.mat(mulc(look.back, 0.8), 'metal', { r: 0.35, m: 0.3 }); k.rod([0, cy(0.95) + 0.01, Z(0.93)], [0, cy(0.95) + 0.02, Z(1) + 0.5], 0.03, 0.003, 8); k.mat('#e0b040', 'metal', { m: 1, r: 0.3 }).rod([-0.07, 0.03, Z(1) + 0.02], [0.07, 0.03, Z(1) + 0.02], 0.014, 0.014, 6); }
  if (look.beak) { k.mat('#f4f0d8', 'flat', { r: 0.3 }); k.ball(0, jawY(0.97) + 0.02, Z(0.975), 0.05, 0.035, 0.05, 8); }
  if (look.spikes) {
    follow(); k.mat(mixc(look.belly, look.pat2, 0.3), 'flat', { r: 0.5 });
    const n = 46; for (let i = 0; i < n; i++) { const t = 0.25 + ((i * 0.618) % 1) * 0.5, a = i * 2.4; const p = sec(t, a, 0.97), q = sec(t, a, 1.16); if (t > 0.68 && Math.sin(a) < 0.6) continue; k.rod(p, [q[0], q[1], q[2] - 0.02], 0.018, 0.001, 4, false); }
  }
  if (look.spines) { follow(); for (let i = 0; i < 11; i++) { const t = 0.3 + i * 0.045, h = 0.22 + 0.12 * Math.sin(i * 0.5); k.mat(i % 2 ? look.pat2 : look.side, 'flat'); k.rod([0, top(t), Z(t)], [0, top(t) + h, Z(t) - 0.1], 0.012, 0.002, 4, false); } }
  if (look.crest) { k.bone(head); k.mat(look.fin, 'flat', { r: 0.4, e: 0.3 }); for (let i = 0; i < 6; i++) { const t = 0.8 + i * 0.02; k.tube([[0, top(t), Z(t)], [(i - 2.5) * 0.015, top(t) + 0.18, Z(t) - 0.02], [(i - 2.5) * 0.03, top(t) + 0.3 - i * 0.02, Z(t) - 0.16]], q => 0.012 * (1 - q * 0.7), 4, { sub: 6 }); } }
  if (look.lure) {
    const lb = D.add('lure', 'head', 0, top(0.72), Z(0.72)); k.bone(lb);
    const tip = [0, top(0.72) + 0.26, Z(1) + 0.16];
    k.mat(look.back, 'skin').tube([[0, top(0.72) - 0.02, Z(0.72)], [0, top(0.72) + 0.25, Z(0.8)], [0, tip[1] + 0.08, Z(1) + 0.05], tip], q => 0.018 * (1 - q * 0.5), 5);
    k.mat(look.glow, 'flat', { e: 5 }).ball(tip[0], tip[1] - 0.03, tip[2], 0.05, 0.055, 0.05, 10);
    info.lure = tip;
  }
  if (look.pat === 'glowdots' || (look.glow && fb === 'eel')) { follow(); k.mat(look.glow, 'flat', { e: 3 }); for (let i = 0; i < 9; i++) for (const s of [1, -1]) { const t = 0.15 + i * 0.065, p = sec(t, s > 0 ? -0.35 : Math.PI + 0.35, 1); k.ball(p[0], p[1], p[2], 0.014, 0.014, 0.014, 5); } }
  if (look.crown) { k.bone(head); hat(k, look.crown, 0, top(look.lure ? 0.45 : B.ball ? 0.55 : 0.8) - (look.lure ? 0.04 : 0.01), Z(look.lure ? 0.45 : B.ball ? 0.55 : 0.8), B.ball ? 1.5 : clamp(B.h * 5, 0.8, 1.2), info, { follow, sec, top, Z, hw }); }
}

function hat(k, kind, x, y, z, s, info, F) {
  // hats are modelled upright in the standing frame: counter-rotate against the head's final pitch
  const pitch = info.S.tilt + info.S.head;
  if (kind === 'harpoons') {
    F.follow();
    for (let i = 0; i < 6; i++) { const t = 0.3 + i * 0.08, a = 0.5 + (i % 3) * 0.5 + (i % 2) * 1.2, p = F.sec(t, a, 0.9), d = [Math.cos(a) * 0.5, Math.sin(a) * 0.6 + 0.3, -0.5], L = 0.22 + (i % 3) * 0.06, e = [p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L];
      k.mat('#6a4a30', 'wood', { s: 4 }).rod(p, e, 0.008, 0.008, 5); k.mat('#c8b088', 'rope').tube([e, [e[0] * 1.1, e[1] - 0.05, e[2] - 0.08], [e[0] * 1.15, e[1] - 0.12, e[2] - 0.14]], 0.004, 3, { sub: 4 }); }
    // barnacles
    k.mat('#cfc8b8', 'rock', { s: 6 }); const R = rng(9); for (let i = 0; i < 40; i++) { const p = F.sec(R.range(0.2, 0.8), R.range(0.2, 2.9), 1); k.ball(p[0], p[1], p[2], 0.012, 0.01, 0.012, 5); }
    return;
  }
  if (kind === 'belt') { // headband
    k.mat('#ffcc33', 'cloth', { s: 4 }); const t = 0.74;
    k.grid(16, 1, (u, v) => F.sec(t + v * 0.05 - 0.06, u * TAU, 1.06), { wrap: true });
    return;
  }
  k.push(x, y, z, 0, pitch, 0, s);
  const gold = () => k.mat('#f0b830', 'metal', { m: 1, r: 0.28 });
  if (kind === 'tophat') { k.push(0, -0.02, 0, 0, 0, 0.15); k.mat('#2a2230', 'cloth', { s: 4, r: 0.6 }); k.cyl(0, 0, 0, 0.13, 0.13, 0.015, 16); k.cyl(0, 0.01, 0, 0.08, 0.09, 0.17, 16); k.mat('#c8283a', 'cloth').cyl(0, 0.02, 0, 0.083, 0.085, 0.035, 16, false); k.pop(); }
  if (kind === 'crown' || kind === 'tiara') {
    const h = kind === 'tiara' ? 0.6 : 1; gold(); k.push(0, -0.01, 0, 0, 0, 0, kind === 'tiara' ? 0.8 : 1);
    k.lathe([[0.085, 0], [0.095, 0.05 * h], [0.088, 0.05 * h], [0.08, 0]], 16);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; gold(); k.rod([Math.cos(a) * 0.09, 0.04 * h, Math.sin(a) * 0.09], [Math.cos(a) * 0.105, 0.12 * h + 0.02, Math.sin(a) * 0.105], 0.022, 0.003, 5); k.ball(Math.cos(a) * 0.105, 0.12 * h + 0.025, Math.sin(a) * 0.105, 0.012, 0.012, 0.012, 5);
      k.mat(i % 2 ? '#ff2a5a' : '#2ad0ff', 'flat', { r: 0.1, e: 0.8 }).ball(Math.cos(a) * 0.094, 0.025 * h, Math.sin(a) * 0.094, 0.014, 0.014, 0.014, 6); }
    k.pop();
  }
  if (kind === 'cap') {
    k.mat('#f4f4f0', 'cloth', { s: 4 }); k.lathe([[0.09, -0.01], [0.095, 0.04], [0.14, 0.085], [0.13, 0.1], [0.001, 0.105]], 16);
    k.mat('#1c2434', 'cloth').cyl(0, -0.01, 0, 0.094, 0.097, 0.04, 16, false);
    k.mat('#111', 'flat', { r: 0.2 }).ball(0, 0.0, 0.08, 0.085, 0.012, 0.07, 10);
    gold().ball(0, 0.05, 0.105, 0.022, 0.022, 0.01, 6); k.torus(0, 0.03, 0, 0.097, 0.006, 16, 4);
  }
  k.pop();
}

// Arms and legs, modelled hanging in the upright frame around the origin.
function limbs(k, D, look, S, info) {
  const skinC = mixc(look.side, look.back, 0.35), dark = mulc(look.back, 0.7);
  const big = look.champ || look.boss ? 1.2 : 1, th = (S.kind === 'tall' ? 0.045 : 0.058) * big * (look.body === 'shark' ? 1.15 : 1);
  const hipW = S.kind === 'ball' ? 0.16 : S.kind === 'tall' ? 0.075 : clamp((info.B?.w || 0.15) * 0.7, 0.08, 0.12);
  const pel = D.add('pelvis', 'root', 0, 0, 0);
  // a haunch that ties both legs into the body
  k.bone(pel); k.mat(skinC, 'skin', { r: 0.45, s: 3 }); k.ball(0, 0.04, 0, hipW + th * 0.7, 0.09, th * 1.4, 10); k.ball(0, 0.12, 0.01, hipW * 0.7 + th * 0.4, 0.12, th * 1.3, 8);
  const L1 = S.leg * 0.5, L2 = S.leg * 0.5;
  const shell = isShell(look.body);
  const tex = 'skin';
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R', x = s * hipW;
    const a = D.add('leg' + n, 'pelvis', x, 0, 0), b = D.add('shin' + n, 'leg' + n, x, -L1, 0), c = D.add('foot' + n, 'shin' + n, x, -L1 - L2, 0);
    k.mat(skinC, tex, { r: 0.45, s: 3 });
    k.bone(a); k.limb([x, 0.02, 0], [x, -L1, 0], th * 1.35, th, 8, 0.15);
    k.bone(b); k.limb([x, -L1, 0], [x, -L1 - L2 + 0.03, 0], th, th * 0.75, 8, 0.1);
    k.bone(c); k.mat(look.glove ? '#f4f0e8' : mulc(look.fin, 0.9), look.glove ? 'cloth' : 'skin', { r: 0.5, s: 3 });
    if (look.glove || look.crown === 'cap') { // sneakers / boots
      if (look.crown === 'cap') k.mat('#2a2420', 'skin', { r: 0.4 });
      k.box(x, -S.leg + 0.045, 0.05, th * 2.5, 0.09, 0.2, 0.035, { steps: 2 }); k.mat(look.glove || '#111', 'flat', { r: 0.6 }).box(x, -S.leg + 0.012, 0.05, th * 2.6, 0.025, 0.21, 0.01);
    } else { // webbed foot
      k.ball(x, -S.leg + 0.035, 0.02, th * 1.1, 0.04, th * 1.3, 8);
      for (let i = -1; i <= 1; i++) k.limb([x, -S.leg + 0.03, 0.03], [x + i * 0.065, -S.leg + 0.018, 0.17 - Math.abs(i) * 0.03], 0.026, 0.016, 5);
      k.push(x, -S.leg + 0.02, 0.03, 0, Math.PI / 2); k.extrude([[-0.01, 0], [0.075, 0.13], [0, 0.16], [-0.075, 0.13]], 0.012); k.pop();
    }
  }
  // arms
  const shW = info.shW ?? (S.kind === 'ball' ? 0.31 : S.kind === 'tall' ? (shell ? 0.17 : 0.1) : clamp((info.B?.w || 0.13) + 0.01, 0.13, 0.21));
  const shY = S.kind === 'ball' ? 0.3 : S.kind === 'tall' ? 0.36 : 0.36; info.shY = shY; info.shW = shW;
  D.add('arms', 'root', 0, shY, 0);
  const A1 = 0.16 * (big > 1 ? 1.1 : 1), A2 = 0.16 * (big > 1 ? 1.1 : 1);
  const claws = look.body === 'lobster';
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R', x = s * shW;
    const a = D.add('arm' + n, 'arms', x, shY, 0), b = D.add('fore' + n, 'arm' + n, x, shY - A1, 0);
    k.mat(skinC, tex, { r: 0.45, s: 3 });
    const mt = look.glove || look.boss ? 1.35 : 1;
    k.bone(a); k.ball(x, shY, 0, th * 1.25 * mt, th * 1.25 * mt, th * 1.25 * mt, 8); k.limb([x, shY, 0], [x, shY - A1, 0], th * 1.05 * mt, th * 0.85 * mt, 8, 0.2);
    k.bone(b); k.limb([x, shY - A1, 0], [x, shY - A1 - A2, 0], th * 0.85 * mt, th * 0.7 * mt, 8, 0.15);
    const hy = shY - A1 - A2 - 0.03;
    if (look.glove) { k.mat(look.glove, 'skin', { r: 0.3, s: 2 }); k.ball(x, hy - 0.02, 0.01, 0.08, 0.09, 0.085, 12); k.ball(x - s * 0.06, hy, 0.05, 0.035, 0.05, 0.035, 8); k.mat('#ffffff', 'cloth').cyl(x, hy + 0.05, 0, 0.055, 0.055, 0.05, 10); }
    else if (claws) claw(k, x, hy + 0.02, 0, s, 1.25, look, true);
    else { k.mat(dark, 'skin', { r: 0.5 }); k.ball(x, hy, 0, th * 1.25, th * 1.3, th * 1.25, 8); for (let i = -1; i <= 1; i++) { k.limb([x + i * th * 0.6, hy - th * 0.6, th * 0.3], [x + i * th * 0.8, hy - th * 1.9, th * 0.7], th * 0.36, th * 0.25, 5); } }
  }
}

function claw(k, x, y, z, s, sc, look, down) {
  k.push(x, y, z, 0, down ? Math.PI / 2 : 0, 0, sc);
  k.mat((lx, ly) => mixc(look.side, look.back, sstep(-0.05, 0.08, ly)), 'skin', { r: 0.35, s: 3 });
  k.ball(0, 0, 0.08, 0.075, 0.06, 0.11, 10);
  k.tube([[0.03 * s, 0, 0.14], [0.045 * s, 0, 0.22], [0.0, 0, 0.29]], t => 0.04 * (1 - t * 0.9), 7, { sub: 6 });
  k.mat(mixc(look.fin, look.side, 0.4), 'skin', { r: 0.35, s: 3 });
  k.tube([[-0.035 * s, 0, 0.14], [-0.05 * s, 0, 0.21], [-0.012 * s, 0, 0.26]], t => 0.03 * (1 - t * 0.9), 6, { sub: 6 });
  k.pop();
}

function crab(k, D, look, R, info) {
  const body = D.add('body', 'root', 0, 0, 0); k.bone(body);
  k.mat((x, y, z) => { const a = clamp(y / 0.16, -1, 1); let c = a > 0 ? mixc(look.side, look.back, sstep(0.2, 1, a)) : mixc(look.side, look.belly, sstep(0, 0.5, -a)); if (a > 0.2 && noise(x * 14 + 5, z * 14) > 0.62) c = mixc(c, look.pat2, 0.8); return c; }, 'skin', { r: look.raid ? 0.3 : 0.38, m: look.raid ? 0.5 : 0.05, s: 2 });
  k.grid(k.seg(24, 12), k.seg(14, 8), (u, v) => { const th = v * Math.PI, ph = u * TAU, s = Math.sin(th); let y = -Math.cos(th); const bump = 1 + 0.04 * Math.sin(ph * 10) * s; const x = Math.cos(ph) * s * 0.46 * bump, z = -Math.sin(ph) * s * 0.33 * (1 - 0.25 * Math.abs(Math.cos(ph)) * (Math.sin(ph) > 0 ? 1 : 0)); y *= y > 0 ? 0.2 : 0.11; return [x * (1 + 0.1 * Math.max(0, -Math.sin(ph))), y, z]; }, { wrap: true, su: 3, sv: 1.5 });
  // rim spikes
  k.mat(look.fin, 'skin', { r: 0.4 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; if (Math.sin(a) > 0.75) continue; const x = Math.cos(a) * 0.45, z = Math.sin(a) * 0.31; k.rod([x * 0.95, 0.02, z * 0.95], [x * 1.15, 0.05, z * 1.15], 0.03, 0.002, 5, false); }
  if (look.spikes) for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.1 + (i % 3) * 0.09; k.rod([Math.cos(a) * r * 1.2, 0.15, Math.sin(a) * r * 0.8 - 0.03], [Math.cos(a) * r * 1.4, 0.27, Math.sin(a) * r - 0.05], 0.03, 0.002, 5, false); }
  // mouth
  const jaw = D.add('jaw', 'body', 0, -0.03, 0.28); info.jaw = true;
  k.mat('#4a0c18', 'flat').ball(0, -0.03, 0.3, 0.11, 0.045, 0.05, 10);
  k.bone(jaw); k.mat(look.belly, 'skin', { r: 0.4 }); for (const s of [-1, 1]) k.box(s * 0.05, -0.07, 0.325, 0.08, 0.06, 0.04, 0.015);
  k.mat('#fffbe8'); for (let i = 0; i < 5; i++) k.rod([-0.08 + i * 0.04, -0.05, 0.345], [-0.08 + i * 0.04, -0.015, 0.35], 0.014, 0.001, 4, false);
  // eye stalks
  const head = D.add('head', 'body', 0, 0.08, 0.24); k.bone(head);
  for (const s of [1, -1]) { k.mat(look.side, 'skin', { r: 0.4 }).rod([s * 0.09, 0.06, 0.24], [s * 0.13, 0.27, 0.28], 0.025, 0.02, 6); eye(k, s * 0.13, 0.31, 0.29, 0.07, s, look, { yaw: 0.25, iris: look.raid ? '#ff3020' : '#40c060' }); }
  info.eye = [0.13, 0.31, 0.29];
  const bb = D.add('brow', 'head', 0, 0.31, 0.29); k.bone(bb); for (const s of [1, -1]) brow(k, s * 0.13, 0.31, 0.29, 0.07, s, '#3a1a10', 0.25);
  if (look.crown) { k.bone(body); hat(k, look.crown, 0, 0.19, -0.02, 1.9, { S: { tilt: 0.1, head: 0 } }); }
  // walking legs
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
    const z = 0.12 - i * 0.14, bi = D.add(`cl${s > 0 ? 'L' : 'R'}${i}`, 'body', s * 0.36, -0.03, z); k.bone(bi);
    k.mat((x, y) => mixc(look.fin, look.side, sstep(-0.4, -0.1, y)), 'skin', { r: 0.4, s: 3 });
    const kn = [s * 0.62, 0.1, z + (1 - i) * 0.08], ft = [s * 0.74, -0.42, z + (1 - i) * 0.16];
    k.limb([s * 0.34, -0.03, z], kn, 0.045, 0.04, 6); k.ball(...kn, 0.045, 0.045, 0.045, 6); k.rod(kn, ft, 0.042, 0.006, 6);
  }
  D.add('arms', 'body', 0, 0, 0.2);
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R', x = s * 0.3;
    // modelled reaching forward/down like the fish arms so the same poses apply: hang along -y
    const a = D.add('arm' + n, 'arms', x, 0, 0.22), b = D.add('fore' + n, 'arm' + n, x, -0.17, 0.22);
    k.mat(look.side, 'skin', { r: 0.4, s: 3 }); k.bone(a); k.limb([x, 0, 0.22], [x, -0.17, 0.22], 0.05, 0.045, 7);
    k.bone(b); k.limb([x, -0.17, 0.22], [x, -0.3, 0.22], 0.045, 0.05, 7);
    k.push(x, -0.28, 0.22, 0, 0, 0); claw(k, 0, 0, 0, s, s > 0 ? 1.75 : 1.4, look, true); k.pop();
  }
}

function crawler(k, D, look, R, info) {
  const iso = look.body === 'isopod';
  const body = D.add('body', 'root', 0, 0, 0), chest = D.add('chest', 'body', 0, 0, 0.1), head = D.add('head', 'chest', 0, 0, 0.28);
  const t1 = D.add('tail1', 'body', 0, 0, -0.08), t2 = D.add('tail2', 'tail1', 0, 0, -0.24), t3 = D.add('tail3', 'tail2', 0, 0, -0.38);
  const W = iso ? 0.27 : 0.15, Hh = iso ? 0.15 : 0.13;
  const segs = iso ? 9 : 7;
  const boneAt = z => (z > 0.28 ? head : z > 0.1 ? chest : z > -0.08 ? body : z > -0.24 ? t1 : z > -0.38 ? t2 : t3);
  const wid = z => W * (iso ? Math.sqrt(Math.max(0.05, 1 - ((z - 0.0) / 0.52) ** 2)) : z > 0 ? 1 - Math.max(0, z - 0.3) * 2.5 : 0.85 + z * 0.9);
  // under-body
  k.boneFn((x, y, z) => [boneAt(z), boneAt(z - 0.08), 0.3]);
  k.mat(look.belly, 'skin', { r: 0.5 }).grid(10, 12, (u, v) => { const z = lerp(-0.46, 0.44, v), a = u * TAU; return [Math.cos(a) * wid(z) * 0.85, Math.sin(a) * Hh * 0.6 - 0.01, z]; }, { wrap: true });
  for (let i = 0; i < segs; i++) {
    const z = iso ? lerp(0.36, -0.4, i / (segs - 1)) : i === 0 ? 0.2 : lerp(-0.02, -0.4, (i - 1) / (segs - 2));
    const len = iso ? 0.075 : i === 0 ? 0.24 : 0.06, w = wid(z), h = Hh * (iso ? 0.5 + 0.5 * (w / W) : i === 0 ? 1.1 : 0.8);
    k.bone(!iso && i === 0 ? chest : boneAt(z));
    k.mat((x, y, zz, u, v) => { let c = mixc(look.side, look.back, sstep(0.2, 1, y / h)); if (noise(x * 20 + i, zz * 20) > 0.68) c = mixc(c, look.pat2, 0.7); return mixc(c, mulc(look.back, 0.6), sstep(0.25, 0, v)); }, 'skin', { r: 0.32, s: 3, m: 0.1 });
    k.grid(k.seg(14, 8), 5, (u, v) => { const a = lerp(-0.25, Math.PI + 0.25, u), bulge = 0.82 + 0.18 * Math.sin(Math.min(1, v * 1.2 + 0.2) * Math.PI * 0.75); const e = !iso && i === 0 ? Math.sqrt(Math.max(0.02, 1 - ((v - 0.4) / 0.62) ** 2)) : 1 - Math.max(0, v - 0.6) * 0.5; return [Math.cos(a) * w * 1.05 * (bulge * 0.3 + 0.72) * e, Math.sin(a) * h * bulge * e, z + (v - 0.5) * len * 2 * 1.05]; }, { su: 1, sv: 0.5 });
    if (iso) for (const s of [1, -1]) { k.mat(look.fin, 'skin'); k.rod([s * w * 0.8, -0.03, z], [s * (w + 0.1), -0.12, z - 0.03], 0.018, 0.004, 4, false); }
    else if (i === 0) for (const s of [1, -1]) for (let j = 0; j < 3; j++) { k.mat(look.fin, 'skin'); k.tube([[s * 0.1, -0.05, 0.08 + j * 0.08], [s * 0.24, -0.02, 0.1 + j * 0.09], [s * 0.3, -0.14, 0.12 + j * 0.1]], 0.016, 4, { sub: 4 }); }
  }
  // tail fan
  k.bone(t3); k.mat(look.fin, 'skin', { r: 0.4 });
  for (let i = -2; i <= 2; i++) { if (iso && Math.abs(i) < 2) continue; k.push(0, 0, -0.42, i * 0.4, 0, 0); k.ball(0, 0, -0.09, 0.05, 0.015, 0.1, 8); k.pop(); }
  k.bone(head);
  const hz = iso ? 0.4 : 0.4;
  k.mat(look.back, 'skin', { r: 0.35, s: 3 }).ball(0, 0.01, hz - 0.02, wid(0.36) * 0.8 + 0.02, Hh * 0.75, 0.1, 12);
  const ex = iso ? 0.11 : 0.075;
  for (const s of [1, -1]) {
    if (!iso) { k.mat(look.side, 'skin').rod([s * 0.04, 0.05, hz], [s * ex, 0.13, hz + 0.05], 0.02, 0.018, 5); }
    eye(k, s * ex, iso ? 0.07 : 0.15, hz + 0.06, iso ? 0.06 : 0.052, s, look, { yaw: 0.5, pitch: -0.3, iris: iso ? '#20202a' : '#ffcc22' });
    k.mat(look.fin, 'skin', { r: 0.4 }); const L = iso ? 0.25 : 0.6;
    k.tube([[s * 0.04, 0.02, hz + 0.06], [s * 0.12, 0.12, hz + 0.06 + L * 0.5], [s * 0.3, 0.16, hz + L * 0.8], [s * 0.42, 0.1, hz + L * 0.7 + 0.1]], t => 0.012 * (1 - t * 0.8), 4, { sub: 10 });
  }
  info.eye = [ex, 0.12, hz];
  const jaw = D.add('jaw', 'head', 0, -0.04, hz); k.bone(jaw); info.jaw = true; k.mat(look.fin, 'skin');
  for (const s of [1, -1]) k.limb([s * 0.05, -0.05, hz + 0.03], [s * 0.015, -0.07, hz + 0.12], 0.022, 0.008, 5);
  const bb = D.add('brow', 'head', 0, 0.1, hz); k.bone(bb);
  for (const s of [1, -1]) brow(k, s * ex, iso ? 0.07 : 0.15, hz + 0.06, 0.058, s, '#1a1420', 0.5);
  if (!iso) { k.bone(chest); k.mat('#f0b830', 'metal', { m: 1, r: 0.3 }); for (const s of [1, -1]) k.box(s * 0.13, 0.08, 0.26, 0.08, 0.03, 0.1, 0.01); for (let i = 0; i < 3; i++) k.ball(-0.06 + i * 0.03, -0.085, 0.25, 0.014, 0.014, 0.01, 6); }
  info.shW = iso ? 0.25 : 0.16;
}
