// The later ages: the headquarters on the plain, the precinct of the Pendulum Monument, and the cold geometry of Trisolaris itself.
import { geos, M, occupy } from './trisolaris_kit.js';
import { works, sweep, slab, curve, display } from './trisolaris_works.js';
import { floorMark } from '../gfx/marks.js';
import { beamsOfLight } from './trisolaris_halls.js';
import { clothOf } from './trisolaris_cloth.js';
import { rng, smooth } from '../util.js';

const PI = Math.PI;
const ringPts = (r, y, n = 64, a0 = 0, a1 = PI * 2, cx = 0, cz = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r]; });
// Flat annulus on the ground.
function annulus(g, cx, y, cz, r0, r1, n = 64, a0 = 0, a1 = PI * 2) {
  g.grid(n, 1, (u, v, o) => { const a = a0 + (a1 - a0) * u, r = r0 + (r1 - r0) * v; o[0] = cx + Math.sin(a) * r; o[1] = y; o[2] = cz + Math.cos(a) * r; o[4] = o[0] / g.tile; o[5] = o[2] / g.tile; }, { flip: true });
}

// ---------------------------------------------------------------- headquarters
// Curtain wall: mullions, spandrels and offices lit in runs, as an occupied building is.
function curtainWall(G, R, w, floors, fh, bay, { lit = 0.3, q = 1, skip = () => false } = {}) {
  const gl = G('glass'), fr = G('metal'), sp = G('satin'), n = Math.round(w / bay); bay = w / n;
  gl.color(0x1c2a30).quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, floors * fh, 0], [-w / 2, floors * fh, 0]);
  for (let f = 0; f < floors; f++) {
    const y = f * fh;
    if (skip(f)) { G('matte').color(0x0c0e10).quad([-w / 2, y, 0.05], [w / 2, y, 0.05], [w / 2, y + fh, 0.05], [-w / 2, y + fh, 0.05]); for (let i = 0; i < 6; i++) fr.color(0x50585c).box(0, y + 0.4 + i * fh / 6.5, 0.2, w, 0.18, 0.3, { skip: 'k' }); continue; }
    sp.color(0x1e2c2c).quad([-w / 2, y, 0.04], [w / 2, y, 0.04], [w / 2, y + fh * 0.32, 0.04], [-w / 2, y + fh * 0.32, 0.04]);
    if (q > 0.6) fr.color(0x6a7478).box(0, y + fh * 0.32, 0.08, w, 0.08, 0.12, { skip: 'k' });
    let i = 0; const busy = R() < 0.25 ? 0.05 : lit * R.range(0.4, 1.8), warm = R() < 0.6;
    while (i < n) {
      const run = R.int(2, 9), on = R() < busy, x0 = -w / 2 + i * bay, x1 = Math.min(w / 2, x0 + run * bay);
      if (on) {
        const c = warm ? R.pick([0xffd8a8, 0xffe4c0, 0xffc890]) : R.pick([0xd0e4ff, 0xe8f0ff]), g = G(R() < 0.5 ? 0.9 : 0.55).color(c), blind = R() < 0.4 ? R.range(0.2, 0.6) : 0;
        const y0 = y + fh * 0.34, y1 = y + fh * (0.97 - blind * 0.6);
        g.quad([x0 + 0.1, y0, 0.03], [x1 - 0.1, y0, 0.03], [x1 - 0.1, y1, 0.03], [x0 + 0.1, y1, 0.03], null, [0.55, 0.55, 1.15, 1.15]);
      }
      i += run;
    }
  }
  fr.color(0x7c868a); const every = q > 0.6 ? 1 : 2;
  for (let i = 0; i <= n; i += every) fr.box(-w / 2 + i * bay, 0, 0.18, 0.14, floors * fh, 0.36, { skip: 'kbt' });
}

export function headquarters(S) {
  if (S.dry) return;
  const G = geos(S), R = rng(51), q = S.k.lo ? 0.5 : 1, Z = -150, X = -125, A = 0.45, W = 88, D = 22, F = 39, fh = 3.9, base = 8, H = F * fh;
  const marble = G('concrete').color(0xc8c8c4);
  // the tower stands aside so that the moon has the sky
  const all = ['glass', 'metal', 'satin', 'matte', 'concrete', 0.7, 0.9, 0.55, 4].map(G), tower = (i, fn) => i < all.length ? all[i].at(X, 0, Z, A, () => tower(i + 1, fn)) : fn();
  tower(0, () => { const Z = 0;
  // pilotis and a recessed, lit lobby
  G(0.7).color(0xffdcb0).box(0, 0, Z, W - 14, base, D - 8, { skip: 'bt', sh: [0.6, 0.6, 1.1, 1.1] });
  for (let i = 0; i <= 20; i++) for (const s of [-1, 1]) G('metal').color(0x30363a).box(-W / 2 + 7 + i * (W - 14) / 20, 0, Z + s * (D / 2 - 3.95), 0.15, base, 0.15);
  for (let i = 0; i <= 10; i++) for (const s of [-1, 1]) marble.color(0xb8b8b4).box(-W / 2 + 4 + i * (W - 8) / 10, 0, Z + s * (D / 2 - 1.5), 1.1, base, 1.1, { ch: 0.15 });
  marble.color(0x9a9a98).box(0, base - 0.8, Z, W, 0.8, D, { skip: '' });
  const mech = f => f === 5 || f === 15 || f === 27 || f === 38;
  for (const s of [0, 1]) { const gs = ['glass', 'metal', 'satin', 'matte', 0.9, 0.55].map(G); const rec = i => i < gs.length ? gs[i].at(0, base, Z + (s ? -D / 2 : D / 2), s * PI, () => rec(i + 1)) : curtainWall(G, R, W, F, fh, 1.6, { q: s ? 0.3 : q, skip: mech, lit: 0.28 }); rec(0); }
  // blank marble end walls
  for (const s of [-1, 1]) { marble.color(0xc4c4c0).box(s * (W / 2 + 0.8), 0, Z, 1.6, base + H + 3, D + 1.2, { sh: [0.7, 0.7, 1.1, 1.1] }); for (let y = 12; y < H; y += 12) G('matte').color(0x55585a).box(s * (W / 2 + 1.62), y, Z, 0.05, 0.15, D + 1); }
  marble.color(0x8a8c8c).box(0, base + H, Z, W, 1.5, D, { skip: '' });
  G('metal').color(0x70787c); for (let i = 0; i < 22; i++) G('metal').box(-W / 2 + 2 + i * 4, base + H + 1.5, Z, 0.3, 5, D - 2); // open crown
  G('metal').box(0, base + H + 6.5, Z, W, 0.6, D, { skip: '' });
  for (const s of [-1, 1]) G(4).color(0xff2010).box(s * W / 2, base + H + 7.1, Z, 0.8, 0.8, 0.8, { skip: '' });
  });

  // the assembly hall: concave flanks and a saddle roof
  const az = -58, L = 44, hw = t => 17 + 9 * (t * 2 - 1) ** 2, roof = t => 12 + 3 * (t * 2 - 1) ** 2 - 2 * t;
  const con = G('concrete');
  for (const s of [-1, 1]) {
    con.color(0xa8a8a4).grid(16, 1, (u, v, o) => { const t = s > 0 ? u : 1 - u; o[0] = s * hw(t); o[1] = v * roof(t); o[2] = az + L / 2 - t * L; o[3] = 0.7 + 0.3 * v; o[4] = u * 14; o[5] = -v * 6; });
    for (let i = 0; i <= 22; i++) { const t = i / 22; con.color(0xc0c0bc).box(s * (hw(t) + 0.3), 0, az + L / 2 - t * L, 0.8, roof(t), 0.5); }
  }
  con.color(0x6a6c6e).grid(8, 16, (u, v, o) => { o[0] = (u * 2 - 1) * hw(v); o[1] = roof(v) + Math.sin(u * PI) * 1.5; o[2] = az + L / 2 - v * L; o[4] = u * 10; o[5] = v * 14; });
  con.color(0x8a8c8e).lathe([[11, 0], [10.5, 1.2], [8, 2.6], [4, 3.4], [0.01, 3.6]], 32, { y: roof(0.5), z: az });
  // glazed front under a deep brow
  const fz = az + L / 2, fw = hw(0);
  con.color(0xb4b4b0).grid(8, 1, (u, v, o) => { o[0] = (u * 2 - 1) * fw; o[1] = v ? roof(0) + Math.sin(u * PI) * 1.5 : 9.5; o[2] = fz; o[4] = u * 12; o[5] = -v * 1.5; });
  con.at(0, 0, az - L / 2, PI, () => con.quad([-fw, 0, 0], [fw, 0, 0], [fw, roof(1), 0], [-fw, roof(1), 0]));
  // a lit foyer behind the glass: bright ceiling, dimmer floor, and the shapes of what stands inside
  const fz2 = fz - 3, pane = (fw * 2 - 4) / 24;
  for (let i = 0; i < 24; i++) {
    const x0 = -fw + 2 + i * pane, x1 = x0 + pane, door = i > 8 && i < 15, k = R.range(0.75, 1.1), g = G(door ? 0.6 : 0.4).color(door ? 0xffd8a8 : 0xe8b080);
    g.quad([x0, 2, fz2], [x1, 2, fz2], [x1, 7.4, fz2], [x0, 7.4, fz2], null, [0.12 * k, 0.12 * k, 0.75 * k, 0.75 * k]);
    g.quad([x0, 7.4, fz2], [x1, 7.4, fz2], [x1, 9.5, fz2], [x0, 9.5, fz2], null, [0.9, 0.9, 0.5, 0.5]);
    G(1.8).color(0xffe0b0).box((x0 + x1) / 2, 8.6, fz2 + 0.6, pane * 0.6, 0.08, 0.3, { skip: '' });
    if (door) { G('metal').color(0x2c3236).box((x0 + x1) / 2, 2, fz - 1.4, 0.08, 3, 0.12); for (const o of [-0.15, 0.15]) G('metal').color(0xb8a070).box((x0 + x1) / 2 + o, 2.9, fz - 1.3, 0.04, 0.6, 0.06); }
    else if (R() < 0.4) G('matte').color(0x15161a).box((x0 + x1) / 2, 2, fz2 + 0.8, pane * R.range(0.5, 1.4), R.range(0.8, 1.6), 0.6);
  }
  for (let i = -3; i <= 3; i++) if (i) G('matte').color(0x2a2420).box(i * 7, 2, fz2 + 0.4, 1.2, 7.5, 0.6);
  G('satin').color(0x3a3430).quad([-fw + 2, 2.02, fz - 1], [fw - 2, 2.02, fz - 1], [fw - 2, 2.02, fz2], [-fw + 2, 2.02, fz2]);
  G('matte').color(0x4a4038).quad([-fw + 2, 9.1, fz2], [fw - 2, 9.1, fz2], [fw - 2, 9.1, fz - 1], [-fw + 2, 9.1, fz - 1]);
  for (const s of [-1, 1]) con.color(0x6a6a68).box(s * (fw - 1.5), 2, fz - 2.5, 1, 7.5, 3);
  for (let i = 0; i <= 24; i++) { const x = -fw + 2 + i * (fw * 2 - 4) / 24; G('metal').color(0x2c3236).box(x, 2, fz - 1.4, 0.18, 7.5, 0.2); if (i % 3 === 0) con.color(0xc8c8c4).box(x, 2, fz - 0.4, 0.7, 7.5, 0.9, { ch: 0.1 }); }
  for (const y of [5, 7.4]) G('metal').box(0, y, fz - 1.4, fw * 2 - 4, 0.15, 0.2, { skip: '' });
  con.color(0xb0b0ac).box(0, 9.1, fz - 0.5, fw * 2, 0.6, 3, { skip: '' });
  for (const s of [-1, 1]) con.box(s * (fw - 1), 0, fz - 1, 2.4, 9.5, 2.4);
  // an emblem over the doors: a globe in a wreath
  const au = G('metal').color(0xb8a070); au.at(0, 12.8, fz + 0.1, 0, () => { for (const r of [2.2, 1.5, 0.8]) au.tube(Array.from({ length: 33 }, (_, i) => [Math.cos(i / 32 * PI * 2) * r, Math.sin(i / 32 * PI * 2) * r, 0]), 0.07, 5); for (let i = 0; i < 8; i++) au.beam([0, 0, 0], [Math.cos(i * PI / 4) * 2.2, Math.sin(i * PI / 4) * 2.2, 0], 0.05, 4); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = -PI / 2 + s * (0.25 + i * 0.27); au.at(Math.cos(a) * 2.9, Math.sin(a) * 2.9, 0, 0, () => au.box(0, -0.4, 0, 0.3, 0.8, 0.1, { tx: 0.14, skip: '' }), 1, 0, a + (s > 0 ? -0.5 : 0.5) + PI); } }, 0.8);
  // terrace and steps
  S.k.box(M.slabs, 0x9a9aa0, 0, 0, -35 - 23, 64, 2, 46);
  S.stairs(M.slabs, 0xa4a4aa, 0, -30, -35, 44, 0, 2, { walk: false });
  for (const s of [-1, 1]) { S.k.box('concrete', 0xa8a8a6, s * 27, 0, -32.5, 10, 2.6, 5); S.k.box('concrete', 0x8a8a88, s * 27, 2.6, -32.5, 10.3, 0.2, 5.3); G(1.2).color(0xffe0b8).box(s * 27, 2.3, -29.98, 9, 0.08, 0.05, { skip: '' }); }

  // plaza: banded paving, long pools, low walls
  S.k.floor(M.slabs, 0x8a8a90, 0, 0.02, 10, 130, 90);
  const inl = G('satin').color(0x2a2c32);
  for (let i = -6; i <= 6; i++) inl.quad([i * 8 - 0.25, 0.03, 55], [i * 8 + 0.25, 0.03, 55], [i * 8 + 0.25, 0.03, -30], [i * 8 - 0.25, 0.03, -30]);
  for (let j = 0; j < 8; j++) inl.quad([-60, 0.031, 50 - j * 10], [60, 0.031, 50 - j * 10], [60, 0.031, 49.6 - j * 10], [-60, 0.031, 49.6 - j * 10]);
  for (const s of [-1, 1]) {
    G('satin').color(0x0c121c).quad([s * 30 - 7, 0.25, 30], [s * 30 + 7, 0.25, 30], [s * 30 + 7, 0.25, -22], [s * 30 - 7, 0.25, -22]);
    con.color(0x9c9c9a); for (const e of [-1, 1]) { con.box(s * 30 + e * 7.3, 0, 4, 0.6, 0.45, 53.2); con.box(s * 30, 0, 4 + e * 26.3, 14, 0.45, 0.6); }
    for (let i = 0; i < 6; i++) { con.color(0x8a8a88).box(s * 20, 0, 26 - i * 9, 1, 0.5, 4, { ch: 0.05 }); }
    // an abstract bronze on each lawn of stone
    au.color(0x6a5a48).at(s * 30, 0.25, 4, s, () => { au.tube(Array.from({ length: 41 }, (_, i) => { const a = i / 40 * PI * 2; return [Math.cos(a) * 4, 5 + Math.sin(a) * 4, Math.sin(a * 2) * 1.2]; }), t => 0.5 + 0.3 * Math.sin(t * PI * 4), 8); });
  }
  // flags of many nations
  const list = []; for (let i = 0; i < 28; i++) { const s = i % 2 ? 1 : -1, k = i >> 1; list.push(k < 8 ? [s * 15, 0, 26 - k * 6.5, 10, i] : [s * (42 + (k - 8) * 4), 0, -27, 10, i]); }
  ensigns(S, list);
  crystals(G, R, 26, 260, 700, { avoid: (x, z) => z < 0 && Math.abs(x) < -z * 0.7 });
  G.done();
}

// Many flags in one draw.
function ensigns(S, list) {
  const C = clothOf(S, 'ensigns', { thru: 1, lift: 0.22, span: 2.4 }), G = geos(S);
  for (const [x, y, z, h, i] of list) {
    G('metal').color(0xb0b4b8).lathe([[0.09, 0.4], [0.07, 1.2], [0.04, h]], 10, { x, y, z });
    G('metal').lathe([[0.001, h - 0.02], [0.09, h + 0.08], [0.001, h + 0.2]], 10, { x, y, z });
    G('metal').color(0x50555a).beam([x + 0.1, y + 1.2, z], [x + 0.05, y + h, z], 0.008, 3);
    G('concrete').color(0x8a8a88).lathe([[0.4, 0], [0.4, 0.3], [0.3, 0.42], [0.1, 0.45]], 12, { x, y, z });
    const c = (i * 5) % 16, u0 = (c % 4) / 4, v0 = (c >> 2) / 4;
    C.fly(x + 0.05, y + h - 0.15, z, 2.7, 1.8, -0.35 + Math.sin(i * 2.4) * 0.15, [u0 + 0.002, v0 + 0.003, u0 + 0.248, v0 + 0.247]);
  }
  G.done();
}

// Mirrored dehydratories of the last age, growing in clusters like crystal.
function crystals(G, R, n, r0, r1, { avoid, y = 0, s = 1 } = {}) {
  const g = G('chrome'), d = G('metal'), li = G(1.2).color(0xffd8a8);
  for (let i = 0; i < n; i++) {
    const a = R() * PI * 2, r = R.range(r0, r1), x = Math.sin(a) * r, z = Math.cos(a) * r, H = R.range(60, 170) * s, k = R.int(3, 6);
    if (avoid?.(x, z)) continue;
    const tone = R.pick([0xc8d0dc, 0xa8b4c8, 0xd8d4d0, 0xb8c4c0]);
    for (let j = 0; j < k; j++) {
      const h = H * (j ? R.range(0.25, 0.7) : 1), w = h * R.range(0.08, 0.13), tilt = j ? R.range(0.12, 0.4) : R.range(0, 0.05), sides = R.pick([5, 6, 6, 8]), tw = R.range(-0.5, 0.5), sq = R.range(0.6, 1);
      const ox = j ? R.range(-w, w) * 1.6 : 0, oz = j ? R.range(-w, w) * 1.6 : 0;
      // a faceted prism that twists as it rises and ends in an off-centre point
      const lv = [[0, 1.15], [0.08, 1], [0.45, 0.92], [0.74, 0.78], [0.86, 0.5], [1, 0.01]];
      g.color(tone, R.range(0.8, 1.1)).at(x + ox, y - 5, z + oz, R() * 6.28, () => {
        g.grid(sides, lv.length - 1, (u, v, o, _, l) => { const [t, q] = lv[l], b = u * PI * 2 + tw * t; o[0] = Math.sin(b) * w * q + t * t * w * 0.4; o[1] = t * h; o[2] = Math.cos(b) * w * q * sq; o[3] = 0.7 + 0.3 * t; }, { flat: true });
      }, 1, tilt);
    }
    d.color(0x40444c).lathe([[H * 0.24, 0], [H * 0.22, 5], [H * 0.17, 8], [H * 0.16, 12], [0.01, 12]], 12, { x, y: y - 2, z, flat: true });
    li.lathe([[H * 0.226, 2.5], [H * 0.222, 3.6]], 12, { x, y: y - 2, z, flat: true });
  }
}

// ---------------------------------------------------------------- the precinct of the monument
export function precinct(S, zc) {
  S.k.cyl(M.deck, 0x8a8e98, 0, -0.5, 0, 30, 0.52, { n: 64 });
  S.k.floor(M.deck, 0x8a8e98, 0, 0.02, zc / 2, 16, -zc);
  S.k.cyl(M.deck, 0x7a7e88, 0, -0.5, zc, 110, 0.6, { n: 64 });
  if (S.dry) return;
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.5; S.light(Math.sin(a) * 20, 5, Math.cos(a) * 20, 0xffdcc0, 22, 0.8, { p: 60, quiet: true }); }
  const W = works(S), G = geos(S), R = rng(77), al = G(M.alloy), me = G('metal'), li = G(1.6).color(0x9cc8ff), dk = G('satin').color(0x24272e), sh = W.shell;
  // inlaid circles and the scale of the swing
  for (const r of [6, 13, 21, 29]) annulus(me.color(0x8a8e96), 0, 0.035, 0, r, r + 0.18, 72);
  annulus(dk, 0, 0.03, 0, 13.3, 15, 72);
  for (let i = 0; i < 72; i++) me.at(0, 0, 0, i / 72 * PI * 2, () => { const L = i % 6 ? 0.6 : 1.6; me.quad([-0.05, 0.04, 15 + L], [0.05, 0.04, 15 + L], [0.05, 0.04, 15], [-0.05, 0.04, 15]); });
  for (let i = 0; i < 3; i++) me.at(0, 0, 0, i / 3 * PI * 2 + PI, () => me.quad([-0.08, 0.04, 6], [0.08, 0.04, 6], [0.08, 0.04, 0], [-0.08, 0.04, 0]));
  // the causeway, edged with light
  for (const s of [-1, 1]) { li.box(s * 7.6, 0.02, zc / 2 + 20, 0.12, 0.03, -zc - 90); for (let z = -30; z > zc + 70; z -= 6) slab(sh.color(0x6a6e76), s * 8.4, -0.2, z - 3, 0.8, 0.6, 5.9, 0.1, 0.06, 1); }
  // stepped rim around the viewing floor, open toward the monument
  for (let i = 0; i < 3; i++) { const r = 31 + i * 3, y = 0.5 + i * 0.5; al.color(0x7c828c, 1 - i * 0.08); al.lathe(i < 2 ? [[r + 3, y], [r + 0.06, y], [r, y - 0.06], [r, -0.5]] : [[r + 4, -3], [r + 3, y], [r + 0.06, y], [r, y - 0.06], [r, -0.5]], 96, { a0: PI + 0.45, a1: PI * 3 - 0.45 }); G(0.8).color(0xffd8a8).lathe([[r - 0.01, y - 0.1], [r - 0.01, y - 0.14]], 96, { a0: PI + 0.45, a1: PI * 3 - 0.45 }); }
  // a rail along the top of the steps
  sweep(W.trim.color(0x9a9ea6), ringPts(39.6, 2.55, 96, PI + 0.45, PI * 3 - 0.45), rect(0.08, 0.06));
  for (let i = 0; i <= 60; i++) { const a = PI + 0.45 + i / 60 * (PI * 2 - 0.9); W.trim.beam([Math.sin(a) * 39.6, 1.5, Math.cos(a) * 39.6], [Math.sin(a) * 39.6, 2.55, Math.cos(a) * 39.6], 0.03, 5); }
  // under the swing: a graduated arc let into the ground
  for (const r of [40, 70, 100]) annulus(me.color(0x70747c), 0, 0.12, zc, r, r + 0.8, 96);
  annulus(li, 0, 0.13, zc, 69, 69.3, 96);
  dk.quad([-70, 0.125, zc + 5], [70, 0.125, zc + 5], [70, 0.125, zc - 5], [-70, 0.125, zc - 5]);
  for (let i = -14; i <= 14; i++) { const L = i % 5 ? 3 : 8; li.quad([i * 5 - 0.15, 0.14, zc + L / 2 + 6], [i * 5 + 0.15, 0.14, zc + L / 2 + 6], [i * 5 + 0.15, 0.14, zc + 6], [i * 5 - 0.15, 0.14, zc + 6]); }
  // a colonnade of leaning blades around the precinct
  const N = 36;
  for (let i = 0; i < N; i++) {
    const a = i / N * PI * 2; if (Math.cos(a) > 0.93) continue;
    const x = Math.sin(a) * 125, z = zc + Math.cos(a) * 125, h = 16 + 10 * Math.sin(i * 0.9) ** 2 + (i % 3 === 0 ? 8 : 0);
    const blade = [[1, 0], [0.5, 0.35], [0, 0.5], [-0.5, 0.35], [-1, 0], [-0.5, -0.5], [0, -0.9], [0.5, -0.5]];
    W.at(x, 0, z, a + PI, () => {
      slab(sh.color(0x4a4e56), 0, -1, 0, 8, 2.2, 9, 1.5, 0.3, 2);
      const P = Array.from({ length: 9 }, (_, j) => { const v = j / 8; return [0, v * h, v * v * 5]; });
      sweep(sh.color(0x7a7e88), P, blade, { up: [0, 0, 1], scale: t => { const r = 3.2 * (1 - t) ** 0.8 + 0.05; return [r, r * 1.3]; } });
      for (const e of [-1, 1]) sweep(sh.color(0x555a62), P.slice(0, 6).map((p, j) => [e * (2.6 - j * 0.3), p[1], p[2] - 1]), blade, { up: [0, 0, 1], scale: t => [1.3 * (1 - t) + 0.03, 1.6 * (1 - t) + 0.03] });
      W.lamp.color(0x9cc8ff, 0.8).tube(P.slice(1, 7).map((p, j) => [0, p[1], p[2] + (3.2 * (1 - (j + 1) / 8) ** 0.8 + 0.05) * 0.65 + 0.05]), 0.1, 4);
    });
  }
  // markers round the near floor
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) / 12 * PI * 2, x = Math.sin(a) * 24, z = Math.cos(a) * 24; if ((Math.abs(x) < 10 && z < 0) || Math.hypot(x - 16, z - 26) < 16) continue;
    W.at(x, 0, z, a + PI, () => {
      slab(sh.color(0x44484e), 0, 0, 0, 1.8, 0.3, 1.4, 0.2, 0.05);
      const sec = [[0.6, 0], [0.3, 0.25], [-0.3, 0.25], [-0.6, 0], [-0.3, -0.3], [0.3, -0.3]];
      sweep(sh.color(0x8a8e96), [[0, 0.3, 0], [0, 2, -0.05], [0, 4, -0.2], [0, 5.5, -0.45], [0, 6.2, -0.6]], sec, { up: [0, 0, 1], scale: t => [1 - t * 0.85, 1 - t * 0.7] });
      W.lamp.color(0x9cc8ff, 0.7).tube([[0, 2.2, 0.2], [0, 4, 0.0], [0, 5, -0.2]], 0.025, 4);
      W.at(0, 1.4, 0.27, 0, () => display(W.scr, 0, 0, 0, 0.56, i % 8));
    });
  }
  crystals(G, R, 30, 380, 900, { avoid: (x, z) => z < -200 && Math.abs(x) < 260 });
  // low works of the city that keeps the monument
  for (let i = 0; i < 18; i++) { const a = R.range(0.6, 5.6), r = R.range(180, 320), x = Math.sin(a) * r, z = zc / 2 + Math.cos(a) * r, s = R.range(10, 26); al.color(0x80868e).at(x, -1, z, a, () => {
      al.lathe([[s, 0], [s, s * 0.3], [s * 0.95, s * 0.34], [s * 0.7, s * 0.36], [s * 0.62, s * 0.55], [s * 0.4, s * 0.7], [0.01, s * 0.76]], 16, { mod: (t, r) => r * (1 + 0.1 * Math.cos(t * 3)) });
      for (let k = 0; k < 6; k++) al.at(0, 0, 0, k / 6 * PI * 2, () => al.box(0, 0, s * 0.95, s * 0.12, s * 0.5, s * 0.3, { tz: s * 0.1 }));
      al.lathe([[s * 0.05, s * 0.7], [0.01, s * 1.3]], 6);
    }); li.lathe([[s * 1.12, s * 0.2], [s * 1.12, s * 0.22]], 16, { x, y: -1, z, a0: a, a1: a + PI * 2, mod: (t, r) => r * 0.9 * (1 + 0.1 * Math.cos((t - a) * 3)) }); }
  G.done();
}

// ---------------------------------------------------------------- interiors of Trisolaris
const rect = (w, h, b = Math.min(w, h) * 0.25) => [[w / 2, -h / 2 + b], [w / 2, h / 2 - b], [w / 2 - b, h / 2], [-w / 2 + b, h / 2], [-w / 2, h / 2 - b], [-w / 2, -h / 2 + b], [-w / 2 + b, -h / 2], [w / 2 - b, -h / 2]];

// A vaulted chamber on a threefold plan: ribs gather to an oculus, bays between them hold machinery or open on the dark.
export function vault(S, R, H, { c = 0x8ab8e0, warm = 0xffb070, bays = 9, open = [], wall = 0x9a9ea4 } = {}) {
  const q = R * 0.68; S.zone(-q, -q, q, q, 0, 0, 'z', { h: H * 0.8, room: true });
  S.k.floor(M.deck, 0x8a8e96, 0, 0, 0, R * 2.6, R * 2.6);
  S.light(0, H * 0.62, 0, 0xd0d8e4, R * 1.8, 1.1, { p: R * 5 });
  S.light(-R * 0.5, H * 0.35, R * 0.3, c, R * 1.2, 0.6, { p: R * 1.6, quiet: true });
  S.light(R * 0.55, 1.6, -R * 0.2, warm, R, 0.5, { p: R * 1.1, quiet: true });
  S.L.surface = 'metal'; S.L.amb = 'hum';
  const W = works(S);
  if (S.dry) return null;
  const G = geos(S), al = G(M.alloy), me = G('metal'), dk = G('satin'), li = G(1.1).color(c), hi = W.hi, seg = hi ? 14 : 8, rnd = rng(R * 7);
  const sh = W.shell, tr = W.trim;
  const Rw = R * 1.12, prof = t => [Rw * (1 - 0.12 * t - 0.72 * smooth(0.35, 1, t) ** 1.3), H * 1.08 * (t < 0.4 ? t * 1.25 : 0.5 + 0.58 * Math.sin((t - 0.4) / 0.6 * PI / 2))];
  const P = (a, t, inset = 0) => { const [r, y] = prof(t); return [Math.sin(a) * (r - inset), y, Math.cos(a) * (r - inset)]; };
  const step = PI * 2 / bays, tile = 3 * (R > 8 ? 1.5 : 1);
  for (let b = 0; b < bays; b++) {
    const a0 = b * step + step / 2, a1 = a0 + step, am = a0 + step / 2, isOpen = open.includes(b);
    const shell = (t0, t1) => al.color(wall, b % 3 ? 0.85 : 1).grid(seg, seg, (u, v, o) => {
      const t = t0 + v * (t1 - t0), [r, y] = prof(t), bulge = Math.sin(u * PI) * R * 0.07 * (1 - t), a = a0 + u * step;
      o[0] = Math.sin(a) * (r + bulge); o[1] = y; o[2] = Math.cos(a) * (r + bulge); o[3] = 0.5 + 0.5 * Math.sin(u * PI) * (0.5 + 0.5 * Math.sin(Math.min(1, t * 1.5) * PI / 2)); o[4] = (u + b) * Rw * step / tile; o[5] = -t * H * 1.3 / tile;
    }, { flip: true });
    if (isOpen) {
      shell(0.62, 1);
      al.color(wall, 0.9).grid(seg, 1, (u, v, o) => { const a = a0 + u * step; o[0] = Math.sin(a) * Rw; o[1] = v * 0.9; o[2] = Math.cos(a) * Rw; o[4] = u; o[5] = -v * 0.3; }, { flip: true });
      // a deep frame, as for a hull that holds out the cold
      const fr = sh.color(0x50555c);
      sweep(fr, ringPts(Rw - 0.1, 0.95, seg, a0, a1), rect(0.5, 0.16));
      const [r, y] = prof(0.62); sweep(fr, ringPts(r - 0.05, y, seg, a0, a1), rect(0.5, 0.2));
      for (const f of [0.04, 0.36, 0.64, 0.96]) { const a = a0 + f * step, edge = f < 0.1 || f > 0.9; sweep(fr, [0.15, 0.25, 0.35, 0.45, 0.55, 0.62].map(t => { const p = P(a, t, 0.05); p[1] = Math.max(0.95, p[1]); return p; }), rect(edge ? 0.3 : 0.07, edge ? 0.45 : 0.16), { up: [Math.sin(a), 0, Math.cos(a)] }); }
      // outer skin of the reveal
      al.color(wall, 0.5).grid(seg, 1, (u, v, o) => { const a = a0 + u * step, rr = Rw - 0.3 + v * 0.9; o[0] = Math.sin(a) * rr; o[1] = 1.0; o[2] = Math.cos(a) * rr; }, { flip: true });
      for (let i = 0; i < 3; i++) { const a = a0 + (0.2 + i * 0.3) * step; W.dim.color(c).at(Math.sin(a) * (Rw - 0.36), 0.93, Math.cos(a) * (Rw - 0.36), a + PI, () => W.dim.box(0, 0, 0, 0.5, 0.03, 0.02)); }
    } else {
      shell(0, 1);
      const bw = Math.min(Rw * step * 0.56, 3.2), bh = Math.min(H * 0.42, 3.4), d = Rw * 0.985;
      W.at(Math.sin(am) * d, 0, Math.cos(am) * d, am + PI, () => {
        // a recessed service bay in a heavy frame
        const out = [[-bw / 2, 0.5, 0], [-bw / 2, bh * 0.8, 0], [-bw * 0.3, bh, 0], [bw * 0.3, bh, 0], [bw / 2, bh * 0.8, 0], [bw / 2, 0.5, 0]];
        W.soft.color(0x0c0d10).prism(out.map(p => [p[0], p[1]]), -0.6, 0.0);
        sweep(sh.color(0x6a6f76), out.map(p => [p[0], p[1], 0.05]), rect(0.14, 0.22), { up: [0, 0, 1] });
        slab(sh.color(0x44484e), 0, 0.42, 0.1, bw + 0.2, 0.12, 0.4);
        const kind = b % 3;
        if (kind === 0) { // louvres over a lit plenum
          W.dim.color(c, 0.25).quad([-bw * 0.4, 0.7, 0.01], [bw * 0.4, 0.7, 0.01], [bw * 0.4, bh * 0.75, 0.01], [-bw * 0.4, bh * 0.75, 0.01]);
          const n = hi ? 14 : 7; for (let i = 0; i < n; i++) sh.color(0x3c4046).at(0, 0.72 + i * (bh * 0.75 - 0.72) / n, 0.06, 0, () => sh.box(0, 0, 0, bw * 0.84, 0.02, 0.12, { skip: '' }), 1, 0.6);
          for (const s of [-1, 1]) sh.box(s * bw * 0.14, 0.7, 0.08, 0.04, bh * 0.75 - 0.7, 0.1);
        } else if (kind === 1) { // pipework and valves
          for (let i = 0; i < 5; i++) {
            const x = (i - 2) * bw * 0.17, r = 0.03 + (i % 3) * 0.018, top = bh * (0.7 + (i % 2) * 0.15);
            tr.color(i === 2 ? 0x9a7a50 : i % 2 ? 0x70767e : 0x4a4e54).tube(curve([[x, 0.5, 0.1], [x, top * 0.6, 0.1], [x, top, 0.1], [x, top + 0.12, -0.05]], 3), r, hi ? 10 : 6);
            for (const y of [0.9, top * 0.7]) tr.color(0x8a8e94).lathe([[r, y], [r * 1.5, y + 0.01], [r * 1.5, y + 0.06], [r, y + 0.07]], 10, { x, z: 0.1 });
          }
          slab(sh.color(0x5a5e64), bw * 0.1, 1.1, 0.2, 0.5, 0.36, 0.16); display(W.scr, bw * 0.1, 1.28, 0.283, 0.4, rnd.int(5, 7));
        } else { // racked modules
          const cols = 3, rows = Math.max(3, Math.round(bh / 0.45));
          for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
            const w = bw * 0.86 / cols, h = (bh * 0.78 - 0.6) / rows, x = (i - 1) * w, y = 0.6 + j * h, k = rnd();
            if (hi) slab(sh.color(k < 0.5 ? 0x4a4e55 : 0x62666c), x, y + 0.015, 0.08, w - 0.03, h - 0.03, 0.14 + k * 0.06, 0.02, 0.01, 1); else sh.color(0x4a4e55).box(x, y + 0.015, 0.08, w - 0.03, h - 0.03, 0.14);
            const z = 0.08 + (hi ? 0.07 + k * 0.03 : 0.07) + 0.003;
            if (k > 0.8) display(W.scr, x, y + h / 2, z, Math.min(w * 0.8, h * 1.2), rnd.int(0, 7));
            else for (let m = 0; m < 3; m++) if (rnd() < 0.6) W.lamp.color(rnd() < 0.2 ? warm : c, 0.7).box(x - w * 0.3 + m * 0.05, y + h * 0.6, z, 0.025, 0.02, 0.005);
          }
        }
        if (b % 3 === 0) W.lamp.color(c, 0.8).box(0, bh + 0.2, 0.05, bw * 0.5, 0.04, 0.04);
      });
    }
    // purlins tying the ribs together
    for (const t of [0.62, 0.8]) if (!(isOpen && t < 0.7)) sweep(sh.color(0x555a61), Array.from({ length: 9 }, (_, i) => { const u = i / 8; return P(a0 + u * step, t, 0.04 - Math.sin(u * PI) * R * 0.07 * (1 - t)); }), rect(R * 0.02, R * 0.025));
    // the rib: a flanged girder with a lit seam on every third
    const main = b % 3 === 0, th = R * (main ? 0.04 : 0.024), up = [Math.sin(a0), 0.3, Math.cos(a0)];
    const path = Array.from({ length: seg + 5 }, (_, i) => P(a0, i / (seg + 4), th * 0.8));
    const I = [[-1, 1], [1, 1], [1, 0.7], [0.35, 0.6], [0.35, -0.6], [0.8, -0.7], [0.8, -1], [-0.8, -1], [-0.8, -0.7], [-0.35, -0.6], [-0.35, 0.6], [-1, 0.7]].map(([x, y]) => [x * th, y * th * 1.3]);
    sweep(sh.color(main ? 0x80858c : 0x5c6068), path, I, { up, scale: t => [1.4 - t * 0.8, 1.6 - t] });
    if (main) {
      li.tube(Array.from({ length: 12 }, (_, i) => { const t = 0.12 + i / 11 * 0.7; return P(a0, t, th * 0.8 + th * 1.3 * (1.6 - t) + 0.01); }), th * 0.14, 4);
      const [x, , z] = P(a0, 0, 0.2); sh.color(0x4a4e55).at(x, 0, z, a0, () => { slab(sh, 0, 0, 0, th * 5, 0.35, th * 6, 0.05, 0.03); slab(sh, 0, 0.35, 0, th * 3.6, 0.3, th * 4.5, 0.04, 0.03); });
      // cables follow the main ribs
      if (hi) for (const s of [-1, 1]) W.soft.color(s > 0 ? 0x1a1b1e : 0x3a3028).tube(Array.from({ length: 14 }, (_, i) => P(a0 + s * th * 1.6 / Rw, 0.05 + i / 13 * 0.85, 0.08 + 0.03 * Math.sin(i * 1.7))), 0.025 + R * 0.002, 6);
    }
  }
  // oculus: a ring of lamps in a coffered throat
  const [ro, yo] = prof(1);
  sh.color(0x70757c).lathe([[ro * 1.25, yo - R * 0.02], [ro * 1.1, yo - R * 0.07], [ro * 0.95, yo - R * 0.07], [ro * 0.9, yo], [ro * 0.9, yo + R * 0.1]].reverse(), 48);
  sh.color(0x4a4e55).lathe([[ro * 0.62, yo - R * 0.05], [ro * 0.55, yo - R * 0.09], [ro * 0.5, yo - R * 0.05], [ro * 0.55, yo - R * 0.02], [ro * 0.62, yo - R * 0.05]], 48);
  G(1.3).color(0xd8e6ff).grid(32, 1, (u, v, o) => { const a = u * PI * 2; o[0] = Math.sin(a) * ro * 0.92 * v; o[1] = yo + R * 0.1; o[2] = Math.cos(a) * ro * 0.92 * v; });
  for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + step / 2; sweep(sh.color(0x5a5e66), [[Math.sin(a) * ro * 0.55, yo - R * 0.06, Math.cos(a) * ro * 0.55], [Math.sin(a) * ro, yo - R * 0.05, Math.cos(a) * ro]], rect(R * 0.015, R * 0.025)); }
  beamsOfLight(S, [[[-ro * 0.7, yo, -ro * 0.7], [ro * 1.4, 0, 0], [0, 0, ro * 1.4], [0, -yo, 0], 0xc0d4f0, 0.035, 0]]);
  // floor: inlays, a grated trench and three spokes
  annulus(me.color(0x80868e), 0, 0.012, 0, R * 0.62, R * 0.62 + 0.06, 96); annulus(me, 0, 0.012, 0, R * 0.95, R * 0.95 + 0.1, 96);
  annulus(G(0.9).color(c), 0, 0.014, 0, R * 0.6, R * 0.6 + 0.025, 96);
  annulus(dk.color(0x0e0f12), 0, 0.01, 0, R * 0.97, R * 1.3, 64);
  if (hi) for (let i = 0; i < 180; i++) me.color(0x50545a).at(0, 0, 0, i / 180 * PI * 2, () => me.box(0, 0.01, R * 1.04, 0.03, 0.015, R * 0.13));
  for (let i = 0; i < 3; i++) me.color(0x80868e).at(0, 0, 0, i / 3 * PI * 2 + step / 2, () => me.quad([-0.04, 0.013, R * 0.95], [0.04, 0.013, R * 0.95], [0.04, 0.013, R * 0.63], [-0.04, 0.013, R * 0.63]));
  for (let i = 0; i < 8; i++) floorMark(S.k, rnd.pick(['dirt', 'scuff', 'oil']), rnd.range(-q, q), 0.016, rnd.range(-q, q), rnd.range(1, 2.5), undefined, rnd() * 6, 0.3);
  // conduits following the foot of the wall, clamped at intervals
  for (let i = 0; i < 3; i++) me.color(i === 1 ? 0x8a6a50 : 0x4a5058).tube(ringPts(Rw - 0.14 - i * 0.02, 0.12 + i * 0.12, 64), 0.04, 8);
  if (hi) for (let i = 0; i < bays * 3; i++) { const a = i / (bays * 3) * PI * 2; sh.color(0x3a3e44).at(Math.sin(a) * (Rw - 0.15), 0, Math.cos(a) * (Rw - 0.15), a, () => sh.box(0, 0.05, 0, 0.06, 0.4, 0.16)); }
  G.done();
  return { at: (b, d = 0.9) => { const a = (b + 1) * step; return [Math.sin(a) * Rw * d, Math.cos(a) * Rw * d, a + PI]; } };
}

// The buried seat of the princeps: a nave of leaning monoliths under a faceted vault.
export function palace(S) {
  const w = 30, d = 44;
  S.zone(-15, -20, 15, 20, 0, 0, 'z', { h: 20, room: true });
  S.k.floor(M.deck, 0x8e9098, 0, 0, 0, w + 8, d + 8);
  for (let z = -14; z <= 14; z += 7) for (const s of [-1, 1]) S.solid(s * 8, z, 2.6, 2.6);
  S.solid(0, -17.2, 22, 5.6);
  if (S.dry) return;
  const W = works(S), G = geos(S), al = G(M.alloy), me = G('metal'), dk = G('satin'), warm = G(1.8).color(0xffa850), hi = W.hi, sh = W.shell, rnd = rng(12);
  // outer shell, a pointed threefold section swept along the nave
  const sec = [[19, 0], [18, 8], [13, 17], [5, 24], [0, 26]], full = [...sec.map(([x, y]) => [-x, y]), ...sec.slice(0, -1).reverse()];
  const vaultLine = curve(full, hi ? 4 : 2);
  al.color(0x6c727c).grid(vaultLine.length - 1, 22, (u, v, o, i, j) => { const k = 1 + 0.03 * Math.sin(j / 3 * PI) ** 2; o[0] = vaultLine[i][0] * k; o[1] = vaultLine[i][1] * k; o[2] = 26 - v * 52; o[3] = (0.65 + 0.35 * Math.sin(j / 3 * PI) ** 2) * (0.6 + 0.4 * Math.sin(u * PI)); o[4] = u * 12; o[5] = v * 9; }, { flip: true });
  // stringers running the length of the vault
  for (let i = 2; i < vaultLine.length - 2; i += hi ? 3 : 2) { const [x, y] = vaultLine[i]; sweep(sh.color(0x4a4e55), [[x * 0.99, y * 0.99, 24], [x * 0.99, y * 0.99, -24]], rect(0.3, 0.4), { up: [x, y - 8, 0] }); }
  for (const e of [-1, 1]) al.color(0x5a606a).at(0, 0, e * 24, e > 0 ? PI : 0, () => al.prism(vaultLine.map(p => [p[0] * 1.05, p[1] * 1.05]), -1, 0));
  for (let z = -21; z <= 21; z += 7) {
    const girder = [[-1, 1], [1, 1], [1, 0.7], [0.4, 0.6], [0.4, -0.6], [0.8, -0.7], [0.8, -1], [-0.8, -1], [-0.8, -0.7], [-0.4, -0.6], [-0.4, 0.6], [-1, 0.7]].map(([a, b]) => [b * 0.6, a * 0.4]);
    sweep(sh.color(0x666a72), vaultLine.map(([x, y]) => [x * 0.975, y * 0.975, z + 3.5]), girder, { up: [0, 0, 1] });
    if (Math.abs(z) > 14) continue;
    for (const s of [-1, 1]) {
      // a pier of three fluted shafts that lean in over the nave and branch into the vault
      const x = s * 8, lean = v => v * v * 7, Y = v => 0.8 + v * 21;
      W.at(x, 0, z, s > 0 ? -PI / 2 : PI / 2, () => {
        sh.color(0x55595f).lathe([[1.9, 0], [1.9, 0.3], [1.75, 0.4], [1.7, 0.7], [1.45, 0.9], [0.001, 0.9]], W.n(36), { mod: (a, r) => r * (1 + 0.08 * Math.cos(a * 3)) });
        W.trim.color(0x9a8058).lathe([[1.76, 0.42], [1.78, 0.46], [1.76, 0.5]], W.n(36), { mod: (a, r) => r * (1 + 0.08 * Math.cos(a * 3)) });
        for (let k = 0; k < 3; k++) {
          const a = k / 3 * PI * 2, P = Array.from({ length: hi ? 17 : 9 }, (_, i) => { const v = i / (hi ? 16 : 8), off = 0.75 * (1 - v * 0.5) + Math.max(0, v - 0.7) * 6; return [Math.sin(a + v * 0.8) * off, Y(v), Math.cos(a + v * 0.8) * off + lean(v)]; });
          const flute = Array.from({ length: hi ? 36 : 12 }, (_, i) => { const t = i / (hi ? 36 : 12) * PI * 2, r = 0.62 * (1 + 0.07 * Math.cos(t * 9)); return [Math.cos(t) * r, Math.sin(t) * r]; });
          sweep(sh.color(k ? 0x6e727a : 0x84888f), P, flute, { up: [0, 0, 1], scale: t => [1.15 - t * 0.6, 1.15 - t * 0.6] });
          if (k === 0) W.lamp.color(0x8ab4e8, 0.6).tube(P.slice(1, Math.floor(P.length * 0.6)).map((p, i) => { const v = (i + 1) / (P.length - 1), r = 0.62 * 1.07 * (1.15 - v * 0.6); return [p[0], p[1], p[2] + r]; }), 0.025, 4);
        }
        for (const v of [0.16, 0.4, 0.68]) { const r = 1.45 - v * 0.9; W.trim.color(0x7a7e86).lathe([[r - 0.3, Y(v) - 0.1], [r, Y(v)], [r, Y(v) + 0.25], [r - 0.3, Y(v) + 0.35]], W.n(24), { z: lean(v) }); }
        // a reading desk let into the foot of each pier
        if (z > -10) W.at(0, 1.5, 1.42, 0, () => { slab(sh.color(0x3a3e44), 0, -0.3, 0, 0.7, 0.6, 0.2); display(W.scr, 0, 0, 0.105, 0.6, rnd.int(0, 7)); });
      });
      occupy(S, x, 0, z, 3, 4, 3);
      // galleries of cells in the flank walls
      if (hi || z % 2) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
        const zz = z - 2.4 + i * 1.6, y = 1.5 + j * 2.2, lit = rnd() < 0.22;
        W.at(s * 18.5 - s * y * 0.12, y, zz, -s * PI / 2, () => {
          const o = [[-0.55, 0], [0.55, 0], [0.55, 1.1], [0, 1.7], [-0.55, 1.1]];
          (lit ? W.dim.color(rnd() < 0.3 ? 0xffa850 : 0x8ab4e8, 0.5) : W.soft.color(0x0b0c0f)).prism(o, -0.6, 0.05);
          if (hi) { sweep(sh.color(0x5a5e66), [...o, o[0]].map(p => [p[0], p[1], 0.08]), rect(0.1, 0.16), { up: [0, 0, 1] }); for (let b = 1; b < 4; b++) sh.color(0x2a2c30).box(0, b * 0.32, 0.1, 1.1, 0.04, 0.06); }
        });
      }
    }
  }
  // the way to the throne
  dk.color(0x16181c).quad([-2.5, 0.012, 24], [2.5, 0.012, 24], [2.5, 0.012, -5], [-2.5, 0.012, -5]);
  for (const s of [-1, 1]) { warm.quad([s * 2.6 - 0.04, 0.016, 24], [s * 2.6 + 0.04, 0.016, 24], [s * 2.6 + 0.04, 0.016, -5], [s * 2.6 - 0.04, 0.016, -5]); }
  for (let i = 0; i < 9; i++) { const z = 20 - i * 3; me.color(0x8a7a60); for (const s of [-1, 1]) me.quad(s > 0 ? [0, 0.016, z - 1] : [-1.6, 0.016, z], s > 0 ? [1.6, 0.016, z] : [0, 0.016, z - 1], s > 0 ? [1.6, 0.016, z - 0.25] : [0, 0.016, z - 1.25], s > 0 ? [0, 0.016, z - 1.25] : [-1.6, 0.016, z - 0.25]); }
  for (const r of [6, 7.5, 11]) annulus(r === 7.5 ? warm : me.color(0x80848c), 0, 0.016, -10, r, r + (r === 7.5 ? 0.06 : 0.15), 6 * 12);
  // behind the throne a great triangular gate frames an orrery of three suns
  const gz = -21;
  for (let i = 0; i < 5; i++) {
    const r = 15 - i * 1.8, z = gz + i * 0.8 - 2.4, C = [0, 1, 2].map(k => [Math.sin(k / 3 * PI * 2) * r, 9 + Math.cos(k / 3 * PI * 2) * r * 1.05]);
    // each side bows outward a little
    const P = []; for (let k = 0; k < 3; k++) for (let j = 0; j < 12; j++) { const t = j / 12, A = C[k], B = C[(k + 1) % 3], x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t - 9, b = 1 + 0.18 * Math.sin(t * PI); P.push([x * b, 9 + y * b, z]); }
    P.push(P[0], P[1]);
    sweep(i % 2 ? W.trim.color(0x8a7a60) : sh.color(0x6e727a), P, rect(0.9, 1.1 - i * 0.12), { up: [0, 0, 1], caps: false });
    if (i === 4) W.lamp.color(0xffa850, 0.5).tube(P.map(p => [p[0], p[1], p[2] + 0.47]), 0.04, 4);
  }
  dk.color(0x07080a).prism([[-11, 2.5], [11, 2.5], [0, 22]], gz - 2.6, gz - 2.5);
  const suns = [[0.6, 17.5, 1.4, 0xffc070], [-3.6, 13.8, 1.1, 0xff8040], [3.8, 14.4, 0.9, 0xfff0d0]];
  for (const [x, y, r, c] of suns) {
    S.k.ball(3, c, x, y, gz + 2.5, r, { n: 32 });
    for (const t of [0.5, -0.7]) W.trim.color(0xb08a50).at(x, y, gz + 2.5, t, () => sweep(W.trim, ringPts(r * 1.35, 0, 48), rect(0.05, 0.12), { caps: false }), 1, 0.4 + t);
    me.color(0xb08a50).tube(Array.from({ length: 65 }, (_, i) => { const a = i / 64 * PI * 2, rr = Math.hypot(x, y - 15); return [Math.cos(a) * rr, 15 + Math.sin(a) * rr * 0.8, gz + 2.2]; }), 0.06, 4);
    S.tick((dt, t, cam, fx) => fx?.sprite(x, y, gz + 4, r * 3.2, c, 0.3));
  }
  // terraces climbing behind the dais
  for (let i = 0; i < 4; i++) { slab(al.color(0x7a808a, 1 - i * 0.1), 0, 0, -17.5 - i * 1.2, 22 - i * 3, 0.5 + i * 0.5, 6 - i, 1, 0.06); W.dim.color(0xffa850).box(0, 0.4 + i * 0.5, -17.5 - i * 1.2 + 3 - i * 0.5 + 0.01, 18 - i * 3, 0.03, 0.02); }
  for (const s of [-1, 1]) for (const z of [-17.5, -10.5]) W.put(z < -12 ? 'stack' : 'pod', s * 13.5, z, -s * PI / 2, 1.5, { solid: false });
  G.done();
  beamsOfLight(S, [[[-2, 25, -12], [4, 0, 0], [0, 0, 4], [0, -25, 0], 0xffb060, 0.03, 0]]);
}
