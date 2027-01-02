// The later ages: the headquarters on the plain, the precinct of the Pendulum Monument, and the cold geometry of Trisolaris itself.
import * as THREE from '../gfx/three.js';
import { geos, M, artMat, artGeo, card, occupy } from './trisolaris_kit.js';
import { beamsOfLight } from './trisolaris_halls.js';
import { patch } from '../gfx/mats.js';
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
  const pos = [], uv = [], fl = [], idx = [], nx = S.k.lo ? 5 : 10, ny = 4;
  for (const [x, y, z, h, i] of list) {
    S.k.cyl('metal', 0xb0b4b8, x, y, z, 0.07, h, { n: 6, r2: 0.045 }); S.k.cyl('concrete', 0x888888, x, y, z, 0.3, 0.4, { n: 8 });
    const w = 2.6, t = 1.7, b = pos.length / 3, c = i % 16, u0 = (c % 4) / 4, v0 = (c >> 2) / 4;
    for (let j = 0; j <= ny; j++) for (let k = 0; k <= nx; k++) { const u = k / nx, v = j / ny; pos.push(x + u * w * 0.9, y + h - 0.1 - v * t - u * u * 0.3, z + u * w * 0.4); uv.push(u0 + 0.005 + u * 0.24, v0 + 0.005 + v * 0.24); fl.push(u, i * 1.3); if (j < ny && k < nx) { const a = b + j * (nx + 1) + k; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); } }
  }
  S.after(() => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aFl', new THREE.Float32BufferAttribute(fl, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = patch(new THREE.MeshStandardMaterial({ map: artMat('ensigns').map, roughness: 0.9, side: THREE.DoubleSide }), 'actor', { key: 'triensign', vpars: 'attribute vec2 aFl; uniform float uTime;\n',
      vmain: 'float wv = sin(aFl.x * 7.0 - uTime * 5.0 + aFl.y) * 0.7 + sin(aFl.x * 12.0 - uTime * 8.0 + aFl.y * 2.0 + position.y * 2.0) * 0.3; transformed += normal * wv * aFl.x * 0.25;',
      frag: [['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.12;']] });
    const o = new THREE.Mesh(g, m); o.name = 'flags'; o.receiveShadow = true; S.group.add(o);
  });
}

// Mirrored dehydratories of the last age, growing in clusters like crystal.
function crystals(G, R, n, r0, r1, { avoid, y = 0, s = 1 } = {}) {
  const g = G('chrome'), d = G('metal');
  for (let i = 0; i < n; i++) {
    const a = R() * PI * 2, r = R.range(r0, r1), x = Math.sin(a) * r, z = Math.cos(a) * r, H = R.range(50, 150) * s, k = R.int(2, 5);
    if (avoid?.(x, z)) continue;
    for (let j = 0; j < k; j++) {
      const h = H * (j ? R.range(0.3, 0.75) : 1), w = h * R.range(0.07, 0.12), tilt = j ? R.range(0.1, 0.35) : R.range(0, 0.06);
      g.color(R.pick([0xc8d0dc, 0xa8b4c8, 0xd8d4d0]));
      g.at(x + (j ? R.range(-w, w) * 1.5 : 0), y - 5, z + (j ? R.range(-w, w) * 1.5 : 0), R() * 6.28, () => g.lathe([[w, 0], [w, h * 0.78], [w * 0.55, h * 0.9], [0.01, h]], 6, { flat: true }), 1, tilt);
    }
    d.color(0x40444c).lathe([[H * 0.2, 0], [H * 0.16, 6]], 6, { x, y: y - 2, z, flat: true });
  }
}

// ---------------------------------------------------------------- the precinct of the monument
export function precinct(S, zc) {
  S.k.cyl(M.deck, 0x8a8e98, 0, -0.5, 0, 30, 0.52, { n: 64 });
  S.k.floor(M.deck, 0x8a8e98, 0, 0.02, zc / 2, 16, -zc);
  S.k.cyl(M.deck, 0x7a7e88, 0, -0.5, zc, 110, 0.6, { n: 64 });
  if (S.dry) return;
  const G = geos(S), R = rng(77), al = G(M.alloy), me = G('metal'), li = G(1.6).color(0x9cc8ff), dk = G('satin').color(0x24272e);
  // inlaid circles and the scale of the swing
  for (const r of [6, 13, 21, 29]) annulus(me.color(0x8a8e96), 0, 0.035, 0, r, r + 0.18, 72);
  annulus(dk, 0, 0.03, 0, 13.3, 15, 72);
  for (let i = 0; i < 72; i++) me.at(0, 0, 0, i / 72 * PI * 2, () => { const L = i % 6 ? 0.6 : 1.6; me.quad([-0.05, 0.04, 15 + L], [0.05, 0.04, 15 + L], [0.05, 0.04, 15], [-0.05, 0.04, 15]); });
  for (let i = 0; i < 3; i++) me.at(0, 0, 0, i / 3 * PI * 2 + PI, () => me.quad([-0.08, 0.04, 6], [0.08, 0.04, 6], [0.08, 0.04, 0], [-0.08, 0.04, 0]));
  // the causeway, edged with light
  for (const s of [-1, 1]) { li.box(s * 7.6, 0.02, zc / 2 + 20, 0.12, 0.03, -zc - 90); al.color(0x8a909a).box(s * 8.4, -0.2, zc / 2 + 25, 0.8, 0.6, -zc - 100); }
  // stepped rim around the viewing floor, open toward the monument
  for (let i = 0; i < 3; i++) { const r = 31 + i * 3, y = 0.5 + i * 0.5; al.color(0x7c828c, 1 - i * 0.08); al.lathe(i < 2 ? [[r + 3, y], [r, y], [r, -0.5]] : [[r + 4, -3], [r + 3, y], [r, y], [r, -0.5]], 48, { a0: PI + 0.45, a1: PI * 3 - 0.45 }); }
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
    al.color(0x9aa0aa).at(x, 0, z, a + PI, () => { al.grid(3, 6, (u, v, o) => { const b = u * PI * 2, r = 2.6 * (1 - v) ** 0.8 + 0.05; o[0] = Math.sin(b) * r; o[1] = v * h; o[2] = Math.cos(b) * r * 1.8 + v * v * 5; o[4] = u * 2; o[5] = -v * h / 3; }, { flat: true }); });
    li.at(x, 0, z, a + PI, () => li.tube([0.1, 0.3, 0.5, 0.7].map(v => [0, v * h, (2.6 * (1 - v) ** 0.8) * 1.8 + v * v * 5 + 0.05]), 0.12, 4));
  }
  // markers round the near floor
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) / 12 * PI * 2, x = Math.sin(a) * 24, z = Math.cos(a) * 24; if ((Math.abs(x) < 10 && z < 0) || Math.hypot(x - 16, z - 26) < 16) continue;
    al.color(0xa0a6b0).at(x, 0, z, a, () => al.lathe([[0.9, 0], [0.7, 0.4], [0.45, 4.5], [0.01, 6]], 3, { flat: true }));
    li.at(x, 0, z, a + PI, () => li.box(0, 1, 0.36, 0.08, 3, 0.08));
  }
  crystals(G, R, 30, 380, 900, { avoid: (x, z) => z < -200 && Math.abs(x) < 260 });
  // low works of the city that keeps the monument
  for (let i = 0; i < 18; i++) { const a = R.range(0.6, 5.6), r = R.range(180, 320), x = Math.sin(a) * r, z = zc / 2 + Math.cos(a) * r, s = R.range(10, 26); al.color(0x80868e).at(x, -1, z, a, () => al.lathe([[s, 0], [s, s * 0.3], [s * 0.6, s * 0.55], [s * 0.55, s * 0.8], [0.01, s]], 6, { flat: true })); li.lathe([[s * 1.01, s * 0.2], [s * 1.01, s * 0.23]], 6, { x, y: -1, z, a0: a, a1: a + PI * 2 }); }
  G.done();
}

// ---------------------------------------------------------------- interiors of Trisolaris
// One instrument display. i: 0 waves, 1 spectrum, 2 chart, 3 orbits.
export function screen(g, x, y, z, w, a, i, tilt = 0) { const u = (i % 2) / 2, v = (i >> 1) / 2; g.at(x, y, z, a, () => card(g, 0, 0, 0, w, w * 0.625, [u, v, u + 0.5, v + 0.5]), 1, tilt); }
export const screens = S => artGeo(S, () => artMat('screens', { glow: 1.5, rough: 0.3 }));

// A vaulted chamber on a threefold plan: ribs gather to an oculus, bays between them hold machinery or open on the dark.
export function vault(S, R, H, { c = 0x8ab8e0, warm = 0xffb070, bays = 9, open = [], wall = 0x8c949e } = {}) {
  const q = R * 0.68; S.zone(-q, -q, q, q, 0, 0, 'z', { h: H * 0.8, room: true });
  S.k.floor(M.deck, 0x8a8e96, 0, 0, 0, R * 2.6, R * 2.6);
  S.light(0, H * 0.62, 0, 0xc8d8ec, R * 1.8, 1.1, { p: R * 5 });
  S.light(-R * 0.5, H * 0.35, R * 0.3, c, R * 1.2, 0.6, { p: R * 1.6, quiet: true });
  S.light(R * 0.55, 1.6, -R * 0.2, warm, R, 0.5, { p: R * 1.1, quiet: true });
  S.L.surface = 'metal'; S.L.amb = 'hum';
  if (S.dry) return null;
  const G = geos(S), al = G(M.alloy), me = G('metal'), dk = G('satin'), li = G(1.1).color(c), hi = !S.k.lo, seg = hi ? 10 : 6;
  const Rw = R * 1.12, prof = t => [Rw * (1 - 0.12 * t - 0.72 * smooth(0.35, 1, t) ** 1.3), H * 1.08 * (t < 0.4 ? t * 1.25 : 0.5 + 0.58 * Math.sin((t - 0.4) / 0.6 * PI / 2))];
  const step = PI * 2 / bays;
  for (let b = 0; b < bays; b++) {
    const a0 = b * step + step / 2, a1 = a0 + step, am = a0 + step / 2, isOpen = open.includes(b);
    // shell panel, pressed outward between the ribs
    al.color(wall, b % 3 ? 0.85 : 1).grid(seg, seg, (u, v, o) => {
      const t = isOpen ? 0.62 + v * 0.38 : v, [r, y] = prof(t), bulge = Math.sin(u * PI) * R * 0.07 * (1 - t), a = a0 + u * step;
      o[0] = Math.sin(a) * (r + bulge); o[1] = y; o[2] = Math.cos(a) * (r + bulge); o[3] = 0.55 + 0.45 * Math.sin(u * PI) * (0.5 + 0.5 * Math.sin(Math.min(1, t * 1.5) * PI / 2)); o[4] = u * Rw * step / 3; o[5] = -t * H / 2.4;
    }, { flip: true });
    if (isOpen) { // sill and head of a tall window
      al.color(wall, 0.9).grid(seg, 1, (u, v, o) => { const a = a0 + u * step, r = Rw; o[0] = Math.sin(a) * r; o[1] = v * 0.9; o[2] = Math.cos(a) * r; o[4] = u; o[5] = -v * 0.3; }, { flip: true });
      me.color(0x70767e).tube(ringPts(Rw, 0.9, seg, a0, a1), 0.08, 5);
      const [r, y] = prof(0.62); me.tube(ringPts(r, y, seg, a0, a1), 0.1, 5);
      for (const f of [0.33, 0.67]) { const a = a0 + f * step; me.tube([0.15, 0.3, 0.45, 0.62].map(t => { const [rr, yy] = prof(t); return [Math.sin(a) * rr, Math.max(0.9, yy), Math.cos(a) * rr]; }), 0.035, 4); }
    } else {
      // a recessed service bay with louvres
      const P = (d, y) => [Math.sin(am) * d, y, Math.cos(am) * d], bw = Rw * step * 0.5;
      dk.color(0x1a1d22).at(...P(Rw * 0.985, 0), am + PI, () => { dk.prism([[-bw / 2, 0.5], [bw / 2, 0.5], [bw / 2, H * 0.36], [0, H * 0.5], [-bw / 2, H * 0.36]], -0.3, 0.02); });
      me.color(0x5c626a).at(...P(Rw * 0.985, 0), am + PI, () => { for (let i = 0; i < (hi ? 9 : 5); i++) me.box(0, 0.7 + i * (H * 0.3) / (hi ? 9 : 5), 0.06, bw * 0.8, 0.05, 0.1, { skip: 'k' }); });
      if (b % 3 === 0) li.at(...P(Rw * 0.985, 0), am + PI, () => li.box(0, H * 0.38, 0.05, bw * 0.5, 0.04, 0.04, { skip: 'k' }));
    }
    // the rib: a deep blade with a lit seam on every third
    const main = b % 3 === 0, path = Array.from({ length: seg + 3 }, (_, i) => { const [r, y] = prof(i / (seg + 2)); return [Math.sin(a0) * (r - 0.05), y, Math.cos(a0) * (r - 0.05)]; });
    const th = R * (main ? 0.035 : 0.02);
    me.color(main ? 0x9aa0a8 : 0x5a6068).tube(path, t => th * (1.5 - t), main ? 6 : 4, { flat: !main });
    if (main) { li.tube(path.slice(1, -2).map(p => [p[0] * (1 - th * 1.5 / R), p[1], p[2] * (1 - th * 1.5 / R)]), th * 0.16, 4); al.color(wall, 0.8).at(path[0][0], 0, path[0][2], a0, () => al.box(0, 0, -0.1, th * 5, 0.5, th * 6, { tx: th, tz: th })); }
  }
  // oculus
  const [ro, yo] = prof(1);
  me.color(0x8a9098).tube(ringPts(ro, yo, 36), R * 0.03, 6); me.tube(ringPts(ro * 0.6, yo - R * 0.06, 36), R * 0.012, 5);
  G(1.3).color(0xd8e6ff).grid(24, 1, (u, v, o) => { const a = u * PI * 2; o[0] = Math.sin(a) * ro * v; o[1] = yo + 0.05; o[2] = Math.cos(a) * ro * v; });
  for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2 + step / 2; me.beam([0, yo - R * 0.06, 0], [Math.sin(a) * ro, yo, Math.cos(a) * ro], R * 0.012, 4); }
  beamsOfLight(S, [[[-ro * 0.7, yo, -ro * 0.7], [ro * 1.4, 0, 0], [0, 0, ro * 1.4], [0, -yo, 0], 0xc0d4f0, 0.035, 0]]);
  // floor: concentric inlays and three spokes
  annulus(me.color(0x80868e), 0, 0.012, 0, R * 0.62, R * 0.62 + 0.06); annulus(me, 0, 0.012, 0, R * 0.95, R * 0.95 + 0.1);
  annulus(G(0.9).color(c), 0, 0.014, 0, R * 0.6, R * 0.6 + 0.025, 64);
  annulus(dk.color(0x15171b), 0, 0.01, 0, R * 0.98, R * 1.3, 48);
  for (let i = 0; i < 3; i++) me.at(0, 0, 0, i / 3 * PI * 2 + step / 2, () => me.quad([-0.04, 0.013, R * 0.95], [0.04, 0.013, R * 0.95], [0.04, 0.013, R * 0.63], [-0.04, 0.013, R * 0.63]));
  // conduits following the foot of the wall
  for (let i = 0; i < 3; i++) me.color(i === 1 ? 0x8a6a50 : 0x4a5058).tube(ringPts(Rw - 0.12 - i * 0.02, 0.15 + i * 0.13, 48), 0.045, 5);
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
  const G = geos(S), al = G(M.alloy), me = G('metal'), dk = G('satin'), cold = G(1.0).color(0x8ab4e8), warm = G(1.8).color(0xffa850), hi = !S.k.lo;
  // outer shell, a pointed threefold section swept along the nave
  const sec = [[19, 0], [18, 8], [13, 17], [5, 24], [0, 26]], full = [...sec.map(([x, y]) => [-x, y]), ...sec.slice(0, -1).reverse()];
  al.color(0x6c727c).grid(full.length - 1, 11, (u, v, o, i, j) => { o[0] = full[i][0]; o[1] = full[i][1]; o[2] = 26 - v * 52; o[3] = (j % 2 ? 0.7 : 1) * (0.6 + 0.4 * Math.sin(u * PI)); o[4] = u * 12; o[5] = v * 10; }, { flat: true, flip: true });
  for (const e of [-1, 1]) al.color(0x5a606a).at(0, 0, e * 24, e > 0 ? PI : 0, () => al.prism(full.map(p => [p[0], p[1]]), -1, 0));
  for (let z = -21; z <= 21; z += 7) {
    me.color(0x6a7078).tube(full.map(([x, y]) => [x * 0.985, y * 0.985, z + 3.5]), 0.35, 4, { flat: true });
    if (Math.abs(z) > 14) continue;
    for (const s of [-1, 1]) {
      // monolith: three blades bound together, leaning in over the nave
      const x = s * 8;
      al.color(0x9aa0aa).at(x, 0, z, s > 0 ? -PI / 2 : PI / 2, () => {
        al.lathe([[1.9, 0], [1.9, 0.5], [1.5, 0.8]], 6, { flat: true });
        for (let k = 0; k < 3; k++) { const a = k / 3 * PI * 2; al.grid(4, 8, (u, v, o) => { const b = u * PI * 2 + a, r = (0.75 - v * 0.45), off = 0.75 * (1 - v * 0.6); o[0] = Math.sin(a) * off + Math.sin(b + v) * r; o[2] = Math.cos(a) * off + Math.cos(b + v) * r + v * v * 7; o[1] = 0.8 + v * 21; o[3] = 0.6 + 0.4 * v; o[4] = u; o[5] = -v * 6; }, { flat: true }); }
      });
      cold.at(x, 0, z, s > 0 ? -PI / 2 : PI / 2, () => cold.tube([0.05, 0.2, 0.35, 0.5].map(v => [0, 0.8 + v * 21, 0.75 * (1 - v * 0.6) + (0.75 - v * 0.45) + v * v * 7 + 0.06]), 0.03, 4));
      for (const y of [4, 9]) me.color(0x6a6e76).at(x, 0, z, s > 0 ? -PI / 2 : PI / 2, () => { const v = (y - 0.8) / 21; me.lathe([[1.55 - v, y], [1.6 - v, y + 0.15], [1.5 - v, y + 0.4]], 6, { z: v * v * 7, flat: true }); });
      occupy(S, x, 0, z, 3, 4, 3);
      // galleries of cells in the flank walls
      if (hi || z % 2) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const zz = z - 2.4 + i * 1.6, y = 1.5 + j * 2.2; dk.color(0x101216).at(s * 18.3 - s * y * 0.12, y, zz, -s * PI / 2, () => dk.prism([[-0.6, 0], [0.6, 0], [0, 1.6]], -0.5, 0.05)); if ((i * 7 + j * 3 + z) % 5 === 0) G(0.8).color(0x8ab4e8).at(s * 18.3 - s * y * 0.12, y, zz, -s * PI / 2, () => G(0.8).prism([[-0.4, 0.15], [0.4, 0.15], [0, 1.2]], 0, 0.08)); }
    }
  }
  // the way to the throne
  dk.color(0x16181c).quad([-2.5, 0.012, 24], [2.5, 0.012, 24], [2.5, 0.012, -5], [-2.5, 0.012, -5]);
  for (const s of [-1, 1]) { warm.quad([s * 2.6 - 0.04, 0.016, 24], [s * 2.6 + 0.04, 0.016, 24], [s * 2.6 + 0.04, 0.016, -5], [s * 2.6 - 0.04, 0.016, -5]); }
  for (let i = 0; i < 9; i++) { const z = 20 - i * 3; me.color(0x8a7a60); for (const s of [-1, 1]) me.quad(s > 0 ? [0, 0.016, z - 1] : [-1.6, 0.016, z], s > 0 ? [1.6, 0.016, z] : [0, 0.016, z - 1], s > 0 ? [1.6, 0.016, z - 0.25] : [0, 0.016, z - 1.25], s > 0 ? [0, 0.016, z - 1.25] : [-1.6, 0.016, z - 0.25]); }
  for (const r of [6, 7.5, 11]) annulus(r === 7.5 ? warm : me.color(0x80848c), 0, 0.016, -10, r, r + (r === 7.5 ? 0.06 : 0.15), 6 * 12);
  // behind the throne a great triangular gate frames an orrery of three suns
  const gz = -21;
  for (let i = 0; i < 4; i++) { const r = 15 - i * 2.2, z = gz + i * 0.9 - 2; const P = [0, 1, 2, 0].map(k => [Math.sin(k / 3 * PI * 2) * r, 9 + Math.cos(k / 3 * PI * 2) * r * 1.05, z]); (i % 2 ? me.color(0x8a8e96) : al.color(0x8a909a)).tube(P, 0.9 - i * 0.12, 4, { flat: true }); }
  dk.color(0x07080a).prism([[-11, 2.5], [11, 2.5], [0, 22]], gz - 2.6, gz - 2.5);
  const suns = [[0.6, 17.5, 1.4, 0xffc070], [-3.6, 13.8, 1.1, 0xff8040], [3.8, 14.4, 0.9, 0xfff0d0]];
  for (const [x, y, r, c] of suns) {
    S.k.ball(3, c, x, y, gz + 2.5, r, { n: 20 });
    me.color(0xb08a50).tube(Array.from({ length: 65 }, (_, i) => { const a = i / 64 * PI * 2, rr = Math.hypot(x, y - 15); return [Math.cos(a) * rr, 15 + Math.sin(a) * rr * 0.8, gz + 2.2]; }), 0.06, 4);
    S.tick((dt, t, cam, fx) => fx?.sprite(x, y, gz + 4, r * 3.2, c, 0.3));
  }
  // terraces climbing behind the dais
  for (let i = 0; i < 4; i++) al.color(0x7a808a, 1 - i * 0.1).box(0, 0, -17.5 - i * 1.2, 22 - i * 3, 0.5 + i * 0.5, 6 - i, { ch: 1 });
  G.done();
  beamsOfLight(S, [[[-2, 25, -12], [4, 0, 0], [0, 0, 4], [0, -25, 0], 0xffb060, 0.03, 0]]);
}
