// Cities and markets: a paved square closed in by varied fronts, streets running off it, and the wider city beyond.
import * as THREE from './three.js';
import { fb, vn, ss, clamp, lerp, col, tint, mixc, sag } from './out-kit.js';
import { floorMat, landMat, ringLand, upland, Paint } from './out-land.js';
import { wareMats, vary } from './out-mats.js';
import * as P from './out-props.js';
import * as F from './out-flora.js';
import * as A from './out-build.js';
import * as M from './out-marks.js';
import { TAU, face, polar, ready, gravel, boulders, looseStones, stacks, outcrops } from './out-field.js';
import { plant, undergrowth, meadow } from './out-wild.js';

const STYLE = { kholinar: 'kholinar', kharbranth: 'kharbranth', thaylen: 'thaylen', azir: 'azir' };

/** Inlaid paving: rings and spokes of contrasting stone, a hair above the ground. */
function inlay(g, x, z, r, c1, c2) {
  const y = 0.012, ring = (r0, r1, c, n = 64, seg = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 0.97) / n) * TAU, p = (q, t) => [x + Math.cos(t) * q, y, z + Math.sin(t) * q]; g.quad('inlay', p(r0, a), p(r0, b), p(r1, b), p(r1, a), seg && (i >> 2) % 2 ? c2 : c); } };
  ring(r, r + 0.5, c1); ring(r * 0.62, r * 0.62 + 0.3, c2); ring(r + 0.8, r + 1.0, c2);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, p = (q, o) => [x + Math.cos(a + o) * q, y, z + Math.sin(a + o) * q];
    g.quad('inlay', p(r * 0.2, a), p(r * 0.42, a + 0.16), p(r * 0.6, a), p(r * 0.42, a - 0.16), i % 2 ? c1 : c2);
    g.quad('inlay', p(r * 0.66, a - 0.03), p(r * 0.66, a + 0.03), p(r * 0.98, a + 0.02), p(r * 0.98, a - 0.02), c1); }
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, b = ((i + 1) / 20) * TAU; g.tri('inlay', [x, y, z], [x + Math.cos(b) * r * 0.18, y, z + Math.sin(b) * r * 0.18], [x + Math.cos(a) * r * 0.18, y, z + Math.sin(a) * r * 0.18], i % 2 ? c1 : c2); }
}
/** Band of setts between two points. */
function band(g, x0, z0, x1, z1, w, c) { const l = Math.hypot(x1 - x0, z1 - z0), nx = (-(z1 - z0) / l) * w / 2, nz = ((x1 - x0) / l) * w / 2; g.quad('inlay', [x0 + nx, 0.01, z0 + nz], [x1 + nx, 0.01, z1 + nz], [x1 - nx, 0.01, z1 - nz], [x0 - nx, 0.01, z0 - nz], c); }

/** A ring of setts let into the paving around something standing in the square. */
function apron(g, x, z, r, c1, c2, n = 20) {
  if (Math.hypot(x, z) < 12) return;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 0.94) / n) * TAU, p = (q, t) => [x + Math.cos(t) * q, 0.011, z + Math.sin(t) * q]; g.quad('inlay', p(r, a), p(r, b), p(r + 0.45, b), p(r + 0.45, a), i % 2 ? c1 : c2); g.quad('inlay', p(r + 0.6, a), p(r + 0.6, b), p(r + 0.72, b), p(r + 0.72, a), c2); }
}
/** A woven rug spread on the ground with goods laid out on it. */
function spread(g, R, S) {
  const w = R.range(1.6, 2.4), d = R.range(1.1, 1.5), c = mixc(R.pick(S.cloth), '#6a5a48', 0.45), e = '#a89878';
  g.box('plain', w, 0.015, d, 0, 0.005, 0, c, { bev: 0, skip: 'b' });
  for (const s of [-1, 1]) { g.box('plain', w - 0.2, 0.004, 0.07, 0, 0.02, s * (d / 2 - 0.14), e, { bev: 0, skip: 'b' }); g.box('plain', 0.07, 0.004, d - 0.2, s * (w / 2 - 0.14), 0.02, 0, e, { bev: 0, skip: 'b' }); }
  const kind = R.int(0, 2), fc = R.pick(['#a86a30', '#8a3a2a', '#7a8a40', '#b09040']);
  for (let i = 0; i < 6; i++) { const x = ((i % 3) - 1) * w * 0.27, z = (i < 3 ? -1 : 1) * d * 0.2;
    if (kind === 0) { g.lathe('plain', [[0.16, 0], [0.22, 0.12], [0.2, 0.12]], x, 0.02, z, '#8a7050', 8); for (let k = 0; k < 4; k++) g.ball('leafy', 0.07, x + Math.cos(k * 1.6) * 0.08, 0.15, z + Math.sin(k * 1.6) * 0.08, fc, [1, 1, 1], 5); }
    else if (kind === 1) g.box('plain', 0.4, 0.1 + (i % 2) * 0.06, 0.3, x, 0.02, z, mixc(R.pick(S.cloth), '#8a8070', 0.3), { bev: 0, ry: R.range(-0.2, 0.2) });
    else P.jar(g, x, 0.02, z, R.range(0.45, 0.65), R.pick(['#9a6040', '#a07850', '#5a6a70'])); }
}
function fountain(g, S) {
  const c = tint(S.trim, 1.15);
  g.lathe('ashlar', [[1.75, 0], [1.75, 0.15], [1.5, 0.15], [1.45, 0.6], [1.58, 0.68], [1.58, 0.8], [1.3, 0.8], [1.28, 0.5]], 0, 0, 0, c, 24);
  g.lathe('glass', [[1.3, 0.66], [0, 0.66]], 0, 0, 0, '#2a4a50', 24);
  g.lathe('marble', [[0.4, 0.5], [0.25, 1.0], [0.2, 1.5], [0.8, 1.75], [0.85, 1.9], [0.7, 1.85], [0.15, 1.85], [0.12, 2.5], [0.4, 2.65], [0.42, 2.75], [0.1, 2.75], [0.14, 3.0], [0, 3.4]], 0, 0, 0, '#d8d0c4', 16);
  g.lathe('glass', [[0.72, 1.87], [0, 1.87]], 0, 0, 0, '#2a4a50', 16);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.tube('glass', Array.from({ length: 6 }, (_, j) => { const t = j / 5, r = 0.85 + t * 0.3; return [Math.cos(a) * r, 1.88 - t * t * 1.2, Math.sin(a) * r]; }), 0.018, '#8aa8b0', 3); }
}
function planter(g, R, S, O) {
  g.lathe('ashlar', [[0.95, 0], [0.95, 0.2], [0.8, 0.25], [0.85, 0.6], [0.98, 0.65], [0.98, 0.78], [0.8, 0.78], [0.78, 0.65]], 0, 0, 0, tint(S.trim, 1.1), 8);
  g.in(0, 0.62, 0, R() * 3, g => { P.shale(g, R, { n: 6, h: 0.9, lo: !O.hi }); g.stamp(F.bushT(R.int(0, 1), 1), [0.85, 0.9, 0.75]); }, 0.8);
}
function plinth(g, S) { // stepped base and a robed figure
  g.box('ashlar', 2, 0.3, 2, 0, 0, 0, tint(S.trim, 1.0)); g.box('ashlar', 1.5, 0.3, 1.5, 0, 0.3, 0, tint(S.trim, 1.1)); g.model('statue');
}
function streetLamp(g, c = '#a8d0ff') {
  g.lathe('iron', [[0.22, 0], [0.2, 0.3], [0.1, 0.5], [0.06, 3.2], [0.12, 3.3], [0.05, 3.4]], 0, 0, 0, '#c0c0c0', 8);
  for (const s of [-1, 1]) { g.tube('iron', [[0, 2.9, 0], [s * 0.3, 3.0, 0], [s * 0.5, 3.25, 0]], 0.025, '#c0c0c0', 4); P.lampGlass(g, s * 0.5, 3.42, 0, c, 1.5); }
  P.lampGlass(g, 0, 3.6, 0, c, 1.8);
}
/** Strings of pennants or lanterns across the square. */
function strings(g, a, b, cols, lamps) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.floor(L / (lamps ? 2.2 : 0.9)), pts = sag(a, b, L * 0.05, n + 1);
  g.tube('plain', sag(a, b, L * 0.05, 12), 0.02, '#3a3028', 3);
  const dx = (b[0] - a[0]) / L, dz = (b[2] - a[2]) / L, buf = g.buf('flag');
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[i + 1];
    if (lamps) { if (i) P.lampGlass(g, p[0], p[1] - 0.25, p[2], cols[i % cols.length], 1.6); continue; }
    const C = col(cols[i % cols.length]), o = buf.n, m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.75, (p[2] + q[2]) / 2];
    g.v(buf, p[0] + dx * 0.1, p[1], p[2] + dz * 0.1, -dz, 0, dx, C, 1, 0, 0.3); g.v(buf, q[0] - dx * 0.1, q[1], q[2] - dz * 0.1, -dz, 0, dx, C, 1, 0, 0.3); g.v(buf, m[0], m[1], m[2], -dz, 0, dx, C, 1, 1, (i * 0.37) % 1); buf.idx.push(o, o + 1, o + 2);
  }
}
/** Gateway closing a street, or an arch bridging it. */
function gateway(g, R, S, w, flag) {
  const c = tint(S.wall[0], 1.3), h = 13, r = w / 2 - 1;
  for (const s of [-1, 1]) {
    g.box('ashlar', 5, h + 5, 6, s * (w / 2 + 1.5), -0.5, 0, c, { bev: 0 }); g.box('ashlar', 5.6, 0.6, 6.6, s * (w / 2 + 1.5), h + 4.5, 0, tint(S.trim, 1.2), { bev: 0 });
    for (let i = 0; i < 4; i++) g.box('ashlar', 0.8, 1, 0.6, s * (w / 2 + 1.5) - 2.1 + i * 1.4, h + 5.1, 3, c, { bev: 0 });
    A.dome(g, S.bronze ? 'gold' : 'roof', s * (w / 2 + 1.5), h + 5.1, 0, 2.3, tint(S.roof[0], 1.5), { h: 1.5, seg: 12 });
    g.in(s * (w / 2 + 1.5), 0, 3, 0, g => { P.banner(g, 0, h + 2, 0.15, 2.4, 7, flag, { ph: R() }); A.window_(g, R, 0, 3, 1, 2, S, { arch: 'point', wood: S.wood[0] }); });
  }
  const n = 12; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI, p = (t, q) => [Math.cos(t) * q, 7 + Math.sin(t) * q * 0.8];
    g.prism('ashlar', [p(a, r), [p(a, r)[0] * 1.0 + Math.cos(a) * 1.2, h], [p(b, r)[0] + Math.cos(b) * 1.2, h], p(b, r)], -2, 2, c); g.prism('ashlar', [p(a, r), p(a, r + 0.7), p(b, r + 0.7), p(b, r)], 2, 2.25, tint(S.trim, 1.2), { open: true }); }
  for (const s of [-1, 1]) g.box('ashlar', 1.4, 7.5, 4, s * (r + 0.7), -0.5, 0, c, { bev: 0 });
  g.box('ashlar', w + 1, 0.6, 4.8, 0, h, 0, tint(S.trim, 1.2), { bev: 0 }); for (let x = -w / 2; x <= w / 2; x += 1.5) g.box('ashlar', 0.8, 1, 0.6, x, h + 0.6, 2, c, { bev: 0 });
}

export async function city(O) {
  const { W, L, R, B, K } = O, market = L.env === 'market', kind = O.kind;
  wareMats(O); vary(O, 'inlay', 'ashlar', { matte: 0.35, rough: 1.3, ground: true, macro: true, keep: true, cut: false });
  if (kind === 'ruin') return ruins(O);
  const sname = STYLE[kind] || 'alethi', S = A.STYLES[sname];
  W.style = { fog: 0.9 }; W.tint = new THREE.Color(W.site.tint || (kind ? S.cloth[0] : ['#34508a', '#a06a20', '#6a2a50'][L.seed % 3]));
  const flag = mixc(W.tint, '#5a5048', 0.25);
  await Promise.all([ready(O, { cr: kind === 'kholinar' ? '#8a7466' : '#80766c', s1: [1.25, 1.0, 0.85], s2: [0.8, 0.78, 0.9] }), F.grow(O), M.markMats(O)]);

  const X = L.hx + 5, Z = L.hz + 5, st = 5; // fronts stand here; streets are 2*st wide
  const paint = new Paint(128, O.hi ? 256 : 128).fill((x, z, o) => {
    const ax = Math.abs(x), az = Math.abs(z), d = Math.hypot(x, z);
    // broad flags down the middle of the square, smaller setts around them
    o[0] = d < 10.5 || (ax > L.hx * 0.55 && az > L.hz * 0.62) || ax < 3 || az < 3 ? 1 : 0;
    o[1] = ss(0.1, 0.5, fb(x * 0.12 + 3, z * 0.12, 3)) * (market ? 0.6 : 0.4); o[3] = (ax < X + 12 && az < Z + 12) ? ss(-5, 0, Math.max(ax - X, az - Z)) * (ax < st || az < st ? 0.3 : 0.9) : 0;
  });
  const gm = await floorMat('paving', 'flag', paint, { tile: 3.2, ca: kind === 'azir' ? [1.2, 1.05, 0.9] : [1.0, 0.98, 0.96], cb: kind === 'azir' ? [1.2, 1.08, 0.95] : [1.08, 1.06, 1.04], stain: [0.72, 0.68, 0.64] });
  W.groundTex = 'paving'; O.paint = paint;
  // the lie of the land under the wider city
  const rise = { kharbranth: (x, z) => ss(-55, -330, z - Math.abs(x) * 0.35) * 190, thaylen: (x, z) => ss(-60, -300, z) * 90 * (0.7 + 0.3 * Math.cos(x * 0.01)), kholinar: (x, z) => ss(80, 400, Math.hypot(x, z)) * 25 * (0.5 + fb(x * 0.004, z * 0.004)) }[kind] || ((x, z) => ss(90, 350, Math.hypot(x, z)) * 18 * (0.6 + fb(x * 0.005, z * 0.005)));
  const terr = kind === 'kharbranth' || kind === 'thaylen', gy = (x, z) => { const y = rise(x, z); return terr ? (Math.floor(y / 9) + ss(0.7, 1, (y / 9) % 1)) * 9 : y; };
  W.add(K.mesh(K.terrain(160, 8, () => 0, { tile: 4 }), gm));
  const lm = await landMat({ a: 'ground', b: 'grass', cb: [0.8, 0.8, 0.9], cr: '#7c7068', tile: 10, rtile: 20, big: true, fog: 0.6, haze: [0, 150, 0.35], snow: [320, 0.8] });
  const outer = K.terrain(1400, O.hi ? 140 : 90, (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 78 ? -0.3 : gy(x, z) - 0.3), { warp: 1.5 });
  { const n = outer.attributes.position.count, c4 = new Float32Array(n * 4).fill(0.8), uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { c4[i * 4 + 3] = 1; uv[i * 2] = 0.2; } outer.setAttribute('color', new THREE.BufferAttribute(c4, 4)); outer.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); outer.deleteAttribute('splat'); W.add(new THREE.Mesh(outer, lm)); }
  ringLand(O, lm, (x, z, r) => gy(x, z) * 0.8 - 10 + ss(600, 1500, r) * 380 * upland(x * 0.0015, z * 0.0015, 4, 5) * (kind === 'thaylen' ? ss(300, -300, z) : 1), { r0: 600, r1: 2100, cover: () => 0.5 });

  const g = O.g.at(0, 0, 0), lod0 = O.hi ? 0 : 1;
  // ---- paving
  const c1 = col(kind === 'azir' ? '#a08468' : '#948c80'), c2 = col(kind === 'kholinar' ? '#6c707a' : '#74685e');
  inlay(g, 0, 0, 8.5, c1, c2);
  const frame = (hx, hz, w, c) => { for (const s of [-1, 1]) { band(g, s * hx, -hz - w / 2, s * hx, hz + w / 2, w, c); band(g, -hx, s * hz, hx, s * hz, w, c); } };
  frame(L.hx * 0.55, L.hz * 0.62, 0.5, c2); frame(L.hx - 0.5, L.hz - 0.5, 0.5, c2);
  for (const s of [-1, 1]) for (const q of [-1, 1]) { band(g, q * 3, s * 10.6, q * 3, s * (L.hz - 0.5), 0.3, c2); band(g, s * 10.6, q * 3, s * (L.hx - 0.5), q * 3, 0.3, c2); inlay(g, s * L.hx * 0.77, q * L.hz * 0.8, 2.6, c1, c2); }
  // a grid of darker courses through the outer setts
  for (let z = -L.hz + 6; z < L.hz - 3; z += 6) for (const s of [-1, 1]) Math.abs(z) < L.hz * 0.62 ? band(g, s * L.hx * 0.55, z, s * (L.hx - 0.5), z, 0.3, c1) : band(g, s > 0 ? 0 : -L.hx + 0.5, z, s > 0 ? L.hx - 0.5 : 0, z, 0.3, c1);
  for (let x = -L.hx + 5.5; x < L.hx - 3; x += 5.5) for (const s of [-1, 1]) if (Math.abs(x) < L.hx * 0.55) band(g, x, s * L.hz * 0.62, x, s * (L.hz - 0.5), 0.3, c1);
  // raised walks before the houses
  for (const s of [-1, 1]) for (const q of [-1, 1]) {
    g.box('stone', 3.2, 0.16, Z - st, s * (X - 1.6), -0.02, q * (st + (Z - st) / 2), '#b0a898', { bev: 0.03 });
    g.box('stone', X - st - 3.2, 0.16, 3.2, q * (st + (X - st - 3.2) / 2), -0.02, s * (Z - 1.6), '#b0a898', { bev: 0.03 });
  }

  // ---- frontages
  const shop = market ? 0.75 : 0.35;
  const row = (x0, z0, x1, z1, ry, { lod = lod0, deep = 10 } = {}) => {
    const len = Math.hypot(x1 - x0, z1 - z0); let at = 0;
    while (at < len - 3) {
      let w = R.range(6.5, 11); if (len - at - w < 6) w = len - at; const t = (at + w / 2) / len, x = lerp(x0, x1, t), z = lerp(z0, z1, t), back = R() < 0.3 ? R.range(0.4, 1.4) : 0;
      const gg = (lod ? O.far : O.g).at(x - Math.sin(ry) * back, gy(x, z) - (gy(x, z) > 0.5 ? 0.5 : 0), z - Math.cos(ry) * back, ry);
      A.house(gg, R, S, { w: w - 0.05, d: deep + R.range(-1, 3), floors: R.int(...S.floors), lod, shop });
      if (!lod) O.foot(x - Math.sin(ry) * 4, z - Math.cos(ry) * 4, w / 2, 4, ry, 0.5);
      at += w;
    }
  };
  for (const s of [-1, 1]) for (const q of [-1, 1]) {
    row(s * X, q * st, s * X, q * (Z + 10), -s * Math.PI / 2);
    row(q * st, s * Z, q * X, s * Z, s > 0 ? Math.PI : 0);
    // streets leading away
    row(s * (X + 12), q * (st + 1), s * (X + 60), q * (st + 1), q > 0 ? Math.PI : 0, { lod: 1 });
    row(q * (st + 1), s * (Z + 12), q * (st + 1), s * (Z + (s < 0 ? 34 : 60)), -q * Math.PI / 2, { lod: 1 });
  }
  gateway(O.g.at(0, 0, -Z - 40, 0), R, S, 11, flag);
  for (const s of [-1, 1]) A.house(O.far.at(s * (X + 66), gy(s * (X + 66), 0), 0, -s * Math.PI / 2), R, S, { w: 16, d: 12, floors: 4, lod: 1, top: 'dome' });
  A.house(O.far.at(0, 0, Z + 66, Math.PI), R, S, { w: 16, d: 12, floors: 4, lod: 1, top: 'spire' });

  // ---- the wider city
  const roofs = { alethi: ['slope', 'flat', 'dome', 'gable', 'tower'], kholinar: ['dome', 'slope', 'tower', 'flat', 'gable'], kharbranth: ['flat', 'dome', 'slope', 'tower', 'flat'], thaylen: ['gable', 'gable', 'dome', 'slope'], azir: ['dome', 'dome', 'flat', 'tower'] }[sname];
  const pitch = O.hi ? 17 : 24, reach = kind === 'kharbranth' ? 420 : 340;
  O.far.at(0, 0, 0);
  for (let x = -reach; x <= reach; x += pitch) for (let z = -reach; z <= reach; z += pitch) {
    const px = x + R.range(-3, 3), pz = z + R.range(-3, 3), d = Math.hypot(px, pz);
    if (d > reach || (Math.abs(px) < X + 22 && Math.abs(pz) < Z + 22) || ((Math.abs(px) < 22 || Math.abs(pz) < 22) && d < 110)) continue;
    if (Math.abs(((px % 85) + 85) % 85) < 8 || Math.abs(((pz % 85) + 85) % 85) < 8 || R() < 0.12) continue;
    if (kind === 'thaylen' && pz > 150) continue;
    const w = R.range(8, pitch - 3), near = d < 150;
    M.farHouse(O.far, R, px, gy(px, pz), pz, (R() < 0.5 ? 0 : Math.PI / 2) + R.range(-0.1, 0.1), { w, d: R.range(8, pitch - 4), h: R.range(7, 16) * (near ? 1.25 : 1) + (R() < 0.1 ? 8 : 0), c: tint(R.pick(S.wall), R.range(0.6, 0.8)), roof: S.bronze ? '#9a6a34' : tint(R.pick(S.roof), 0.8), kind: R() < 0.06 ? 'tower' : R.pick(roofs.slice(0, 4)) });
  }
  // ---- landmarks
  const F0 = (x, z, ry, s, dy = 0) => O.far.at(x, gy(x, z) + dy, z, ry, s);
  if (kind === 'kholinar' || (!L.site && !market)) {
    M.kholinar(F0(70, -400, -0.2, 1.7, -5), { lo: !O.hi });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + R() * 0.3, [x, z] = polar(a, R.range(150, 300)); if (Math.abs(x - 70) < 120 && z < -250) continue; M.windblade(F0(x, z, R.range(-0.5, 0.5) + 1.2, 1), { len: R.range(70, 130), h: R.range(35, 70), th: R.range(5, 8), bend: R.range(10, 25), seed: i + 20, lo: !O.hi }); }
  } else if (kind === 'azir') { M.temple(F0(0, -320, 0.3, 1.3), { lo: !O.hi }); for (const s of [-1, 1]) M.temple(F0(s * 230, -120, 0, 0.8), { lo: true, roof: '#8a5a30' }); }
  else if (kind === 'kharbranth') { M.temple(F0(0, -330, 0, 1.5, -5), { kind: 'hall', c: '#c8b0a0', roof: '#6a3a48', lo: !O.hi }); for (let i = 0; i < 8; i++) { const x = R.range(-250, 250), z = R.range(-300, -150); if (Math.abs(x) > 60) M.farHouse(O.far.at(0, 0, 0), R, x, gy(x, z), z, 0, { w: 14, d: 14, h: 26, c: '#a08878', roof: '#6a4048', kind: 'tower' }); } }
  else if (kind === 'thaylen') { M.temple(F0(-30, -280, 0.2, 1.3, -5), { kind: 'hall', c: '#b8b4aa', roof: '#3e6460', lo: !O.hi }); }
  else { M.temple(F0(R.range(-60, 60), -280, R.range(-0.4, 0.4), 0.85), { kind: market ? 'azir' : 'hall', c: '#b0a490', roof: market ? '#7a6a50' : '#5a6070', lo: !O.hi }); }

  // ---- life in the square
  for (const s of L.solids) { if (s.model === 'stall' || s.model === 'cart' || s.model === 'crates') { paint.blot(1, s.x, s.z, s.r + 2, 0.7); if (R() < (market ? 0.8 : 0.5)) { const a = R() * TAU, [dx, dz] = polar(a, s.r + 1.3); if (O.open(s.x + dx, s.z + dz, 0.8)) spread(O.low.at(s.x + dx, 0, s.z + dz, -a), R, S); } } else apron(O.low.at(0, 0, 0), s.x, s.z, s.r + 0.5, c1, c2); }
  for (let i = 0; i < (market ? 8 : 2); i++) { const x = R.range(-L.hx + 3, L.hx - 3), z = R.range(-L.hz + 3, L.hz - 3); if (Math.hypot(x, z) > 11 && O.open(x, z, 2) && O.claim(x, z, 3)) spread(O.low.at(x, 0, z, Math.round(R() * 4) * 1.5708 + R.range(-0.2, 0.2)), R, S); }
  for (const s of O.take('stall', 'well', 'planter', 'statue')) {
    const gg = O.g.at(s.x, 0, s.z, s.model === 'stall' ? face(s.x, s.z) : s.ry);
    if (s.model === 'stall') { A.stall(gg, R, R.pick(S.cloth), { w: 2.8, lod: lod0 }); O.foot(s.x, s.z, 1.5, 1, face(s.x, s.z), 0.45); }
    else if (s.model === 'well') { fountain(gg, S); O.foot(s.x, s.z, 1.7, 1.7, 0, 0.6, true); }
    else if (s.model === 'planter') { planter(gg, R, S, O); O.foot(s.x, s.z, 0.95, 0.95, 0, 0.6, true); }
    else { plinth(gg, S); O.foot(s.x, s.z, 1, 1, s.ry, 0.6); }
  }
  O.take('lamp', 'banner', 'planter');
  for (const d of O.decor('lamp', 'banner', 'planter')) { if (d.model === 'planter') { if (O.open(d.x, d.z, 1)) { const gg = O.g.at(d.x, 0, d.z, d.ry); gg.lathe('ashlar', [[0.4, 0], [0.5, 0.35], [0.55, 0.4], [0.45, 0.4]], 0, 0, 0, tint(S.trim, 1.0), 10); gg.in(0, 0.36, 0, 0, g => P.shale(g, R, { n: 5, h: 0.7, lo: true })); O.foot(d.x, d.z, 0.5, 0.5, 0, 0.5, true); } continue; } if (O.out(d.x, d.z) < -6) continue; const gg = O.g.at(d.x, 0, d.z, face(d.x, d.z)); if (d.model === 'lamp') { streetLamp(gg); O.lamp(d.x, 3.4, d.z, '#a8d0ff', 22, 16); } else if (d.model === 'banner') P.standard(gg, flag, { h: 5.5, ph: R() }); }
  // along the walks: stalls, benches, planters, goods and trees in tubs
  const edgeSpots = [];
  for (const s of [-1, 1]) for (const q of [-1, 1]) {
    for (let z = st + 3; z < Z - 5; z += R.range(4.5, 6.5)) edgeSpots.push([s * (L.hx + 1.6), q * z, -s * Math.PI / 2]);
    for (let x = st + 3; x < X - 5; x += R.range(4.5, 6.5)) edgeSpots.push([q * x, s * (L.hz + 1.6), s > 0 ? Math.PI : 0]);
  }
  edgeSpots.forEach(([x, z, ry], i) => {
    const gg = O.g.at(x, 0, z, ry), u = R();
    if (i % 4 === 0) { gg.in(2, 0, 0.6, 0, g => streetLamp(g)); const p = gg.w(2, 3.4, 0.6); O.lamp(p.x, p.y, p.z, '#a8d0ff', 22, 16); }
    if (u < (market ? 0.6 : 0.22)) { A.stall(gg, R, R.pick(S.cloth), { lod: lod0 }); O.foot(x, z, 1.5, 1, ry, 0.4); }
    else if (u < (market ? 0.75 : 0.42)) { gg.box('ashlar', 3, 0.6, 1.4, 0, 0, 0, tint(S.trim, 1.05)); for (let k = -1; k <= 1; k++) gg.in(k, 0.55, 0, k, g => (k ? g.stamp(F.bushT(k + 1 & 1, 1), [0.85, 0.9, 0.75]) : P.shale(g, R, { n: 5, h: 1, lo: true })), 0.75); if (!market && R() < 0.6) plant(O, sname === 'azir' ? 'palm' : 'spread', x, z, 0.75, { y: 0.5 }); O.foot(x, z, 1.5, 0.7, ry); }
    else if (u < (market ? 0.9 : 0.6)) { R() < 0.5 ? P.stores(gg, R, 4) : (() => { for (let k = 0; k < 6; k++) P.jar(gg, R.range(-1.2, 1.2), 0, R.range(-0.5, 0.5), R.range(1, 1.7), R.pick(['#9a6040', '#a07850', '#7a5a48'])); })(); O.foot(x, z, 1.3, 0.8, ry, 0.4); }
    else if (u < 0.75 && !market) { gg.box('ashlar', 2.4, 0.12, 0.6, 0, 0.42, 0, tint(S.trim, 1.1)); for (const s of [-0.9, 0.9]) gg.box('ashlar', 0.3, 0.42, 0.5, s, 0, 0, tint(S.trim, 1)); }
    else if (u < 0.85 && !market) { gg.cyl('wood', 0.5, 0.5, 0.05, 0, 0.75, 0, '#8a7058', 10); gg.cyl('iron', 0.04, 0.04, 2.6, 0, 0, 0, '#ffffff', 5); gg.grid('canvas', [0, 1].map(j => Array.from({ length: 8 }, (_, k) => { const a = (-k / 8) * TAU, r = j ? 0.02 : 1.5; return [Math.cos(a) * r, j ? 2.8 : 2.2, Math.sin(a) * r]; })), R.pick(S.cloth), { close: true, uv: () => [0.1, 0.2] }); for (const s of [-1, 1]) gg.box('wood', 0.4, 0.45, 0.4, s * 0.9, 0, 0, '#7a6450', { bev: 0 }); }
    else if (R() < 0.5) B.add('cart', x, 0, z, ry + Math.PI / 2, 0.9);
  });
  // overhead
  O.g.at(0, 0, 0);
  const cols = [flag, '#b8a070', S.cloth[1], S.cloth[2]];
  for (let i = 0; i < (market ? 6 : 3); i++) { const z = lerp(-L.hz + 6, L.hz - 6, (i + 0.5) / (market ? 6 : 3)); if (Math.abs(z) < st + 1) continue; strings(O.g, [-X, 9.5, z - 3], [X, 9.5, z + 3], i % 2 ? ['#ffb060', '#ff9050', '#ffd090'] : cols, i % 2 === 1); }
  if (market) for (let i = 0; i < 4; i++) { // shade sails high over the corners
    const sx = i % 2 ? 1 : -1, sz = i < 2 ? 1 : -1, c = S.cloth[i % S.cloth.length];
    P.awning(O.g, [sx * X, 10, sz * (Z - 2)], [sx * X, 8.5, sz * (Z - 16)], [sx * (X - 9), 8, sz * (Z - 12)], [sx * (X - 12), 9.5, sz * Z], mixc(c, '#b0a080', 0.4), { drop: 0.8, n: 6, ph: R(), stripe: i % 2 ? '#b8ac90' : null });
  }
  for (const s of [-1, 1]) for (const q of [-1, 1]) { P.standard(O.g.at(s * (st + 0.8), 0, q * (L.hz + 0.8), q > 0 ? Math.PI : 0), flag, { h: 7, w: 1.4, len: 3.2, ph: R() }); }
  W.box = { x: L.hx + 2.5, z: L.hz + 3, h: 40 };
}

/** A dead city: colonnades, fallen halls and sand drifting over the paving. */
async function ruins(O) {
  const { W, L, R, K } = O; W.style = { fog: 1.1 };
  await Promise.all([ready(O, { cr: '#8a7a68' }), F.grow(O)]);
  const paint = new Paint(128, 160).fill((x, z, o) => { o[0] = clamp(ss(-0.1, 0.3, fb(x * 0.06, z * 0.06, 4)) + ss(-6, 6, O.out(x, z)) * 0.8, 0, 1); o[1] = ss(0.2, 0.5, fb(x * 0.15, z * 0.15, 2)) * 0.5; });
  const [gm, lm] = await Promise.all([floorMat('flag', 'sand', paint, { tile: 4, cb: [0.85, 0.82, 0.8] }), landMat({ a: 'sand', ca: [0.85, 0.82, 0.8], b: 'ground', cr: '#8a7a68', big: true, fog: 0.6, haze: [0, 120, 0.4], rtile: 20 })]);
  W.groundTex = 'flag'; W.add(K.mesh(K.terrain(200, 8, () => 0, { tile: 4 }), gm));
  ringLand(O, lm, (x, z, r) => -0.2 + ss(90, 300, r) * 20 * (0.5 + fb(x * 0.01, z * 0.01)) + ss(350, 1300, r) * 300 * upland(x * 0.002, z * 0.002, 4, 5), { r0: 60, r1: 2000, cover: (x, z) => 0.4 + fb(x * 0.01, z * 0.01) });
  boulders(O); looseStones(O);
  for (const s of O.take('ruin')) { P.brokenColumn(O.g.at(s.x, 0, s.z, s.ry), R, { h: R.range(2.5, 5), fallen: false }); O.foot(s.x, s.z, 0.9, 0.9, 0, 0.6, true); }
  const C = '#b0a898', X = L.hx + 5, Z = L.hz + 5;
  // colonnade around the court, whole in places
  for (const s of [-1, 1]) {
    let prev = null;
    for (let z = -Z; z <= Z; z += 5) { const whole = vn(z * 0.08, s * 5 + O.seed) > 0.45, x = s * X;
      if (whole) { O.g.at(x, 0, z); O.g.box('stone', 1.8, 0.5, 1.8, 0, 0, 0, C); O.g.lathe('ashlar', [[0.75, 0.5], [0.6, 0.8], [0.52, 7], [0.8, 7.4], [0.8, 7.7]], 0, 0, 0, tint(C, 1.15), 14); if (prev !== null) O.g.box('ashlar', 1.5, 1.2, 5.2, 0, 7.7, -2.5, tint(C, 1.1), { bev: 0.04 }); prev = z; }
      else { prev = null; if (R() < 0.8) P.brokenColumn(O.g.at(x, 0, z, R() * 3), R, { r: 0.6, h: R.range(1, 5), c: C }); } }
    for (let z = -Z; z < Z; z += 14) if (R() < 0.75) P.ruinWall(O.g.at(s * (X + 9), 0, z + 6, Math.PI / 2), R, { len: 13, h: R.range(5, 10), d: 1.4, c: C, lod: 1, arch: R() < 0.5 });
    for (let x = -X + 6; x < X; x += 14) if (Math.abs(x) > 8) P.ruinWall(O.g.at(x, 0, s * (Z + 4), 0), R, { len: 12, h: R.range(4, 9), d: 1.4, c: C, lod: 1, arch: R() < 0.4 });
  }
  inlay(O.g.at(0, 0, 0), 0, 0, 8, '#8a847a', '#7a746a');
  for (let i = 0; i < 40 * O.k; i++) { const [x, z] = polar(R() * TAU, R.range(60, 220)), g = O.far.at(x, 0, z, R() * 3), h = R.range(8, 30);
    if (i % 3) P.ruinWall(g, R, { len: R.range(12, 24), h: h * 0.6, d: 2.5, c: C, lod: 1, arch: true }); else { g.lathe('ashlar', [[6, -1], [5, h * 0.6], [4.6, h]], 0, 0, 0, C, 10); for (let k = 0; k < 5; k++) g.box('ashlar', 2.5, R.range(1, 6), 1.5, Math.cos(k) * 4, h - 0.5, Math.sin(k) * 4, C, { ry: -k, bev: 0 }); } }
  for (let i = 0; i < 160 * O.k; i++) { const [x, z] = polar(R() * TAU, R.range(8, 50)); if (!O.open(x, z) && O.out(x, z) < 0) continue; const s = O.out(x, z) < 0 ? R.range(0.1, 0.25) : R.range(0.3, 1); (O.out(x, z) < 0 ? O.low : O.g).at(x, -0.03, z, R() * 3).box('ashlar', s * 1.6, s * 0.6, s, 0, 0, 0, tint(C, R.range(0.8, 1.1)), { bev: 0 }); }
  stacks(O, 8, 120, 300, { h: [15, 40], r: [12, 22], sz: 0.7 }); outcrops(O, 20, 15, 80);
  gravel(O, { n: 600, r: 45 }); undergrowth(O, { bush: 30, ros: 50, c: [1.1, 1.0, 0.75] });
  meadow(O, (x, z) => (vn(x * 0.2, z * 0.2) > 0.62 ? 0.6 : 0), { n: 1500, r: 50, h: 0.3, c: [1.0, 0.9, 0.65], dry: [1.1, 0.95, 0.65] });
}
