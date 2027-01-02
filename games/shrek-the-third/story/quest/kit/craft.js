// Hand-built structure for the quest sets: hewn timber, lashed scaffolds, trusses, deep arcades and stepped gables.
import { arch, archCurve, archBand, archWall, shade, mixc, rgb } from './geo.js';
const PI = Math.PI, TAU = PI * 2;

// A squared timber from a to b with a slight bow and uneven section, as if hewn by hand.
export function hewn(g, a, b, w, d = w, o = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  if (g.lod < 0.6 || L < 1.2 || o.plain) return g.beam(a, b, w, d, { bev: o.bev ?? (g.lod < 0.6 ? 0 : undefined), roll: o.roll });
  const n = Math.min(6, Math.max(2, Math.round(L / 1.5))), bow = (o.bow ?? 0.012) * L, r = g.r, ph = r() * 6, bx = (r() - 0.5) * 2 * bow, bz = (r() - 0.5) * 2 * bow, c = Math.min(w, d) * 0.14;
  return g.along(a, b, len => {
    // chamfered octagon section
    const X = w / 2, Z = d / 2, sec = [[X, -Z + c], [X, Z - c], [X - c, Z], [-X + c, Z], [-X, Z - c], [-X, -Z + c], [-X + c, -Z], [X - c, -Z]];
    const at = (i, t) => { const k = 1 + 0.06 * Math.sin(t * 5 + ph + i * 0.7) - (o.taper ? (1 - o.taper) * t : 0), s = Math.sin(t * PI); return [sec[i % 8][0] * k + bx * s, t * len, sec[i % 8][1] * k + bz * s]; };
    g.piece();
    const sw = g.swapFor(false); let u = 0;
    for (let i = 0; i < 8; i++) {
      const p = sec[i], q = sec[(i + 1) % 8], e = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[1] - p[1]) / e, nz = -(q[0] - p[0]) / e, base = g.b.count;
      g.wear = i % 2 ? 0.8 : 0;
      for (let j = 0; j <= n; j++) for (let s = 0; s < 2; s++) { const t = j / n, v = at(i + s, t), uu = u + e * s, vv = t * len; g.vert(v[0], v[1], v[2], nx, 0, nz, sw ? vv : uu, sw ? uu : vv); }
      for (let j = 0; j < n; j++) { const k = base + j * 2; g.quadI(k, k + 2, k + 3, k + 1); }
      u += e;
    }
    g.wear = 0;
    if (o.caps !== false) { g.face([0, 1, 2, 3, 4, 5, 6, 7].map(i => at(i, 0)), { keep: true }); g.face([7, 6, 5, 4, 3, 2, 1, 0].map(i => at(i, 1)), { keep: true }); }
  }, o.roll || 0);
}

// Turns of rope binding a joint.
export function lash(g, x, y, z, r = 0.2, n = 3) {
  if (g.lod < 0.6) return;
  g.with({ mat: 'rope', col: '#9a8058' }, () => { for (let i = 0; i < n; i++) g.torus(r, 0.03, x, y + (i - (n - 1) / 2) * 0.06, z, { seg: 8, tube: 3 }); });
}

// An open timber tower: four raked posts, landings, cross braces and a ladder. Stands on y = 0 around the origin.
export function scaffold(g, w, d, h, o = {}) {
  const col = o.col || '#6a4a32', lv = o.levels || Math.max(2, Math.round(h / 4)), rake = o.rake ?? 0.12, t = o.t || 0.32;
  const P = (sx, sz, y) => { const k = 1 - rake * (y / h); return [sx * w / 2 * k, y, sz * d / 2 * k]; };
  const C = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  g.use('wood', col);
  for (const [sx, sz] of C) { hewn(g, P(sx, sz, 0), P(sx, sz, h + 0.6), t, t, { taper: 0.8 }); g.use('wood', shade(col, 0.8)).box(t * 2, 0.3, t * 2, sx * w / 2, 0, sz * d / 2); g.use('wood', col); }
  for (let i = 1; i <= lv; i++) {
    const y = h * i / lv, y0 = h * (i - 1) / lv;
    for (let k = 0; k < 4; k++) {
      const [ax, az] = C[k], [bx, bz] = C[(k + 1) % 4], A = P(ax, az, y), B = P(bx, bz, y), ex = (B[0] - A[0]) * 0.08, ez = (B[2] - A[2]) * 0.08;
      g.use('wood', col); hewn(g, [A[0] - ex, y - 0.15, A[2] - ez], [B[0] + ex, y - 0.15, B[2] + ez], t * 0.7, t * 0.9);
      lash(g, A[0], y - 0.15, A[2], t * 0.75);
      g.use('wood', shade(col, 0.9));
      const flip = (i + k) % 2;
      hewn(g, flip ? P(ax, az, y0 + 0.2) : P(bx, bz, y0 + 0.2), flip ? P(bx, bz, y - 0.3) : P(ax, az, y - 0.3), t * 0.45, t * 0.55, { plain: g.lod < 1 });
      if (o.cross !== false && g.lod >= 0.5) hewn(g, flip ? P(bx, bz, y0 + 0.2) : P(ax, az, y0 + 0.2), flip ? P(ax, az, y - 0.3) : P(bx, bz, y - 0.3), t * 0.4, t * 0.5, { plain: true });
      if (i === lv || o.rails) { // handrail
        g.beam(P(ax, az, y + 1), P(bx, bz, y + 1), 0.1, 0.1, { bev: 0 });
        for (const f of [0.33, 0.66]) g.box(0.08, 1, 0.08, A[0] + (B[0] - A[0]) * f, y, A[2] + (B[2] - A[2]) * f, { bev: 0 });
      }
    }
    const k = 1 - rake * (y / h);
    boards(g, -w / 2 * k - 0.2, -d / 2 * k - 0.2, w / 2 * k + 0.2, d / 2 * k + 0.2, y, { col: o.deck || '#7a6048', th: 0.08 });
  }
  if (o.roof) { g.use('shingle', o.roof).with({ uvK: 1 }, () => { g.push(0, h + 1.6, 0, PI / 4); g.lathe([[w * 0.85, 0], [w * 0.5, 0.9], [0, 2.6]], 0, 0, 0, { seg: 4, min: 4, flat: true }); g.lathe([[0, 0.05], [w * 0.85, 0]], 0, 0, 0, { seg: 4, min: 4 }); g.pop(); }); for (const [sx, sz] of C) { g.use('wood', col); hewn(g, P(sx, sz, h), P(sx, sz, h + 2), t * 0.6); } }
}

// Separate floorboards running along X, tops at y.
export function boards(g, x0, z0, x1, z1, y, o = {}) {
  const th = o.th || 0.06, mat = o.mat || 'wood', col = o.col || '#7a6048';
  if (g.lod < (o.min ?? 0.6)) return g.use(o.flat || 'worn', col).span(x0, y - th, z0, x1, y, z1, { bev: 0 });
  const n = Math.max(1, Math.round((z1 - z0) / (o.w || 0.3))), w = (z1 - z0) / n, r = g.r;
  for (let i = 0; i < n; i++) {
    let x = x0 - r() * (o.len || 3);
    while (x < x1) {
      const L = (o.len || 3) * r.range(0.7, 1.3), a = Math.max(x0, x), b = Math.min(x1, x + L); x += L;
      if (b - a < 0.05) continue;
      g.use(mat, shade(col, r.range(0.82, 1.12))).with({ uvK: o.uvK || 1.5 }, () => g.box(b - a - 0.012, th, w - 0.012, (a + b) / 2, y - th - r() * (o.uneven ?? 0.006), z0 + (i + 0.5) * w, { bev: o.bev ?? 0.008, skip: 'b', sub: o.sub || 0 }));
    }
  }
}

// A trussed beam along a curve of points, `depth` deep, with zig-zag webbing.
export function truss(g, pts, depth = 1, o = {}) {
  const t = o.t || 0.3, col = o.col || '#6a4a32', wide = o.wide ?? 0.5, lo = pts.map(p => [p[0], p[1] - depth, p[2]]);
  g.use('wood', col);
  for (const s of wide ? [-1, 1] : [0]) {
    const off = p => [p[0], p[1], p[2] + s * wide / 2];
    for (let i = 0; i < pts.length - 1; i++) {
      g.use('wood', col); hewn(g, off(pts[i]), off(pts[i + 1]), t, t, { caps: false, plain: true }); hewn(g, off(lo[i]), off(lo[i + 1]), t, t, { caps: false, plain: true });
      g.use('wood', shade(col, 0.85)); g.beam(off(i % 2 ? pts[i] : lo[i]), off(i % 2 ? lo[i + 1] : pts[i + 1]), t * 0.5, t * 0.5, { bev: 0 });
      if (i % 2 === 0) g.beam(off(pts[i]), off(lo[i]), t * 0.55, t * 0.55, { bev: 0 });
    }
  }
  if (wide) for (let i = 0; i < pts.length; i += 2) g.beam([lo[i][0], lo[i][1], lo[i][2] - wide / 2], [lo[i][0], lo[i][1], lo[i][2] + wide / 2], t * 0.6, t * 0.6, { bev: 0 });
}

// Crow-stepped gable outline in XY, base centred at the origin.
export function stepped(w, h, n = 4) {
  const R = [], sw = w / 2 / (n + 0.5), sh = h / n;
  for (let i = 0; i < n; i++) R.push([w / 2 - i * sw, i * sh], [w / 2 - i * sw, (i + 1) * sh]);
  R.push([w / 2 - n * sw, h], [w / 2 - n * sw, h + sh * 0.6]);
  return [...R, ...R.slice().reverse().map(([x, y]) => [-x, y])];
}

// A deep cloister along X facing +Z: round arches on columns, a shaded walk behind, a parapet of stepped gables.
export function cloister(g, len, o = {}) {
  const n = o.n || Math.round(len / 5), b = len / n, H = o.h || 8, D = o.depth || 4, wall = o.col || '#b8a890', trim = o.tcol || '#cfc2a8', far = g.lod < 0.6;
  const spring = H * 0.5, ow = b - 1.1, oh = spring + ow / 2, seg = far ? 4 : 7;
  // back wall of the walk
  g.use('stone', shade(wall, 0.7)).with({ uvK: 1.4 }, () => g.quad([-len / 2, 0, -D], [len / 2, 0, -D], [len / 2, H, -D], [-len / 2, H, -D], { ck: [0.45, 0.3] }));
  g.use('trim', shade(wall, 0.6)).quad([-len / 2, oh + 0.4, -D], [len / 2, oh + 0.4, -D], [len / 2, oh + 0.4, 0], [-len / 2, oh + 0.4, 0], { ck: [0.3, 0.5] });
  g.use('flag', shade(wall, 0.7)).quad([-len / 2, 0.3, 0.6], [len / 2, 0.3, 0.6], [len / 2, 0.3, -D], [-len / 2, 0.3, -D], { ck: [0.8, 0.4] });
  g.use('trim', trim).box(len, 0.3, 0.8, 0, 0, 0.3, { bev: 0, skip: 'b' });
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + b * (i + 0.5);
    // spandrel over each arch
    const sp = [[ow / 2, spring], [b / 2, spring], [b / 2, H], [-b / 2, H], [-b / 2, spring], ...archCurve(ow, oh, 'round', seg).reverse()];
    g.use('stone', wall).with({ uvK: 1.4 }, () => g.extrude(sp, 0.9, x, 0, 0, { bev: 0, side: 0.6 }));
    g.use('trim', trim).extrude(archBand(ow, oh, 0.28, 'round', false, seg), 1.05, x, 0, 0, { bev: far ? 0 : 0.03 });
    if (!far) g.box(0.5, 0.7, 1.2, x, oh - 0.1, 0, { taper: 1.3 });
    // a doorway or lit window at the back of the walk
    if (i % 3 === 1) g.with({ mat: o.glow ? 'lamp' : 'dark', glow: o.glow ? o.glow * (0.5 + g.r()) : 0 }, () => g.poly(arch(1.4, 3, 'round', 0, 0, 4), x, 1.2, -D + 0.05));
    else g.use('dark').poly(arch(1.6, 3.4, 'round', 0, 0, 4), x, 0.3, -D + 0.05);
    if (o.gables !== false) {
      const gh = o.gh || 2.6; g.use('stone', wall).with({ uvK: 1.4 }, () => g.extrude(stepped(b, gh, far ? 3 : 4), 0.6, x, H + 0.5, 0, { bev: 0 }));
      if (!far) { g.use('dark').poly(arch(0.6, 1.1, 'round', 0, 0, 3), x, H + 1.1, 0.32); }
    }
  }
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + b * i;
    g.use('trim', trim).box(1.2, 0.9, 1.2, x, 0.3, 0, { skip: 'b', bev: far ? 0 : undefined });
    g.lathe([[0.55, 1.2], [0.55, 1.4], [0.42, 1.55], [0.38, spring - 0.6], [0.46, spring - 0.5], [0.62, spring - 0.15]], x, 0, 0, { seg: far ? 6 : 12 });
    g.box(1.3, 0.2, 1.3, x, spring - 0.18, 0, { bev: far ? 0 : 0.03 });
    if (!far) g.use('stone', shade(wall, 0.6)).box(0.5, 0.5, D, x, oh - 0.1, -D / 2, { bev: 0 });
  }
  g.use('trim', trim).sweep([[0, 0], [0.15, 0.1], [0.2, 0.25], [0.45, 0.4], [0.45, 0.6], [-0.5, 0.6]], [[-len / 2, 0.45], [len / 2, 0.45]], H - 0.1);
  if (!far) for (let x = -len / 2 + 0.5; x < len / 2; x += 1) g.box(0.3, 0.35, 0.3, x, H - 0.4, 0.55, { bev: 0, skip: 'n' });
  // roof behind the parapet
  g.use('slate', o.rcol || '#4a5470').quad([-len / 2, H, -0.3], [len / 2, H, -0.3], [len / 2, H + 4, -D - 4], [-len / 2, H + 4, -D - 4]);
}

// Upright boards filling a wall in local XY, for sheds and hoardings.
export function hoarding(g, w, h, o = {}) {
  const col = o.col || '#5a4636', n = Math.max(2, Math.round(w / (g.lod < 0.6 ? 2 : o.bw || 0.4)));
  for (let i = 0; i < n; i++) { const hh = h * (o.ragged ? g.r.range(1 - o.ragged, 1) : 1); g.use(o.mat || 'wood', shade(col, g.r.range(0.8, 1.15))).box(w / n - 0.02, hh, 0.08, -w / 2 + (i + 0.5) * w / n, 0, g.r() * 0.03, { bev: 0, grainV: true }); }
  g.use('wood', shade(col, 0.7)); for (const f of [0.2, 0.8]) g.box(w, 0.18, 0.1, 0, h * f, -0.09, { bev: 0 });
}

// A coil of rope lying on the floor.
export function coil(g, r = 0.35) {
  g.use('rope', '#a08860');
  if (g.lod < 0.6) return g.torus(r * 0.8, r * 0.25, 0, 0.06, 0, { seg: 10, tube: 4 });
  const pts = []; for (let i = 0; i <= 48; i++) { const a = i * 0.5, k = 1 - (i % 24) / 60; pts.push([Math.cos(a) * r * k, 0.04 + Math.floor(i / 24) * 0.07 + (i / 48) * 0.02, Math.sin(a) * r * k]); }
  g.tube(pts, 0.04, { seg: 5, smooth: false });
}
export { mixc, rgb, TAU, archWall };
