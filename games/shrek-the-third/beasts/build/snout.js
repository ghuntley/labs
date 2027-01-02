// Muzzled heads (donkey, horse, dragon, wolf, critters): a lofted skull and upper muzzle, a hinged lower jaw,
// lidded eyes, brows, cheeks and lip bones compatible with rt/face.js.
import { clamp, lerp, ss, gauss, add, sub, mul, madd, mix, norm, cross, dot, len, dist, col, shade, tint, mat, wmix, curve, spline, rot, ap, frame, inF, PI, TAU, noise } from './geo.js';
import { addEye } from './eyes.js';

// D.profile: [[z, halfWidth, top, bottom], ...] from back of skull to nose tip, in head units.
// D.mouth: {z0 (corner), y (or fn z->y), ...}
export function snoutHead(M, D) {
  const S = D.S, O = D.O, R = rot(D.pitch || 0, 0, 0);
  const W = p => { const q = ap(R, p); return [O[0] + q[0] * S, O[1] + q[1] * S, O[2] + q[2] * S]; };
  const Wd = d => ap(R, d);
  const prof = curve(D.profile), z0 = D.profile[0][0], z1 = D.profile[D.profile.length - 1][0];
  const mo = D.mouth || {}, zc = mo.z ?? lerp(z0, z1, 0.55);
  const lipY = typeof mo.y === 'function' ? mo.y : (z => (mo.y ?? -0.2) + (mo.slope || 0) * (z - zc) + (mo.smile || 0) * ss(zc + (mo.smileL ?? 0.5), zc, z));
  const skin = D.skin, hb = M.b('head');
  const hinge = D.hinge || [0, lipY(zc) + 0.1, zc - 0.35];
  const info = M.info.face = { S: S * (D.faceK || 1), eyes: [], jaw: W(hinge), k: D.k || {} };
  // The jaw hinge axis stays X in model space; with a pitched head that is still correct.
  const jb = M.bone('jaw', 'head', W(hinge));
  const ex = D.sq ?? 2.2, pw = 2 / ex;
  const spow = (v, e = pw) => Math.sign(v) * Math.abs(v) ** e;

  // cross-section point of the full head at z, angle a (0 = top, PI/2 = left side, PI = bottom)
  const sect = (z, a, grow = 0) => {
    let [w, top, bot] = prof(z); const cy = (top + bot) / 2, h = (top - bot) / 2;
    const sa = Math.sin(a), ca = Math.cos(a);
    let x = spow(sa) * w, y = cy + spow(ca, ca < 0 ? 2 / (D.sqB ?? ex) : pw) * h;
    if (D.shape) { const r = D.shape(z, a, x, y, w, h, cy); x = r[0]; y = r[1]; }
    if (grow) { x += sa * grow; y += ca * grow; }
    return [x, y, z];
  };
  // Nearest-ish surface point to q, pushed out by `off`.
  const onSurf = (q, off = 0) => { const z = clamp(q[2], z0 + 0.01, z1 - 0.01), [w, top, bot] = prof(z), cy = (top + bot) / 2, h = (top - bot) / 2;
    const a = Math.atan2(q[0] / w, (q[1] - cy) / h), p = sect(z, a), n = norm([p[0] / (w * w), (p[1] - cy) / (h * h), 0]); return madd(p, n, off); };
  // Upper head surface: in front of the corner the lower half folds up into the palate.
  const cutK = z => ss(zc - (mo.blend ?? 0.12), zc + 0.02, z);
  const upper = (z, a) => {
    const p = sect(z, a), k = cutK(z); if (k <= 0) return p;
    const ly = lipY(z), [w, top, bot] = prof(z);
    // remap: angles beyond the lip angle run across the palate
    const aa = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), sg = Math.sin(a) < 0 ? -1 : 1, la = lipA(z);
    let q;
    if (aa <= la) q = p; else { const u = (aa - la) / (PI - la), e = sect(z, la * sg); const inset = Math.sin(u * PI * 0.5); q = [e[0] * (1 - inset) * (1 - 0.06 * Math.min(1, u * 6)), ly + (mo.roof ?? 0.08) * ss(0, 0.5, u) * Math.min(1, (z1 - z) * 4 + 0.2), z]; }
    return mix(p, q, k);
  };
  const lipA = z => { const [w, top, bot] = prof(z), cy = (top + bot) / 2, h = (top - bot) / 2, c = clamp((lipY(z) - cy) / h, -0.98, 0.98), e = c < 0 ? 2 / (D.sqB ?? ex) : pw; return Math.acos(Math.sign(c) * Math.abs(c) ** (1 / e)); };

  // face bones
  const fb = { jaw: jb };
  const front = z1 - (mo.lipBack ?? 0.08);
  const cornerP = k => { const p = sect(zc, lipA(zc) * k); return p; };
  fb.mouthL = M.bone('mouthL', 'head', W(cornerP(1))); fb.mouthR = M.bone('mouthR', 'head', W(cornerP(-1)));
  fb.lipU = M.bone('lipU', 'head', W([0, lipY(front) + 0.05, front])); fb.lipD = M.bone('lipD', 'jaw', W([0, lipY(front) - 0.05, front]));
  const E = D.eye;
  const eyes = [];
  if (E) for (const k of [1, -1]) { const s = k > 0 ? 'L' : 'R', c = [E.x * k, E.y, E.z]; eyes.push({ k, s, c });
    fb['browI' + s] = M.bone('browI' + s, 'head', W([c[0] - k * E.r * 0.5, c[1] + E.r * 1.3, c[2] + E.r * 0.5]));
    fb['browO' + s] = M.bone('browO' + s, 'head', W([c[0] + k * E.r * 0.5, c[1] + E.r * 1.3, c[2] - E.r * 0.5]));
    const ch = D.cheek ? [D.cheek[0] * k, D.cheek[1], D.cheek[2]] : [cornerP(k)[0], cornerP(k)[1] + 0.15, zc - 0.1]; fb['cheek' + s] = M.bone('cheek' + s, 'head', W(ch)); eyes[eyes.length - 1].ch = ch; }
  if (D.nose) fb.nose = M.bone('nose', 'head', W(D.nose));

  const g3 = (p, c, r) => Math.exp(-(((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2) / (r * r)));
  const mw = mo.w ?? prof(zc)[0];
  const upperW = p => {
    let w = [hb, 1]; const k = p[0] >= 0 ? 1 : -1, s = k > 0 ? 'L' : 'R';
    if (D.neckW) { const nw = D.neckW(p); if (nw) w = wmix(w, nw[0], nw[1]); }
    // throat under the hinge follows the jaw a little
    const under = ss(lipY(p[2]) + 0.05, lipY(p[2]) - 0.2, p[1]) * ss(hinge[2] - 0.1, zc, p[2]) * (1 - cutK(p[2]));
    if (under > 0.01) w = wmix(w, [jb, 1], under * 0.8);
    const cp = cornerP(k), cr = mo.cr ?? 0.22;
    const cw = g3(p, cp, cr) * 0.75; if (cw > 0.02) w = wmix(w, [fb['mouth' + s], 1], cw);
    const lw = ss(lipY(p[2]) + (mo.lipH ?? 0.22), lipY(p[2]), p[1]) * ss(zc, lerp(zc, z1, 0.6), p[2]) * 0.8; if (lw > 0.02) w = wmix(w, [fb.lipU, 1], lw);
    for (const e of eyes) if (e.k === k) { const r = E.r * (D.browR ?? 1.3);
      const bi = g3(p, [e.c[0] - k * E.r * 0.5, e.c[1] + E.r * 1.3, e.c[2] + E.r * 0.5], r) * 0.8, bo = g3(p, [e.c[0] + k * E.r * 0.5, e.c[1] + E.r * 1.3, e.c[2] - E.r * 0.5], r) * 0.8;
      if (bi > 0.02) w = wmix(w, [fb['browI' + s], 1], bi); if (bo > 0.02) w = wmix(w, [fb['browO' + s], 1], bo);
      const ch = g3(p, e.ch, D.cheekR ?? 0.25) * 0.6; if (ch > 0.02) w = wmix(w, [fb['cheek' + s], 1], ch); }
    if (fb.nose !== undefined) { const nw = g3(p, D.nose, D.noseR ?? 0.25) * 0.8; if (nw > 0.02) w = wmix(w, [fb.nose, 1], nw); }
    return w;
  };
  const paint = (p, n) => (D.paint ? D.paint(p, n, skin.c) || skin.c : skin.c);
  const inner = col(mo.inner || '#5a1a1c');
  M.X ||= []; M.Y ||= [];

  // ---- upper head
  const nz = M.seg(D.nz || 26, 10), na = M.seg(D.na || 24, 10);
  // z samples: denser toward the features, rounded caps handled by the profile
  const zs = []; for (let j = 0; j <= nz; j++) { const t = j / nz; zs.push(lerp(z0, z1, D.zmap ? D.zmap(t) : t)); }
  M.use(skin, [hb, 1]);
  const nrmU = (z, a) => { const e = 0.01, p = sect(z, a), pa = sect(z, a + 0.02), pz = sect(Math.min(z1, z + e), a), pz0 = sect(Math.max(z0, z - e), a); return norm(cross(sub(pz, pz0), sub(pa, p))); };
  const b0 = M.nv;
  M.grid(na, nz, (u, v, i, j) => {
    const z = zs[j]; let a = lerp(-PI, PI, u);
    // concentrate a column exactly on the lip line
    const k = cutK(z), la = lipA(z), s = u * 2 - 1, sg = s < 0 ? -1 : 1, as = Math.abs(s), split = 0.7;
    const am = as < split ? as / split * la : la + (as - split) / (1 - split) * (PI - la);
    a = sg * lerp(as * PI, am, k);
    const p = upper(z, a), n = nrmU(z, a), inside = as > split + 1e-3 ? k : 0;
    let c = paint(p, n); if (inside) c = mix(c, inner, inside); else if (k > 0 && as > split - 0.08 && mo.lipCol) c = mix(c, col(mo.lipCol), k * (mo.lipK ?? 0.6));
    return { p: W(p), w: upperW(p), c, ao: 1 - inside * 0.6 - (D.ao ? D.ao(p, n) : 0), uv: [a * 0.5 * S * 2, z * S] };
  }, { wrap: true, flip: true });
  for (let i = b0; i < M.nv; i++) M.X[i] = D.aux ?? 0;

  // ---- lower jaw
  const jz0 = zc - (mo.back ?? 0.3), jz1 = z1 - (mo.under ?? 0.03), nj = M.seg(D.nj || 14, 6), nja = M.seg(16, 8);
  const jawPt = (z, a) => { // a: -PI/2..PI/2 across the underside from right lip to left lip ; beyond -> tongue floor
    const zz = Math.min(z, z1), [w, top, bot] = prof(zz), ly = lipY(zz), la = lipA(zz);
    const taper = ss(jz0, zc + 0.05, z), endK = mo.chin ?? 1;
    const e = sect(zz, la), depth = Math.max(0.01, (ly - bot)) * (mo.depthK ?? 1) * lerp(0.5, 1, taper);
    const hw = Math.abs(e[0]) * (mo.jawW ?? 0.97) * lerp(0.8, 1, taper);
    const tipR = ss(jz1, jz1 - (mo.tipR ?? 0.12), z);
    return { hw: hw * (0.35 + 0.65 * Math.sqrt(tipR)), depth: depth * (0.4 + 0.6 * Math.sqrt(tipR)) * endK, ly };
  };
  const jw = p => { let w = [jb, 1]; const k = p[0] >= 0 ? 1 : -1; const cw = g3(p, cornerP(k), mo.cr ?? 0.22) * 0.6; if (cw > 0.02) w = wmix(w, [fb[k > 0 ? 'mouthL' : 'mouthR'], 1], cw);
    const lw = ss(lipY(p[2]) - 0.15, lipY(p[2]), p[1]) * ss(zc, lerp(zc, z1, 0.6), p[2]) * 0.7; if (lw > 0.02) w = wmix(w, [fb.lipD, 1], lw); return w; };
  if (D.jaw !== false) {
    const jb0 = M.nv;
    M.grid(nja, nj, (u, v, i, j) => {
      const z = lerp(jz0, jz1, v), { hw, depth, ly } = jawPt(z, 0), s = u; // 0..0.7 underside, 0.7..1 floor
      let x, y, inside = 0; const q = 2 / (mo.sq ?? 2.4);
      if (s <= 0.7) { const a = lerp(0, PI, s / 0.7); x = spow(Math.cos(a), q) * hw; y = ly - Math.abs(Math.sin(a)) ** q * depth; }
      else { const f = (s - 0.7) / 0.3; x = lerp(-hw, hw, f); y = ly - (mo.floor ?? 0.05) * Math.sin(f * PI) * Math.min(1, depth * 8); inside = 1; }
      const p = [x, y + (mo.overlap ?? 0.004), z], n = norm([x / (hw || 1), (y - ly) / (depth || 1) - 0.2, 0]);
      let c = inside ? inner : paint(p, n); if (!inside && mo.lipCol && (s < 0.06 || s > 0.64)) c = mix(c, col(mo.lipCol), mo.lipK ?? 0.6);
      return { p: W(p), w: jw(p), c, ao: inside ? 0.45 : 0.92, uv: [s * S * 2, z * S] };
    }, { wrap: true, flip: true, cap1: true });
    for (let i = jb0; i < M.nv; i++) M.X[i] = D.aux ?? 0;
    // throat filler so an open mouth shows no hole
    M.use(mat('mouth', inner), [hb, 0.5, jb, 0.5]);
    const tw = Math.abs(sect(zc, lipA(zc))[0]); const tc = [0, lipY(zc) - 0.02, zc + 0.02];
    M.ball(W(tc), [tw * 0.82 * S, (mo.throat ?? 0.14) * S, 0.14 * S], { R, nu: 10, nv: 6, ao: 0.3, w: (p, d) => wmix([hb, 1], [jb, 1], clamp(0.5 - d[1])) });
  }
  // ---- teeth
  if (mo.teeth !== false && M.detail > 0.35 && D.jaw !== false) {
    const tm = mat('gloss', mo.toothCol || '#f0e8d0', { rough: 0.3 }), th = mo.th ?? 0.07, n = mo.nT ?? 7, tz0 = lerp(zc, jz1, mo.tFrom ?? 0.25), tz1 = jz1 - (mo.tBack ?? 0.05);
    for (const up of [true, false]) {
      if (mo.only && mo.only !== (up ? 'up' : 'down')) continue;
      M.use(tm, up ? [hb, 1] : [jb, 1]);
      // path around the dental arch: right side back -> front -> left side back
      const arch = s => { const sg = s < 0.5 ? -1 : 1, f = Math.abs(s * 2 - 1); // f 0 front .. 1 back
        const fa = mo.archF ?? 0.35; let z, x; const J = jawPt(tz1, 0);
        if (f < fa) { const a = f / fa * PI / 2, zz = tz1 - (1 - Math.cos(a)) * (mo.archD ?? 0.12), JJ = jawPt(zz, 0); z = zz; x = Math.sin(a) * JJ.hw * (mo.tIn ?? 0.8); }
        else { z = lerp(tz1 - (mo.archD ?? 0.12), tz0, (f - fa) / (1 - fa)); x = jawPt(z, 0).hw * (mo.tIn ?? 0.8); }
        return [x * sg, lipY(z), z]; };
      const teeth = n * 2;
      if (mo.single || mo.fangs) { // individual cones / blocks
        const cnt = mo.fangs ? n : n * 2;
        for (let i = 0; i < cnt; i++) { const s = (i + 0.5) / cnt; if (mo.gapC && Math.abs(s - 0.5) < mo.gapC) continue; const p = arch(s), f = Math.abs(s * 2 - 1); let h = th * (up ? 1 : 0.8) * (mo.sizeAt ? mo.sizeAt(f, up) : 1); if (h <= 0.001) continue; const sg = up ? -1 : 1, r = (mo.tw ?? th * 0.45);
          const ins = up ? 1 : 0.93; p[0] *= ins; if (!up) p[2] -= 0.015;
          const base = [p[0], p[1] - sg * h * 0.5, p[2]], tip = [p[0] * 1.02, p[1] + sg * h, p[2]];
          if (mo.fangs) M.tube([W(base), W(tip)], t => r * S * (1 - t) + 0.002 * S, { nu: 6, nv: 2 });
          else { const tg = sub(arch(Math.min(1, s + 0.5 / cnt)), arch(Math.max(0, s - 0.5 / cnt))), gap = len(tg), F = frame(Wd(norm([-tg[2], 0, tg[0]])), Wd([0, 1, 0]));
            const cc = [p[0], p[1] + sg * h * 0.2, p[2]];
            M.box(W(cc), [gap * 0.47 * S, h * 0.75 * S, Math.min(gap * 0.35, h * 0.4) * S], { F, b: gap * 0.2 * S, n: 1, ao: 0.95 }); } }
      } else {
        const seg = Math.round(teeth * (M.detail > 0.7 ? 2 : 1));
        M.grid(seg, 2, (u, v) => { const p = arch(u), sg = up ? -1 : 1, h = th * (up ? 1 : 0.8), gr = (Math.round(u * seg) % 2) ? 1 : 0.9; const out = v > 0.6 ? 0.96 : 1; const y = p[1] + sg * h * (v < 0.1 ? -0.5 : (mo.over ?? 0.75)) ; const ins = up ? 1.03 : 0.97;
          return { p: W([p[0] * out * ins * (0.97 + 0.03 * gr), y, p[2] - (v > 0.6 ? 0.02 : 0) - (up ? 0 : 0.01)]), ao: (v < 0.1 ? 0.5 : 1) * (gr < 1 ? 0.8 : 1) }; }, { flip: up });
      }
    }
  }
  // tongue
  if (D.jaw !== false) { const tz = lerp(zc, jz1, 0.15), J = jawPt(lerp(zc, jz1, 0.5), 0), tp = [0, lipY(tz) - 0.03, tz]; const tb = M.bone('tongue', 'jaw', W(tp));
    if (M.detail > 0.35) { M.use(mat('mouth', mo.tongue || '#c05a60', { rough: 0.35 }), [tb, 1]); const L = (jz1 - tz) * 0.8;
      M.tube(t => W([0, lipY(tz + L * t) - 0.035, tz + L * t]), t => [J.hw * 0.6 * S * (1 - 0.5 * t * t), 0.035 * S], { nu: 8, nv: 5, round1: 0.8, up: Wd([0, 1, 0]), ao: t => 0.4 + 0.5 * t }); } }
  info.mouth = { c: W([0, lipY(front), front]), w: (mo.mw ?? mw) * S, open: mo.open ?? 0.4 };

  // ---- eyes
  const out = [];
  for (const e of eyes) { const dir = Wd(norm([(E.out ?? 0.5) * e.k, E.up ?? 0, 1])); const ee = addEye(M, info, { ...E, c: W(e.c), r: E.r * S, dir, side: e.s, k: e.k, skin: E.skin || skin, upv: [0, 1, 0] }); out.push({ ...ee, local: e.c });
    if (D.brows) { const B = D.brows; M.use(mat(B.kind || 'hair', B.col || '#2a2018'), 'head'); const r = E.r;
      const F = frame(norm([(E.out ?? 0.5) * e.k, E.up ?? 0, 1]));
      const pts = [-1, -0.3, 0.4, 1].map(t => { let q = inF(F, e.c, [t * e.k * r * (B.w ?? 1.1), r * ((B.y ?? 1.25) + (B.arch ?? 0.3) * (1 - t * t) + (B.slope ?? 0) * t), r * (B.z ?? 0.55) - Math.abs(t) * r * 0.3]);
        // keep the brow on the skull, just proud of the lids
        const s_ = onSurf(q, r * (B.lift ?? 0.12)); const d = sub(q, e.c), dl = len(d); const lid = madd(e.c, d, r * 1.2 / dl);
        return dist(s_, e.c) > r * 1.2 ? s_ : lid; });
      M.tube(t => W(spline(pts, t)), t => { const q = r * (B.th ?? 0.28) * S * (Math.sin(clamp(t * 0.9 + 0.08) * PI) * 0.7 + 0.3) * lerp(1.1, 0.6, t); return [q, q * 0.7]; }, { nu: 6, nv: M.seg(8, 4), w: t => wmix([fb['browI' + e.s], 1], [fb['browO' + e.s], 1], t) }); }
  }
  return { W, Wd, S, O, R, sect, onSurf, upper, prof, lipY, lipA, fb, info, eyes: out, upperW, jw, zc, z0, z1, nrm: nrmU, M, D };
}
