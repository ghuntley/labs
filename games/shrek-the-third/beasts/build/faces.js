// Parametric head sculpts. Units: half head height ~ 1, origin near the centre of the skull, +Z forward.
import { Sculpt } from './sdf.js';
import { clamp, lerp, ss, gauss, add, sub, mul, madd, mix, norm, col, shade, tint, mat, fbm, noise, wmix, rot, PI, TAU, spline, dist, cross, len } from './geo.js';

// Human / stylised head. Every number has a default; characters override what makes them distinct.
export const HUMAN = {
  cw: 0.72, ch: 0.8, cd: 0.88, cy: 0.2, cz: -0.1,         // cranium
  fw: 0.62, fh: 0.66, fd: 0.62, fy: -0.2, fz: 0.2,        // face mass
  jw: 0.4, jy: -0.56, jz: 0.05, jr: 0.21,                 // jaw angle
  chw: 0.19, chy: -0.83, chz: 0.6, chr: 0.165, chd: 0.17, // chin
  ckw: 0.38, cky: -0.2, ckz: 0.5, ckr: 0.21,              // cheekbones
  jowl: 0, apple: 0.12, muzzle: 0.32, muz: 0.6, muy: -0.5,
  nw: 0.075, nl: 0.36, np: 0.16, ny: -0.3, nbridge: 0.07, ntip: 0.105, nhook: 0, nup: 0, // nose
  brow: 0.065, browY: 0.2, browZ: 0.72, browW: 0.46,
  ex: 0.29, ey: -0.01, er: 0.145, esink: 0.64, socket: 0.4,
  my: -0.56, mw: 0.23, lipU: 0.045, lipD: 0.055, full: 0.028,
  neck: 0.36, neckZ: -0.12, ear: 1, earY: -0.1, earZ: -0.1, earOut: 0.4, earPoint: 0,
  fem: 0, age: 0, k: 0.26,
};

export function humanSculpt(P) {
  const s = new Sculpt(), k = P.k;
  s.ell([0, P.cy, P.cz], [P.cw, P.ch, P.cd], { k });
  s.ell([0, P.fy, P.fz], [P.fw, P.fh, P.fd], { k: k * 1.4 });
  // lower face / jaw body
  s.ell([0, lerp(P.jy, P.fy, 0.35), P.jz + 0.12], [P.jw + P.jr * 0.75, 0.36 + (P.jh || 0), 0.5], { k: k * 1.3 });
  for (const q of [1, -1]) {
    s.cap([P.jw * q, P.jy, P.jz], [P.chw * 0.5 * q, P.chy + 0.05, P.chz - 0.1], P.jr, P.chr * 0.8, { k: k * 1.1 });
    s.ell([P.ckw * q, P.cky, P.ckz], [P.ckr, P.ckr * 0.75, P.ckr], { k: k * 1.1 });
    if (P.jowl) s.ell([(P.jw * 0.9) * q, P.jy - 0.02, P.jz + 0.28], [P.jowl, P.jowl * 1.1, P.jowl * 1.2], { k: k * 1.2 });
    if (P.apple) s.ell([P.ckw * 0.78 * q, P.cky - 0.12, P.ckz + 0.1], P.apple, { k: k });
  }
  s.ell([0, P.chy, P.chz], [P.chw, P.chr, P.chd], { k: k * 0.9 });
  if (P.cleft) s.ell([0, P.chy - 0.03, P.chz + P.chd + 0.015], [0.02, 0.08, 0.04], { k: 0.04, sub: true });
  if (P.chin2) s.ell([0, P.chy - 0.08, P.chz - 0.3], [P.jw * 0.95, P.chin2, 0.42], { k: k * 1.2 });
  s.ell([0, P.muy, P.muz], [P.muzzle * 1.15, P.muzzle * 0.85, P.muzzle * 0.8], { k: k });
  if (P.brow > 0) s.bothCap([0.1, P.browY - 0.02, P.browZ], [P.browW, P.browY + 0.02, P.browZ - 0.17], P.brow, P.brow * 0.8, { k: 0.12 });
  if (P.socket) s.both([P.ex, P.ey, P.browZ + 0.12], [P.er * 1.4, P.er * 1.1, P.er * 1.2 * P.socket + 0.06], { k: 0.12, sub: true });
  if (P.nl > 0) nose(s, P);
  if (P.bags) s.both([P.ex, P.ey - P.er * 1.3, P.browZ - 0.04], [P.er * 1.1, P.er * 0.45, P.er * 0.6], { k: 0.07 });
  if (P.extra) P.extra(s, P);
  if (P.neck) s.cap([0, -0.3, P.neckZ], [0, -1.8, P.neckZ - 0.05], P.neck, P.neck * 1.05, { k: 0.16 });
  return s;
}
export function nose(s, P) {
  const z0 = P.nz ?? P.browZ + 0.04;
  const top = [0, P.ey + 0.04, z0], tip = [0, P.ny + P.nup * 0.05, z0 + 0.06 + P.np];
  const midp = mix(top, tip, 0.5); midp[2] += P.nhook; midp[1] += P.nhook * 0.3;
  s.cap(top, midp, P.nbridge * 0.8, P.nbridge, { k: 0.08 });
  s.cap(midp, tip, P.nbridge, P.ntip * 0.85, { k: 0.06 });
  s.ell(tip, [P.ntip * (P.ntw || 1.05), P.ntip * (P.nth || 0.92), P.ntip], { k: 0.05 });
  s.both([P.nw + P.ntip * 0.35, P.ny - 0.035, tip[2] - P.ntip * 0.8], [P.ntip * 0.72 * (P.ala || 1), P.ntip * 0.62, P.ntip * 0.8], { k: 0.05 });
  s.cap([0, P.ny - 0.04, tip[2] - 0.05], [0, P.ny - 0.06, z0 - 0.1], P.ntip * 0.55, P.ntip * 0.7, { k: 0.07 });
  P._tip = tip;
}

export function skinPaint(P, base) {
  const blush = col(P.blush || '#d8605a'), bk = P.blushK ?? 0.12, lips = P.lipCol;
  return (p, n, c) => {
    let o = c; const ax = Math.abs(p[0]);
    const v = fbm(p[0] * 3 + 5, p[1] * 3, p[2] * 3, 2);
    o = shade(o, 1 + v * 0.08);
    const ch = gauss(Math.hypot(ax - P.ckw * 0.95, p[1] - (P.cky - 0.12)), 0.2) * ss(0.1, 0.5, p[2]);
    o = mix(o, blush, ch * bk);
    if (P._tip) o = mix(o, blush, gauss(dist(p, P._tip), P.ntip * 1.6) * bk * (P.noseRed ?? 0.6));
    // eye socket warmth / shadow
    const so = gauss(Math.hypot(ax - P.ex, (p[1] - P.ey) * 1.2), P.er * 1.7) * ss(0.2, 0.5, p[2]);
    o = mix(o, P.socketCol ? col(P.socketCol) : shade(mix(c, blush, 0.25), 0.72), so * (P.socketK ?? 0.22));
    if (P.stubble) { const sb = ss(P.ny - 0.02, P.ny - 0.15, p[1]) * ss(-0.1, 0.25, p[2]) * (1 - gauss(Math.hypot(p[0] * 0.8, p[1] - P.my), P.mw * 0.9) * 0.7); const sb2 = Math.max(sb, ss(0.1, -0.2, p[1]) * ss(P.jw * 0.8, P.jw * 1.2, ax) * ss(0.0, 0.2, p[2]) * ss(0.6, 0.3, p[2])); o = mix(o, col(P.stubble), clamp(sb2) * (P.stubbleK ?? 0.35)); }
    if (P.paint) o = P.paint(p, n, o) || o;
    return o;
  };
}

export function humanHead(over, at) {
  const P = { ...HUMAN, ...over };
  const sc = P.sculpt ? P.sculpt(P) : humanSculpt(P);
  const skin = P.skinMat || mat('skin', P.skin || '#e0ac8a', { scale: 16, bump: 0.18 });
  const fem = P.fem;
  return {
    P, S: at.S, O: at.O, sculpt: sc, skin, center: P.center || [0, -0.12, 0.05], paint: skinPaint(P, skin.c), det: P.det,
    eye: P.noEyes ? null : { x: P.ex, y: P.ey, z: P.ez, r: P.er, sink: P.esink, out: P.eout ?? 0.06, aw: P.aw ?? 1.05, au: P.au ?? 0.48, al: P.al ?? 0.34, tilt: P.tilt ?? 0.04, iris: P.iris || '#5b3b22', iris2: P.iris2,
      lashes: P.lashes ?? (fem ? 0.55 : 0), lash: P.lash || '#24160f', lashK: P.lashK ?? (fem ? 1 : 0.7), lidCol: P.lidCol, lidK: P.lidK, crease: P.crease, one: P.one, peak: P.peak, pu: P.pu, qu: P.qu, ...(P.eye || {}) },
    mouth: P.noMouth ? null : { y: P.my, w: P.mw, z0: 0.1, lipU: P.lipU, lipD: P.lipD, full: P.full, smile: P.smile ?? 0.015, col: P.lipCol || (fem ? '#b0504c' : shade(mix(skin.c, col('#a04a40'), 0.55), 0.9)), colK: P.lipK ?? (fem ? 0.9 : 0.6), ...(P.mouth || {}) },
    jaw: P.jaw || [0, lerp(P.ey, P.my, 0.55), 0.05], under: P.under ?? P.chy - 0.12,
    nose: P._tip ? [0, P.ny + 0.05, P._tip[2] - 0.15] : null, noseTip: P._tip, noseR: 0.16 + P.ntip,
    bMin: P.bMin ?? -1.25, neckCut: P.neckCut || [-1.25, P.neckZ - 0.03, P.neck * 0.97], ...P.head,
  };
}

// ------------------------------------------------------------------ ears, brows
export function humanEars(A, P) {
  if (!P.ear) return; const M = A.M;
  M.use(A.H.skin, 'head');
  for (const k of [1, -1]) {
    const e = P.ear, h = 0.25 * e, w = 0.15 * e;
    const t0 = A.sc.cast([0, P.earY, P.earZ], [k, 0, 0], 3), root = [k * (t0 - 0.04), P.earY, P.earZ];
    const out = P.earOut, back = [-Math.sin(out) * -k, 0.12, -Math.cos(out)], nrm = norm([Math.cos(out) * k, 0, Math.sin(out)]);
    const B = norm(back), Up = norm(cross(nrm, B).map(x => x * k));
    const c = madd(root, B, w * 0.75);
    const blush = col(P.blush || '#d8605a');
    // one closed shell: v from inner centre over the rim to the back centre
    const nu = M.seg(16, 8), nv = M.seg(8, 5), b0 = M.nv;
    M.grid(nu, nv, (u, v) => {
      const a = u * TAU, ex = Math.cos(a), ey = Math.sin(a);
      let lx = ex * w * (ey < 0 ? lerp(1, 0.7, -ey) : 1), ly = ey * h;
      if (P.earPoint) { const pk = Math.max(0, Math.cos(a - 0.9)) ** 6; lx += pk * P.earPoint * w * 1.2; ly += pk * P.earPoint * h; }
      const attach = ss(0.3, -0.9, ex);
      let r, d, ao = 1;
      if (v <= 0.5) { const s = v / 0.5; r = s; d = (-0.045 + 0.075 * ss(0.35, 0.9, s) ) * e; d += 0.02 * e * gauss(s - 0.5, 0.12) * (1 - attach); ao = lerp(0.5, 1, ss(0.2, 0.9, s)); if (s > 0.99) d = 0.015 * e; }
      else { const s = (v - 0.5) / 0.5; r = 1 - s * 0.8; d = lerp(0.015, -0.07, s ** 0.6) * e - 0.0; ao = 0.75; lx -= s * w * 0.5; }
      d = lerp(d, Math.min(d, 0) - 0.03 * e, attach * 0.8);
      const p = madd(madd(madd(c, B, lx * r), Up, ly * r), nrm, d + 0.03 * e);
      return { p: A.W(p), c: mix(A.H.skin.c, blush, 0.18 + 0.15 * (1 - ao) * 2), ao };
    }, { wrap: true, flip: k > 0 });
    for (let i = b0; i < M.nv; i++) M.X[i] = 0.9;
  }
}

// Eyebrow as a tapered strip riding the brow.
export function brows(A, o = {}) {
  const M = A.M, P = A.H.P; if (o.none) return;
  const m = mat('hair', o.col || '#3a2618', { scale: 30, rough: 0.7 }); M.use(m, 'head');
  for (const e of A.eyes) {
    if (e.one) continue;
    const k = e.k, r = e.r, n = M.seg(8, 4);
    const x0 = o.x0 ?? 0.95, x1 = o.x1 ?? 1.35, y0 = (o.y ?? 1.38), arch = o.arch ?? 0.3, th = (o.th ?? 0.28) * r, lift = o.lift ?? 0.25, slope = o.slope ?? 0;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = e.c[0] + k * lerp(-x0, x1, t) * r, y = e.c[1] + (y0 + arch * Math.sin(t * PI * 0.9 + 0.2) - 0.2 + slope * (t - 0.5) + lift * 0) * r;
      const s = A.front(x, y, 0); pts.push(s);
    }
    const thick = t => th * (o.shape ? o.shape(t) : lerp(1, 0.35, t * t) * (0.6 + 0.4 * ss(0, 0.15, t)));
    M.grid(n, 4, (u, v, i) => {
      const p = pts[i], nn = norm(mix(A.nrm(p), [k * 0.25, 0.1, 1], 0.5)), a = lerp(-1, 1, v), tt = thick(u) * (0.25 + 0.75 * ss(1.0, 0.8, u) * ss(-0.05, 0.12, u) + 0.0);
      const sp = A.front(p[0], p[1] + a * tt, 0);
      const q = madd(sp, nn, (o.depth ?? 0.38) * th * Math.sqrt(Math.max(0, 1 - a * a)) + th * 0.08 - (Math.abs(a) > 0.9 ? th * 0.25 : 0));
      return { p: A.W(q), w: A.faceW(p), uv: [v * 0.02, u * 0.08], c: shade(m.c, 0.8 + 0.3 * (1 - Math.abs(a))) };
    }, { flip: k < 0 });
  }
}

// Ogre trumpet ear.
export function ogreEars(A, o = {}) {
  const M = A.M, skin = A.H.skin, L = o.len ?? 0.62, r0 = o.r ?? 0.075, r1 = o.bell ?? 0.2;
  for (const k of [1, -1]) {
    const sd = k > 0 ? 'L' : 'R';
    const root = o.at ? [o.at[0] * k, o.at[1], o.at[2]] : A.on([k, 0.45, -0.15], -0.06);
    const dir = norm([(o.dir?.[0] ?? 1) * k, o.dir?.[1] ?? 0.45, o.dir?.[2] ?? -0.1]);
    const bn = M.bone('ear' + sd, 'head', A.W(root));
    M.springs.push({ bone: 'ear' + sd, tip: A.W(madd(root, dir, L)), k: 160, d: 9, g: 0, lim: 0.35, ear: k });
    const side = norm(cross(dir, [0, 0, 1])), fwd = norm(cross(side, dir));
    const path = t => add(madd(root, dir, L * t), [0, -0.06 * Math.sin(t * PI) * (o.sag ?? 1), 0.05 * t * t]);
    const n = M.seg(14, 8), m = M.seg(8, 5);
    // profile: outer wall up to the rim, then inner wall back down
    const prof = t => { // returns [along, radius, inner]
      if (t < 0.6) { const u = t / 0.6; return [u, lerp(r0 * 1.5, r0, ss(0, 0.3, u)) + (r1 - r0) * ss(0.45, 1, u) ** 1.5, 0]; }
      if (t < 0.7) { const u = (t - 0.6) / 0.1; return [1 + Math.sin(u * PI) * 0.04, r1 - u * r1 * 0.22, 0.3]; }
      const u = (t - 0.7) / 0.3; return [1 - u * 0.4, lerp(r1 * 0.78, r0 * 0.2, u ** 0.7), 1];
    };
    M.use(skin, [bn, 1]); const b0 = M.nv;
    const flat = o.flat ?? 0.8, tiltF = o.face ?? 0.5;
    M.grid(n, m + 6, (u, v) => {
      const [al, rr, inn] = prof(v), a = u * TAU, c = path(al);
      const open = ss(0.5, 1, al);
      // tilt the bell to face forward
      const ax1 = side, ax2 = norm(madd(fwd, dir, -tiltF * open * 0.0));
      let q = madd(madd(c, ax1, Math.cos(a) * rr), ax2, Math.sin(a) * rr * lerp(1, flat, open));
      q = madd(q, dir, -Math.sin(a) * rr * tiltF * open);
      const w = wmix(M.w('head'), [bn, 1], ss(0.0, 0.35, al));
      const cc = inn >= 1 ? mix(shade(skin.c, 0.55), col(o.inner || '#6a5a20'), 0.5) : mix(skin.c, col(o.tipCol || '#b0a040'), open * 0.3);
      return { p: A.W(q), w, c: cc, ao: inn >= 1 ? lerp(0.8, 0.25, (v - 0.7) / 0.3) : lerp(0.7, 1, ss(0, 0.3, al)) };
    }, { wrap: true, flip: true });
    for (let i = b0; i < M.nv; i++) M.X[i] = 1;
  }
}

export function makeHead(who, at) {
  if (who === 'shrek') return shrekHead(at);
  if (who === 'f') return humanHead({ fem: 1, jw: 0.38, jr: 0.16, chw: 0.13, chr: 0.13, brow: 0.035, er: 0.145, nw: 0.05, ntip: 0.075, np: 0.13, nbridge: 0.055, lipU: 0.06, lipD: 0.07, full: 0.035, neck: 0.29, au: 0.52, al: 0.36 }, at);
  return humanHead({}, at);
}
export function dressHead(A, H) { if (H.P.ogre) ogreEars(A, H.P.ogre); else humanEars(A, H.P); brows(A, H.P.brows || {}); }

export function shrekHead(at, over = {}) {
  const P = { ...HUMAN, skin: '#8a9a30', blush: '#a08434', blushK: 0.35, ex: 0.31, ey: 0.16, er: 0.14, esink: 0.6, ckw: 0.52, cky: -0.1, ckz: 0.6,
    ny: -0.14, nw: 0.14, np: 0.14, ntip: 0.165, ntw: 1.3, nth: 0.88, nbridge: 0.11, nz: 0.76, ala: 1.25, my: -0.47, mw: 0.4, lipU: 0.055, lipD: 0.085, full: 0.04,
    lipCol: '#8a6a3a', lipK: 0.55, iris: '#6a3a1a', au: 0.4, al: 0.28, aw: 1.0, tilt: 0.0, socketCol: '#5e6420', socketK: 0.45, chy: -0.8, jw: 0.6,
    ogre: { at: [0.62, 0.4, -0.12], len: 0.6, r: 0.075, bell: 0.2, dir: [1, 0.45, -0.05] },
    brows: { col: '#4a3a1c', th: 0.45, y: 1.45, arch: 0.3, x0: 1.2, x1: 1.45, slope: 0.2, depth: 0.7 },
    ...over };
  P.sculpt = P => {
    const s = new Sculpt();
    s.ell([0, 0.28, -0.08], [0.7, 0.72, 0.8], { k: 0.2 });           // dome
    s.ell([0, -0.08, 0.05], [0.8, 0.7, 0.8], { k: 0.3 });
    s.ell([0, -0.45, 0.08], [0.9, 0.55, 0.8], { k: 0.3 });           // jowls mass
    s.both([0.52, -0.42, 0.3], [0.37, 0.38, 0.42], { k: 0.25 });     // jowls
    s.both([0.44, -0.14, 0.56], [0.25, 0.2, 0.22], { k: 0.18 });     // cheeks
    s.ell([0, -0.46, 0.56], [0.5, 0.3, 0.36], { k: 0.2 });           // muzzle
    s.ell([0, -0.76, 0.62], [0.38, 0.2, 0.26], { k: 0.16 });         // chin
    s.ell([0, -0.88, 0.0], [0.7, 0.32, 0.58], { k: 0.25 });          // neck
    s.cap([0, -0.8, -0.12], [0, -1.8, -0.2], 0.66, 0.72, { k: 0.2 });
    s.bothCap([0.1, 0.34, 0.76], [0.52, 0.4, 0.58], 0.11, 0.1, { k: 0.12 });
    s.ell([0, 0.34, 0.76], [0.14, 0.1, 0.1], { k: 0.1 });
    s.both([P.ex, P.ey, 0.9], [0.2, 0.14, 0.14], { k: 0.1, sub: true });
    s.both([P.ex, P.ey - 0.16, 0.74], [0.15, 0.05, 0.08], { k: 0.08 });
    nose(s, P);
    s.bothCap([0.3, -0.2, 0.92], [0.5, -0.5, 0.8], 0.04, 0.05, { k: 0.1, sub: true });
    s.ell([0, -0.63, 0.92], [0.25, 0.03, 0.06], { k: 0.08, sub: true });
    if (P.extra) P.extra(s, P);
    return s;
  };
  return humanHead({ ...P, jaw: [0, -0.12, 0.0], under: -0.98, center: [0, -0.05, 0.1], neckCut: [-1.2, -0.15, 0.68],
    skinMat: P.skinMat || mat('skin', P.skin, { scale: 12, bump: 0.3, rough: 0.55 }),
    mouth: { depth: 0.5, hgt: 0.2, nTeeth: 8, teethH: 0.09, up: 0.13, dn: 0.3, padA: 0.2, smile: 0.03, toothCol: '#e6d8a8', ...(over.mouth || {}) },
    head: { cheek: [0.52, -0.18, 0.7], cheekR: 0.28, browR: 1.5, ...(over.head || {}) } }, at);
}

export function fionaHead(at, over = {}) {
  const P = { ...HUMAN, fem: 1, skin: '#93a03a', blush: '#b08a40', blushK: 0.4, ex: 0.3, ey: 0.08, er: 0.15, esink: 0.6, ckw: 0.46, cky: -0.18, ckz: 0.55,
    ny: -0.22, nw: 0.1, np: 0.11, ntip: 0.135, ntw: 1.25, nth: 0.9, nbridge: 0.085, nz: 0.72, nup: 0.3, ala: 1.15, my: -0.53, mw: 0.32, lipU: 0.07, lipD: 0.09, full: 0.045,
    lipCol: '#a8604a', lipK: 0.75, iris: '#3a6a9a', iris2: '#90b8d0', au: 0.46, al: 0.32, aw: 1.02, tilt: 0.05, lashes: 0.45, lidCol: '#7a7a40', lidK: 0.5, socketCol: '#6a6a28', socketK: 0.4, chy: -0.82, jw: 0.5,
    ogre: { at: [0.72, 0.02, 0.0], len: 0.6, r: 0.065, bell: 0.17, dir: [1, 0.1, 0.1], sag: 0.3 },
    brows: { col: '#7a3418', th: 0.24, y: 1.5, arch: 0.4, x0: 1.05, x1: 1.4, depth: 0.5 },
    ...over };
  P.sculpt = P => {
    const s = new Sculpt();
    s.ell([0, 0.25, -0.08], [0.7, 0.74, 0.8], { k: 0.2 });
    s.ell([0, -0.15, 0.1], [0.7, 0.68, 0.72], { k: 0.3 });
    s.ell([0, -0.48, 0.12], [0.68, 0.46, 0.66], { k: 0.3 });
    s.both([0.38, -0.32, 0.44], [0.27, 0.25, 0.25], { k: 0.3 });     // round cheeks
    s.both([0.4, -0.55, 0.22], [0.26, 0.25, 0.3], { k: 0.3 });
    s.ell([0, -0.5, 0.55], [0.38, 0.26, 0.3], { k: 0.2 });
    s.ell([0, -0.8, 0.58], [0.24, 0.17, 0.2], { k: 0.18 });
    s.cap([0, -0.5, -0.08], [0, -1.8, -0.12], 0.48, 0.52, { k: 0.2 });
    s.bothCap([0.1, 0.3, 0.72], [0.48, 0.33, 0.55], 0.06, 0.05, { k: 0.12 });
    s.both([P.ex, P.ey, 0.86], [0.2, 0.15, 0.13], { k: 0.1, sub: true });
    nose(s, P);
    if (P.extra) P.extra(s, P);
    return s;
  };
  return humanHead({ ...P, jaw: [0, -0.2, 0.0], under: -0.95, center: [0, -0.1, 0.08], neckCut: [-1.25, -0.1, 0.49],
    skinMat: P.skinMat || mat('skin', P.skin, { scale: 12, bump: 0.2, rough: 0.52 }),
    mouth: { depth: 0.45, hgt: 0.18, nTeeth: 8, teethH: 0.075, up: 0.14, dn: 0.28, smile: 0.03, ...(over.mouth || {}) },
    head: { cheek: [0.42, -0.25, 0.65], cheekR: 0.26, browR: 1.3, ...(over.head || {}) } }, at);
}

// Round baby ogre head.
export function babyHead(at, over = {}) {
  const P = { ...HUMAN, skin: '#94a43a', blush: '#c09050', blushK: 0.45, ex: 0.33, ey: -0.05, er: 0.19, esink: 0.55, ckw: 0.5, cky: -0.3, ckz: 0.55,
    ny: -0.3, nw: 0.1, np: 0.08, ntip: 0.14, ntw: 1.3, nth: 0.85, nbridge: 0.07, nz: 0.8, nup: 0.5, my: -0.56, mw: 0.24, lipU: 0.05, lipD: 0.07, full: 0.04,
    lipCol: '#a87848', lipK: 0.6, iris: '#5a3a1a', au: 0.62, al: 0.42, aw: 1.0, tilt: 0.03, socketCol: '#7a7a30', socketK: 0.25, chy: -0.8, jw: 0.5,
    ogre: { at: [0.7, 0.35, -0.1], len: 0.45, r: 0.08, bell: 0.2, dir: [1, 0.5, 0] },
    brows: { col: '#5a4a20', th: 0.2, y: 1.5, arch: 0.4 },
    ...over };
  P.sculpt = P => {
    const s = new Sculpt();
    s.ell([0, 0.15, -0.05], [0.86, 0.85, 0.88], { k: 0.2 });
    s.ell([0, -0.35, 0.15], [0.8, 0.6, 0.75], { k: 0.3 });
    s.both([0.42, -0.38, 0.5], [0.3, 0.27, 0.28], { k: 0.25 });
    s.ell([0, -0.55, 0.6], [0.32, 0.22, 0.28], { k: 0.2 });
    s.ell([0, -0.78, 0.55], [0.25, 0.16, 0.2], { k: 0.2 });
    s.cap([0, -0.6, -0.05], [0, -1.8, -0.1], 0.5, 0.55, { k: 0.2 });
    s.both([P.ex, P.ey, 0.95], [0.24, 0.2, 0.14], { k: 0.1, sub: true });
    nose(s, P);
    if (P.extra) P.extra(s, P);
    return s;
  };
  return humanHead({ ...P, jaw: [0, -0.3, 0.05], under: -0.95, center: [0, -0.1, 0.1], neckCut: [-1.2, -0.08, 0.5],
    skinMat: P.skinMat || mat('skin', P.skin, { scale: 30, bump: 0.15 }),
    mouth: { depth: 0.4, hgt: 0.18, teeth: false, up: 0.12, dn: 0.25, smile: 0.04, inner: '#7a2a2a', ...(over.mouth || {}) },
    eye: { padD: 0.9, ...(over.eye || {}) },
    head: { cheek: [0.45, -0.38, 0.7], cheekR: 0.3, ...(over.head || {}) } }, at);
}
