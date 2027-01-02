// Heads with clean, animation-friendly topology: a base grid wrapped onto a sculpted distance field,
// with concentric loops around each eye and the mouth, lids that ride the eyeballs, lips, a mouth bag,
// teeth and tongue. Everything is specified in head units (half the head height ~ 1) and scaled by S.
import { Sculpt, adjacency, vnormals } from './sdf.js';
import { clamp, lerp, ss, gauss, add, sub, mul, madd, dot, cross, len, norm, mix, dist, col, shade, tint, mat, wmix, wsum, frame, inF, PI, TAU, curve1, fbm, noise } from './geo.js';

// Distribute samples along an axis through anchor values, with `n` cells per span (scaled by density).
function axis(anchors, counts) {
  const out = [anchors[0]], at = [0];
  for (let i = 0; i < counts.length; i++) { const n = Math.max(1, counts[i]); for (let k = 1; k <= n; k++) out.push(lerp(anchors[i], anchors[i + 1], k / n)); at.push(out.length - 1); }
  return { v: out, at };
}

export function buildHead(M, H) {
  const S = H.S, O = H.O, det = M.detail * (H.det || 1);
  const W = p => [O[0] + p[0] * S, O[1] + p[1] * S, O[2] + p[2] * S];
  const L = p => [(p[0] - O[0]) / S, (p[1] - O[1]) / S, (p[2] - O[2]) / S];
  const sc = H.sculpt;
  const skin = H.skin;
  const headB = M.b('head');

  // ---- projection mapping: (a, b) angles -> ray
  const C0 = H.center || [0, 0, 0], reach = H.reach || 3;
  const map = H.map || ((a, b) => ({ o: C0, d: [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)] }));
  const unmap = H.unmap || (p => { const d = sub(p, C0); return [Math.atan2(d[0], d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2]))]; });
  const proj = (a, b) => { const r = map(a, b); const t = sc.cast(r.o, r.d, reach); return madd(r.o, r.d, t); };
  // surface point seen from the front at (x, y)
  const front = (x, y, z0 = 0) => { const t = sc.cast([x, y, z0], [0, 0, 1], reach); return [x, y, z0 + t]; };
  const surf = (p, dir) => { const d = norm(dir); return madd(p, d, sc.cast(p, d, reach)); };

  // ---- features
  const E = H.eye, Mo = H.mouth;
  const eyes = [];
  if (E) for (const k of E.one ? [0] : [1, -1]) {
    const side = k >= 0 ? 'L' : 'R', kk = k || 1;
    let c = [E.x * k, E.y, E.z];
    const g = norm([(E.out || 0) * k, E.up || 0, 1]);
    if (E.z === undefined) { const o = E.from ? [E.from[0] * k, E.from[1], E.from[2]] : [c[0], c[1], C0[2]]; const d = E.from ? g : [0, 0, 1]; const s = surf(o, d); c = madd(s, d, -E.r * (E.sink ?? 0.55)); }
    const F = frame(g, [0, 1, 0]); // F[0] = +x side
    eyes.push({ k: kk, side, c, F, r: E.r, one: !k });
  }

  // ---- grid layout in angle space
  const q = n => Math.max(1, Math.round(n * det));
  const bMin = H.bMin ?? -1.25, bMax = PI / 2;
  let mouthAB = null;
  if (Mo) {
    const mc = Mo.c || front(0, Mo.y, Mo.z0 ?? C0[2]);
    Mo.c = mc;
    const corner = Mo.corner ? Mo.corner : (() => { const p = front(Mo.w, Mo.y + (Mo.smile || 0), Mo.z0 ?? C0[2]); return p; })();
    Mo.k = corner;
    const [ca, cb] = unmap(mc), [ka, kb] = unmap(corner);
    mouthAB = { a: ka, b: cb, kb, padA: Mo.padA ?? Math.max(0.12, ka * 0.45), up: Mo.up ?? 0.16, dn: Mo.dn ?? 0.3 };
  }
  let eyeAB = null;
  if (E) {
    const e = eyes[0], f = madd(e.c, e.F[2], e.r), [a, b] = unmap(f);
    const d = dist(f, map(a, b).o), ang = Math.atan(e.r / d);
    eyeAB = { a, b, ha: ang * (E.padA ?? 1.45), hb: ang * (E.padB ?? 1.25), hbd: ang * (E.padD ?? 1.1) };
  }

  // columns for the +a half, mirrored
  const A = [0], AC = [];
  const pushA = (v, n) => { if (v > A[A.length - 1] + 1e-3) { A.push(v); AC.push(n); } else return false; return true; };
  let eA0, eA1, mA1;
  const dens = (H.dens || 9) * det; // cells per radian on the face
  const cnt = (x0, x1, k = 1) => Math.max(1, Math.round((x1 - x0) * dens * k));
  const marks = [];
  if (eyeAB) {
    if (E.one) { eA0 = 0; eA1 = eyeAB.ha; } else { eA0 = Math.max(0.06, eyeAB.a - eyeAB.ha); eA1 = eyeAB.a + eyeAB.ha; }
    marks.push(eA0, eA1);
  }
  if (mouthAB) { mA1 = mouthAB.a + mouthAB.padA; for (const m of marks) if (Math.abs(m - mA1) < 0.12) mA1 = m; marks.push(mA1); }
  const faceA = Math.max(H.faceA ?? 1.25, ...marks.map(m => m + 0.15));
  const uniq = [...new Set(marks.filter(m => m > 0))].sort((x, y) => x - y);
  const nEye = Math.max(4, 2 * Math.round(4 * det)), nEyeV = Math.max(2, 2 * Math.round(3 * det));
  for (const m of uniq) {
    const p = A[A.length - 1]; let n = cnt(p, m, 1.3);
    if (eyeAB && m === eA1) n = E.one ? Math.max(2, nEye / 2) : Math.max(nEye, n);
    if (mouthAB && p < mA1) n = Math.max(n, 2);
    pushA(m, n);
  }
  pushA(faceA, cnt(A[A.length - 1], faceA, 1));
  pushA(PI, Math.max(3, cnt(faceA, PI, 0.42)));
  const half = axis(A, AC);
  const cols = [...half.v.slice(1).reverse().map(v => -v), ...half.v];
  const mid = half.v.length - 1, ci = v => mid + half.v.findIndex(x => Math.abs(x - v) < 1e-6);

  // rows
  const B = [bMin], BC = [];
  const pushB = (v, n) => { B.push(v); BC.push(n); };
  let mB0, mB1, eB0, eB1;
  if (mouthAB) { mB0 = Math.max(bMin + 0.1, mouthAB.b - mouthAB.dn); mB1 = mouthAB.b + mouthAB.up; }
  if (eyeAB) { eB0 = eyeAB.b - eyeAB.hbd; eB1 = eyeAB.b + eyeAB.hb; }
  if (mouthAB && eyeAB && mB1 > eB0 - 0.04) { const m = (mouthAB.b + eyeAB.b) / 2 + (eyeAB.b - mouthAB.b) * 0.05; const lim = Math.min(eB0, Math.max(mB1, m)); const split = clamp((mB1 + eB0) / 2, mouthAB.b + 0.05, eyeAB.b - 0.05); mB1 = Math.min(mB1, split - 0.015); eB0 = Math.max(eB0, split + 0.015); }
  const nMV = Math.max(2, 2 * Math.round(3 * det));
  if (mouthAB) { pushB(mB0, cnt(bMin, mB0, 0.8)); pushB(mB1, nMV); }
  if (eyeAB) { pushB(eB0, cnt(B[B.length - 1], eB0, 1.6)); pushB(eB1, nEyeV); }
  const topB = Math.max(B[B.length - 1] + 0.2, 0.9);
  pushB(topB, cnt(B[B.length - 1], topB, 0.9)); pushB(bMax, Math.max(2, cnt(topB, bMax, 0.5)));
  const rowsA = axis(B, BC), rows = rowsA.v, ri = v => rows.findIndex(x => Math.abs(x - v) < 1e-6);

  // ---- base grid vertices in (a,b)
  const nu = cols.length - 1, nv = rows.length - 1;
  const V = []; // {a,b,p,w,c,ao,f}
  const T = [];
  const gid = new Int32Array((nu + 1) * (nv + 1)).fill(-1);
  const G = (i, j) => gid[j * (nu + 1) + i];
  const holes = [];
  if (mouthAB) holes.push({ type: 'mouth', i0: ci(mA1) === -1 ? 0 : 2 * mid - ci(mA1), i1: ci(mA1), j0: ri(mB0), j1: ri(mB1) });
  if (eyeAB) {
    if (E.one) holes.push({ type: 'eye', e: eyes[0], i0: 2 * mid - ci(eA1), i1: ci(eA1), j0: ri(eB0), j1: ri(eB1) });
    else { holes.push({ type: 'eye', e: eyes[0], i0: ci(eA0), i1: ci(eA1), j0: ri(eB0), j1: ri(eB1) }); holes.push({ type: 'eye', e: eyes[1], i0: 2 * mid - ci(eA1), i1: 2 * mid - ci(eA0), j0: ri(eB0), j1: ri(eB1) }); }
  }
  const inHole = (i, j) => holes.some(h => i > h.i0 && i < h.i1 && j > h.j0 && j < h.j1);
  const cellHole = (i, j) => holes.some(h => i >= h.i0 && i < h.i1 && j >= h.j0 && j < h.j1);
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { if (inHole(i, j)) continue; gid[j * (nu + 1) + i] = V.length; V.push({ a: cols[i], b: rows[j], i, j }); }
  for (let j = 0; j <= nv; j++) gid[j * (nu + 1) + nu] = G(0, j);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (cellHole(i, j)) continue; const a = G(i, j), b = G(i + 1, j), c = G(i + 1, j + 1), d = G(i, j + 1); T.push(a, b, c, a, c, d); }

  // Round off hole outlines and relax neighbours in angle space.
  for (const h of holes) {
    const loop = [];
    for (let i = h.i0; i < h.i1; i++) loop.push(G(i, h.j0));
    for (let j = h.j0; j < h.j1; j++) loop.push(G(h.i1, j));
    for (let i = h.i1; i > h.i0; i--) loop.push(G(i, h.j1));
    for (let j = h.j1; j > h.j0; j--) loop.push(G(h.i0, j));
    h.loop = loop; // CCW in (a,b)
    const ca = (cols[h.i0] + cols[h.i1]) / 2, cb = (rows[h.j0] + rows[h.j1]) / 2, ha = (cols[h.i1] - cols[h.i0]) / 2, hb = (rows[h.j1] - rows[h.j0]) / 2;
    h.ca = ca; h.cb = cb; h.ha = ha; h.hb = hb;
    const rnd = h.type === 'eye' ? 0.75 : 0.6;
    for (const id of loop) { const v = V[id]; const x = (v.a - ca) / ha, y = (v.b - cb) / hb; const l = Math.hypot(x, y), m = Math.max(Math.abs(x), Math.abs(y));
      // squircle
      const ex = x * Math.sqrt(1 - y * y / 2), ey = y * Math.sqrt(1 - x * x / 2);
      v.a = ca + lerp(x, ex * 1.08, rnd) * ha; v.b = cb + lerp(y, ey * 1.08, rnd) * hb; v.lock = true; v.hole = h; }
  }
  {
    const nb = V.map(() => new Set());
    for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) { const a = T[t + k], b = T[t + (k + 1) % 3]; if (V[a].i === V[b].i || V[a].j === V[b].j || Math.abs(V[a].i - V[b].i) > 1) { nb[a].add(b); nb[b].add(a); } }
    for (let it = 0; it < 12; it++) for (let id = 0; id < V.length; id++) {
      const v = V[id]; if (v.lock || v.j === 0 || v.j === nv || v.i === 0 || Math.abs(cols[v.i]) > faceA + 0.3) continue;
      let sa = 0, sb = 0, n = 0; for (const o of nb[id]) { let da = V[o].a - v.a; if (da > PI) da -= TAU; if (da < -PI) da += TAU; sa += da; sb += V[o].b - v.b; n++; }
      // keep some of the original spacing: blend toward neighbour average only near holes
      let near = 0; for (const h of holes) { const dx = Math.max(0, Math.abs(v.a - h.ca) - h.ha), dy = Math.max(0, Math.abs(v.b - h.cb) - h.hb); near = Math.max(near, 1 - ss(0, 0.35, Math.hypot(dx, dy))); }
      if (near > 0 && n) { v.a += sa / n * 0.5 * near; v.b += sb / n * 0.5 * near; }
    }
  }
  for (const v of V) v.p = proj(v.a, v.b);
  if (H.neckCut) { // tuck the lowest rows into the neck
    const [ny, nz, nr, nd = nr] = H.neckCut;
    for (const v of V) { if (v.b > bMin + 0.5) continue; const t = ss(bMin + 0.5, bMin, v.b); const a = v.a;
      const q = [Math.sin(a) * nr, ny, nz + Math.cos(a) * nd];
      if (v.j === 0) v.p = q; else { const lim = v.p[1] < ny ? [v.p[0], Math.max(v.p[1], ny), v.p[2]] : v.p; v.p = mix(lim, [lerp(lim[0], q[0], 0.5), Math.max(ny + 0.02, lerp(lim[1], ny, 0.5)), lerp(lim[2], q[2], 0.5)], t * t); } }
  }

  // ---- bones
  const fb = {};
  const bone = (n, parent, p) => (fb[n] = M.bone(n, parent, W(p)));
  const jawP = H.jaw || [0, -0.15, -0.1];
  bone('jaw', 'head', jawP);

  const info = { S, eyes: [], jaw: W(jawP) };

  // ---- eye sockets and lids
  for (const h of holes) if (h.type === 'eye') buildEye(h);
  function buildEye(h) {
    const e = h.e, k = e.k, r = e.r, F = e.F;
    const aw = E.aw ?? 0.95, au = E.au ?? 0.5, al = E.al ?? 0.38, tilt = E.tilt ?? 0, peak = E.peak ?? -0.15, lr = r * (E.lid ?? 1.1);
    const sfx = e.side;
    const bE = bone('eye' + sfx, 'head', e.c), bU = bone('lidU' + sfx, 'head', e.c), bD = bone('lidD' + sfx, 'head', e.c);
    if (e.one) { M.bi.eyeR = bE; }
    // aperture in eye angles: c in -1 (inner) .. 1 (outer)
    const shapeU = c => Math.max(0, 1 - Math.abs(c - peak * (1 - Math.abs(c))) ** (E.pu ?? 2.2)) ** (E.qu ?? 0.75);
    const shapeD = c => Math.max(0, 1 - Math.abs(c + peak * 0.5 * (1 - Math.abs(c))) ** (E.pd ?? 2.2)) ** (E.qd ?? 0.8);
    const ap = (c, up) => { const yaw = c * aw, s = up ? shapeU(c) : shapeD(c); return [yaw, (up ? au * s : -al * s) + tilt * c + (E.pitch || 0)]; };
    const onEye = (yaw, pitch, rad) => inF(F, e.c, [Math.sin(yaw) * k * Math.cos(pitch) * rad, Math.sin(pitch) * rad, Math.cos(yaw) * Math.cos(pitch) * rad]);
    // assign each loop vertex a (c, up)
    const n = h.loop.length, wI = h.i1 - h.i0, hJ = h.j1 - h.j0;
    // loop order: bottom (left->right), right (up), top (right->left), left (down). Corners at mid of left/right sides.
    const per = []; // parameter around: 0 at +a corner, going CCW
    const start = wI + hJ / 2; // index of +a mid
    const P = [];
    for (let s = 0; s < n; s++) {
      const idx = (s + Math.round(start)) % n, id = h.loop[idx];
      // arc parameter u in [0,1): 0 = +a corner, 0.25 top, 0.5 = -a corner, 0.75 bottom
      const seg = s < hJ / 2 ? 0 : 0;
      P.push(id);
    }
    // Use normalized position along each half.
    const halfN = n / 2;
    const ring = [];
    for (let s = 0; s < n; s++) {
      const up = s < halfN, t = (up ? s : s - halfN) / halfN; // 0..1
      // x from +1 to -1 on top, -1 to +1 on bottom. Ease so corners get fewer crowding.
      const x = up ? 1 - 2 * t : -1 + 2 * t;
      const c = x * k; // c=+1 outer
      ring.push({ id: P[s], c, up, x });
    }
    const R = Math.max(3, Math.round(6 * det));
    let prev = ring.map(q => q.id);
    const closeA = (au + al) * (E.close ?? 0.8); // upper lid travel
    const lidCol = E.lidCol ? col(E.lidCol) : null, lashCol = col(E.lash || '#2a1a14');
    const outer = ring.map(q => [V[q.id].a, V[q.id].b]);
    const inner = ring.map(q => { const [y, p] = ap(q.c, q.up); return { y, p, ab: unmap(onEye(y, p, lr)) }; });
    for (let s = 1; s <= R + 1; s++) {
      const cur = [];
      for (let m = 0; m < n; m++) {
        const q = ring[m], I = inner[m], t = Math.min(1, s / R);
        const open = q.up ? shapeU(q.c) : shapeD(q.c);
        let p, wl, ao = 1, cc = null;
        const lidT = E.lidT ?? 0.45; // fraction of rings that are lid
        if (s <= R) {
          // spread: outer part on skin, inner part on the lid sphere
          const ext = (1 - t);
          const spread = (q.up ? (E.spreadU ?? 0.7) : (E.spreadD ?? 0.55));
          const yaw = I.y * (1 + ext * 0.35), pit = I.p + (q.up ? 1 : -1) * ext * spread * (0.3 + 0.7 * open);
          const onL = onEye(yaw, pit, lr * (1 + (E.lidThick ?? 0.05) * Math.sin(Math.min(1, ext * 2.2) * PI * 0.5)));
          const ab = [lerp(outer[m][0], I.ab[0], t), lerp(outer[m][1], I.ab[1], t)];
          let onS = proj(ab[0], ab[1]);
          // drape: straight blend between the outline and the aperture keeps lids tucked into the socket
          const drape = mix(V[q.id].p, onEye(I.y, I.p, lr), t);
          onS = mix(onS, drape, E.drape ?? 0.6);
          const bl = ss(1 - lidT - 0.4, 1 - lidT + 0.2, t);
          p = mix(onS, onL, bl);
          // keep skin outside the eyeball
          const dv = sub(p, e.c), dl = len(dv); if (dl < lr) p = madd(e.c, dv, lr / dl);
          // crease above the lid
          if (q.up && E.crease !== 0) { const cr = gauss(t - (1 - lidT), 0.12) * (E.crease ?? 0.06) * open; p = madd(p, norm(sub(p, e.c)), -cr * r); ao = 1 - cr / 0.06 * 0.25; }
          wl = ss(0.15, 0.85, t) * Math.pow(open, 0.8);
          if (lidCol) cc = [lidCol, (q.up ? 1 : 0.5) * ss(0.3, 0.8, t) * (E.lidK ?? 0.6)];
          if (s === R) { cc = [lashCol, (q.up ? (E.lashK ?? 0.85) : (E.lashK ?? 0.85) * 0.3) * ss(1.05, 0.6, Math.abs(q.c))]; }
          ao *= lerp(0.92, 1, ext);
        } else { p = onEye(I.y, I.p * 0.96, r * 0.96); wl = Math.pow(open, 0.8); cc = [q.up ? lashCol : col('#8a5048'), 0.8]; ao = 0.5; }
        cur.push(V.length); V.push({ p, lid: [q.up ? bU : bD, wl], cc, ao, eye: e, t, up: q.up, cpar: q.c });
      }
      for (let m = 0; m < n; m++) { const m1 = (m + 1) % n; T.push(prev[m], prev[m1], cur[m1], prev[m], cur[m1], cur[m]); }
      prev = cur;
    }
    e.ring = ring; e.ap = ap; e.onEye = onEye; e.lr = lr; e.bU = bU; e.bD = bD; e.shapeU = shapeU;
    info.eyes.push({ side: sfx, c: W(e.c), r: r * S, axis: mul(F[0], 1), fwd: F[2], up: F[1], close: closeA, closeD: (au + al) - closeA, k });
  }

  // ---- mouth
  let mouthInfo = null;
  for (const h of holes) if (h.type === 'mouth') buildMouth(h);
  function buildMouth(h) {
    const n = h.loop.length, wI = h.i1 - h.i0, hJ = h.j1 - h.j0, start = wI + Math.round(hJ / 2), halfN = n / 2;
    const ring = [];
    for (let s = 0; s < n; s++) { const up = s < halfN, t = (up ? s : s - halfN) / halfN; ring.push({ id: h.loop[(s + start) % n], up, x: up ? 1 - 2 * t : -1 + 2 * t }); }
    // slit curve in 3D for x in -1..1
    const slit = Mo.slit || (x => { const ax = Math.abs(x); const y = Mo.y + (Mo.smile || 0) * ax ** 1.6 + (Mo.wave ? Mo.wave(x) : 0); return front(x * Mo.w, y, Mo.z0 ?? C0[2]); });
    const gap = Mo.gap ?? 0.0015;
    const lipU = Mo.lipU ?? 0.07, lipD = Mo.lipD ?? 0.08, full = Mo.full ?? 0.035;
    const R = Math.max(3, Math.round(6 * det));
    const mc = slit(0);
    const inward = Mo.inward ? norm(Mo.inward) : norm([0, 0, -1]);
    const nrmAt = x => { const p = slit(x); return Mo.nrm ? Mo.nrm(x, p) : norm(mix(sc.n(p[0], p[1], p[2], 0.02), [x * 0.6, 0, 1], 0.5)); };
    const cacheS = ring.map(q => { const p = slit(q.x); return { p, n: nrmAt(q.x), ab: unmap(p) }; });
    const outer = ring.map(q => [V[q.id].a, V[q.id].b]);
    // up direction perpendicular at the slit
    const upAt = m => { const q = ring[m], a = slit(clamp(q.x - 0.05, -1, 1)), b = slit(clamp(q.x + 0.05, -1, 1)); return norm(cross(cacheS[m].n, sub(b, a))); };
    const lipCol = Mo.col ? col(Mo.col) : shade(skin.c, 0.8), lipK = Mo.colK ?? 0.8;
    const bL = bone('mouthL', 'head', slit(1)), bR = bone('mouthR', 'head', slit(-1));
    const bU = bone('lipU', 'head', add(mc, [0, lipU * 0.5, 0])), bD = bone('lipD', 'jaw', add(mc, [0, -lipD * 0.5, 0]));
    let prev = ring.map(q => q.id);
    for (let m = 0; m < n; m++) { const v = V[prev[m]]; v.mx = ring[m].x; v.mup = ring[m].up; v.mt = 0; }
    const nL = Math.max(2, Math.round(R * 0.5)), nO = Math.max(2, R - nL + 1), RT = nL + nO;
    const edges = ring.map((q, m) => {
      const c = cacheS[m], ax = Math.abs(q.x), prof = Math.max(0, 1 - ax ** (Mo.taper ?? 2.2)) ** 0.8;
      let lh = (q.up ? lipU : lipD) * prof; if (q.up) lh *= 1 - (Mo.bow ?? 0.3) * gauss(q.x, 0.13) + 0.12 * gauss(ax - 0.28, 0.16);
      const U = upAt(m), sg = q.up ? 1 : -1, e = madd(c.p, U, sg * (lh + 0.002)); const eab = unmap(e);
      return { prof, lh, U, sg, eab, ep: proj(eab[0], eab[1]), ax };
    });
    for (let s = 1; s <= RT; s++) {
      const cur = [], t = s / RT;
      for (let m = 0; m < n; m++) {
        const q = ring[m], c = cacheS[m], { prof, lh, U, sg, eab, ep, ax } = edges[m];
        let p, lip = 0, ao = 1; const fl = full * prof * (q.up ? 0.85 : 1.1);
        if (s <= nO) {
          const u = s / nO, uu = 1 - (1 - u) ** 1.3; const ab = [lerp(outer[m][0], eab[0], uu), lerp(outer[m][1], eab[1], uu)]; p = s === nO ? ep : proj(ab[0], ab[1]);
          p = madd(p, c.n, fl * 0.35 * uu ** 3);
          lip = s === nO ? 0.55 : 0;
          if (!q.up) ao = 1 - 0.12 * gauss(u - 0.7, 0.25) * prof;
        } else {
          const u = (s - nO) / nL;
          // roll from the vermilion edge over the lip body and tuck into the slit
          const ang = u * PI * 0.62;
          const along = Math.sin(ang) / Math.sin(PI * 0.62) ;
          const base = mix(ep, c.p, Math.min(1, u * 1.05));
          const bulge = fl * (0.35 + 0.75 * Math.sin(Math.min(1, u * 1.15) * PI * 0.5 + 0.0) * (1 - ss(0.55, 1, u))) - fl * 0.9 * ss(0.6, 1, u) - 0.004 * u;
          p = madd(madd(base, c.n, bulge), U, sg * gap * (0.3 + prof) * u);
          lip = 1; ao = 1 - 0.5 * ss(0.55, 1, u);
        }
        ao *= 1 - 0.4 * ss(0.75, 1, ax) * ss(0.4, 1, t);
        cur.push(V.length); V.push({ p, mx: q.x, mup: q.up, mt: t, cc: [lipCol, lip * lipK * ss(1.0, 0.7, ax)], ao, lip: true });
      }
      for (let m = 0; m < n; m++) { const m1 = (m + 1) % n; T.push(prev[m], prev[m1], cur[m1], prev[m], cur[m1], cur[m]); }
      prev = cur;
    }
    mouthInfo = { ring, prev, slit, mc, inward, cacheS, nrmAt, bL, bR, bU, bD, n };
  }

  // ---- remaining face bones
  const fbrow = H.brow !== false && eyes.length;
  const cheeks = [];
  if (eyes.length) for (const e of eyes) {
    if (e.one) { const p = madd(e.c, e.F[1], e.r * 1.5); bone('browIL', 'head', p); continue; }
    const k = e.k, r = e.r;
    const bi = inF(e.F, e.c, [-0.7 * r * k, 1.35 * r, 0.6 * r]), bo = inF(e.F, e.c, [0.9 * r * k, 1.3 * r, 0.3 * r]);
    bone('browI' + e.side, 'head', bi); bone('browO' + e.side, 'head', bo);
    e.bi = bi; e.bo = bo;
    const ch = H.cheek ? [H.cheek[0] * k, H.cheek[1], H.cheek[2]] : front(Math.abs(e.c[0]) * 1.15 * k, lerp(e.c[1], Mo ? Mo.c[1] : e.c[1] - 0.5, 0.55), Mo?.z0 ?? C0[2]);
    e.ch = ch; bone('cheek' + e.side, 'head', ch);
  }
  if (H.nose) bone('nose', 'head', H.nose);

  // ---- weights and colours
  const jawW = p => {
    if (!Mo) return 0;
    if (H.jawW) return H.jawW(p);
    // plane through mouth corners and hinge
    const kz = Mo.k[2], ky = Mo.k[1];
    const lineY = p[2] > kz ? lerp(ky, Mo.c[1], 0) : lerp(jawP[1], ky, clamp((p[2] - jawP[2]) / (kz - jawP[2])));
    const soft = lerp(0.16, 0.05, clamp((p[2] - jawP[2]) / (kz - jawP[2])));
    let w = ss(lineY + soft, lineY - soft, p[1]);
    w *= ss(jawP[2] - 0.25, jawP[2] + 0.25, p[2]);
    // fade under the chin toward the neck
    if (H.under !== undefined) w *= ss(H.under - 0.3, H.under, p[1] + Math.max(0, p[2] - jawP[2]) * 0.45);
    return w;
  };
  const neckB = M.has('neck') ? M.b(H.neckBone || 'neck') : headB;
  const faceW = (p, v) => {
    let jw = jawW(p);
    if (v && v.mt !== undefined) {
      const ax = Math.abs(v.mx), t = v.mt;
      const target = v.mup ? 0.5 * ss(0.55, 1, ax) : 1 - 0.5 * ss(0.55, 1, ax);
      const inner = v.mup ? 0.42 * ss(0.45, 1, ax) ** 1.5 : 1 - 0.58 * ss(0.45, 1, ax) ** 1.5;
      jw = lerp(jw, inner, v.mup ? ss(0, 0.6, t) : Math.max(ss(0, 0.6, t), 0));
    }
    let w = jw > 0.001 ? (jw > 0.999 ? [fb.jaw, 1] : [headB, 1 - jw, fb.jaw, jw]) : [headB, 1];
    if (H.neckW) { const nw = H.neckW(p); if (nw > 0) w = wmix(w, typeof nw === 'number' ? [neckB, 1] : nw, typeof nw === 'number' ? nw : 1); }
    else if (v && v.b !== undefined) { const nw = ss(bMin + 0.4, bMin + 0.02, v.b) * (H.neckK ?? 0.8) * (1 - jw * 0.85 * ss(bMin, bMin + 0.15, v.b)); if (nw > 0) w = wmix(w, [neckB, 1], nw); }
    const infl = (b, c, rad, k = 1) => { if (b === undefined) return; const d = Array.isArray(rad) ? Math.hypot((p[0] - c[0]) / rad[0], (p[1] - c[1]) / rad[1], (p[2] - c[2]) / rad[2]) : dist(p, c) / rad; const f = Math.exp(-d * d * 1.6) * k; if (f > 0.02) w = wmix(w, [b, 1], Math.min(0.95, f)); };
    if (mouthInfo) {
      const cr = Mo.cr ?? Mo.w * 0.5 + 0.06;
      const kL = slit3(1), kR = slit3(-1);
      infl(fb.mouthL, kL, [cr, cr * 0.75, cr * 1.2], 0.7); infl(fb.mouthR, kR, [cr, cr * 0.75, cr * 1.2], 0.7);
      if (v && v.mt !== undefined && v.mt > 0) { const f = ss(0.2, 0.9, v.mt) * (1 - ss(0.3, 0.9, Math.abs(v.mx))); if (f > 0.02) w = wmix(w, [v.mup ? fb.lipU : fb.lipD, 1], f * 0.8); }
    }
    for (const e of eyes) {
      if (e.one) { infl(fb.browIL, L(M.at('browIL')), [e.r * 1.6, e.r * 0.8, e.r * 1.5], 0.8); continue; }
      if (p[0] * e.k < -0.05) continue;
      const r = e.r * (H.browR ?? 1);
      infl(fb['browI' + e.side], e.bi, [r * 1.0, r * 0.85, r * 1.6], 0.85); infl(fb['browO' + e.side], e.bo, [r * 1.1, r * 0.85, r * 1.6], 0.85);
      const cr = H.cheekR ?? e.r * 1.5; infl(fb['cheek' + e.side], e.ch, [cr, cr, cr * 1.3], 0.6);
    }
    if (H.nose && fb.nose !== undefined) infl(fb.nose, H.noseTip || H.nose, H.noseR ?? 0.2, H.noseK ?? 0.7);
    if (v && v.lid && v.lid[1] > 0.01) w = wmix(w, [v.lid[0], 1], v.lid[1]);
    if (H.extraW) w = H.extraW(p, w, v);
    return w;
  };
  const slitCache = {}; const slit3 = x => (slitCache[x] ||= mouthInfo.slit(x));

  // normals for AO / paint
  const flat = []; for (const v of V) flat.push(v.p[0], v.p[1], v.p[2]);
  const NN = vnormals(flat, T);
  M.use(skin, [headB, 1]);
  const base = M.nv; M.X ||= []; M.Y ||= [];
  const blushAt = eyes.filter(e => !e.one).map(e => e.ch);
  for (let i = 0; i < V.length; i++) {
    const v = V[i], n = [NN[i * 3], NN[i * 3 + 1], NN[i * 3 + 2]];
    let c = H.paint ? H.paint(v.p, n, skin.c) || skin.c : skin.c;
    if (v.cc) c = mix(c, v.cc[0], clamp(v.cc[1]));
    let ao = v.ao ?? 1;
    if (!v.lid || v.t < 0.5) ao *= lerp(1, sc.ao(v.p, n, H.aoR ?? 0.35), H.aoK ?? 0.8);
    const wp = W(v.p);
    const id = M.v(wp, (v.p[0] + v.p[2] * 0.7 * Math.sign(v.p[0] || 1)) * S, (v.p[1] + v.p[2] * 0.3) * S, faceW(v.p, v), c, ao);
    let bl = 0; for (const b of blushAt) bl = Math.max(bl, Math.exp(-(dist(v.p, b) ** 2) / ((H.cheekR ?? 0.25) ** 2)));
    M.Y[id] = bl; M.X[id] = H.thin ? H.thin(v.p) : 0.15;
  }
  for (let t = 0; t < T.length; t += 3) M.tri(base + T[t], base + T[t + 1], base + T[t + 2]);

  // ---- eyeballs
  for (const e of eyes) {
    const em = mat('eye', E.iris || '#5a3a20', { c2: E.iris2 || '#c8a060' });
    M.use(em, 'eye' + e.side);
    const nu2 = M.seg(20, 10), nv2 = M.seg(12, 6);
    // sphere around gaze axis; uv = offset in radii
    const g0 = M.nv;
    M.grid(nu2, nv2, (u, v) => {
      const th = (1 - v) * (E.back ?? 1.9), a = u * TAU; // v=1 at the pole front
      const tt = Math.pow(1 - v, 1.3) * (E.back ?? 1.9);
      const d = [Math.cos(a) * Math.sin(tt), Math.sin(a) * Math.sin(tt), Math.cos(tt)];
      const bulge = 1 + 0.06 * ss(0.6, 0, tt);
      const rr = tt > PI / 2 ? 1 + (tt - PI / 2) : Math.sin(tt);
      return { p: W(inF(e.F, e.c, mul(d, e.r * bulge))), uv: [Math.cos(a) * rr, Math.sin(a) * rr] };
    }, { wrap: true });
    // lashes
    if (E.lashes) {
      M.use(mat('gloss', E.lash || '#1a100c', { rough: 0.6 }), [e.bU, 1]);
      const n = M.seg(10, 5), len_ = E.lashes * e.r;
      M.grid(n, 2, (u, v) => {
        const c = lerp(-0.85, 1.0, u), [y, p] = e.ap(c, true), o = e.shapeU(c);
        const root = e.onEye(y, p, e.lr * 1.01), out = norm(sub(root, e.c));
        const L_ = len_ * (0.35 + 0.65 * ss(-0.8, 0.7, c)) * (1 - ss(0.9, 1.05, c) * 0.5);
        const dir = norm(add(add(mul(out, 1), mul(e.F[1], 0.5 + v * 0.9)), mul(e.F[0], e.k * 0.3 * c)));
        return { p: W(madd(root, dir, L_ * v)), w: wmix([headB, 1], [e.bU, 1], Math.pow(o, 0.8)) };
      }, { flip: e.k < 0 });
      // back face
      const cnt = (n + 1) * 3, b0 = M.nv - cnt, b1 = M.nv;
      for (let i = 0; i < cnt; i++) M.v(M.pos(b0 + i), 0, 0, M.W[b0 + i]);
      for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const a = b1 + j * (n + 1) + i; if (e.k < 0) M.quad(a, a + 1, a + n + 2, a + n + 1); else M.quad(a, a + n + 1, a + n + 2, a + 1); }
    }
  }

  // ---- mouth interior
  if (mouthInfo) {
    const { ring, prev, slit, mc, inward, n } = mouthInfo;
    const depth = Mo.depth ?? Math.max(0.35, Mo.w * 1.1), hgt = Mo.hgt ?? Math.max(0.16, Mo.w * 0.55);
    const inner = mat('mouth', Mo.inner || '#4a1414', { rough: 0.4 });
    M.use(inner, [headB, 1]);
    const center = madd(mc, inward, depth * 0.55);
    const upV = Mo.upV || [0, 1, 0];
    let last = prev.map((id, m) => { const v = V[id]; return M.v(W(v.p), 0, 0, M.W[base + id], shade(inner.c, 1.3), 0.6); });
    const steps = 4;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps, cur = [];
      for (let m = 0; m < n; m++) {
        const q = ring[m], p0 = V[prev[m]].p, ax = Math.abs(q.x), prof = Math.sqrt(Math.max(0, 1 - ax * ax * 0.9));
        const open = Math.sin(Math.min(1, t * 1.25) * PI * 0.5) * (s === steps ? 0.15 : 1) ;
        let p = madd(p0, inward, depth * t * (0.6 + 0.4 * prof));
        p = mix(p, [lerp(p[0], center[0], 0.25 * t + (s === steps ? 0.6 : 0)), p[1], p[2]], 1);
        if (Mo.bag) p = Mo.bag(p0, q, t, center);
        else { p = madd(p, upV, (q.up ? 1 : -1) * hgt * prof * open * (q.up ? 0.8 : 1.1)); if (s === steps) p = mix(p, madd(mc, inward, depth * 1.05), 0.85); }
        const jw = q.up ? 0.5 * ss(0.6, 1, ax) * (1 - t * 0.5) : 1 - 0.5 * ss(0.6, 1, ax);
        let w = wmix([headB, 1], [fb.jaw, 1], jw); w = wmix(M.W[base + prev[m]], w, ss(0, 0.5, t));
        cur.push(M.v(W(p), q.x * 0.1, t * 0.1, w, inner.c, lerp(0.55, 0.12, t)));
      }
      for (let m = 0; m < n; m++) { const m1 = (m + 1) % n; M.quad(last[m], last[m1], cur[m1], cur[m]); }
      last = cur;
    }
    // teeth
    if (Mo.teeth !== false && det > 0.3) {
      const tm = mat('gloss', Mo.toothCol || '#efe6d2', { rough: 0.3 });
      const tw = Mo.teethW ?? 0.78, th = Mo.teethH ?? hgt * 0.42, back = Mo.teethBack ?? 0.07 + full_(Mo);
      for (const up of [true, false]) {
        if (!up && Mo.lower === false) continue;
        M.use(tm, up ? [headB, 1] : [fb.jaw, 1]);
        const nt = Mo.nTeeth ?? 8, seg = Math.max(6, Math.round(nt * (det > 0.7 ? 3 : 1.5)));
        const tH = th * (up ? 1 : 0.85);
        M.grid(seg, 3, (u, v) => {
          const x = lerp(-tw, tw, u), p0 = slit(x / tw * tw), nn = mouthInfo.nrmAt(x);
          const dirIn = norm(mix(mul(nn, -1), inward, 0.5));
          let p = madd(p0, dirIn, back + (Mo.w * 0.12) * x * x);
          const ph = (u * nt) % 1, groove = det > 0.7 ? Math.sin(ph * PI) : 1;
          let hh = tH * (1 - 0.35 * x * x);
          if (Mo.fangs && up) hh *= 1 + Mo.fangs * gauss(Math.abs(x) - tw * 0.6, 0.08);
          if (Mo.buck && up) hh *= 1 + Mo.buck * gauss(x, 0.25);
          if (Mo.sharp) hh *= 0.6 + 0.6 * groove;
          const sg = up ? 1 : -1, over = up ? (Mo.over ?? -0.25) : 0.1;
          // v: 0 root, 0.66 tip front, 1 tip back
          const along = v < 0.7 ? lerp(1.25, over + (1 - groove) * 0.12, v / 0.667) : over + 0.1;
          p = madd(p, upV, sg * hh * along);
          p = madd(p, dirIn, (v > 0.7 ? 0.03 : 0) + (1 - groove) * 0.012 - (up ? 0.008 : -0.012));
          return { p: W(p), ao: lerp(0.35, 0.95, Math.min(1, v * 1.5)) * (0.75 + 0.25 * groove) * (1 - 0.5 * x * x), c: tm.c };
        }, { flip: up });
      }
    }
    // tongue
    const tp = madd(madd(mc, inward, depth * 0.75), upV, -hgt * 0.55);
    const tb = bone('tongue', 'jaw', tp);
    if (det > 0.3) {
      M.use(mat('mouth', Mo.tongue || '#b04a50', { rough: 0.35 }), [tb, 1]);
      const tl = depth * 0.62, tw2 = (Mo.tongueW ?? Mo.w * 0.55);
      const F = frame(mul(inward, -1), upV);
      M.grid(M.seg(8, 6), M.seg(6, 4), (u, v) => {
        const a = u * TAU, z = lerp(-0.2, 1, v) * tl, rr = Math.sqrt(Math.max(0, 1 - Math.max(0, v - 0.3) / 0.7 * ((v - 0.3) / 0.7))) ;
        const q = [Math.cos(a) * tw2 * rr, Math.sin(a) * hgt * 0.32 * rr - (Math.sin(a) > 0 ? gauss(Math.cos(a), 0.3) * hgt * 0.08 : 0), z];
        return { p: W(inF(F, tp, q)), ao: lerp(0.3, 0.8, v) };
      }, { wrap: true });
    }
    info.mouth = { c: W(mc), w: Mo.w * S, open: Mo.open ?? 0.32, inward };
  }

  const api = { W, L, S, O, sc, front, surf, proj, unmap, eyes, info, fb, faceW: (p, v) => faceW(p, v), jawW, M, H, base, count: V.length,
    // point on the head surface in direction from center, offset outward
    on(dir, off = 0, from = C0) { const d = norm(dir), p = surf(from, d); return off ? madd(p, sc.n(p[0], p[1], p[2], 0.01), off) : p; },
    nrm: p => sc.n(p[0], p[1], p[2], 0.01) };
  M.info.face = info;
  info.browK = (H.browK ?? 1);
  return api;
}
const full_ = Mo => (Mo.full ?? 0.035) * 0.5;
