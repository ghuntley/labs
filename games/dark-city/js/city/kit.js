// The shapes buildings are assembled from. Each is drawn many times in one call.
// Unit templates span x,z in -0.5..0.5 and y in 0..1. Wall pieces have their back on z = 0 and face +Z.
import { Mesher } from './mesh.js';
import * as L from './layout.js';

const { SL_A, SL_B, SL_IRON, SL_GLOW, SL_PANE, SL_WOOD, SL_DARK, SL_BRASS, SL_FRONT, SL_RUST, SL_WHITE } = L;
const PI = Math.PI;

// Emits a polygon whose vertices are [px,py,pz, cx,cy,cz, bx,by,bz], wound to face n.
function poly(m, vs, n, ref = [4, 4, 4], P = [1, 1, 3]) {
  const at = v => [v[0] * ref[0] + (v[3] || 0) + (v[6] || 0) * P[0], v[1] * ref[1] + (v[4] || 0) + (v[7] || 0) * P[1] + (v[8] || 0) * P[2], v[2] * ref[2] + (v[5] || 0)];
  const a = at(vs[0]), b = at(vs[1]), c = at(vs[2]);
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const d = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2];
  const ids = vs.map(v => m.v(v[0], v[1], v[2], n[0], n[1], n[2], v.slice(3)));
  if (d < 0) ids.reverse();
  for (let i = 1; i < ids.length - 1; i++) m.tri(ids[0], ids[i], ids[i + 1]);
}

// Box with a chamfer of fixed width r.
function bevelBox(m, r, { bottom = true, z0 = -0.5, back = true } = {}) {
  const zc = z0 + 0.5; // centre
  const V = (s, ax) => {
    const p = [s[0] * 0.5, s[1] > 0 ? 1 : 0, zc + s[2] * 0.5], c = [0, 1, 2].map(i => (i === ax ? 0 : -s[i] * r));
    if (!bottom && s[1] < 0) c[1] = 0; if (!back && s[2] < 0) c[2] = 0;
    return [...p, ...c];
  };
  const h = Math.SQRT1_2;
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    if ((a === 1 && s < 0 && !bottom) || (a === 2 && s < 0 && !back)) continue;
    const u = (a + 1) % 3, v = (a + 2) % 3, n = [0, 0, 0]; n[a] = s;
    poly(m, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q = [0, 0, 0]; q[a] = s; q[u] = i; q[v] = j; return V(q, a); }), n);
  }
  m.wear = 1;
  const skip = (a, s) => (a === 1 && s < 0 && !bottom) || (a === 2 && s < 0 && !back);
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      if (skip(u, su) || skip(v, sv)) continue;
      const s0 = [0, 0, 0], s1 = [0, 0, 0]; s0[a] = -1; s1[a] = 1; s0[u] = s1[u] = su; s0[v] = s1[v] = sv;
      const n = [0, 0, 0]; n[u] = su * h; n[v] = sv * h;
      poly(m, [V(s0, u), V(s1, u), V(s1, v), V(s0, v)], n);
    }
  }
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
    const s = [i, j, k]; if (s.some((q, a) => skip(a, q))) continue;
    poly(m, [V(s, 0), V(s, 1), V(s, 2)], s.map(q => q * 0.57735));
  }
  m.wear = 0;
}

// Moulding run around a rectangle: profile [[metres outward, unit y], ...].
function ring(m, prof, { caps = true, ends = 'xXzZ' } = {}) {
  // corners: for each side emit quads between consecutive profile points; mitred by pushing both axes.
  const C = [[-1, 1], [1, 1], [1, -1], [-1, -1]], N = [[0, 1], [1, 0], [0, -1], [-1, 0]], names = 'ZXzx';
  for (let i = 0; i < prof.length - 1; i++) {
    const [o0, y0, s0, f0 = 0] = prof[i], [o1, y1, , f1 = 0] = prof[i + 1];
    if (s0 !== undefined) m.slot = s0;
    const dr = o1 - o0, dy = (y1 - y0) + (f1 - f0), l = Math.hypot(dr, dy) || 1, nr = dy / l, ny = -dr / l;
    m.ao = ny < -0.3 ? 0.7 : 1;
    for (let k = 0; k < 4; k++) {
      if (!ends.includes(names[k])) continue;
      const A = C[k], B = C[(k + 1) % 4], n = [N[k][0] * nr, ny, N[k][1] * nr];
      const v = (c, o, y, f) => [c[0] * 0.5, y, c[1] * 0.5, c[0] * o, f, c[1] * o];
      poly(m, [v(A, o0, y0, f0), v(B, o0, y0, f0), v(B, o1, y1, f1), v(A, o1, y1, f1)], n, [4, 1, 4]);
    }
  }
  m.ao = 1;
  if (caps) {
    const [o, y, , f = 0] = prof[prof.length - 1];
    poly(m, C.map(c => [c[0] * 0.5, y, c[1] * 0.5, c[0] * o, f, c[1] * o]), [0, 1, 0]);
  }
}

// Straight moulding along x on a wall, profile [[z, y]] in unit coords, with end caps.
function moulding(m, prof, o = {}) {
  m.extrudeX(prof, -0.5, 0.5, o);
}

// A bay of wall with a real opening. P = (half width, bottom, top); size z = depth of reveal.
function cell(m, { frame = true, depthK = 1 } = {}) {
  // helpers: X in {-2,-1,1,2}, Y in {0,1,2,3}
  const X = (i, c = 0) => (Math.abs(i) === 2 ? [i / 4, c, 0] : [0, c, i]);
  const Y = (j, c = 0) => [[0, c, 0, 0], [0, c, 1, 0], [0, c, 0, 1], [1, c, 0, 0]][j];
  const v = (x, y, z, zc = 0) => [x[0], y[0], z, x[1], y[1], zc, x[2], y[2], y[3]];
  const F = [0, 0, 1];
  const rect = (xa, xb, ya, yb, z = 0, zc = 0, n = F) => poly(m, [v(xa, ya, z, zc), v(xb, ya, z, zc), v(xb, yb, z, zc), v(xa, yb, z, zc)], n);
  const ch = frame ? 0.03 : 0;
  m.set(SL_A);
  rect(X(-2), X(2), Y(0), Y(1, -ch));
  rect(X(-2), X(2), Y(2, ch), Y(3));
  rect(X(-2), X(-1, -ch), Y(1, -ch), Y(2, ch));
  rect(X(1, ch), X(2), Y(1, -ch), Y(2, ch));
  const D = -depthK;
  if (ch) {
    m.wear = 0.8; const h = 0.7071;
    poly(m, [v(X(-1, -ch), Y(1, -ch), 0), v(X(-1, -ch), Y(2, ch), 0), v(X(-1), Y(2), 0, -ch), v(X(-1), Y(1), 0, -ch)], [h, 0, h]);
    poly(m, [v(X(1, ch), Y(1, -ch), 0), v(X(1, ch), Y(2, ch), 0), v(X(1), Y(2), 0, -ch), v(X(1), Y(1), 0, -ch)], [-h, 0, h]);
    poly(m, [v(X(-1, -ch), Y(2, ch), 0), v(X(1, ch), Y(2, ch), 0), v(X(1), Y(2), 0, -ch), v(X(-1), Y(2), 0, -ch)], [0, -h, h]);
    poly(m, [v(X(-1, -ch), Y(1, -ch), 0), v(X(1, ch), Y(1, -ch), 0), v(X(1), Y(1), 0, -ch), v(X(-1), Y(1), 0, -ch)], [0, h, h]);
    m.wear = 0;
  }
  // reveals, darker toward the glass
  const rev = (a, b, n) => {
    const i0 = m.nv; m.ao = 0.85;
    const A = v(...a, 0, -ch), B = v(...b, 0, -ch), C = v(...b, D), Dd = v(...a, D);
    poly(m, [A, B, C, Dd], n);
    for (let i = i0; i < i0 + 4; i++) if (m.p[i * 3 + 2] < -0.5) m.k[i * 4 + 1] = 0.5;
    m.ao = 1;
  };
  rev([X(-1), Y(1)], [X(-1), Y(2)], [1, 0, 0]);
  rev([X(1), Y(1)], [X(1), Y(2)], [-1, 0, 0]);
  rev([X(-1), Y(2)], [X(1), Y(2)], [0, -1, 0]);
  rev([X(-1), Y(1)], [X(1), Y(1)], [0, 1, 0]);
  m.set(SL_PANE); rect(X(-1), X(1), Y(1), Y(2), D);
  // projecting block around the opening
  const blk = (xa, xb, ya, yb, out) => {
    rect(xa, xb, ya, yb, 0, out);
    poly(m, [v(xa, yb, 0), v(xb, yb, 0), v(xb, yb, 0, out), v(xa, yb, 0, out)], [0, 1, 0]);
    m.ao = 0.6; poly(m, [v(xa, ya, 0), v(xb, ya, 0), v(xb, ya, 0, out), v(xa, ya, 0, out)], [0, -1, 0]); m.ao = 1;
    poly(m, [v(xa, ya, 0), v(xa, yb, 0), v(xa, yb, 0, out), v(xa, ya, 0, out)], [-1, 0, 0]);
    poly(m, [v(xb, ya, 0), v(xb, yb, 0), v(xb, yb, 0, out), v(xb, ya, 0, out)], [1, 0, 0]);
  };
  return { X, Y, v, rect, blk };
}

function archPts(w, h, spring, n = 8, pointed = false) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (pointed) {
      const s = t < 0.5 ? -1 : 1, u = t < 0.5 ? t * 2 : (1 - t) * 2, a = u * PI / 3;
      pts.push([s * (-w + 2 * w * Math.cos(a)), spring + (h - spring) * Math.sin(a) / Math.sin(PI / 3)]);
    } else { const a = PI - t * PI; pts.push([Math.cos(a) * w, spring + Math.sin(a) * (h - spring)]); }
  }
  return pts;
}

// Wall panel (unit, z -1..0 ... here 0..1) pierced by an arch that reaches the ground.
function archWall(m, { w = 0.36, spring = 0.55, top = 0.9, n = 10, pointed = false, z0 = -0.5, z1 = 0.5 } = {}) {
  const arc = archPts(w, top, spring, n, pointed);
  m.extrude([[-0.5, 0], [-w, 0], ...arc, [w, 0], [0.5, 0], [0.5, 1], [-0.5, 1]], z0, z1);
  return arc;
}

function gearPts(r, teeth, depth = 0.12) {
  const p = [];
  for (let i = 0; i < teeth; i++) for (const [f, k] of [[0, 1 - depth], [0.15, 1], [0.5, 1], [0.65, 1 - depth]]) { const a = (i + f) / teeth * PI * 2; p.push([Math.cos(a) * r * k, Math.sin(a) * r * k]); }
  return p;
}

export const KIT = {};
const def = (name, fn, o = {}) => { KIT[name] = { name, fn, ...o }; };

// ---------------------------------------------------------------- masses
def('box', m => m.box(-0.5, 0, -0.5, 0.5, 1, 0.5), { cap: 1024 });
def('shell', m => m.box(-0.5, 0, -0.5, 0.5, 1, 0.5, 'y'), { cap: 512 });
def('walls', m => m.box(-0.5, 0, -0.5, 0.5, 1, 0.5, 'yY'), { cap: 1024 });
def('slab', m => m.box(-0.5, 0, -0.5, 0.5, 1, 0.5, 'Y'), { cap: 1024 }); // storey with a soffit
def('bevel', m => bevelBox(m, 0.04), { cap: 1024 });
def('bevelL', m => bevelBox(m, 0.12), { cap: 256 });
def('wbox', m => m.box(-0.5, 0, 0, 0.5, 1, 1, 'z'), { cap: 1024 });       // against a wall
def('wbevel', m => bevelBox(m, 0.03, { z0: 0, back: false }), { cap: 1024 });
def('quad', m => m.quad([-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 0], [-0.5, 1, 0], [0, 0, 1]), { cap: 256 });
def('card', m => { m.quad([-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 0], [-0.5, 1, 0], [0, 0, 1]); m.quad([0.5, 0, 0], [-0.5, 0, 0], [-0.5, 1, 0], [0.5, 1, 0], [0, 0, -1]); }, { cut: true, cap: 256 });
def('decal', m => m.quad([-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 0], [-0.5, 1, 0], [0, 0, 1]), { cut: true, shadow: false });
def('floor', m => m.quad([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 1, 0]));
// tall mass cut into slices so that it can twist and bend
def('tower', m => {
  const n = 16, C = [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]], N = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]];
  for (let k = 0; k < 4; k++) { const a = C[k], b = C[(k + 1) % 4], base = m.nv;
    for (let i = 0; i <= n; i++) { m.v(a[0], i / n, a[1], ...N[k]); m.v(b[0], i / n, b[1], ...N[k]); }
    for (let i = 0; i < n; i++) m.quadI(base + i * 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2); }
  m.box(-0.5, 0, -0.5, 0.5, 1, 0.5, 'xXzZy');
}, { cap: 256 });
def('signbox', m => { m.set(SL_FRONT); m.box(-0.5, 0, -0.5, 0.5, 1, 0.5, 'xXyY'); m.set(SL_B); m.box(-0.5, 0, -0.5, 0.5, 1, 0.5, 'zZ'); });
def('signwall', m => { m.set(SL_FRONT); m.box(-0.5, 0, 0, 0.5, 1, 1, 'xXyYz'); m.set(SL_B); m.box(-0.5, 0, 0, 0.5, 1, 1, 'zZ'); });
def('frontbox', m => { m.set(SL_FRONT); m.box(-0.5, 0, -0.5, 0.5, 1, 0.5, 'xXyYz'); m.set(SL_A); m.box(-0.5, 0, -0.5, 0.5, 1, 0.5, 'Z'); });

// ---------------------------------------------------------------- round things
def('cyl', m => m.cyl(0, 0, 0, 0.5, 0.5, 1, 16, 't'));
def('cyl8', m => m.cyl(0, 0, 0, 0.5, 0.5, 1, 8, 'tb'));
def('tube', m => m.cyl(0, 0, 0, 0.5, 0.5, 1, 6, ''), { shadow: true });
def('oct', m => m.lathe([[0.5, 0], [0.5, 1], [0, 1]], 8, { flat: true, a0: PI / 8, a1: PI * 2 + PI / 8 }));
def('taper', m => m.cyl(0, 0, 0, 0.5, 0.36, 1, 16, 't'));
def('cone', m => m.lathe([[0.5, 0], [0, 1]], 16));
def('cone8', m => m.lathe([[0.5, 0], [0, 1]], 8, { flat: true, a0: PI / 8, a1: PI * 2 + PI / 8 }));
def('pyr', m => m.lathe([[0.7071, 0], [0, 1]], 4, { flat: true, a0: PI / 4, a1: PI * 2 + PI / 4 }));
def('frustum', m => m.lathe([[0.7071, 0], [0.7071 * 0.6, 1], [0, 1]], 4, { flat: true, a0: PI / 4, a1: PI * 2 + PI / 4 }));
def('hip', m => { // hipped roof, ridge along x
  const a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0.5, 0, -0.5], d = [-0.5, 0, -0.5], r0 = [-0.25, 1, 0], r1 = [0.25, 1, 0];
  m.quad(a, b, r1, r0); m.quad(c, d, r0, r1); m.face(b, c, r1); m.face(d, a, r0);
});
def('gable', m => { // ridge along x; ends in slot B
  m.quad([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0], [-0.5, 1, 0]); m.quad([0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, 0], [0.5, 1, 0]);
  m.set(SL_B); m.face([0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, 0]); m.face([-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0]);
});
def('gableZ', m => { // ridge along z, pediment facing front in slot B
  m.quad([0.5, 0, 0.5], [0.5, 0, -0.5], [0, 1, -0.5], [0, 1, 0.5]); m.quad([-0.5, 0, -0.5], [-0.5, 0, 0.5], [0, 1, 0.5], [0, 1, -0.5]);
  m.set(SL_B); m.face([-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5]); m.face([0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 1, -0.5]);
});
def('wedge', m => { // high at the back (z=0), low at the front
  m.quad([-0.5, 0, 1], [0.5, 0, 1], [0.5, 1, 0], [-0.5, 1, 0]); m.face([0.5, 0, 1], [0.5, 0, 0], [0.5, 1, 0]); m.face([-0.5, 0, 0], [-0.5, 0, 1], [-0.5, 1, 0]);
  m.quad([-0.5, 0, 0], [0.5, 0, 0], [0.5, 0, 1], [-0.5, 0, 1], [0, -1, 0]);
});
def('dome', m => { const p = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI / 2; p.push([i === 8 ? 0 : Math.cos(a) * 0.5, Math.sin(a)]); } m.lathe(p, 20, { crease: -1 }); });
def('onion', m => m.lathe([[0.36, 0], [0.46, 0.12], [0.5, 0.28], [0.44, 0.45], [0.28, 0.62], [0.12, 0.78], [0.04, 0.9], [0, 1]], 16, { crease: 0 }));
def('ball', m => m.ball(0, 0.5, 0, 0.5, 10, 6));
def('mansard', m => m.lathe([[0.7071, 0], [0.7071 * 0.93, 0.45], [0.7071 * 0.84, 0.85], [0.7071 * 0.74, 1], [0, 1]], 4, { flat: true, a0: PI / 4, a1: PI * 2 + PI / 4 }));
def('halfcyl', m => m.lathe([[0.5, 0], [0.5, 1], [0, 1]], 10, { a0: -PI / 2, a1: PI / 2 }));
def('vault', m => { m.push([0, 2, 0, -1, 0, 0, 0, 0, 1, 0.5, 0, 0]); m.lathe([[0.5, 0], [0.5, 1]], 10, { a0: 0, a1: PI }); m.pop();
  m.set(SL_B); for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const a = i / 10 * PI, b = (i + 1) / 10 * PI; m.triOut([s * 0.5, 0, 0], [s * 0.5, Math.sin(a), Math.cos(a) * 0.5], [s * 0.5, Math.sin(b), Math.cos(b) * 0.5], [s, 0, 0]); } });
def('disc', m => { m.push([1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0.5, 0]); m.lathe([[0.5, 0], [0.5, 1], [0, 1]], 20); m.pop(); }); // faces +Z, stands on y=0

// ---------------------------------------------------------------- mouldings around a mass (unit height, fixed projection scaled per template)
// The top runs back to the wall and tucks under it; a full cap would fight the roof it rings.
const cornice = (k, rich) => m => ring(m, [...(rich
  ? [[0, 0], [0.08 * k, 0.05], [0.1 * k, 0.25], [0.22 * k, 0.3], [0.24 * k, 0.5], [0.6 * k, 0.62], [0.62 * k, 0.8], [0.75 * k, 0.9], [0.75 * k, 1]]
  : [[0, 0], [0.15 * k, 0.2], [0.5 * k, 0.55], [0.55 * k, 1]]), [0, 1], [-0.4, 1, undefined, -0.04]], { caps: false });
def('cornice', cornice(1, true));
def('corniceS', cornice(0.5, true));
def('corniceL', cornice(1.8, true));
def('band', m => ring(m, [[0, 0], [0.12, 0.15], [0.12, 0.85], [0, 1]], { caps: false }));
def('bandW', m => ring(m, [[0, 0], [0.3, 0.1], [0.3, 0.9], [0, 1]], { caps: false }));
def('ledge', cornice(0.6, false));
def('plinth', m => ring(m, [[0.25, 0], [0.25, 0.8], [0, 1]], { caps: false }));
def('parapet', m => { // wall 0.3 thick inside the outline, with coping
  const t = 0.3;
  const C = [[-1, 1], [1, 1], [1, -1], [-1, -1]], N = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const v = (c, o, y, f = 0) => [c[0] * 0.5, y, c[1] * 0.5, c[0] * o, f, c[1] * o];
  for (let k = 0; k < 4; k++) {
    const A = C[k], B = C[(k + 1) % 4], n = [N[k][0], 0, N[k][1]], ni = n.map(x => -x);
    m.set(SL_A); poly(m, [v(A, 0, 0), v(B, 0, 0), v(B, 0, 1, -0.1), v(A, 0, 1, -0.1)], n);
    m.ao = 0.7; poly(m, [v(A, -t, 0), v(B, -t, 0), v(B, -t, 1, -0.1), v(A, -t, 1, -0.1)], ni);
    m.set(SL_B, 1, 0.5);
    poly(m, [v(A, 0.05, 1, -0.1), v(B, 0.05, 1, -0.1), v(B, 0.05, 1), v(A, 0.05, 1)], n);
    poly(m, [v(A, -t - 0.05, 1, -0.1), v(B, -t - 0.05, 1, -0.1), v(B, -t - 0.05, 1), v(A, -t - 0.05, 1)], ni);
    m.wear = 0; poly(m, [v(A, 0.05, 1), v(B, 0.05, 1), v(B, -t - 0.05, 1), v(A, -t - 0.05, 1)], [0, 1, 0]);
  }
});

// straight mouldings on a wall
def('wcrown', m => moulding(m, [[0, 0], [0.15, 0.1], [0.2, 0.35], [0.4, 0.45], [0.85, 0.65], [1, 0.8], [1, 1], [0, 1]]));
def('wband', m => moulding(m, [[0, 0], [1, 0.25], [1, 0.75], [0, 1]]));
def('bracket', m => moulding(m, [[0, 0], [0.25, 0.05], [0.4, 0.4], [0.9, 0.7], [1, 0.8], [1, 1], [0, 1]]));
def('dentils', m => { m.ref = [4, 0.3, 0.3]; for (let i = 0; i < 12; i++) { const x = -2 + (i + 0.25) / 3; m.box(x, 0, 0, x + 0.17, 0.3, 0.3, 'zY'); } });
def('pediment', m => { // triangular hood on a wall
  m.extrude([[-0.5, 0], [0.5, 0], [0, 1]], 0, 1, { caps: 'f' });
});
def('hood', m => { // segmental hood
  const p = [[-0.5, 0], [0.5, 0]]; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI; p.push([Math.cos(a) * 0.5, 0.2 + Math.sin(a) * 0.8]); } m.extrude(p, 0, 1, { caps: 'f' });
});

// ---------------------------------------------------------------- window bays
def('cell', m => { cell(m); }, { cap: 2048 });
def('cellS', m => { const { X, Y, blk } = cell(m); m.set(SL_B); blk(X(-1, -0.1), X(1, 0.1), Y(1, -0.14), Y(1, 0), 0.1); }, { cap: 2048 });
def('cellL', m => { const { X, Y, blk } = cell(m); m.set(SL_B); blk(X(-1, -0.1), X(1, 0.1), Y(1, -0.14), Y(1, 0), 0.1); blk(X(-1, -0.12), X(1, 0.12), Y(2, 0), Y(2, 0.24), 0.05); blk(X(-1, -0.16), X(1, 0.16), Y(2, 0.24), Y(2, 0.32), 0.12); }, { cap: 2048 });
def('cellF', m => { const { X, Y, blk } = cell(m); m.set(SL_B); // full architrave
  blk(X(-1, -0.16), X(-1, 0), Y(1), Y(2), 0.06); blk(X(1, 0), X(1, 0.16), Y(1), Y(2), 0.06); blk(X(-1, -0.16), X(1, 0.16), Y(2), Y(2, 0.18), 0.06);
  blk(X(-1, -0.24), X(1, 0.24), Y(2, 0.18), Y(2, 0.3), 0.18); blk(X(-1, -0.22), X(1, 0.22), Y(1, -0.16), Y(1), 0.14); }, { cap: 1024 });
def('cellK', m => { const { X, Y, blk } = cell(m); m.set(SL_B); // keystone
  blk(X(-1, -0.08), X(1, 0.08), Y(1, -0.12), Y(1), 0.08); blk(X(-1, -0.1), X(1, 0.1), Y(2), Y(2, 0.28), 0.03); blk([0, -0.13, 0], [0, 0.13, 0], Y(2, -0.06), Y(2, 0.38), 0.1); }, { cap: 1024 });
def('cellM', m => { const { X, Y, v, rect } = cell(m); m.set(SL_B); // mullion and transom in relief
  rect([0, -0.04, 0], [0, 0.04, 0], Y(1), Y(2), -0.8);
  poly(m, [v([0, -0.04, 0], Y(1), -1), v([0, -0.04, 0], Y(2), -1), v([0, -0.04, 0], Y(2), -0.8), v([0, -0.04, 0], Y(1), -0.8)], [-1, 0, 0]);
  poly(m, [v([0, 0.04, 0], Y(1), -1), v([0, 0.04, 0], Y(2), -1), v([0, 0.04, 0], Y(2), -0.8), v([0, 0.04, 0], Y(1), -0.8)], [1, 0, 0]);
  const T = c => [0, c, 0.35, 0.65]; rect(X(-1), X(1), T(-0.04), T(0.04), -0.82); }, { cap: 1024 });

// ---------------------------------------------------------------- openings and ornament
def('arch', m => archWall(m));
def('archP', m => archWall(m, { w: 0.34, spring: 0.5, top: 0.92, pointed: true, n: 10 }));
def('archRing', m => { // moulded half ring on a wall
  const n = 12; for (let i = 0; i < n; i++) {
    const a = i / n * PI, b = (i + 1) / n * PI, P = (t, r, z) => [Math.cos(t) * r * 0.5, Math.sin(t) * r, z];
    m.quad(P(a, 1, 1), P(b, 1, 1), P(b, 0.78, 1), P(a, 0.78, 1), [0, 0, 1]);
    const mid = (a + b) / 2; m.quadOut(P(a, 1, 0), P(b, 1, 0), P(b, 1, 1), P(a, 1, 1), [Math.cos(mid), Math.sin(mid), 0]);
    m.quadOut(P(a, 0.78, 0), P(b, 0.78, 0), P(b, 0.78, 1), P(a, 0.78, 1), [-Math.cos(mid), -Math.sin(mid), 0]);
  }
});
def('column', m => { m.ref = [1, 6, 1];
  m.cbox(0, 0, 0, 1, 0.3, 1, 'y');
  m.lathe([[0.46, 0.3], [0.48, 0.4], [0.4, 0.5], [0.42, 0.58], [0.36, 0.66], [0.35, 3], [0.3, 5.3], [0.34, 5.36], [0.31, 5.42], [0.36, 5.55], [0.48, 5.75]], 12);
  m.cbox(0, 5.75, 0, 1, 0.25, 1); });
def('columnS', m => { m.ref = [1, 6, 1]; m.cbox(0, 0, 0, 1, 0.4, 1, 'y'); m.cyl(0, 0.4, 0, 0.38, 0.32, 5.2, 8, ''); m.cbox(0, 5.6, 0, 1, 0.4, 1); });
def('baluster', m => { m.ref = [2, 1, 0.25]; // 2 m of balustrade
  m.box(-1, 0, -0.12, 1, 0.15, 0.12, 'y'); m.box(-1, 0.85, -0.14, 1, 1, 0.14);
  for (let i = 0; i < 7; i++) m.lathe([[0.06, 0.15], [0.09, 0.4], [0.04, 0.65], [0.06, 0.85]], 5, { x: -1 + (i + 0.5) * 2 / 7 }); });
def('finial', m => m.lathe([[0.5, 0], [0.5, 0.1], [0.25, 0.18], [0.4, 0.3], [0.25, 0.42], [0.1, 0.5], [0.06, 0.8], [0, 1]], 8));
def('pinnacle', m => { m.ref = [1, 5, 1]; m.cbox(0, 0, 0, 1, 1.6, 1, 'y'); m.cbox(0, 1.6, 0, 1.15, 0.2, 1.15);
  m.lathe([[0.7, 1.8], [0.08, 4.6], [0.16, 4.7], [0, 5]], 4, { flat: true, a0: PI / 4, a1: PI * 2 + PI / 4 });
  for (let i = 0; i < 4; i++) { m.at(0, 0, 0, i * PI / 2); m.extrude([[-0.4, 1.8], [0.4, 1.8], [0, 2.7]], 0.3, 0.5, { caps: 'f' }); m.pop(); } });
def('urn', m => { m.ref = [0.6, 1.2, 0.6]; m.cbox(0, 0, 0, 0.5, 0.3, 0.5, 'y'); m.lathe([[0.15, 0.3], [0.08, 0.42], [0.26, 0.65], [0.28, 0.85], [0.18, 0.95], [0.22, 1.0], [0.05, 1.1], [0, 1.2]], 8); });
def('obelisk', m => { m.lathe([[0.7071, 0], [0.45, 0.8], [0, 1]], 4, { flat: true, a0: PI / 4, a1: PI * 2 + PI / 4 }); });
def('steps', m => { m.ref = [1, 1, 1]; const p = [[0, 0], [1, 0]]; for (let i = 0; i < 5; i++) { p.push([1 - i / 5, (i + 1) / 5], [1 - (i + 1) / 5, (i + 1) / 5]); } m.extrudeX(p, -0.5, 0.5); });
def('ziggurat', m => { // stepped deco crest on a wall
  m.extrude([[-0.5, 0], [0.5, 0], [0.5, 0.3], [0.36, 0.3], [0.36, 0.55], [0.22, 0.55], [0.22, 0.8], [0.1, 0.8], [0.1, 1], [-0.1, 1], [-0.1, 0.8], [-0.22, 0.8], [-0.22, 0.55], [-0.36, 0.55], [-0.36, 0.3], [-0.5, 0.3]], 0, 1); });
def('stepgable', m => { const p = [[-0.5, 0], [0.5, 0]], n = 5; for (let i = 0; i < n; i++) { const x = 0.5 - i * 0.09, y = (i + 1) / n; p.push([x, y], [i === n - 1 ? 0 : x - 0.09, y]); }
  const q = p.slice(2, -1).reverse().map(([x, y]) => [-x, y]); m.extrude([...p, ...q], -0.5, 0.5); });
def('fan', m => { // sunburst crest
  const n = 9; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * PI, w = PI / n * 0.42, r = i % 2 ? 0.8 : 1;
    const P = (t, k) => [Math.cos(t) * k * 0.5, Math.sin(t) * k]; m.set(i % 2 ? SL_B : SL_A); m.extrude([P(a - w, 0.15), P(a - w * 0.7, r), P(a + w * 0.7, r), P(a + w, 0.15)], -0.5 + (i % 2) * 0.2, 0.5 - (i % 2) * 0.2); } });
def('buttress', m => m.extrudeX([[0, 0], [1, 0], [1, 0.45], [0.6, 0.55], [0.6, 0.85], [0, 1]], -0.5, 0.5));
def('flyer', m => { m.ref = [0.5, 4, 4]; const p = [[0, 4], [4, 1.2], [4, 0]]; for (let i = 0; i <= 6; i++) { const t = i / 6; p.push([4 - t * 4 - 0.001, 0.2 + 3.0 * Math.sin(t * PI / 2)]); } m.extrudeX(p, -0.25, 0.25); });
def('merlons', m => { m.ref = [4, 1, 0.4]; for (let i = 0; i < 4; i++) m.cbox(-1.5 + i, 0, 0, 0.55, 1, 0.4, 'y'); });
def('quoins', m => { m.ref = [1, 3.4, 1]; // alternating blocks wrapping a corner at the origin; building lies toward -x,-z
  for (let i = 0; i < 8; i++) { const y = i * 0.425, a = i % 2 ? 0.6 : 0.35, b = i % 2 ? 0.35 : 0.6; m.box(-a, y + 0.02, -b, 0.04, y + 0.405, 0.04, 'xz'); } });

// ---------------------------------------------------------------- crowns
def('spireDeco', m => { m.ref = [10, 30, 10]; // tiered needle
  let y = 0; const tiers = [[5, 5], [4, 4.5], [3.1, 4], [2.3, 3.5], [1.6, 3]];
  tiers.forEach(([r, h], i) => { m.set(SL_A); m.lathe([[r, y], [r * 0.94, y + h], [0, y + h]], 8, { flat: true, a0: PI / 8, a1: PI * 2 + PI / 8 });
    m.set(i % 2 ? SL_GLOW : SL_B); for (let k = 0; k < 8; k++) { m.at(0, y, 0, k * PI / 4); m.extrude([[-r * 0.22, h * 0.15], [r * 0.22, h * 0.15], [0, h * 0.85]], r * 0.86, r * 0.93, { caps: 'f' }); m.pop(); }
    y += h; });
  m.set(SL_B); m.lathe([[1.0, y], [0.5, y + 3], [0.08, 30], [0, 30]], 8, { flat: true }); });
def('spireGoth', m => { m.ref = [8, 28, 8];
  m.lathe([[4, 0], [4, 6], [4.3, 6.2], [4.3, 6.8], [3.6, 7]], 8, { flat: true, a0: PI / 8, a1: PI * 2 + PI / 8 });
  m.lathe([[3.6, 7], [2.2, 13], [1.0, 20], [0.15, 26]], 8, { flat: true, a0: PI / 8, a1: PI * 2 + PI / 8 });
  for (let k = 0; k < 8; k++) { m.at(0, 0, 0, k * PI / 4); m.set(SL_DARK); m.extrude([[-0.7, 1], [0.7, 1], [0.7, 4], [0, 5.3], [-0.7, 4]], 3.6, 3.75, { caps: 'f' });
    m.set(SL_B); m.extrude([[-1.1, 6.8], [1.1, 6.8], [0, 11]], 2.6, 3.5, { caps: 'f' }); m.pop();
    m.at(0, 0, 0, k * PI / 4 + PI / 8); m.set(SL_B); m.lathe([[0.4, 6.8], [0.4, 8.5], [0, 11.5]], 4, { z: 4, flat: true }); m.pop(); }
  m.set(SL_BRASS); m.lathe([[0.15, 25.5], [0.45, 26.2], [0.1, 26.8], [0, 28]], 6); });
def('cupola', m => { m.ref = [8, 12, 8];
  m.lathe([[4, 0], [4, 1], [3.6, 1.2], [3.6, 5], [4, 5.3], [4, 5.8], [3.6, 6]], 16);
  for (let k = 0; k < 8; k++) { m.at(0, 0, 0, k * PI / 4); m.set(SL_GLOW); m.box(-0.5, 2, 3.5, 0.5, 4.4, 3.66, 'zy'); m.set(SL_A); m.pop(); m.at(0, 0, 0, k * PI / 4 + PI / 8); m.cyl(0, 1.2, 3.75, 0.2, 0.18, 3.9, 6, ''); m.pop(); }
  m.set(SL_B); const p = []; for (let i = 0; i <= 7; i++) { const a = i / 7 * 1.35; p.push([Math.cos(a) * 3.6, 6 + Math.sin(a) * 3.8]); } m.lathe(p, 16, { crease: -1 });
  m.set(SL_A); m.cyl(0, 9.6, 0, 0.8, 0.8, 1.2, 8); m.set(SL_B); m.lathe([[1, 10.8], [0.1, 11.5], [0, 12]], 8); });
def('mast', m => { m.ref = [2, 16, 2]; m.set(SL_IRON);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, b = a + PI / 2, P = (t, y) => { const r = 1.3 * (1 - y / 13) + 0.12; return [Math.cos(t) * r, y, Math.sin(t) * r]; };
    m.beam(P(a, 0), P(a, 12), 0.1); for (let y = 0; y < 12; y += 3) { m.beam(P(a, y), P(b, y + 3), 0.06); m.beam(P(a, y + 3), P(b, y + 3), 0.06); } }
  m.cyl(0, 12, 0, 0.08, 0.03, 3.6, 5, ''); m.set(SL_GLOW); m.ball(0, 15.75, 0, 0.25, 6, 4); });
def('lantern', m => { m.ref = [4, 6, 4]; // glowing deco lantern
  m.cbox(0, 0, 0, 4, 0.6, 4, 'y'); m.set(SL_GLOW); m.cbox(0, 0.6, 0, 3, 3.4, 3, 'yY'); m.set(SL_A);
  for (const x of [-1.6, -0.55, 0.55, 1.6]) for (const s of [-1, 1]) { m.cbox(x, 0.6, s * 1.6, 0.3, 3.4, 0.3, 'yY'); if (Math.abs(x) < 1) m.cbox(s * 1.6, 0.6, x, 0.3, 3.4, 0.3, 'yY'); }
  m.cbox(0, 4, 0, 3.8, 0.5, 3.8); m.cbox(0, 4.5, 0, 2.8, 0.6, 2.8, 'y'); m.set(SL_B); m.lathe([[1.6, 5.1], [0, 6]], 4, { flat: true, a0: PI / 4, a1: PI * 2 + PI / 4 }); });
def('stack', m => { m.ref = [4, 30, 4]; // factory chimney
  const r = y => 2 - 0.8 * y / 30; const p = [[2.3, 0], [2.3, 3], [r(3.5), 3.5]];
  for (let y = 6; y < 27; y += 5) p.push([r(y), y, SL_IRON], [r(y + 0.35), y + 0.35, SL_A]);
  p.push([r(27), 27], [r(27) + 0.25, 27.6], [r(27) + 0.3, 28.6], [r(27) + 0.1, 28.8], [r(27) + 0.1, 30], [r(27) - 0.25, 30, SL_DARK], [r(27) - 0.3, 27, SL_DARK], [0, 27]);
  m.lathe(p, 12); });

// ---------------------------------------------------------------- life on roofs and walls
def('wtank', m => { m.ref = [4, 8, 4];
  m.set(SL_IRON);
  for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]]) m.beam([x, 0, z], [x, 3, z], 0.16);
  for (let i = 0; i < 4; i++) { m.at(0, 0, 0, i * PI / 2); m.beam([-1.3, 0.2, 1.3], [1.3, 2.8, 1.3], 0.06); m.beam([1.3, 0.2, 1.3], [-1.3, 2.8, 1.3], 0.06); m.beam([-1.3, 1.5, 1.3], [1.3, 1.5, 1.3], 0.08); m.pop(); }
  m.cyl(0, 0, 0, 0.15, 0.15, 3, 6, '');
  m.set(SL_WOOD); m.cbox(0, 2.9, 0, 3.6, 0.2, 3.6);
  m.set(SL_A); m.lathe([[1.9, 3.1], [1.8, 6.6]], 16);
  m.set(SL_IRON); for (const y of [3.4, 3.9, 4.5, 5.2, 6.0]) { const r = 1.9 - 0.1 * (y - 3.1) / 3.5 + 0.025; m.lathe([[r, y], [r, y + 0.06]], 16); }
  m.beam([0.6, 0, 2.0], [0.6, 6.8, 1.95], 0.04); m.beam([1.0, 0, 1.85], [1.0, 6.8, 1.8], 0.04);
  for (let y = 0.4; y < 6.6; y += 0.45) m.beam([0.6, y, 1.98], [1.0, y, 1.83], 0.03);
  m.set(SL_B); m.lathe([[2.05, 6.55], [0.1, 7.7], [0.12, 7.8], [0, 8]], 16); m.lathe([[0, 6.55], [2.05, 6.55]], 16); });
def('wtankLo', m => { m.ref = [4, 8, 4]; m.set(SL_IRON); for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]]) m.cbox(x, 0, z, 0.25, 3, 0.25, 'yY');
  m.set(SL_A); m.lathe([[0, 3.1], [1.9, 3.1], [1.8, 6.6]], 8); m.set(SL_B); m.lathe([[2.05, 6.55], [0, 7.9]], 8); }, { shadow: true });
def('chimney', m => { m.ref = [1.6, 2.4, 0.8];
  m.cbox(0, 0, 0, 1.5, 1.7, 0.7, 'y'); m.set(SL_B); m.cbox(0, 1.7, 0, 1.7, 0.18, 0.9); m.cbox(0, 1.5, 0, 1.6, 0.1, 0.8);
  m.set(SL_RUST); for (const x of [-0.45, 0, 0.45]) m.lathe([[0.15, 1.88], [0.11, 2.3], [0.14, 2.32], [0.14, 2.4], [0.09, 2.4]], 8, { x }); });
def('chimneyLo', m => { m.ref = [1.6, 2.4, 0.8]; m.cbox(0, 0, 0, 1.5, 1.9, 0.7, 'y'); m.set(SL_B); m.cbox(0, 1.9, 0, 1.1, 0.4, 0.3, 'y'); });
def('vent', m => { m.ref = [0.6, 1.4, 0.6]; m.set(SL_A); m.lathe([[0.14, 0], [0.14, 1.0], [0.3, 1.05], [0.3, 1.15], [0, 1.4]], 8); });
def('ventbox', m => { m.ref = [1.6, 1.2, 1.2]; m.bbox(-0.8, 0, -0.6, 0.8, 1.0, 0.6, 0.04, 'y'); m.set(SL_DARK); for (let i = 0; i < 5; i++) m.box(-0.6, 0.2 + i * 0.14, 0.6, 0.6, 0.27 + i * 0.14, 0.62, 'z');
  m.set(SL_B); m.cyl(0, 1.0, 0, 0.4, 0.4, 0.2, 10); });
def('turbine', m => { m.ref = [0.8, 1.2, 0.8]; m.cyl(0, 0, 0, 0.2, 0.2, 0.6, 8, ''); m.lathe([[0.2, 0.6], [0.38, 0.75], [0.4, 0.95], [0.25, 1.15], [0, 1.2]], 10, { flat: true }); });
def('hut', m => { m.ref = [3, 3, 3.4]; // stair bulkhead
  m.extrudeX([[-1.7, 0], [1.7, 0], [1.7, 2.6], [-1.7, 3.0]], -1.5, 1.5);
  m.set(SL_B); m.at(0, 2.8, 0, 0, Math.atan2(0.4, 3.4)); m.box(-1.65, 0, -1.9, 1.65, 0.12, 1.9); m.pop();
  m.set(SL_IRON); m.box(-0.5, 0, 1.7, 0.5, 2.1, 1.75, 'zy'); m.set(SL_GLOW); m.box(-0.1, 2.25, 1.7, 0.1, 2.4, 1.85, 'z'); });
def('skylight', m => { m.ref = [3, 1.2, 2]; m.cbox(0, 0, 0, 3, 0.4, 2, 'y');
  m.set(SL_GLOW, 1, 0, 5); m.quad([-1.5, 0.4, 1], [1.5, 0.4, 1], [1.5, 1.2, 0], [-1.5, 1.2, 0]); m.quad([1.5, 0.4, -1], [-1.5, 0.4, -1], [-1.5, 1.2, 0], [1.5, 1.2, 0]);
  m.face([1.5, 0.4, 1], [1.5, 0.4, -1], [1.5, 1.2, 0]); m.face([-1.5, 0.4, -1], [-1.5, 0.4, 1], [-1.5, 1.2, 0]);
  m.set(SL_IRON); for (let i = 0; i <= 5; i++) { const x = -1.5 + i * 0.6; m.beam([x, 0.4, 1.01], [x, 1.21, 0], 0.05); m.beam([x, 0.4, -1.01], [x, 1.21, 0], 0.05); } m.beam([-1.5, 1.21, 0], [1.5, 1.21, 0], 0.07); });
def('sawtooth', m => { // one north light; glazing faces +z in slot glow
  m.quad([-0.5, 0, -0.5], [-0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 0, -0.5]); m.face([0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, 0.5]); m.face([-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0.5]);
  m.set(SL_FRONT); m.quad([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5], [0, 0, 1]); });
def('dormer', m => { m.ref = [1.8, 2.4, 2];
  m.box(-0.8, 0, -1, 0.8, 1.6, 0.8, 'yzY'); m.set(SL_GLOW); m.box(-0.5, 0.3, 0.8, 0.5, 1.4, 0.82, 'z');
  m.set(SL_B); m.box(-0.04, 0.3, 0.8, 0.04, 1.4, 0.86, 'z'); m.box(-0.5, 0.82, 0.8, 0.5, 0.88, 0.86, 'z');
  m.extrude([[-1.0, 1.55], [1.0, 1.55], [0, 2.4]], -1, 1.0); });
def('antenna', m => { m.ref = [1.5, 4, 1.5]; m.set(SL_IRON); m.beam([0, 0, 0], [0, 4, 0], 0.05); for (let i = 0; i < 4; i++) m.beam([-0.7 + i * 0.12, 2.6 + i * 0.4, 0], [0.7 - i * 0.12, 2.6 + i * 0.4, 0], 0.03);
  m.beam([0, 0, 0.6], [0, 1.2, 0], 0.03); m.beam([0.5, 0, -0.4], [0, 1.2, 0], 0.03); m.beam([-0.5, 0, -0.4], [0, 1.2, 0], 0.03); }, { shadow: false });
def('pipes', m => { m.ref = [6, 0.8, 1]; for (const [z, r] of [[-0.3, 0.12], [0, 0.08], [0.25, 0.1]]) { m.rod([-3, 0.5, z], [3, 0.5, z], r, 6); }
  m.rod([3, 0.5, -0.3], [3, 0, -0.3], 0.12); m.rod([-3, 0.5, 0.25], [-3, 0, 0.25], 0.1); m.set(SL_IRON); for (const x of [-2, 0, 2]) m.cbox(x, 0, 0, 0.1, 0.42, 0.9, 'y'); });
def('duct', m => { m.ref = [5, 1, 1]; m.box(-2.5, 0.3, -0.4, 2, 0.9, 0.4); m.box(1.4, 0, -0.4, 2, 0.3, 0.4, 'yY'); m.box(-2.5, 0, -0.4, -1.9, 0.3, 0.4, 'yY'); m.set(SL_B); for (let x = -2; x <= 1.5; x += 1.15) m.box(x, 0.27, -0.43, x + 0.06, 0.93, 0.43); });
def('laundry', m => { m.ref = [6, 2.2, 0.5]; m.set(SL_IRON); m.beam([-3, 0, 0], [-3, 2.2, 0], 0.06); m.beam([3, 0, 0], [3, 2.2, 0], 0.06); m.beam([-3, 2.1, 0], [3, 2.1, 0], 0.015);
  [[-2.4, 1.0, 1.1, SL_WHITE], [-1.1, 0.6, 0.7, SL_A], [-0.2, 0.7, 0.8, SL_B], [0.9, 1.2, 1.0, SL_WHITE], [2.2, 0.5, 0.6, 14]].forEach(([x, w, h, s]) => { m.set(s); m.box(x - w / 2, 2.1 - h, -0.01, x + w / 2, 2.1, 0.01, 'xXyY'); }); });
def('billframe', m => { m.ref = [10, 7, 2.5]; // scaffold behind a roof sign; board plane at z = +1.25*0.2
  m.set(SL_IRON);
  for (let i = 0; i <= 5; i++) { const x = -5 + i * 2; m.beam([x, 0, 0.4], [x, 7, 0.4], 0.12); m.beam([x, 0, -1.25], [x, 5.5, 0.4], 0.1); m.beam([x, 2.2, -0.6], [x, 2.2, 0.4], 0.08);
    if (i < 5) { m.beam([x, 2.4, 0.4], [x + 2, 4.6, 0.4], 0.06); m.beam([x, 0.2, 0.4], [x + 2, 2.2, 0.4], 0.06); } }
  for (const y of [2.4, 4.6, 6.9]) m.beam([-5, y, 0.4], [5, y, 0.4], 0.1);
  m.box(-5, 2.0, 0.4, 5, 2.08, 1.25);
  for (const x of [-3.5, 0, 3.5]) { m.beam([x, 2.05, 1.2], [x, 2.5, 1.25], 0.04); m.set(SL_GLOW); m.cbox(x, 2.45, 1.2, 0.4, 0.12, 0.15); m.set(SL_IRON); } });

// fire escape for one storey: 4.4 wide, 3.4 high, 1.2 deep
function escape(m, lo, last) {
  m.ref = [4.4, 3.4, 1.2]; m.set(SL_IRON);
  const W = 2.2, D = 1.2;
  if (lo) { m.box(-W, 0, 0, W, 0.06, D); m.box(-W, 0.95, D - 0.04, W, 1.0, D, 'yY'); for (let i = 0; i <= 5; i++) { const x = -W + i * 4.4 / 5; m.quad([x - 0.03, 0, D], [x + 0.03, 0, D], [x + 0.03, 1, D], [x - 0.03, 1, D], [0, 0, 1]); }
    m.box(-W, 0.95, 0, -W + 0.04, 1, D, 'yY'); m.box(W - 0.04, 0.95, 0, W, 1, D, 'yY');
    if (!last) m.quad([-1.4, 0, 0.3], [1.4, 3.4, 0.3], [1.4, 3.4, 0.9], [-1.4, 0, 0.9]), m.quad([-1.4, 0, 0.9], [1.4, 3.4, 0.9], [1.4, 3.4, 0.3], [-1.4, 0, 0.3]);
    return; }
  // slatted deck
  m.box(-W, -0.08, D - 0.05, W, 0.02, D); m.box(-W, -0.08, 0, W, 0.02, 0.05); m.box(-W, -0.08, 0, -W + 0.05, 0.02, D); m.box(W - 0.05, -0.08, 0, W, 0.02, D);
  for (let i = 0; i < 9; i++) { const z = 0.12 + i * 0.125; if (z > 0.3 && z < 0.95) { m.box(-W, -0.02, z, -1.5, 0, z + 0.06, 'xXy'); m.box(1.0, -0.02, z, W, 0, z + 0.06, 'xXy'); } else m.box(-W, -0.02, z, W, 0, z + 0.06, 'xXy'); }
  m.box(-W, 0.98, D - 0.04, W, 1.02, D); m.box(-W, 0.5, D - 0.03, W, 0.53, D, 'xX');
  for (const s of [-1, 1]) { m.box(s * W - 0.02, 0.98, 0, s * W + 0.02, 1.02, D); for (let i = 1; i < 6; i++) m.box(s * W - 0.012, 0, i * 0.2, s * W + 0.012, 1, i * 0.2 + 0.024, 'yY'); m.beam([s * 1.8, -0.9, 0], [s * 1.8, -0.05, 1.1], 0.05); }
  for (let i = 0; i <= 22; i++) { const x = -W + i * 0.2; m.box(x - 0.012, 0, D - 0.03, x + 0.012, 1, D - 0.006, 'yYz'); }
  if (!last) {
    for (const z of [0.35, 0.9]) { m.beam([-1.5, 0, z], [1.3, 3.4, z], 0.04, 0.16); }
    m.beam([-1.5, 0.9, 0.92], [1.3, 4.3, 0.92], 0.035);
    for (let i = 1; i < 14; i++) { const t = i / 14, x = -1.5 + 2.8 * t, y = 3.4 * t; m.box(x - 0.1, y - 0.02, 0.35, x + 0.1, y, 0.9, 'zZ'); }
  } else { for (const x of [1.5, 1.95]) { m.beam([x, 0, 0.15], [x, 4.6, 0.15], 0.04); m.beam([x, 4.6, 0.15], [x, 4.6, -0.6], 0.04); m.beam([x, 4.6, -0.6], [x, 3.6, -0.6], 0.04); }
    for (let y = 0.3; y < 4.5; y += 0.32) m.box(1.5, y, 0.14, 1.95, y + 0.025, 0.165, 'xX'); }
}
def('escape', m => escape(m, false, false));
def('escapeTop', m => escape(m, false, true));
def('escapeLo', m => escape(m, true, false));
def('ladder', m => { m.ref = [0.5, 3, 0.1]; m.set(SL_IRON); for (const x of [-0.22, 0.22]) m.box(x - 0.02, 0, 0.05, x + 0.02, 3, 0.09, 'yY'); for (let y = 0.2; y < 3; y += 0.3) m.box(-0.22, y, 0.06, 0.22, y + 0.025, 0.08, 'xX'); });
def('rail', m => { m.ref = [3, 1.05, 0.1]; m.set(SL_IRON); m.box(-1.5, 1.0, -0.03, 1.5, 1.05, 0.03); m.box(-1.5, 0.1, -0.015, 1.5, 0.14, 0.015, 'xX');
  for (let i = 0; i <= 20; i++) { const x = -1.5 + i * 0.15, t = i % 10 ? 0.012 : 0.03; m.box(x - t, i % 10 ? 0.1 : 0, -t, x + t, 1, t, 'yY'); } });
def('balcony', m => { m.ref = [3, 1.1, 1.1]; m.set(SL_A); m.bbox(-1.5, -0.18, 0, 1.5, 0, 1.1, 0.03, 'z');
  for (const x of [-1.1, 1.1]) m.extrudeX([[0, -0.7], [0.15, -0.7], [0.9, -0.18], [0, -0.18]], x - 0.1, x + 0.1);
  m.set(SL_IRON); m.box(-1.48, 1.0, 1.04, 1.48, 1.05, 1.09); m.box(-1.48, 0.12, 1.05, 1.48, 0.15, 1.08, 'xX');
  for (let i = 0; i <= 20; i++) { const x = -1.46 + i * 0.146; m.box(x - 0.012, 0, 1.055, x + 0.012, 1, 1.078, 'yY'); }
  for (const s of [-1, 1]) { m.box(s * 1.46 - 0.025, 1.0, 0, s * 1.46 + 0.025, 1.05, 1.05); for (let i = 1; i < 7; i++) m.box(s * 1.46 - 0.012, 0, i * 0.15, s * 1.46 + 0.012, 1, i * 0.15 + 0.024, 'yY'); } });
def('balconyLo', m => { m.ref = [3, 1.1, 1.1]; m.box(-1.5, -0.18, 0, 1.5, 0, 1.1, 'z'); m.set(SL_IRON); m.box(-1.48, 0.95, 1.03, 1.48, 1.05, 1.09, 'xX'); for (let i = 0; i <= 8; i++) { const x = -1.48 + i * 0.365; m.quad([x, 0, 1.07], [x + 0.04, 0, 1.07], [x + 0.04, 1, 1.07], [x, 1, 1.07], [0, 0, 1]); }
  for (const s of [-1, 1]) m.box(s * 1.46 - 0.03, 0.95, 0, s * 1.46 + 0.03, 1.05, 1.05, 'zZ'); });
def('oriel', m => { m.ref = [3.2, 3.4, 0.9]; // canted bay window, one storey; glazing uses the front slot
  const P = [[-1.6, 0], [-1.0, 0.9], [1.0, 0.9], [1.6, 0]];
  for (let i = 0; i < 3; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1];
    const seg = (y0, y1, s, k = 0) => { m.set(s); const nx = -(bz - az), nz = bx - ax, l = Math.hypot(nx, nz); const o = [nx / l * k, nz / l * k];
      m.quad([ax + o[0], y0, az + o[1]], [bx + o[0], y0, bz + o[1]], [bx + o[0], y1, bz + o[1]], [ax + o[0], y1, az + o[1]], [nx / l, 0, nz / l]); };
    seg(0, 0.9, SL_A); seg(0.9, 2.8, SL_GLOW); seg(2.8, 3.4, SL_A); seg(0.82, 0.92, SL_B, 0.05); seg(3.25, 3.4, SL_B, 0.06);
    m.set(SL_B); const n = i === 1 ? 3 : 1; for (let j = 0; j <= n; j++) { const t = j / n; m.cbox(ax + (bx - ax) * t, 0.9, az + (bz - az) * t, 0.09, 1.9, 0.09, 'yY'); }
    m.beam([ax, 2.3, az], [bx, 2.3, bz], 0.07); } });
def('orielCap', m => { m.ref = [3.2, 1, 0.9]; m.extrudeY([[-1.7, 0], [-1.05, 1.0], [1.05, 1.0], [1.7, 0]], 0, 0.25);
  const A = [[-1.7, 0.25, 0], [-1.05, 0.25, 1.0], [1.05, 0.25, 1.0], [1.7, 0.25, 0]], T = [[-1.2, 1, 0], [-0.9, 1, 0.05], [0.9, 1, 0.05], [1.2, 1, 0]];
  m.set(SL_B); for (let i = 0; i < 3; i++) m.quad(A[i], A[i + 1], T[i + 1], T[i]); });
def('orielFoot', m => { m.ref = [3.2, 1, 0.9]; const A = [[-1.6, 1, 0], [-1.0, 1, 0.9], [1.0, 1, 0.9], [1.6, 1, 0]], T = [[-1.3, 0, 0], [-0.9, 0, 0.05], [0.9, 0, 0.05], [1.3, 0, 0]];
  for (let i = 0; i < 3; i++) m.quad(T[i], T[i + 1], A[i + 1], A[i]); });
def('awning', m => { m.ref = [3, 1.2, 1.4];
  const top = [[-1.5, 0.25, 1.4], [1.5, 0.25, 1.4], [1.5, 1.2, 0], [-1.5, 1.2, 0]];
  m.quad(...top); m.quad(top[1], top[0], top[3], top[2]);
  for (const s of [-1, 1]) { m.triOut([s * 1.5, 0.25, 1.4], [s * 1.5, 0.25, 0], [s * 1.5, 1.2, 0], [s, 0, 0]); m.triOut([s * 1.5, 0.25, 1.4], [s * 1.5, 0.25, 0], [s * 1.5, 1.2, 0], [-s, 0, 0]); }
  for (const [z, s] of [[1.4, 1], [1.395, -1]]) { const i = m.nv; m.aux = 1; const xs = s > 0 ? [-1.5, 1.5] : [1.5, -1.5];
    m.v(xs[0], 0, z, 0, 0, s); m.v(xs[1], 0, z, 0, 0, s); m.aux = 2; m.v(xs[1], 0.25, z, 0, 0, s); m.v(xs[0], 0.25, z, 0, 0, s); m.quadI(i, i + 1, i + 2, i + 3); m.aux = 0; } }, { cut: true });
def('canopy', m => { m.ref = [5, 2.4, 2.6]; // marquee hung on tie rods; underside lit
  m.set(SL_A); m.box(-2.5, 0, 0, 2.5, 0.6, 2.6, 'zyxXZ');
  m.set(SL_FRONT); m.box(-2.5, 0, 0, 2.5, 0.6, 2.6, 'zyY');
  m.set(SL_GLOW); m.box(-2.5, 0.02, 0, 2.5, 0.6, 2.6, 'zxXZY');
  m.set(SL_IRON); for (const x of [-2.2, 2.2]) m.beam([x, 0.6, 2.4], [x, 2.4, 0], 0.04); });
def('downpipe', m => { m.ref = [0.2, 3.4, 0.2]; m.set(SL_IRON); m.cyl(0, 0, 0.12, 0.06, 0.06, 3.4, 6, ''); m.cbox(0, 1.5, 0.1, 0.16, 0.05, 0.2, 'z'); }, { shadow: false });
def('wallamp', m => { m.ref = [0.4, 0.8, 0.7]; m.set(SL_IRON); m.box(-0.06, 0.2, 0, 0.06, 0.6, 0.05, 'z'); m.beam([0, 0.5, 0], [0, 0.62, 0.5], 0.04); m.lathe([[0.16, 0.5], [0.05, 0.62], [0, 0.7]], 8, { z: 0.5 });
  m.set(SL_GLOW); m.lathe([[0, 0.18], [0.1, 0.25], [0.13, 0.5]], 8, { z: 0.5 }); }, { shadow: false });
def('acbox', m => { m.ref = [0.8, 0.5, 0.5]; m.box(-0.4, 0, 0, 0.4, 0.5, 0.5, 'z'); m.set(SL_DARK); for (let i = 0; i < 4; i++) m.box(-0.32, 0.08 + i * 0.1, 0.5, 0.32, 0.13 + i * 0.1, 0.51, 'zxXyY'); });
def('stoop', m => { m.ref = [2.4, 2.4, 3]; // brownstone stoop rising to a door 1.4 up
  const p = [[0, 0], [3, 0]]; for (let i = 0; i < 8; i++) p.push([3 - i * 0.27, (i + 1) * 0.175], [3 - (i + 1) * 0.27, (i + 1) * 0.175]); p.push([0, 1.4]);
  m.extrudeX(p, -1, 1);
  for (const s of [-1, 1]) { m.extrudeX([[0, 0], [3, 0], [3, 0.5], [0.84, 1.75], [0, 1.75]], s * 1.1 - 0.12, s * 1.1 + 0.12);
    m.set(SL_IRON); m.beam([s * 1.1, 1.3, 2.9], [s * 1.1, 2.4, 0.9], 0.05); m.beam([s * 1.1, 2.4, 0.9], [s * 1.1, 2.4, 0], 0.05); m.cbox(s * 1.1, 0.5, 2.9, 0.1, 0.9, 0.1, 'y');
    for (let i = 1; i < 8; i++) { const t = i / 8, z = 2.9 - 2 * t, y = 0.5 + 1.25 * t; m.box(s * 1.1 - 0.015, y - 0.1, z, s * 1.1 + 0.015, y + 0.75, z + 0.03, 'yY'); } m.set(SL_A); } });

// ---------------------------------------------------------------- the works
def('gear', m => { m.extrudeY(gearPts(0.5, 14), 0, 1, { caps: 'f' }); m.set(SL_B); m.cyl(0, 1, 0, 0.15, 0.12, 0.6, 8); for (let i = 0; i < 5; i++) { m.at(0, 1, 0, i * PI * 0.4); m.box(-0.03, 0, 0.1, 0.03, 0.15, 0.4, 'y'); m.pop(); } });
def('collar', m => { // toothed ring the shaft screws through
  const n = 32; for (let i = 0; i < n; i++) { m.at(0, 0, 0, i / n * PI * 2); m.box(-0.03, 0, 0.44, 0.03, 1, 0.5, 'y'); }
  m.set(SL_B); m.lathe([[0.46, 0.1], [0.46, 0.9], [0.40, 0.9]], 32); m.lathe([[0.40, 0.1], [0.46, 0.1]], 32); });
def('piston', m => { m.ref = [0.6, 4, 0.6]; m.set(SL_IRON); m.cyl(0, 0, 0, 0.3, 0.3, 2.2, 10); m.cyl(0, 2.0, 0, 0.36, 0.36, 0.2, 10, 'tb'); m.set(SL_B); m.cyl(0, 2.2, 0, 0.14, 0.14, 1.8, 8); });
def('girder', m => { // I beam along y
  m.extrudeY([[-0.5, -0.5], [0.5, -0.5], [0.5, -0.35], [0.08, -0.35], [0.08, 0.35], [0.5, 0.35], [0.5, 0.5], [-0.5, 0.5], [-0.5, 0.35], [-0.08, 0.35], [-0.08, -0.35], [-0.5, -0.35]], 0, 1, { caps: '' }); });
def('rubble', m => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 0.35, k = 0.12 + r() * 0.16; m.at(Math.cos(a) * d, 0.1 + (0.4 - d) * 1.2, Math.sin(a) * d, r() * 3, r(), r()); m.box(-k, -k * 1.5, -k * 0.7, k, k * 1.5, k * 0.7); m.pop(); } });
def('shard', m => { // broken wall end
  m.extrude([[-0.5, 0], [0.5, 0], [0.5, 0.25], [0.3, 0.3], [0.28, 0.5], [0.1, 0.55], [0.05, 0.8], [-0.15, 0.78], [-0.2, 1], [-0.5, 0.9]], -0.5, 0.5); });
def('screw', m => { m.ref = [1, 1, 1]; // helical flight around a unit cylinder
  const n = 48, turns = 3; for (let i = 0; i < n; i++) { const f = j => { const t = j / n, a = t * turns * PI * 2; return [Math.sin(a), t, Math.cos(a)]; };
    const A = f(i), B = f(i + 1), P = (q, r, dy) => [q[0] * r, q[1] + dy, q[2] * r];
    m.quadOut(P(A, 0.5, 0), P(B, 0.5, 0), P(B, 0.62, 0.02), P(A, 0.62, 0.02), [0, -1, 0]); m.quadOut(P(A, 0.62, 0.02), P(B, 0.62, 0.02), P(B, 0.5, 0.08), P(A, 0.5, 0.08), [A[0] * 0.5, 0.8, A[2] * 0.5]); } });

// Trim too fine or too flush with a wall to be worth a shadow.
for (const k of ['quad', 'floor', 'cell', 'cellS', 'cellL', 'cellF', 'cellK', 'cellM', 'wband', 'bracket', 'dentils', 'quoins', 'band', 'plinth', 'ladder', 'rail', 'signwall', 'signbox', 'pediment', 'hood', 'finial', 'urn', 'vent', 'turbine', 'escapeLo', 'balconyLo', 'merlons', 'acbox', 'laundry', 'tube', 'obelisk', 'mast']) if (KIT[k]) KIT[k].shadow = false;

// Reference sizes of compound templates, so callers can place them at natural scale.
export function buildKit(make) {
  const out = {};
  for (const k in KIT) {
    const d = KIT[k], m = new Mesher(); d.fn(m);
    out[k] = { name: k, geo: make(m), tris: m.i.length / 3, ref: m.ref, cut: !!d.cut, shadow: d.shadow, cap: d.cap };
  }
  return out;
}
