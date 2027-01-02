// Southern Californian planting: palms, street trees, succulents and chaparral.
// Foliage comes from the full-colour atlas tex/calflora.webp; flora.js draws it.
import * as THREE from './three.js';

const CELLS = ['fan', 'feather', 'date', 'skirt', 'ficus', 'jacaranda', 'gum', 'scrub', 'bougain', 'oleander', 'pine', 'cypress', 'paddle', 'solid', 'ice', 'rosette'];
const CELL = Object.fromEntries(CELLS.map((c, i) => [c, i]));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const uvOf = (cell, u, v) => { const k = CELL[cell], e = 0.004; return [(k % 4) / 4 + e + u * (0.25 - 2 * e), 1 - (Math.floor(k / 4) + 1) / 4 + e + v * (0.25 - 2 * e)]; };
const hex = h => { const c = new THREE.Color(h); return [c.r * 1.9, c.g * 1.9, c.b * 1.9]; }; // over the pale 'solid' cell

// h: has a trunk (never thinned). mass: [radius, top] of low growth a camera should avoid.
export const CAL = {
  fanpalm: { h: 1, bark: 'palmbark', barkTint: [1.15, 1.15, 1.2], build: fanPalm, tall: 1 },
  palm: { h: 1, bark: 'palmbark', barkTint: [1.3, 1.3, 1.35], build: queenPalm },
  datepalm: { h: 1, bark: 'palmbark', barkTint: [1.0, 0.9, 0.8], build: datePalm },
  ficus: { h: 1, bark: 'bark2', barkTint: [2.2, 2.3, 2.4], build: (g, R, lod) => broadleaf(g, R, lod, { h: 2.6, r: 0.38, crown: [6.2, 4.6, 0.72], n: 150, size: 2.7, cell: 'ficus', limbs: 6, spread: 1.1, roots: 1 }) },
  jacaranda: { h: 1, bark: 'bark2', barkTint: [1.5, 1.5, 1.6], build: (g, R, lod) => broadleaf(g, R, lod, { h: 2.4, r: 0.24, crown: [6.3, 4.4, 0.6], n: 95, size: 2.6, cell: 'jacaranda', limbs: 5, spread: 1.2, open: 1 }) },
  eucalyptus: { h: 1, bark: 'gumbark', build: eucalyptus },
  cypress: { h: 1, bark: 'bark', build: cypress },
  pine: { h: 1, bark: 'bark', barkTint: [1.3, 1.1, 1.0], build: pine },
  joshua: { h: 1, bark: 'palmbark', barkTint: [0.9, 0.85, 0.8], build: joshua },
  scrub: { build: (g, R, lod) => shrub(g, R, lod, { r: 1.0, h: 1.1, n: 16, size: 1.0, cell: 'scrub', open: 1 }), mass: [0.9, 1.1], keep: 0.5 },
  oleander: { build: (g, R, lod) => shrub(g, R, lod, { r: 1.4, h: 2.6, n: 30, size: 1.4, cell: 'oleander' }), mass: [1.3, 2.6], shadow: 1 },
  bougainvillea: { build: bougainvillea, mass: [1.2, 2.6], shadow: 1 },
  agave: { build: agave, mass: [0.7, 0.9], shadow: 1 },
  yucca: { build: yucca, mass: [0.6, 1.6], shadow: 1, bark: 'palmbark' },
  birdofparadise: { build: strelitzia, mass: [0.7, 1.6], shadow: 1 },
  iceplant: { build: iceplant },
  farpalm: { trunk: 1, bark: 'palmbark', build: (g, R) => fanPalm(g, R, 2) },
};

// ---------------------------------------------------------------- building blocks
function tube(g, pts, rad, seg, tint = [1, 1, 1], o = {}) {
  const base = g.p.length / 3, t = V(), a = V(), b = V(); let L = 0, prev = null;
  const rf = typeof rad === 'function' ? rad : k => rad[0] + (rad[1] - rad[0]) * k, r0 = rf(0);
  pts.forEach((p, i) => {
    t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
    if (prev) a.copy(prev).addScaledVector(t, -prev.dot(t)).normalize(); else { a.set(1, 0, 0); if (Math.abs(t.x) > 0.9) a.set(0, 0, 1); a.cross(t).normalize(); }
    prev = a.clone(); b.crossVectors(t, a);
    if (i) L += p.distanceTo(pts[i - 1]);
    const k = i / (pts.length - 1), r = rf(k);
    for (let j = 0; j <= seg; j++) {
      const an = j / seg * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an));
      const rr = r * (o.rough ? 1 + o.rough * Math.sin(an * 3 + i * 1.7) : 1);
      const ao = (o.ao ?? 1) * (0.6 + 0.4 * Math.min(1, Math.max(0, p.y) / 1.5));
      g.v([p.x + n.x * rr, p.y + n.y * rr, p.z + n.z * rr], [n.x, n.y, n.z], [j / seg * Math.max(1, Math.round(r0 * 4.5)), L / 1.5], tint, [ao, 0, 0, 0.5 + 0.5 * Math.min(1, r * 0.12 / 0.12)], r);
    }
  });
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) { const q = base + i * (seg + 1) + j, w = q + seg + 1; g.i.push(q, q + 1, w, q + 1, w + 1, w); }
}

// A patch of foliage: f(u, v) -> position, for u, v in 0..1.
function patchOf(g, cell, nu, nv, f, o) {
  const base = g.p.length / 3, [u0, v0, u1, v1] = o.rect || [0, 0, 1, 1];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = f(u, v), n = o.n(p, u, v), ao = typeof o.ao === 'function' ? o.ao(p, u, v) : o.ao ?? 1;
    const c = typeof o.c === 'function' ? o.c(p, u, v) : o.c || [1, 1, 1], m = 0.6 + 0.4 * ao;
    const sw = (o.sway ?? 1) * (o.swayAt ? o.swayAt(u, v) : 0.3 + 0.7 * v);
    g.v([p.x, p.y, p.z], [n.x, n.y, n.z], uvOf(cell, u0 + ((o.flip ? 1 - u : u)) * (u1 - u0), v0 + v * (v1 - v0)), [c[0] * m, c[1] * m, c[2] * m], [ao, sw, o.ph ?? 0, o.stiff ? 1 : 0]);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i, w = q + nu + 1; g.i.push(q, q + 1, w + 1, q, w + 1, w); }
}

const vary = (R, k = 1, s = 0.25) => { const m = k * (1 - s / 2 + R() * s); return [m * (0.94 + R() * 0.12), m, m * (0.9 + R() * 0.2)]; };
const rdir = R => V(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize();

// A folded card centred on c.
function puff(g, R, cell, c, size, ctr, o = {}) {
  const out = c.clone().sub(ctr).normalize();
  const up = (o.up ? o.up.clone() : out.clone().add(V(0, 0.6, 0))).add(rdir(R).multiplyScalar(o.jit ?? 0.7)).normalize();
  const face = out.clone().add(rdir(R).multiplyScalar(0.8));
  const right = V().crossVectors(up, face).normalize(), lift = V().crossVectors(right, up).normalize();
  const w = size * (o.w || 1), h = size * (o.h || 1), ao = o.ao ?? 0.8;
  patchOf(g, cell, o.flat ? 1 : 2, 1, (u, v) => c.clone().addScaledVector(right, (u - 0.5) * w).addScaledVector(up, (v - 0.5) * h).addScaledVector(lift, (0.5 - Math.abs(u - 0.5)) * size * 0.3),
    { n: p => p.clone().sub(ctr).normalize().add(V(0, 0.45, 0)).normalize(), ao: p => Math.min(1, Math.max(0.15, ao + (p.y - c.y) / size * 0.35 + p.clone().sub(c).dot(out) / size * 0.4)), c: o.c || vary(R), sway: o.sway ?? 1, ph: R(), flip: R() < 0.5 });
}

// An arching frond from `root`, leaving along `dir` and bending down under its weight. `fold` lifts (+) or drops (-) its edges.
function frond(g, R, cell, root, dir, L, W, droop, fold, o = {}) {
  const n = o.seg || 6, side = V().crossVectors(dir, UP); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
  if (o.roll) side.applyAxisAngle(dir, o.roll);
  const pts = [root.clone()], d = dir.clone().normalize();
  for (let i = 1; i <= n; i++) { d.y -= droop / n; d.normalize(); pts.push(pts[i - 1].clone().addScaledVector(d, L / n)); }
  const ctr = o.ctr || root;
  patchOf(g, cell, o.cols || 2, n, (u, v) => {
    const i = Math.round(v * n), t = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), nn = V().crossVectors(side, t).normalize();
    const x = (u - 0.5) * 2, w = W * (o.taper ? o.taper(v) : 1) / 2;
    return pts[i].clone().addScaledVector(side, x * w).addScaledVector(nn, Math.abs(x) * w * fold);
  }, { n: (p, u) => { const q = p.clone().sub(ctr); q.y = q.y * 0.5; return q.normalize().add(V(0, 0.9, 0)).addScaledVector(side, (u - 0.5) * 0.8 * -Math.sign(fold || 1)).normalize(); },
    ao: (p, u, v) => Math.min(1, (o.ao ?? 1) * (0.45 + 0.75 * v)), c: o.c || vary(R), sway: o.sway ?? 1.2, swayAt: (u, v) => v * v, ph: R(), rect: o.rect, stiff: 1 });
  return pts;
}

// A modelled succulent blade with a keeled section.
function dagger(g, root, dir, L, W, droop, col, o = {}) {
  const n = o.seg || 4, side = V().crossVectors(dir, UP); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
  const pts = [root.clone()], d = dir.clone().normalize();
  for (let i = 1; i <= n; i++) { d.y -= droop / n; d.normalize(); pts.push(pts[i - 1].clone().addScaledVector(d, L / n)); }
  const keel = o.keel ?? 0.5, tipc = o.tip || col;
  patchOf(g, 'solid', o.flat ? 1 : 2, n, (u, v) => {
    const i = Math.round(v * n), t = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), nn = V().crossVectors(side, t).normalize();
    const x = (u - 0.5) * 2, w = W * (o.prof ? o.prof(v) : (1 - v) ** 0.8 * Math.min(1, 0.7 + v * 3)) + 0.002;
    return pts[i].clone().addScaledVector(side, x * w).addScaledVector(nn, Math.abs(x) * w * keel);
  }, { n: (p, u, v) => { const i = Math.round(v * n), t = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); return V().crossVectors(side, t).normalize().addScaledVector(side, -(u - 0.5) * keel * 1.5).add(V(0, 0.3, 0)).normalize(); },
    ao: (p, u, v) => 0.35 + 0.65 * Math.min(1, v * 1.6), c: (p, u, v) => (v > 0.95 ? tipc : col), sway: o.sway ?? 0.1, swayAt: (u, v) => v, ph: o.ph || 0, rect: [0.1, 0.1, 0.9, 0.9], stiff: 1 });
}

function trunkPath(R, H, lean, n = 8, wob = 0.1) {
  const a = R() * 6.28, lx = Math.cos(a) * lean, lz = Math.sin(a) * lean, ph = R() * 6, pts = [];
  for (let i = 0; i <= n; i++) { const k = i / n; pts.push(V(lx * k * k * H * 0.1 + Math.sin(k * 3 + ph) * wob, -0.4 + (H + 0.4) * k, lz * k * k * H * 0.1 + Math.cos(k * 2.3 + ph) * wob)); }
  return pts;
}

// ---------------------------------------------------------------- palms
// Mexican fan palm: a very tall, slender trunk under a small round head, with a beard of dead fronds.
function fanPalm(g, R, lod) {
  const H = 17 + R() * 6, pts = trunkPath(R, H, 0.25 + R() * 0.45, lod ? 5 : 12, 0.06), top = pts[pts.length - 1];
  tube(g.wood, pts, k => 0.2 - 0.06 * k + 0.2 * Math.max(0, 1 - k * 14) ** 2 + (k > 0.93 ? 0.08 : 0), lod > 1 ? 4 : lod ? 6 : 10, [1.15, 1.15, 1.2]);
  const skirt = R() < 0.6 ? 1.2 + R() * 2.2 : 0.5;
  // the beard
  const ns = lod ? 5 : 9;
  for (let i = 0; i < ns; i++) {
    const a = i / ns * 6.283 + R() * 0.4, o = V(Math.cos(a), 0, Math.sin(a)), s = V(-o.z, 0, o.x), L = skirt * (0.8 + R() * 0.4), w = lod ? 1.5 : 1.1;
    patchOf(g.leaf, 'skirt', 1, 2, (u, v) => top.clone().addScaledVector(o, 0.25 + 0.45 * Math.sin(Math.min(1, (1 - v) * 1.3 + 0.25) * 2.2) ).addScaledVector(s, (u - 0.5) * w).add(V(0, -(1 - v) * L - 0.1, 0)),
      { n: () => o.clone().add(V(0, 0.2, 0)).normalize(), ao: (p, u, v) => 0.45 + 0.3 * (1 - v), c: vary(R, 0.95), sway: 0.15, swayAt: (u, v) => 1 - v, ph: R() });
  }
  const n = lod > 1 ? 10 : lod ? 18 : 34, ctr = top.clone().add(V(0, 0.2, 0));
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n, el = Math.asin(0.95 - k * 1.6) + (R() - 0.5) * 0.15, a = i * 2.4 + R() * 0.5;
    const d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const size = (lod > 1 ? 2.7 : lod ? 2.3 : 2.0) * (0.85 + R() * 0.3), stalk = 0.8 + R() * 0.5;
    const side = V().crossVectors(d, UP).normalize(); side.applyAxisAngle(d, (R() - 0.5) * 1.8 + (i % 2 ? 0.5 : -0.5));
    const nn = V().crossVectors(side, d).normalize(), root = ctr.clone().addScaledVector(d, stalk - size * 0.3);
    const old = k > 0.9, c = old ? [1.5, 1.0, 0.7] : vary(R, 0.95, 0.3).map((q, j) => q * [1.05, 0.95, 1.0][j]);
    // the fan cups and its fingers droop
    patchOf(g.leaf, 'fan', lod ? 1 : 2, lod ? 1 : 3, (u, v) => {
      const x = u - 0.5, p = root.clone().addScaledVector(d, v * size).addScaledVector(side, x * size);
      p.addScaledVector(nn, x * x * size * 0.5);
      const e = Math.max(0, Math.hypot(x, v - 0.32) - 0.25); p.y -= e * e * size * 1.5;
      return p;
    }, { n: p => p.clone().sub(ctr).normalize().add(V(0, 0.5, 0)).normalize(), ao: (p, u, v) => Math.min(1, 0.25 + Math.hypot(u - 0.5, v - 0.32) * 1.5) * (1 - k * 0.35), c, sway: 1.3, swayAt: (u, v) => Math.max(0, v - 0.25) * 1.3, ph: R(), stiff: 1 });
  }
}

// Queen palm: smooth grey trunk, long arching feathery fronds.
function queenPalm(g, R, lod) {
  const H = 6.5 + R() * 3, pts = trunkPath(R, H, 0.3 + R() * 0.5, lod ? 4 : 8, 0.04), top = pts[pts.length - 1];
  tube(g.wood, pts, k => 0.17 - 0.03 * k + 0.1 * Math.max(0, 1 - k * 10) ** 2, lod ? 6 : 10, [1.3, 1.3, 1.35]);
  tube(g.wood, [top.clone().add(V(0, -0.1, 0)), top.clone().add(V(0, 0.9, 0))], [0.16, 0.1], 6, [0.9, 1.5, 0.6]);
  const n = lod ? 9 : 15, ctr = top.clone().add(V(0, 0.7, 0));
  for (let i = 0; i < n; i++) {
    const k = i / n, a = i * 2.4 + R() * 0.4, el = 1.25 - k * 1.15;
    frond(g.leaf, R, 'feather', ctr.clone().add(V(0, 0.2 - k * 0.4, 0)), V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), 3.8 + R() * 0.9, 1.7, 1.6 + R() * 0.5, -0.7, { seg: lod ? 4 : 7, ctr, roll: (R() - 0.5) * 0.6, ao: 1 - k * 0.25 });
  }
}

// Canary Island date palm: stout trunk, a great shuttlecock of stiff fronds.
function datePalm(g, R, lod) {
  const H = 5 + R() * 4, pts = trunkPath(R, H, 0.1, lod ? 4 : 8, 0.03), top = pts[pts.length - 1];
  tube(g.wood, pts, k => 0.46 - 0.06 * k + 0.18 * Math.max(0, 1 - k * 8) ** 2 + 0.3 * Math.max(0, (k - 0.86) / 0.14), lod ? 7 : 12, [1.0, 0.9, 0.8], { rough: 0.04 });
  tube(g.wood, [top.clone().add(V(0, -0.05, 0)), top.clone().add(V(0, 0.5, 0)), top.clone().add(V(0, 0.9, 0))], k => 0.72 - k * 0.5, 8, [0.9, 0.9, 0.6]);
  const n = lod ? 18 : 44, ctr = top.clone().add(V(0, 0.6, 0));
  for (let i = 0; i < n; i++) {
    const k = i / n, a = i * 2.4 + R() * 0.3, el = 1.4 - k * 1.9;
    const d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    frond(g.leaf, R, 'date', ctr.clone().addScaledVector(d, 0.3), d, 4.2 + R() * 1.0 - (k < 0.15 ? 1 : 0), lod ? 1.7 : 1.35, 0.9 + k * 0.5, 0.5, { seg: lod ? 3 : 6, ctr, ao: 1 - k * 0.35, sway: 0.7, roll: (R() - 0.5) * 0.4 });
  }
}

// ---------------------------------------------------------------- broadleaves and conifers
function broadleaf(g, R, lod, o) {
  const [cy, cr, sy] = o.crown, ctr = V(0, cy, 0), tint = o.tint || [1.6, 1.6, 1.6];
  const fork = V((R() - 0.5) * 0.5, o.h, (R() - 0.5) * 0.5);
  tube(g.wood, [V(0, -0.4, 0), V(0, 0.4, 0), fork.clone().multiplyScalar(0.5).setY(o.h * 0.55), fork.clone().add(V(0, 0.4, 0))], k => o.r * (1.35 - 0.5 * Math.min(1, k * 2.5)) * (k > 0.9 ? 0.8 : 1), lod ? 6 : 12, tint, { rough: o.roots ? 0.12 : 0.04 });
  if (o.roots && !lod) for (let i = 0; i < 6; i++) { const a = i * 1.05 + R() * 0.5, d = V(Math.cos(a), 0, Math.sin(a)); tube(g.wood, [d.clone().multiplyScalar(o.r * 0.6).setY(0.7), d.clone().multiplyScalar(o.r * 1.5).setY(0.12), d.clone().multiplyScalar(o.r * (2.6 + R())).setY(-0.08)], [o.r * 0.4, 0.04], 5, tint); }
  const lobes = [];
  for (let i = 0; i < o.limbs; i++) {
    const a = i / o.limbs * 6.283 + R() * 0.7, reach = cr * (0.5 + R() * 0.25), end = V(Math.cos(a) * reach, cy + (R() - 0.3) * cr * sy * 0.7, Math.sin(a) * reach);
    const mid = fork.clone().lerp(end, 0.5).add(V(0, 0.5, 0)); mid.x *= 0.8 * o.spread; mid.z *= 0.8 * o.spread;
    tube(g.wood, [fork.clone().add(V(0, -0.3, 0)), fork.clone().lerp(mid, 0.5), mid, end], [o.r * 0.6, 0.05], lod ? 4 : 7, tint);
    lobes.push(end);
    if (!lod) for (let j = 0; j < 2; j++) { const e2 = end.clone().add(V((R() - 0.5) * 3, R() * 1.5, (R() - 0.5) * 3)); tube(g.wood, [mid.clone().lerp(end, 0.3 + j * 0.3), e2], [o.r * 0.25, 0.02], 4, tint); lobes.push(e2); }
  }
  lobes.push(V(0, cy + cr * sy * 0.6, 0), V(cr * 0.25, cy + cr * sy * 0.5, -cr * 0.2));
  const n = Math.round(o.n * (lod ? 0.3 : 1)), size = o.size * (lod ? 1.7 : 1);
  for (let i = 0; i < n; i++) {
    const L = lobes[i % lobes.length], d = rdir(R); if (o.open) d.y = Math.abs(d.y) * 0.8 - 0.1;
    const p = L.clone().addScaledVector(d, cr * (0.2 + R() * 0.25));
    const q = p.clone().sub(ctr), e = Math.hypot(q.x / cr, q.y / (cr * sy), q.z / cr); if (e > 1.05) p.copy(ctr).addScaledVector(q, 1.05 / e);
    const ao = 0.25 + 0.75 * Math.min(1, Math.max(0, (q.y / (cr * sy) * 0.5 + 0.5) * 0.6 + (Math.min(e, 1) - 0.5) * 1.0));
    puff(g.leaf, R, o.cell, p, size * (0.8 + R() * 0.4), ctr, { ao, flat: lod });
  }
}

function eucalyptus(g, R, lod) {
  const H = 17 + R() * 6, stems = R() < 0.5 ? 2 : 1, tips = [];
  for (let s = 0; s < stems; s++) {
    const a0 = R() * 6.28, lean = stems > 1 ? 2.5 : 1.0, h = H * (s ? 0.8 : 1), pts = [];
    for (let i = 0; i <= 8; i++) { const k = i / 8; pts.push(V(Math.cos(a0) * lean * k * 1.5 + Math.sin(k * 5 + s) * 0.3, -0.4 + h * 0.85 * k, Math.sin(a0) * lean * k * 1.5 + Math.cos(k * 4) * 0.3)); }
    tube(g.wood, pts, k => (0.42 - s * 0.1) * (1 - k * 0.85) + 0.15 * Math.max(0, 1 - k * 10), lod ? 5 : 10);
    const nb = lod ? 6 : 9;
    for (let i = 0; i < nb; i++) {
      const k = 0.4 + 0.6 * i / nb, f = k * 8, p0 = pts[Math.min(7, f | 0)].clone().lerp(pts[Math.min(8, (f | 0) + 1)], f % 1), a = i * 2.4 + R(), L = (6.5 - (k - 0.4) * 5) * (0.7 + R() * 0.5);
      const d = V(Math.cos(a), 0.55 + R() * 0.6, Math.sin(a)).normalize(), p1 = p0.clone().addScaledVector(d, L * 0.55), p2 = p1.clone().addScaledVector(d, L * 0.5).add(V(0, 0.3, 0));
      tube(g.wood, [p0, p1, p2], [0.16 * (1.1 - k * 0.6), 0.03], lod ? 3 : 5); tips.push(p2); if (R() < 0.6) tips.push(p1.clone().lerp(p2, 0.4));
    }
    tips.push(pts[8]);
  }
  const ctr = V(0, H * 0.62, 0), per = lod ? 3 : 7;
  for (const t of tips) for (let i = 0; i < per; i++) {
    const p = t.clone().add(rdir(R).multiplyScalar(1.6 * R() + 0.3));
    puff(g.leaf, R, 'gum', p, (lod ? 4.2 : 2.6) * (0.8 + R() * 0.4), ctr, { up: V(0, 1, 0), jit: 0.6, h: 1.2, c: vary(R, 0.8), ao: 0.55 + 0.45 * Math.min(1, Math.max(0, (p.y - H * 0.4) / (H * 0.5))), flat: lod, sway: 1.3 });
  }
}

function cypress(g, R, lod) {
  const H = 9 + R() * 3, rad = y => 0.75 * Math.sin(Math.PI * Math.min(1, (y / H) * 0.82 + 0.18)) ** 0.8 * (1 - (y / H) * 0.45);
  tube(g.wood, [V(0, -0.3, 0), V(0, 1.5, 0)], [0.16, 0.12], 6);
  tube(g.wood, [0.6, 2, 4, 6, H * 0.8, H * 0.95].map(y => V(0, y, 0)), k => Math.max(0.05, rad([0.6, 2, 4, 6, H * 0.8, H * 0.95][Math.round(k * 5)]) * 0.6), 7, [0.25, 0.5, 0.2], { ao: 0.5 });
  const n = lod ? 26 : 70;
  for (let i = 0; i < n; i++) {
    const y = 0.9 + (H - 1.2) * (i / n), a = i * 2.4, r = rad(y), o = V(Math.cos(a), 0, Math.sin(a)), s = V(-o.z, 0, o.x).applyAxisAngle(UP, (R() - 0.5) * 1.2);
    const size = (lod ? 2.4 : 1.7) * (0.5 + r), c = o.clone().multiplyScalar(r * 0.75).setY(y);
    patchOf(g.leaf, 'cypress', 1, 1, (u, v) => c.clone().addScaledVector(s, (u - 0.5) * size * 0.8).addScaledVector(o, (0.3 - v) * 0.35 * size).add(V(0, (v - 0.4) * size * 1.3, 0)),
      { n: () => o.clone().add(V(0, 0.35, 0)).normalize(), ao: (p, u, v) => 0.55 + 0.45 * v, c: vary(R, 1.1), sway: 0.4 * y / H * 2, ph: R() });
  }
}

// Canary or stone pine: tall clear trunk, tiered irregular crown.
function pine(g, R, lod) {
  const H = 15 + R() * 5, pts = trunkPath(R, H, 0.3, 8, 0.15), ctr = V(0, H * 0.68, 0);
  tube(g.wood, pts, k => 0.4 * (1 - k * 0.85) + 0.12 * Math.max(0, 1 - k * 12), lod ? 5 : 10, [1.3, 1.1, 1.0]);
  const nb = lod ? 12 : 24;
  for (let i = 0; i < nb; i++) {
    const k = 0.42 + 0.56 * i / nb, f = k * 8, p0 = pts[Math.min(7, f | 0)].clone().lerp(pts[Math.min(8, (f | 0) + 1)], f % 1), a = i * 2.4 + R() * 0.5;
    const L = (4.6 * (1 - (k - 0.42) * 1.35)) * (0.75 + R() * 0.4), d = V(Math.cos(a), 0, Math.sin(a));
    const p1 = p0.clone().addScaledVector(d, L * 0.5).add(V(0, -0.1, 0)), p2 = p0.clone().addScaledVector(d, L).add(V(0, 0.5 + k * 0.6, 0));
    tube(g.wood, [p0, p1, p2], [0.14, 0.03], lod ? 3 : 5);
    for (let j = 0; j < (lod ? 3 : 8); j++) {
      const p = p0.clone().lerp(p2, 0.35 + R() * 0.7).add(V((R() - 0.5) * 2.2, R() * 1.0 - 0.2, (R() - 0.5) * 2.2));
      puff(g.leaf, R, 'pine', p, (lod ? 3.6 : 2.3) * (0.8 + R() * 0.5), ctr, { ao: 0.4 + 0.6 * Math.min(1, (k - 0.4) * 1.3 + 0.3 * R()), flat: lod, up: d.clone().add(V(0, 0.5, 0)), sway: 0.6, h: 0.8, c: vary(R, 0.9) });
    }
  }
  puff(g.leaf, R, 'pine', pts[8], 2.6, ctr, { ao: 1 });
}

function joshua(g, R, lod) {
  const tips = [];
  const grow = (p, d, L, r, depth) => {
    const mid = p.clone().addScaledVector(d, L * 0.5), d2 = d.clone().add(V((R() - 0.5) * 0.5, 0.6, (R() - 0.5) * 0.5)).normalize(), e = mid.clone().addScaledVector(d2, L * 0.5);
    tube(g.wood, [p, mid, e], [r, r * 0.8], lod ? 5 : 8, [0.9, 0.85, 0.8], { rough: 0.08 });
    if (depth <= 0) { tips.push([e, d2]); return; }
    const n = 2 + (R() < 0.3 ? 1 : 0), a0 = R() * 6.28;
    for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283; grow(e, d2.clone().multiplyScalar(0.5).add(V(Math.cos(a), 0.15, Math.sin(a))).normalize(), L * (depth > 2 || L > 2.9 ? 0.7 : 0.75), r * 0.8, depth - 1); }
  };
  grow(V(0, -0.3, 0), V((R() - 0.5) * 0.2, 1, (R() - 0.5) * 0.2).normalize(), 3.0, 0.36, R() < 0.5 ? 3 : 2);
  for (const [e, d] of tips) burst(g, R, e, d, 1.25, lod);
}
function burst(g, R, e, d, s, lod) {
  const c = e.clone().addScaledVector(d, s * 0.15);
  for (let i = 0; i < (lod ? 3 : 4); i++) {
    const a = i / (lod ? 3 : 4) * Math.PI + R(), r = i === 3 ? V(1, 0, 0) : V(Math.cos(a), 0, Math.sin(a)), u = i === 3 ? V(0, 0, 1) : UP;
    patchOf(g.leaf, 'rosette', 1, 1, (x, y) => c.clone().addScaledVector(r, (x - 0.5) * s * 1.5).addScaledVector(u, (y - 0.5) * s * 1.5), { n: p => p.clone().sub(c).normalize().add(V(0, 0.5, 0)).normalize(), ao: 0.9, c: vary(R), sway: 0.1, stiff: 1 });
  }
  if (!lod) for (let i = 0; i < 14; i++) { const q = rdir(R); q.y = q.y * 0.7 + 0.4; dagger(g.leaf, c, q.normalize(), s * 0.7, 0.035, 0.1, hex('#6e7c4c'), { seg: 1, flat: 1, tip: hex('#8a7a50') }); }
  // shag of dead leaves down the stem
  for (let i = 0; i < (lod ? 0 : 3); i++) { const a = i * 2.1, o = V(Math.cos(a), 0, Math.sin(a)), sd = V(-o.z, 0, o.x);
    patchOf(g.leaf, 'skirt', 1, 1, (x, y) => e.clone().addScaledVector(d, -(1 - y) * 0.9).addScaledVector(o, 0.2 + (1 - y) * 0.08).addScaledVector(sd, (x - 0.5) * 0.5), { n: () => o, ao: 0.7, c: [0.8, 0.8, 0.8], sway: 0 }); }
}

// ---------------------------------------------------------------- shrubs and succulents
function shrub(g, R, lod, o) {
  const ctr = V(0, o.h * 0.4, 0), n = Math.round(o.n * (lod ? 0.45 : 1));
  if (!lod) for (let i = 0; i < 6; i++) { const a = i * 1.05 + R(); tube(g.wood, [V(0, -0.1, 0), V(Math.cos(a) * o.r * 0.3, o.h * 0.4, Math.sin(a) * o.r * 0.3), V(Math.cos(a) * o.r * 0.6, o.h * 0.75, Math.sin(a) * o.r * 0.6)], [0.03, 0.01], 3); }
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + R() * 0.5, k = R(), el = (o.open ? 0.1 : 0.05) + k * 1.4, rr = 0.65 + R() * 0.35;
    const p = V(Math.cos(a) * Math.cos(el) * o.r * rr, Math.max(o.size * 0.35, o.h * 0.25 + Math.sin(el) * o.h * 0.72 * rr), Math.sin(a) * Math.cos(el) * o.r * rr);
    puff(g.leaf, R, o.cell, p, o.size * (lod ? 1.4 : 1) * (0.8 + R() * 0.4), ctr, { ao: 0.4 + 0.6 * Math.min(1, p.y / o.h + 0.15), flat: lod, sway: 0.5 });
  }
}

// A mound that spills, as over a wall or up a corner.
function bougainvillea(g, R, lod) {
  shrub(g, R, lod, { r: 1.3, h: 2.5, n: 30, size: 1.35, cell: 'bougain' });
  const ctr = V(0, 1.2, 0);
  for (let i = 0; i < (lod ? 3 : 8); i++) { const a = R() * 6.28, p = V(Math.cos(a) * 1.3, 0.8 + R() * 1.8, Math.sin(a) * 1.3); puff(g.leaf, R, 'bougain', p, 1.0, ctr, { ao: 0.9, flat: lod, sway: 0.8 }); }
}

function agave(g, R, lod) {
  const n = lod ? 12 : 24, base = hex('#5f7a72');
  for (let i = 0; i < n; i++) {
    const k = i / n, a = i * 2.4, el = 0.25 + k * 1.15, L = (1.05 - k * 0.35) * (0.9 + R() * 0.2), m = 0.85 + R() * 0.3;
    dagger(g.leaf, V(Math.cos(a) * 0.08, 0.05, Math.sin(a) * 0.08), V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), L, 0.13, -0.5 + (1 - k) * 0.5, base.map(c => c * m),
      { seg: lod ? 3 : 5, keel: 0.45, tip: hex('#4a3a2a'), prof: v => Math.sin(Math.PI * (0.18 + v * 0.82)) ** 0.8, sway: 0.03 });
  }
}

function yucca(g, R, lod) {
  const heads = [[V(0, 0.5 + R() * 0.9, 0), 1], [V(0.45, 0.25, 0.2), 0.7]];
  for (const [h, s] of heads) {
    tube(g.wood, [V(h.x * 0.5, -0.2, h.z * 0.5), h], [0.13 * s, 0.11 * s], 6);
    const n = lod ? 22 : 54;
    for (let i = 0; i < n; i++) {
      const k = i / n, a = i * 2.4, el = -0.5 + k * 1.95, m = 0.8 + R() * 0.4;
      dagger(g.leaf, h, V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), (0.75 + R() * 0.2) * s, lod ? 0.045 : 0.03, 0.25, (k < 0.15 ? hex('#8a7a58') : hex('#6f8455')).map(c => c * m), { seg: lod ? 1 : 2, flat: 1, tip: hex('#a89868'), sway: 0.15 });
    }
  }
}

function strelitzia(g, R, lod) {
  const n = lod ? 8 : 15, ctr = V(0, 0.3, 0), face = R() * 3.14;
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1) - 0.5) * 2, a = face + (u > 0 ? 0 : Math.PI) + (R() - 0.5) * 1.3, el = 1.5 - Math.abs(u) * 0.55 - R() * 0.15;
    const d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), L = 0.7 + R() * 0.5, root = V(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1), top = root.clone().addScaledVector(d, L);
    dagger(g.leaf, root, d, L + 0.05, 0.018, 0, hex('#5a7040'), { seg: 1, flat: 1, prof: () => 1, sway: 0.3 });
    frond(g.leaf, R, 'paddle', top, d, 0.75 + R() * 0.3, 0.5, 0.9, 0.35, { seg: lod ? 3 : 5, ctr, rect: [0, 0.18, 1, 1], roll: (R() - 0.5) * 1.6, sway: 0.8 });
  }
  for (let i = 0; i < (lod ? 3 : 5); i++) { // flowers: a beak with an orange crest and a blue tongue
    const a = R() * 6.28, o = V(Math.cos(a), 0, Math.sin(a)), top = o.clone().multiplyScalar(0.55).setY(1.2 + R() * 0.4);
    dagger(g.leaf, V(o.x * 0.1, 0, o.z * 0.1), top.clone().normalize(), top.length(), 0.015, 0, hex('#5a7040'), { seg: 1, flat: 1, prof: () => 1, sway: 0.3 });
    dagger(g.leaf, top, o.clone().setY(0.1).normalize(), 0.24, 0.035, 0, hex('#6a4a58'), { seg: 2, keel: 1.2, prof: v => 1 - v, sway: 0.3 });
    for (let j = 0; j < 4; j++) dagger(g.leaf, top.clone().addScaledVector(o, 0.05 + j * 0.025), o.clone().multiplyScalar(0.1 + j * 0.3).setY(1).add(rdir(R).multiplyScalar(0.15)).normalize(), 0.24, 0.035, 0, hex('#ff7a00').map(c => c * 1.2), { seg: 1, flat: 1, sway: 0.3 });
    dagger(g.leaf, top.clone().addScaledVector(o, 0.08), o.clone().setY(0.6).normalize(), 0.14, 0.018, 0, hex('#3040c0'), { seg: 1, flat: 1, sway: 0.3 });
  }
}

function iceplant(g, R, lod) {
  const n = lod ? 1 : 3;
  for (let i = 0; i < n; i++) {
    const a = R() * 6.28, r = V(Math.cos(a), 0, Math.sin(a)), f = V(-r.z, 0, r.x), s = (lod ? 2.2 : 1.7) * (0.8 + R() * 0.4), c = V((R() - 0.5) * 0.9 * (n - 1) / 2, 0, (R() - 0.5) * 0.9 * (n - 1) / 2), hgt = 0.16 + i * 0.03;
    patchOf(g.leaf, 'ice', 3, 3, (u, v) => c.clone().addScaledVector(r, (u - 0.5) * s).addScaledVector(f, (v - 0.5) * s).setY(hgt * Math.max(0.1, 1 - ((u - 0.5) ** 2 + (v - 0.5) ** 2) * 3.2)),
      { n: p => p.clone().sub(c).setY(1.5).normalize(), ao: 0.9, c: vary(R, 1, 0.2), sway: 0, stiff: 1 });
  }
}
