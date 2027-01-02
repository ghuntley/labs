// Street architecture for Far Far Away. Facades are authored facing +Z with the front plane at z = 0.
import * as A from './arch.js';
import * as Pt from './paint.js';
import { rng } from '../../../core/math.js';
import { wallDecal } from './nature.js';
const PI = Math.PI;

const WALLS = ['#cdbfa8', '#c4b49c', '#d4c8b4', '#bfb2a4', '#cbb59a', '#c8c0b8'];
const AWN = ['#8a2a34', '#2a5a4a', '#2a3a6a', '#7a5a2a', '#5a2a5a', '#a04a2a'];

// Painted shop interior seen through the glass.
export function shopInside(kind, lit) {
  return (x, w, h, r) => {
    Pt.grad(x, w, h, lit ? ['#6a4a2a', '#c89050', '#5a3a20'] : ['#2a2a34', '#4a4650', '#2a2428']);
    for (let j = 0; j < 3; j++) { const y = h * (0.35 + j * 0.25); x.fillStyle = 'rgba(60,35,20,0.9)'; x.fillRect(0, y, w, h * 0.025); for (let i = 0; i < 9; i++) { const px = w * (0.06 + i * 0.11), c = r.pick(['#c85a4a', '#d8b060', '#6a9ac8', '#8ac87a', '#e8e0d0', '#b87ac8']); if (kind % 3 === 0) Pt.ell(x, px, y - h * 0.06, w * 0.035, h * 0.06, c); else if (kind % 3 === 1) { x.fillStyle = c; x.fillRect(px - w * 0.03, y - h * 0.14, w * 0.06, h * 0.14); } else Pt.poly(x, [[px, y - h * 0.16], [px + w * 0.045, y], [px - w * 0.045, y]], c); } }
    if (kind % 2) for (const d of [0.3, 0.7]) { Pt.circ(x, w * d, h * 0.3, w * 0.05, '#d8c8b0'); Pt.poly(x, [[w * d - w * 0.06, h * 0.38], [w * d + w * 0.06, h * 0.38], [w * d + w * 0.12, h], [w * d - w * 0.12, h]], r.pick(['#7a2a4a', '#2a4a7a', '#4a7a4a'])); }
    x.fillStyle = 'rgba(200,220,255,0.12)'; Pt.poly(x, [[w * 0.1, 0], [w * 0.3, 0], [w * 0.1, h], [-w * 0.1, h]], 'rgba(220,230,255,0.10)'); Pt.poly(x, [[w * 0.5, 0], [w * 0.56, 0], [w * 0.36, h], [w * 0.3, h]], 'rgba(220,230,255,0.10)');
    Pt.vignette(x, w, h, 0.6, '10,8,10');
  };
}

export function awning(G, x, y, w, col, o = {}) {
  const d = o.d || 1.3, n = Math.max(4, Math.round(w / 0.5));
  if (o.dome) {
    G.push(x, y, 0, 0, 0, 0, [w / 2, 1.1, d]);
    for (let i = 0; i < 8; i++) G.lathe('c' + (i % 2 ? col : o.alt || col), 0, 0, 0, [[1, -0.25], [1, 0], [0.92, 0.4], [0.7, 0.72], [0.38, 0.93], [0, 1]], { a0: -PI / 2 + i * PI / 8, a1: -PI / 2 + (i + 1) * PI / 8, seg: 2 });
    G.lathe('c' + col, 0, 0, 0, [[0, 0.98], [0.7, 0.7], [0.98, 0], [0.98, -0.25]], { a0: -PI / 2, a1: PI / 2, seg: 8 });
    G.pop(); return;
  }
  for (let i = 0; i < n; i++) {
    const x0 = x - w / 2 + w * i / n, x1 = x0 + w / n, c = 'c' + (i % 2 ? col : o.alt || '#e8e0d0'), sag = o.torn && i % 3 === 1 ? 0.6 : 0;
    const q = [[x0, y - 0.8 - sag, d], [x1, y - 0.8, d], [x1, y, 0.05], [x0, y, 0.05]];
    G.face(c, q); G.face(c, [...q].reverse());
    const v = [[x0, y - 1.05 - sag, d], [x1, y - 1.05, d], [x1, y - 0.8, d], [x0, y - 0.8 - sag, d]]; G.face(c, v); G.face(c, [...v].reverse());
  }
  for (const s of [-1, 1]) G.rod('m#2a2a2e', [x + s * w / 2, y - 1.2, 0.05], [x + s * w / 2, y - 0.8, d], 0.02, { seg: 4 });
}

// One street building. o: {style, sign, seed, lit, mood:'mourning'|'occupied'|'attack', inside:[uv...], insideMat, skipWindow}
export function building(S, G, w, h, o = {}) {
  const r = rng(o.seed || 1), style = o.style || 'arch', depth = 8;
  const wc = WALLS[(o.seed || 0) % WALLS.length], wall = (style === 'stone' || style === 'gothic' ? 'castle_stone*' : 'stucco*') + wc, trim = 'p#d8ccb8', dark = 'p#a89c8a';
  const kind = style === 'gothic' ? 'point' : style === 'stone' ? 'flat' : 'round';
  const awn = AWN[(o.seed || 0) % AWN.length], occ = o.mood === 'occupied', mourn = o.mood === 'mourning';
  const shop = !!o.sign, gh = 4.6;
  // ground floor openings
  const holes = [], doorX = shop ? -w / 2 + 1.5 : 0, winW = Math.min(5, w - 4), winX = shop ? 1.1 : 0;
  holes.push({ x: doorX, w: 1.6, h: 3.3, kind: kind === 'flat' ? 'round' : kind });
  if (shop) holes.push({ x: winX, y: 0.8, w: winW, h: 2.8, kind: 'round', rise: 0.6 });
  else for (const s of [-1, 1]) holes.push({ x: s * w * 0.3, y: 1, w: 1.5, h: 2.4, kind });
  A.wall(G, wall, w, gh, holes, 0.5);
  G.box(wall, 0, gh, -0.25, w, h - gh, 0.5, { b: 0 });
  G.box(wall, 0, 0, -depth / 2 - 0.6, w - 0.02, h, depth - 1.2, { b: 0 });
  G.box(dark, 0, 0, -0.2, w, 0.5, 0.62);
  // door
  A.frame(G, trim, doorX, 0, 1.6, 3.3, 0.2, 0.3, { kind: holes[0].kind, b: 0, n: 6 });
  A.panel(G, 'w' + r.pick(['#5a3420', '#3a4a3a', '#4a2a2a', '#2a3a4a']), doorX, 0, 1.6, 3.3, 0.1, { kind: holes[0].kind, z: -0.4 });
  G.box(trim, doorX, 0, 0.1, 2.1, 0.12, 0.8); G.ball('m#d0a040', doorX + 0.5, 1.2, -0.3, 0.06);
  for (const hl of holes.slice(1)) {
    A.frame(G, trim, hl.x, hl.y, hl.w, hl.h, 0.16, 0.3, { kind: hl.kind, rise: hl.rise, b: 0, n: 6 });
    G.box(trim, hl.x, hl.y - 0.16, 0.05, hl.w + 0.5, 0.16, 0.6);
    if (shop && o.skipWindow) continue;
    if (o.inside) A.archCard(G, o.insideMat, hl.x, hl.y, -0.35, hl.w, hl.h, { kind: hl.kind, rise: hl.rise, uv: o.inside[(o.seed || 0) % o.inside.length] });
    if (shop) { for (const s of [-1, 1]) G.box('w#3a2a20', hl.x + s * hl.w / 4, hl.y, -0.3, 0.07, hl.h - 0.2, 0.07, { b: 0 }); G.box('w#3a2a20', hl.x, hl.y + hl.h - 0.7, -0.3, hl.w, 0.07, 0.07, { b: 0 }); }
    if (occ && shop) for (let i = 0; i < 4; i++) G.box('w#7a5a3a', hl.x + r.range(-0.3, 0.3), hl.y + 0.3 + i * 0.6, 0.12 + i * 0.02, hl.w + 0.4, 0.28, 0.06, { rz: r.range(-0.3, 0.3) });
    if (mourn && shop) G.drape('c#1e1c22', hl.x, hl.y, -0.25, hl.w, hl.h - 0.3, { back: false, depth: 0.04 });
  }
  // cornice over the shops and the sign
  A.moulding(G, trim, w, gh, 0.35, 0.25);
  if (shop) {
    const sw = Math.min(w - 1.5, 6.5);
    G.box('w#2a1e18', 0, gh + 0.3, 0.08, sw + 0.2, 1.05, 0.16);
    S.pic(0, gh + 0.38, 0.17, sw, 0.9, Pt.sign(o.sign, { bg: r.pick(['#1e2a24', '#2a1a20', '#1a2030', '#3a2414']), fg: '#e8c878', wood: false }), { px: 384 });
    if (!o.noAwning) awning(G, winX, 4.3, winW + 0.4, mourn ? '#2a282e' : awn, { dome: style === 'palace' || (o.seed % 3 === 0), alt: style === 'palace' ? awn : (o.seed % 2 ? '#e8e0d0' : awn), torn: occ });
    if (mourn) { G.box('c#1a181e', 0, gh + 0.2, 0.4, sw, 0.12, 0.05, { b: 0 }); for (const s of [-1, 1]) G.box('c#1a181e', doorX + s * 0.3, 2.6, 0.25, 0.15, 0.8, 0.03, { rz: s * 0.4, b: 0 }); }
  }
  // upper floors
  const y0 = shop ? gh + 1.8 : gh + 0.8, floors = Math.max(1, Math.floor((h - y0) / 3.2)), n = Math.max(2, Math.floor(w / 2.6));
  for (let f = 0; f < floors; f++) {
    const y = y0 + f * 3.3;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + w * (i + 0.5) / n, ww = style === 'gothic' ? 1.1 : 1.3, wh = 2.1;
      const lit = o.lit && r() < 0.6;
      A.archCard(G, lit ? 'e#e8a050' : occ && r() < 0.4 ? 'f#141210' : 'g#3a4454', x, y, 0.03, ww, wh, { kind, n: 4 });
      if (G.detail >= 1) { A.frame(G, trim, x, y, ww, wh, 0.14, 0.22, { kind, b: 0, n: 4 }); G.box(trim, x, y, 0.07, 0.06, wh - 0.1, 0.06, { b: 0 }); G.box(trim, x, y + 1.1, 0.07, ww, 0.06, 0.06, { b: 0 }); }
      G.box(trim, x, y - 0.14, 0.12, ww + 0.5, 0.14, 0.3, { b: 0 });
      if (style === 'arch' && f === 0 && i % 2 === 0 && !occ) { G.box('w#5a3a24', x, y - 0.4, 0.25, ww, 0.26, 0.3); G.ball('l#4a7a30', x, y - 0.12, 0.25, ww / 2, 0.16, 0.18, { seg: 8 }); for (let k = 0; k < 6; k++) G.ball(k % 2 ? 'k#e85a7a' : 'k#f4e8e0', x - 0.5 + k * 0.2, y - 0.02 + (k % 2) * 0.05, 0.36, 0.07, 0.06, 0.07, { seg: 5 }); }
      if (occ && r() < 0.3) G.box('w#6a4a30', x, y + 0.9, 0.2, ww + 0.4, 0.22, 0.05, { rz: 0.5 });
    }
    if (style === 'palace' && f === 0) { G.box(trim, 0, y - 0.45, 0.5, w - 1, 0.2, 1); A.balustrade(G, trim, -w / 2 + 0.7, 0.9, w / 2 - 0.7, 0.9, y - 0.25, 0.8); }
    if (f > 0) G.box(trim, 0, y - 0.6, 0.08, w, 0.18, 0.16, { b: 0 });
  }
  // pilasters
  for (const s of [-1, 1]) { G.box(trim, s * (w / 2 - 0.25), 0, 0.08, 0.5, h, 0.2, { b: 0 }); G.box(dark, s * (w / 2 - 0.25), 0, 0.12, 0.6, 0.8, 0.28, { b: 0 }); }
  // roofline
  A.moulding(G, trim, w + 0.1, h - 0.3, 0.5, 0.35);
  const roof = 'h' + r.pick(['#6a4a50', '#5a5060', '#7a5048', '#4a5060']);
  if (style === 'gothic') {
    G.extrude(wall, [[-w / 2, 0], [w / 2, 0], [0, w * 0.55]], 0.5, 0, h, -0.25);
    G.gable(roof, 0, h, -depth / 2 - 0.3, depth, w * 0.55, w, { ry: PI / 2, over: 0.2 });
    A.archCard(G, o.lit ? 'e#e8a050' : 'g#4a3a5a', 0, h + 0.6, 0.03, 1.4, 1.4, { kind: 'circle' }); G.rot(0, h + 1.3, 0.08, PI / 2, 0, 0, () => G.ring(trim, 0, 0, 0, 0.78, 0.12, { seg: 16 }));
    for (const s of [-1, 1]) { G.box(trim, s * (w / 2 - 0.3), h, -0.2, 0.6, 1.4, 0.6); G.spire(roof, s * (w / 2 - 0.3), h + 1.4, -0.2, 0.45, 2.2, { seg: 8 }); }
    G.cyl('m#c89838', 0, h + w * 0.55, -0.2, 0.05, 1.4, { seg: 5 });
  } else if (style === 'palace') {
    A.balustrade(G, trim, -w / 2 + 0.3, -0.2, w / 2 - 0.3, -0.2, h, 0.9);
    G.box(roof, 0, h, -depth / 2 - 0.5, w - 1, 3.2, depth - 2, { top: [0.85, 0.6] });
    G.extrude(trim, [[-2.5, 0], [2.5, 0], [0, 1.6]], 0.5, 0, h, 0.1, { b: 0.04 });
    for (let i = -1; i <= 1; i++) A.cypress(G, i * w * 0.3, h, -1.2, 3.2);
    if (w > 12) { G.cyl(wall, 0, h + 2.5, -4.5, 2.6, 3, { seg: 16 }); G.dome('m#5a8a7a', 0, h + 5.5, -4.5, 2.8, 3.2, { seg: 16 }); G.cyl('m#c89838', 0, h + 8.6, -4.5, 0.1, 2, { seg: 6 }); }
  } else if (style === 'stone') {
    A.crenels(G, wall, w, h, 0.5, -0.25);
    A.tower(G, w / 2 - 1.2, h - 3, -1, 1.4, 5, { stone: wall, trim, roof, lit: o.lit, windows: 3 });
    G.hip(roof, 0, h, -depth / 2 - 0.5, w - 1, 3, depth - 2);
  } else {
    G.gable(roof, 0, h, -depth / 2 - 0.3, w - 0.2, 3.4, depth, { wall, over: 0.3, ridge: dark });
    for (const s of [-1, 1]) { const x = s * w * 0.22; G.box(wall, x, h + 0.4, -1.6, 1.5, 1.8, 1.6, { b: 0 }); G.gable(roof, x, h + 2.2, -1.6, 1.8, 0.9, 1.6, { ry: PI / 2, wall, over: 0.1 }); A.panel(G, o.lit ? 'e#e8a050' : 'g#3a4454', x, h + 0.9, 0.8, 1.1, 0.05, { z: -0.78 }); }
    G.box('brick', w * 0.3, h + 1, -5.5, 0.9, 3.6, 0.9, { b: 0 });
  }
  if (G.detail >= 1) { wallDecal(S, 'drip', r.range(-w / 3, w / 3), gh - 2.5, 2, 2.4); if (occ) wallDecal(S, 'scorch', doorX, 2.8, 3, 3, 0.3); else if (r() < 0.5) wallDecal(S, 'crack', w / 2 - 1.2, gh + 2, 1.8); }
  return { winX, winW, doorX };
}

// Distant block of houses for skylines.
export function farTown(G, n, pick, seed = 4, lit) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const p = pick(r, i); if (!p) continue; const [x, y, z] = p, w = r.range(6, 11), h = r.range(6, 14), d = r.range(6, 10);
    G.at(x, y - 2, z, r() * 3, () => { G.box('p' + r.pick(WALLS), 0, 0, 0, w, h + 2, d, { b: 0 }); G.hip('h' + r.pick(['#6a4a50', '#5a5060', '#8a5040', '#4a5060']), 0, h + 2, 0, w + 0.6, r.range(3, 6), d + 0.6); if (r() < 0.15) { G.cyl('p#c8bca8', w / 2, 0, 0, 2, h + 8, { seg: 8 }); G.spire('h#6a4a50', w / 2, h + 8, 0, 2.4, 7, { seg: 8 }); } if (lit) G.box('e#e8a050', 0, h * 0.6, d / 2, 1.2, 1.8, 0.2, { b: 0 }); });
  }
}
