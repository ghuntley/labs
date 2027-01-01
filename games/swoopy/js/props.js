// Street furniture, houses and shopfronts.
import { THREE, P, col, mixCol, jitter } from './kit.js';
import { blob, bush, flowers, tuft } from './flora.js';

// Sign quad facing +z, centred at x,y,z.
export function sign(W, uv, x, y, z, w, h, ry = 0, glow = 0) {
  const k = W.sign; k.push(x, y, z, ry); k.glow = glow;
  k.quad([1, 1, 1], [-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], uv);
  k.glow = 0; k.pop();
}
export function board(W, uv, x, y, z, w, h, frame = 0x333333, glow = 0, d = 0.12) {
  W.solid.box(frame, x, y, z - d / 2, w + 0.12, h + 0.12, d);
  sign(W, uv, x, y, z + 0.012, w, h, 0, glow);
}

export function windowAt(W, x, y, z, w, h, frame = 0xf4efe4, lit = 0.6, cross = true) {
  const k = W.solid;
  k.box(frame, x, y, z, w + 0.16, h + 0.16, 0.1);
  k.glow = lit ? -1 - lit : -0.7; k.box(0x35506a, x, y, z + 0.03, w, h, 0.08); k.glow = 0;
  if (cross) { k.box(frame, x, y, z + 0.08, 0.05, h, 0.04); k.box(frame, x, y + h * 0.1, z + 0.08, w, 0.05, 0.04); }
  k.box(frame, x, y - h / 2 - 0.1, z + 0.08, w + 0.3, 0.07, 0.22);
}

export function pickets(W, x0, x1, z, c = 0xf6f1e6, h = 1.0, gap) {
  const k = W.solid;
  for (let x = x0; x <= x1; x += 0.16) {
    if (gap && x > gap[0] && x < gap[1]) continue;
    k.blk(c, x, 0, z, 0.09, h, 0.03);
    k.add(P.prism(), c, x, h, z, 0.09, 0.07, 0.03);
  }
  const spans = gap ? [[x0, gap[0]], [gap[1], x1]] : [[x0, x1]];
  for (const [a, b] of spans) {
    for (const y of [0.25, h - 0.2]) k.box(c, (a + b) / 2, y, z - 0.04, b - a, 0.07, 0.04);
    for (const px of [a, b]) { k.blk(c, px, 0, z, 0.14, h + 0.15, 0.14); k.ball(c, px, h + 0.22, z, 0.08, 0.08, 0.08, 6, 4); }
  }
}

export function paling(W, x0, x1, z, h = 1.7, c = 0x9a8670) {
  const k = W.solid;
  for (let x = x0; x < x1; x += 0.2) k.blk(jitter(c, W.r, 0.08), x, 0, z, 0.19, h + (W.r() - 0.5) * 0.04, 0.04);
  for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 2.4))) k.blk(col(c, 0.7), x, 0, z + 0.03, 0.1, h + 0.05, 0.1);
  k.box(col(c, 0.75), (x0 + x1) / 2, h + 0.02, z, x1 - x0, 0.05, 0.12);
}

export function brickWall(W, x0, x1, z, h = 0.7, c = 0xa65a40) {
  W.solid.blk(c, (x0 + x1) / 2, 0, z, x1 - x0, h, 0.3);
  W.solid.blk(0xd8cfc0, (x0 + x1) / 2, h, z, x1 - x0 + 0.06, 0.08, 0.38);
}

export function letterbox(W, x, z, c = 0xc0392b) {
  W.solid.blk(0x6a5040, x, 0, z, 0.1, 1.0, 0.1);
  W.solid.box(c, x, 1.1, z, 0.3, 0.26, 0.45);
  W.solid.add(P.cyl(8), c, x, 1.23, z, 0.15, 0.45, 0.15, Math.PI / 2);
}

export function wheelie(W, x, z, lid, ry = 0) {
  const k = W.solid; k.push(x, 0, z, ry);
  k.add(P.cyl(4, 1.18), 0x2f4a3a, 0, 0.5, 0, 0.36, 0.95, 0.4, 0, Math.PI / 4);
  k.box(lid, 0, 1.0, 0.02, 0.62, 0.07, 0.72);
  for (const s of [-1, 1]) k.add(P.cyl(8), 0x222222, s * 0.27, 0.1, -0.28, 0.1, 0.06, 0.1, 0, 0, Math.PI / 2);
  k.pop();
}

export function bench(W, x, z, ry = 0) {
  const k = W.solid; k.push(x, 0, z, ry);
  for (let i = 0; i < 3; i++) k.box(0xa8703f, 0, 0.45, -0.15 + i * 0.15, 1.8, 0.05, 0.12);
  for (let i = 0; i < 2; i++) k.box(0xa8703f, 0, 0.65 + i * 0.17, -0.26 - i * 0.03, 1.8, 0.12, 0.04);
  for (const s of [-0.75, 0.75]) { k.blk(0x2c3a34, s, 0, 0, 0.06, 0.45, 0.45); k.blk(0x2c3a34, s, 0.4, -0.28, 0.06, 0.5, 0.05); }
  k.pop();
}

export function lamp(W, x, z, h = 5.2) {
  const k = W.solid;
  k.cyl(0x2e3d3a, x, 0, z, 0.14, 0.6, 8, 0.7);
  k.cyl(0x2e3d3a, x, 0.6, z, 0.07, h - 0.6, 8, 0.7);
  k.rod(0x2e3d3a, [x, h - 0.1, z], [x, h + 0.15, z + 0.9], 0.04, 0.04);
  k.add(P.dome(10, 4), 0x2e3d3a, x, h + 0.08, z + 1.0, 0.3, 0.18, 0.3);
  k.glow = 1.0; k.ball(0xffd9a0, x, h + 0.05, z + 1.0, 0.16, 0.12, 0.16, 8, 5); k.glow = 0;
  W.glows.push([x, h, z + 1.0, 2.2, 0xffb860]);
}

export function wire(W, a, b, sag = 0.8, c = 0x2a2a2e, r = 0.018) {
  const n = 10; let prev = a;
  for (let i = 1; i <= n; i++) {
    const u = i / n, p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
    W.solid.rod(c, prev, p, r, r, 3); prev = p;
  }
}
export function bunting(W, a, b, sag, colors) {
  wire(W, a, b, sag, 0xeeeeee, 0.012);
  const n = Math.floor(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.45);
  for (let i = 0; i < n; i++) {
    const at = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
    const p = at((i + 0.1) / n), q = at((i + 0.9) / n), m = at((i + 0.5) / n);
    const g = W.grass, k = g.n, c = col(colors[i % colors.length]);
    for (const [v, s] of [[p, 0], [q, 0], [[m[0], m[1] - 0.4, m[2]], 0.08]]) { g.pos.push(...v); g.nor.push(0, 0.5, 0.85); g.col.push(...c); g.ext.push(s, 0); g.uv.push(0, 0); }
    g.idx.push(k, k + 1, k + 2); g.n += 3;
  }
}
export function festoon(W, a, b, sag = 0.6) {
  wire(W, a, b, sag, 0x222222, 0.012);
  const n = Math.floor(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.7);
  for (let i = 1; i < n; i++) {
    const u = i / n, p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u) - 0.08, a[2] + (b[2] - a[2]) * u];
    W.solid.glow = 1.0; W.solid.ball(0xffd890, ...p, 0.06, 0.07, 0.06, 6, 4); W.solid.glow = 0;
    if (i % 2) W.glows.push([...p, 0.7, 0xffb050]);
  }
}

// Yellow diamond magpie warning sign.
export function warnSign(W, x, z, uv) {
  W.solid.cyl(0x9aa0a6, x, 0, z, 0.04, 2.6, 6);
  W.solid.add(P.box(), 0x222222, x, 2.55, z + 0.05, 0.78, 0.78, 0.03, 0, 0, Math.PI / 4);
  const k = W.sign; k.push(x, 2.55, z + 0.07, 0, 1, 0, Math.PI / 4);
  k.quad([1, 1, 1], [-0.37, -0.37, 0], [0.37, -0.37, 0], [0.37, 0.37, 0], [-0.37, 0.37, 0], uv); k.pop();
}

export function car(W, x, z, c, ry = 0, kind = 0) {
  const k = W.solid; k.push(x, W.roadY ?? -0.12, z, ry);
  const L = kind === 2 ? 4.8 : 4.1;
  k.add(P.rbox(0.2), c, 0, 0.68, 0, L, 0.72, 1.8);
  if (kind === 1) { // ute
    k.add(P.rbox(0.2), c, 0.5, 1.3, 0, 1.7, 0.7, 1.6);
    k.glow = -0.8; k.add(P.rbox(0.2), 0x223040, 0.5, 1.33, 0, 1.74, 0.46, 1.63); k.glow = 0;
    k.box(0x333333, -1.2, 1.05, 0, 1.5, 0.04, 1.5);
  } else if (kind === 2) { // wagon with boards
    k.add(P.rbox(0.2), c, -0.3, 1.32, 0, 3.2, 0.7, 1.62);
    k.glow = -0.8; k.add(P.rbox(0.2), 0x223040, -0.3, 1.36, 0, 3.24, 0.44, 1.66); k.glow = 0;
    k.ball(0x7fe0d0, -0.3, 1.82, 0.3, 1.5, 0.06, 0.3); k.ball(0xffb040, -0.2, 1.92, -0.25, 1.3, 0.06, 0.28);
  } else {
    k.add(P.rbox(0.25), c, -0.2, 1.28, 0, 2.3, 0.66, 1.6);
    k.glow = -0.8; k.add(P.rbox(0.25), 0x223040, -0.2, 1.3, 0, 2.34, 0.44, 1.64); k.glow = 0;
    k.box(c, -0.2, 1.3, 0, 0.1, 0.5, 1.66);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    k.add(P.cyl(12), 0x1c1c1e, sx * L * 0.31, 0.34, sz * 0.82, 0.34, 0.24, 0.34, Math.PI / 2);
    k.add(P.cyl(8), 0xc8ccd0, sx * L * 0.31, 0.34, sz * 0.95, 0.2, 0.02, 0.2, Math.PI / 2);
  }
  for (const sz of [-0.6, 0.6]) {
    k.glow = 0.8; k.box(0xfff2d0, L / 2, 0.78, sz, 0.05, 0.16, 0.36); k.box(0xff3020, -L / 2, 0.8, sz, 0.05, 0.14, 0.36); k.glow = 0;
  }
  k.box(0x444444, L / 2, 0.45, 0, 0.08, 0.16, 1.7); k.box(0x444444, -L / 2, 0.45, 0, 0.08, 0.16, 1.7);
  k.pop();
}

// Federation / weatherboard cottage facing +z. Front wall at z.
export function house(W, x, z, o = {}) {
  const r = W.r, k = W.solid;
  const w = o.w ?? 8 + r() * 2, d = o.d ?? 7, h = o.h ?? 3.1;
  const wall = o.wall ?? [0xe9dcc0, 0xb9cfd0, 0xd8e0c0, 0xf0e6d8, 0xc9d6e8, 0xe8c8a8, 0xa85a42][Math.floor(r() * 7)];
  const roof = o.roof ?? [0xb5523a, 0x8a3a30, 0x5a6a72, 0x7a8a80, 0x9aa4aa, 0x6a4a44][Math.floor(r() * 6)];
  const trim = o.trim ?? 0xfaf6ee;
  k.push(x, o.y ?? 0, z, o.ry ?? 0);
  k.blk(0x6a4a40, 0, -0.5, -d / 2, w, 1.0, d);
  k.blk(wall, 0, 0.5, -d / 2, w, h, d);
  if (!o.lod) for (let y = 0.8; y < h + 0.5; y += 0.28) k.box(col(wall, 0.86), 0, y, 0.005, w, 0.025, 0.02);
  const top = h + 0.5;
  k.add(P.hip(0.45), roof, 0, top, -d / 2, w + 0.9, 2.4, d + 0.9);
  k.box(trim, 0, top, 0.42, w + 0.9, 0.16, 0.08);
  // front gable
  const gx = (r() < 0.5 ? -1 : 1) * w * 0.24;
  k.blk(wall, gx, 0.5, 0.5, w * 0.42, h, 1.2);
  k.add(P.prism(), trim, gx, top, 0.9, w * 0.42, 1.7, 0.4);
  k.add(P.prism(), roof, gx, top + 0.12, -0.6, w * 0.42 + 0.7, 1.95, 3.6);
  k.add(P.prism(), mixCol(wall, roof, 0.5), gx, top + 0.05, 1.22, w * 0.3, 1.2, 0.02);
  // chimney
  k.blk(0x9a5040, -gx, top, -d * 0.6, 0.7, 2.9, 0.7); k.blk(trim, -gx, top + 2.9, -d * 0.6, 0.85, 0.15, 0.85);
  if (o.lod) {
    for (const wx of [-w * 0.25, w * 0.25]) { k.glow = r() < 0.5 ? -1.8 : -0.5; k.box(0x34485a, wx, 2.1, wx === gx || Math.sign(wx) === Math.sign(gx) ? 1.12 : 0.02, 1.3, 1.3, 0.05); k.glow = 0; }
    k.pop(); return;
  }
  // verandah on the other side
  const vx = -gx * 1.05, vw = w * 0.5;
  k.blk(0x8a6a50, vx, 0, 1.0, vw, 0.5, 2.0);
  k.add(P.box(), roof, vx, top - 0.15, 1.1, vw + 0.3, 0.1, 2.5, 0.22);
  for (const s of [-1, 0, 1]) k.blk(trim, vx + s * (vw / 2 - 0.1), 0.5, 1.95, 0.12, h - 0.4, 0.12);
  k.box(trim, vx, 1.4, 1.95, vw, 0.07, 0.07);
  for (let i = -vw / 2 + 0.2; i < vw / 2; i += 0.22) k.blk(trim, vx + i, 0.5, 1.95, 0.04, 0.9, 0.04);
  k.box(trim, vx, top - 0.55, 1.95, vw, 0.25, 0.05);
  k.pop();
  // openings in world space (houses on the street face +z)
  const Y = o.y ?? 0;
  windowAt(W, x + gx, Y + 2.1, z + 1.12, 1.8, 1.4, trim, r() < 0.7 ? 0.8 : 0);
  windowAt(W, x + vx - 0.8 * Math.sign(gx), Y + 2.1, z + 0.02, 1.1, 1.4, trim, r() < 0.6 ? 0.8 : 0);
  k.blk(o.door ?? [0x2f5a4a, 0x8a2a2a, 0x2a4a7a, 0xd8a030][Math.floor(r() * 4)], x + vx + 0.9 * Math.sign(gx), Y + 0.5, z + 0.03, 0.95, 2.1, 0.08);
}

export function flats(W, x, z, w, floors, c) {
  const k = W.solid, r = W.r, h = floors * 3;
  k.blk(c, x, -0.5, z - 5, w, h + 0.5, 10);
  k.blk(col(c, 0.8), x, h, z - 5, w + 0.3, 0.4, 10.3);
  for (let f = 0; f < floors; f++) for (let i = -w / 2 + 1.5; i < w / 2 - 1; i += 2.6) {
    const on = r() < 0.45;
    k.glow = on ? -1.8 : -0.6; k.box(0x3a5068, x + i, f * 3 + 1.6, z + 0.02, 1.5, 1.4, 0.06); k.glow = 0;
    if (f > 0 && r() < 0.5) k.box(0xe8e4dc, x + i, f * 3 + 0.6, z + 0.5, 2.2, 0.9, 1.0);
  }
}

export function awning(W, x, y, z, w, d, c1, c2, drop = 0.5) {
  const n = Math.max(2, Math.round(w / 0.5)), sw = w / n;
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? c2 : c1, x0 = x - w / 2 + i * sw, x1 = x0 + sw;
    const nn = [0, 0.95, 0.3];
    W.solid.quad(c, [x0, y - drop, z + d], [x1, y - drop, z + d], [x1, y, z], [x0, y, z], undefined, nn);
    W.solid.quad(col(c, 0.6), [x1, y - drop, z + d], [x0, y - drop, z + d], [x0, y, z], [x1, y, z], undefined, [0, -1, 0]);
    W.solid.quad(c, [x0, y - drop - 0.28, z + d], [x1, y - drop - 0.28, z + d], [x1, y - drop, z + d], [x0, y - drop, z + d], undefined, [0, 0, 1]);
  }
}

// Shopfront with a lit interior painted into the sign atlas.
export function shop(W, x, z, w, o) {
  const k = W.solid, h = o.h ?? 4.6, d = 8;
  k.blk(o.wall, x, 0, z - d / 2, w, h, d);
  k.blk(o.trim ?? col(o.wall, 0.8), x, h, z - 0.1, w + 0.1, 0.25, 0.5);
  k.blk(o.trim ?? col(o.wall, 0.8), x, h + 0.25, z - 0.15, w * 0.4, 0.5, 0.35);
  // pilasters
  for (const s of [-1, 1]) k.blk(o.trim ?? col(o.wall, 0.75), x + s * (w / 2 - 0.15), 0, z + 0.05, 0.3, h, 0.2);
  const iw = w - 1.0;
  k.blk(o.kick ?? 0x3a4a5a, x, 0, z + 0.03, iw, 0.6, 0.1);
  sign(W, o.inside, x, 1.65, z + 0.03, iw, 2.1, 0, 0.45);
  k.box(o.frame ?? 0xeeeeee, x, 2.72, z + 0.06, iw + 0.1, 0.1, 0.1);
  for (let i = 0; i <= 3; i++) k.box(o.frame ?? 0xeeeeee, x - iw / 2 + (iw * i) / 3, 1.65, z + 0.06, 0.08, 2.1, 0.08);
  if (o.awning) awning(W, x, 3.25, z, w - 0.3, 1.5, o.awning[0], o.awning[1]);
  else { k.box(o.frame ?? 0xdddddd, x, 3.0, z + 0.8, w - 0.2, 0.22, 1.6); }
  board(W, o.sign, x, 3.95, z + 0.14, Math.min(w - 0.8, 5.2), 1.0, o.frame ?? 0x333333, 0.5);
}

export function planter(W, x, z, kind = 'green', fl) {
  W.solid.cyl(0xb86a48, x, 0, z, 0.32, 0.55, 10, 1.25);
  bush(W, x, z, 0.45, kind, { y: 0.45, flowers: fl, count: 7, n: 2 });
}

export function rock(W, x, y, z, s, c = 0xb08a68) {
  W.solid.add(blob(Math.floor(W.r() * 4), 0, 0.3), jitter(c, W.r, 0.1), x, y, z, s * 1.3, s * 0.7, s, 0, W.r() * 3, 0);
}

export function gardenBed(W, x0, x1, z) {
  const r = W.r, kinds = ['green', 'deep', 'green', 'wattle', 'frangi'];
  const fl = [0xff5a6a, 0xffffff, 0xffa030, 0xc070ff, 0xff70b0];
  for (let x = x0 + 0.5; x < x1 - 0.3; x += 1.1 + r() * 0.8) {
    const kind = kinds[Math.floor(r() * kinds.length)];
    if (r() < 0.25) tuft(W, x, 0, z, 0.8, 0x6a9a48, 12, 0.2);
    else bush(W, x, z - r() * 0.4, 0.5 + r() * 0.4, kind, { flowers: r() < 0.6 ? fl[Math.floor(r() * fl.length)] : null });
  }
  flowers(W, (x0 + x1) / 2, z + 0.55, x1 - x0, 0.4, fl, Math.floor((x1 - x0) * 5 * W.density));
}
