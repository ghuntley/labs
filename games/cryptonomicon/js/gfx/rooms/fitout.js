// Joinery and soft furnishing fitted to a room's shell.
import { M, F, PI, H, curtain, cylz, ball, brass, fine } from './kit.js';

// Runs fn in the frame of each wall: x along it, +z into the room. holes: windows as local x.
export function walls(S, fn, only = 'nswe') {
  const { w, d } = S.shellOf, hw = w / 2, hd = d / 2;
  const W = { n: [0, -hd, 0, w], s: [0, hd, PI, w], w: [-hw, 0, H, d], e: [hw, 0, -H, d] };
  for (const k of only) {
    const [x, z, ry, len] = W[k], c = Math.cos(ry), s = Math.sin(ry);
    const loc = (px, pz) => [(px - x) * c - (pz - z) * s, (px - x) * s + (pz - z) * c];
    const holes = (S.windows || []).filter(o => o.k === k).map(o => ({ x: loc(o.x, o.z)[0], y: o.y, w: o.w, h: o.h })).sort((a, b) => a.x - b.x);
    // things standing against this wall
    const near = S.b.items.map(i => { const [lx, lz] = loc(i.x, i.z), turn = Math.abs(Math.sin(i.ry - ry)) > 0.7; const iw = (turn ? i.size[2] : i.size[0]) * i.s, id = (turn ? i.size[0] : i.size[2]) * i.s; return { name: i.name, x: lx, z: lz, w: iw, d: id, y0: i.y, y1: i.y + i.size[1] * i.s }; })
      .filter(i => i.name !== 'rug' && i.z - i.d / 2 < 0.8 && i.z > -0.3);
    for (const b of S.b.boxes) {
      if (b.P.o.shell) continue;
      const [lx, lz] = loc(b.c[0], b.c[2]), ex = (b.hi[0] - b.lo[0]) / 2, ez = (b.hi[2] - b.lo[2]) / 2, along = Math.abs(c) > 0.7 ? ex : ez, deep = Math.abs(c) > 0.7 ? ez : ex;
      if (lz - deep < 0.8 && lz > 0 && b.hi[1] - b.lo[1] > 0.25 && deep > 0.08) near.push({ name: 'box', x: lx, z: lz, w: along * 2, d: deep * 2, y0: b.lo[1], y1: b.hi[1] });
    }
    const busy = (a, hw2, y0 = 0, y1 = 3) => near.some(i => Math.abs(i.x - a) < i.w / 2 + hw2 && i.y0 < y1 && i.y1 > y0) || holes.some(o => Math.abs(o.x - a) < o.w / 2 + hw2 && o.y < y1 && o.y + o.h > y0);
    S.b.at(x, 0, z, ry, b => fn(b, { k, len, holes, near, busy, ry, x, z, world: (a, o = 0) => [x + a * c + o * s, z - a * s + o * c] }));
  }
}

// Stretches of wall between windows.
export function spans(len, holes, pad = 0) {
  const out = []; let cur = -len / 2;
  for (const o of holes) { if (o.x - o.w / 2 - pad > cur) out.push([cur, o.x - o.w / 2 - pad]); cur = o.x + o.w / 2 + pad; }
  if (len / 2 > cur) out.push([cur, len / 2]);
  return out;
}

function curtains(S, mat) {
  const top = S.ceil;
  walls(S, (b, W) => {
    for (const o of W.holes) {
      const y1 = Math.min(top - 0.25, o.y + o.h + 0.3), cw = Math.min(0.9, o.w * 0.4), y0 = S.shellOf.wainH ? 0.05 : 0.03;
      cylz(b, S.era === 40 ? brass() : M.ebony, 0.018, o.w + cw * 2 + 0.2, o.x, y1, 0.2, { ax: 'x', n: 8 });
      for (const s of [-1, 1]) {
        if (fine()) ball(b, brass(), 0.04, o.x + s * (o.w / 2 + cw + 0.12), y1, 0.2, { n: 8 });
        curtain(b, mat, cw, y1 - y0, o.x + s * (o.w / 2 + cw * 0.3), y0, 0.2, { tie: 0.35, tieAt: 0.38, side: s, amp: 0.05, folds: 6 });
      }
      if (S.name === 'study' || S.name === 'hotel') curtain(b, mat, o.w + cw * 1.6, 0.32, o.x, y1 - 0.26, 0.28, { amp: 0.03, scallop: 0.08, folds: 10 });
    }
  });
}

// Inlaid border around a stone floor.
function border(S, mat, inset, wd) {
  const { w, d } = S.shellOf, b = S.b, iw = w - inset * 2, id = d - inset * 2, o = { bevel: 0, relief: 0 };
  for (const s of [-1, 1]) { b.box(mat, iw, 0.006, wd, 0, 0, s * (id / 2 - wd / 2), o); b.box(mat, wd, 0.006, id - wd * 2, s * (iw / 2 - wd / 2), 0, 0, o); }
}

export function fitOut(S) {
  const sh = S.shellOf, f = S.fit; if (!sh?.boxed || !f) return;
  const k = S.v.kind;
  if (f.curtain) curtains(S, f.curtain);
  if (f.dado && fine()) { const m = F('paint', { color: 0x404840, alb: 0.06, grime: 0.05 }); walls(S, (b, W) => { for (const [a, c] of spans(W.len, W.holes.filter(o => o.y < f.dadoH && o.y + o.h > f.dadoH))) b.box(m, c - a, 0.05, 0.012, (a + c) / 2, f.dadoH - 0.025, 0.006, { bevel: 0 }); }); }
  if ((S.name === 'study' || (S.name === 'house' && S.era === 40)) && sh.trim && sh.wall?.room?.name !== 'panels') { // picture rail
    walls(S, (b, W) => { const y = Math.min(sh.h - 0.6, Math.max(f.sill + f.winH + 0.25, 2.9)); if (y < sh.h - 0.3) b.box(sh.trim, W.len, 0.05, 0.03, 0, y, 0.015); });
  }
  if (sh.floor?.room?.name === 'slab') { border(S, M.darkmarble, 1.2, 0.3); if (fine()) border(S, M.darkmarble, 1.7, 0.06); }
  if (S.name === 'hall' && k === 'air') { // carpet under the seating
    const m = F('offcarpet', { alb: 0.12, color: S.place === 'kinakuta' ? 0xffc0a0 : 0xffffff, grime: 0, macro: 0.06 });
    for (const s of [-1, 1]) S.b.box(m, 6.4, 0.008, 15, s * 6.1, 0, 0, { bevel: 0, relief: 0 });
  }
}
