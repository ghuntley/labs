// Hostile aircraft, surface targets, the fortress and friendly support craft.
// Aircraft point down -Z. Surface models sit on y = 0.
import { Builder, MAT, lerp, lerp3 } from './mesh.js';
import { rows, K, missile, nozzle, intake } from './models.js';

const done = (b, extra = {}, aoRes = 40) => Object.assign(b.build({ aoRes, ao: aoRes > 0 }), extra);
const st = (x, y, z, c, t = 0.05) => ({ p: [x, y, z], c, t });

function canopy(b, z0, z1, y, w, h) {
  const L = z1 - z0;
  const c = rows([[z0, 0.04, 0.02, y - 0.1], [z0 + L * 0.2, w * 0.75, h * 0.6, y], [z0 + L * 0.45, w, h, y + 0.03], [z0 + L * 0.75, w * 0.8, h * 0.7, y + 0.08], [z1, w * 0.2, 0.05, y + 0.1]], b.seg(12, 5), ['z', 'w', 'ht', 'y']).map(s => ({ ...s, hb: 0.3, et: 2.2 }));
  b.set('glass');
  b.loft(c, { seg: 12, arc: [-0.15, Math.PI + 0.15], mat: r => (c[r].z > z0 + L * 0.78 ? MAT.paint : MAT.glass) });
}

function body(b, tbl, radome = -1e9, tail = 1e9, seg = 18) {
  const f = rows(tbl, b.seg(26, 10), K);
  b.set('paint');
  b.loft(f, { seg, caps: [false, true], mat: r => (f[r].z < radome ? MAT.radome : f[r].z > tail ? MAT.metal : MAT.paint) });
  return f;
}

function fin(b, x, y, z, h, c0, c1, sweep, cant, tip = true) {
  const fx = Math.sin(cant), fy = Math.cos(cant), up = [fy, -fx, 0];
  const F = u => st(x + fx * h * u, y + fy * h * u, z + sweep * u, lerp(c0, c1, u), 0.05);
  b.set('paint'); b.wing([F(0), F(tip ? 0.8 : 1)], { up, n: 6, capTip: !tip });
  if (tip) { b.set('accent'); b.wing([F(0.8), F(1)], { up, n: 6 }); }
}

function mainWing(b, root, tip, mid = null) {
  const at = u => ({ p: lerp3(root.p, tip.p, u), c: lerp(root.c, tip.c, u), t: lerp(root.t, tip.t, u) });
  b.set('paint');
  b.wing(mid ? [root, mid, at(0.82)] : [root, at(0.82)], { n: 7, capTip: false });
  b.set('accent'); b.wing([at(0.82), tip], { n: 7 });
}

// Light multirole fighter: single engine, single fin, chin intake.
export function raider(lod = 0.6) {
  const b = new Builder(lod);
  body(b, [[-7.5, .02, .02, .02, -.2, 2, 2], [-6.5, .35, .3, .28, -.15, 2, 2], [-4.5, .62, .55, .45, 0, 2.2, 2.4], [-2, .8, .7, .6, 0, 2.3, 2.6], [1, .85, .68, .65, 0, 2.2, 2.4], [4, .72, .62, .62, 0, 2, 2], [6, .6, .6, .6, 0, 2, 2]], -5.6, 5.4);
  canopy(b, -4.8, -0.6, 0.45, 0.48, 0.62);
  const chin = rows([[-3.2, .55, .3, .35, -.75, 3], [-1.5, .62, .35, .4, -.7, 3], [1.5, .6, .3, .3, -.5, 2.5], [3.5, .3, .2, .1, -.4, 2]], 8, ['z', 'w', 'ht', 'hb', 'y', 'e']);
  b.set('paint'); b.loft(chin, { seg: 12 }); intake(b, chin[0], 1, 12);
  nozzle(b, 0, 0, 6, 0.58, 1.2);
  fin(b, 0, 0.5, 2.6, 3.0, 3.6, 1.3, 2.6, 0);
  b.mirror((b, s) => {
    b.set('paint'); b.wing([st(.5, .1, -3.8, 6, .04), st(1.3, .05, -1.4, 4.4, .05)], { n: 6 });
    mainWing(b, st(1.2, .05, -1.5, 4.5, .05), st(5.2, 0, 1.6, 1.3, .04));
    b.set('paint2'); b.wing([st(.6, 0, 4.2, 2.4, .045), st(3.1, -.3, 6.0, 1.0, .04)], { n: 5 });
    b.at([5.3, 0, 1.8], () => missile(b, 2.8, .08));
    b.at([3.2, -.45, 1.6], () => missile(b, 3, .1));
  });
  return done(b, { nozzles: [[0, 0, 7.2, .48]], tips: [[5.3, 0, 3], [-5.3, 0, 3]], span: 10.6 });
}

// Tailless delta interceptor with canards.
export function dart(lod = 0.6) {
  const b = new Builder(lod);
  body(b, [[-8, .02, .02, .02, -.1, 2, 2], [-6.5, .32, .3, .28, -.05, 2, 2], [-4, .58, .58, .5, 0, 2, 2.2], [-1, .8, .7, .65, 0, 2.2, 2.4], [3, .8, .7, .7, 0, 2, 2], [6.2, .64, .64, .64, 0, 2, 2]], -6, 5.6);
  canopy(b, -5.4, -1.8, 0.45, 0.42, 0.55);
  nozzle(b, 0, 0, 6.2, 0.62, 1.3);
  fin(b, 0, 0.55, 1.8, 3.2, 4.6, 1.2, 3.8, 0);
  b.mirror(b => {
    const n = rows([[-3.4, .32, .5, .5, -.05, .85, 2.5], [-1, .42, .55, .55, -.05, .85, 2.5], [2, .3, .4, .4, 0, .7, 2]], 6, ['z', 'w', 'ht', 'hb', 'y', 'x', 'e']);
    b.set('paint'); b.loft(n, { seg: 10 }); intake(b, n[0], .8, 10);
    mainWing(b, st(.8, -.15, -2.2, 7.6, .04), st(4.8, -.3, 3.9, 1.2, .035));
    b.set('paint2'); b.wing([st(.9, .35, -3.6, 1.5, .05), st(2.3, .5, -2.5, .6, .04)], { n: 4 });
    b.at([2.8, -.6, 2.6], () => missile(b, 3, .1));
  });
  return done(b, { nozzles: [[0, 0, 7.5, .52]], tips: [[4.8, -.3, 5], [-4.8, -.3, 5]], span: 9.6 });
}

// Heavy strike fighter: broad nose, twin engines, straight-ish wings, pods.
export function striker(lod = 0.6) {
  const b = new Builder(lod);
  body(b, [[-8, .05, .04, .04, -.3, 2.5, 2.5], [-7, .6, .4, .4, -.25, 3, 3], [-5, .95, .7, .6, -.1, 3, 3], [-2, 1.3, .8, .7, 0, 3, 3], [2, 1.5, .75, .7, 0, 3, 3], [5.5, 1.4, .6, .6, 0, 3, 3], [7, 1.2, .5, .5, 0, 3, 3]], -6.6);
  canopy(b, -6.2, -2.2, 0.55, 0.75, 0.6);
  b.mirror(b => {
    const n = rows([[-2.6, .6, .6, .6, -.2, 1.7, 5], [0, .7, .7, .7, -.15, 1.7, 4], [4, .7, .7, .7, -.05, 1.5, 2.5], [6.6, .62, .62, .62, 0, 1.3, 2]], 10, ['z', 'w', 'ht', 'hb', 'y', 'x', 'e']);
    n[0].rake = -.4;
    b.set('paint'); b.loft(n, { seg: 12 }); intake(b, n[0], 1, 12);
    nozzle(b, 1.3, 0, 6.6, .6, 1.1);
    mainWing(b, st(2.2, .2, -1.2, 5, .07), st(7, .1, 1.8, 2.2, .05));
    b.set('paint2'); b.wing([st(2, .1, 4.6, 2.6, .05), st(4.4, .1, 6.2, 1.4, .04)], { n: 5 });
    fin(b, 1.7, .5, 3.2, 2.8, 3.4, 1.6, 1.8, .2);
    b.set('store');
    for (const x of [3.6, 5.2]) b.lathe([[-.6, .05], [0, .32], [2.6, .32], [3.2, .1]], { x, y: -.55, seg: 8 });
    b.set('dark'); b.tube([.9, -.3, -6.5], [.9, -.3, -8.2], .09, .07, { seg: 6 });
  });
  return done(b, { nozzles: [[1.3, 0, 7.7, .5], [-1.3, 0, 7.7, .5]], tips: [[7, .1, 4], [-7, .1, 4]], span: 14 });
}

// Air-superiority hunter: long chined body, cranked wing, canted tails.
export function hunter(lod = 0.6) {
  const b = new Builder(lod);
  body(b, [[-9.5, .03, .02, .02, 0, 1.6, 1.6], [-8, .5, .3, .25, 0, 1.6, 1.6], [-5.5, .95, .6, .45, 0, 1.7, 1.8], [-2.5, 1.7, .8, .6, 0, 1.8, 2.4], [1, 2.0, .75, .6, 0, 1.8, 2.6], [5, 1.8, .6, .55, 0, 2, 2.4], [7.4, 1.5, .5, .5, 0, 2.2, 2.2]], -7.6);
  canopy(b, -6.8, -2.4, 0.5, 0.5, 0.62);
  b.mirror(b => {
    const n = { z: -3.6, w: .5, ht: .45, hb: .45, y: -.15, x: 1.75, e: 4, sweep: .3 };
    b.set('paint'); b.loft([n, { ...n, z: -1, sweep: 0, w: .55 }, { ...n, z: 4, x: 1.3, sweep: 0 }], { seg: 10 }); intake(b, n, 1, 10);
    nozzle(b, .85, 0, 7.4, .55, 1.2);
    mainWing(b, st(1.9, 0, -1.8, 6.8, .045), st(6.8, -.1, 3.0, 1.4, .035));
    b.set('paint2'); b.wing([st(1.6, 0, 5.4, 3, .04), st(4.3, 0, 7.6, 1.2, .035)], { n: 5 });
    fin(b, 1.5, .45, 3.8, 3.0, 3.6, 1.3, 2.4, .48);
    b.at([3.8, -.4, 2.4], () => missile(b, 3.4, .1));
  });
  return done(b, { nozzles: [[.85, 0, 8.6, .46], [-.85, 0, 8.6, .46]], tips: [[6.8, -.1, 4.4], [-6.8, -.1, 4.4]], span: 13.6 });
}

// Ace: forward-swept wings and canards.
export function ace(lod = 0.7) {
  const b = new Builder(lod);
  body(b, [[-10, .02, .02, .02, -.3, 2, 2], [-8.5, .4, .36, .3, -.2, 2, 2], [-6, .7, .7, .5, 0, 2.2, 2.4], [-3, 1.0, .85, .55, .1, 2.3, 2.8], [1, 1.3, .75, .5, .1, 2.2, 3], [5, 1.1, .55, .4, .05, 2.2, 3], [9.6, .3, .25, .2, 0, 2, 2]], -7.8);
  canopy(b, -7, -2.4, 0.6, 0.52, 0.7);
  b.mirror(b => {
    const n = rows([[-3, .55, .55, .55, -.35, 1.35, 4], [0, .68, .65, .65, -.25, 1.35, 3], [4, .7, .68, .68, -.1, 1.3, 2.2], [7.4, .64, .64, .64, 0, 1.25, 2]], 10, ['z', 'w', 'ht', 'hb', 'y', 'x', 'e']);
    n[0].rake = -.5;
    b.set('paint'); b.loft(n, { seg: 12 }); intake(b, n[0], 1, 12);
    nozzle(b, 1.25, 0, 7.4, .62, 1.3);
    b.set('paint'); b.wing([st(.6, .2, -5, 11, .04), st(2.6, .15, 0, 6.5, .05)], { n: 7 });
    mainWing(b, st(2.5, .15, 1.6, 4.8, .05), st(7.4, .1, -1.6, 1.6, .04));
    b.set('accent'); b.wing([st(.8, .3, -5.2, 1.8, .05), st(2.9, .4, -3.9, .7, .04)], { n: 5 });
    b.set('paint2'); b.wing([st(1.9, 0, 6.6, 2.4, .045), st(4.4, -.1, 8.2, 1.0, .035)], { n: 5 });
    fin(b, 1.6, .5, 4.6, 3.0, 3.2, 1.3, 2.2, .3);
    b.at([7.5, .1, -1.2], () => missile(b, 3, .09));
  });
  return done(b, { nozzles: [[1.25, 0, 8.7, .52], [-1.25, 0, 8.7, .52]], tips: [[7.5, .1, .2], [-7.5, .1, .2]], span: 15 });
}

function pod(b, x, y, z, r, len, seg = 12) {
  b.set('paint');
  b.lathe([[z, r * .85], [z + len * .08, r], [z + len * .6, r * .95], [z + len, r * .62]], { x, y, seg });
  b.set('dark');
  b.lathe([[z, r * .85], [z + .02, r * .72], [z + len * .1, r * .7]], { x, y, seg, inward: true });
  const disc = (zz, rr, dir) => {
    const n = b.seg(seg, 6);
    b.cap(Array.from({ length: n }, (_, k) => [x + Math.cos(k / n * 6.2832) * rr, y + Math.sin(k / n * 6.2832) * rr, zz]), [x, y, zz - dir * 5]);
  };
  disc(z + len * .1, r * .72, -1);
  b.set('burner'); disc(z + len - .05, r * .6, 1);
}

// Gunship: flying-wing heavy with four buried engines.
export function bomber(lod = 0.7) {
  const b = new Builder(lod);
  body(b, [[-13, .3, .1, .1, 0, 2, 2], [-10, 2.6, 1.5, 1.0, 0, 2, 2.4], [-5, 4.2, 2.4, 1.5, 0, 2.2, 2.6], [2, 4.6, 2.4, 1.6, 0, 2.2, 2.6], [8, 3.8, 1.7, 1.2, 0, 2.2, 2.6], [12, 2.2, .8, .6, 0, 2.2, 2.4]], -1e9, 1e9, 20);
  canopy(b, -10.5, -5.5, 1.5, 1.5, 0.9);
  b.mirror((b, s) => {
    b.set('paint');
    b.wing([st(3, 0, -8.5, 19, .12), st(8, .2, -4.5, 13, .11), st(13, .4, -.5, 10, .09)], { n: 8, capTip: false });
    mainWing(b, st(13, .4, -.5, 10, .09), st(24, 1.2, 8, 3.5, .07));
    for (const x of [6.5, 10.5]) {
      const z = -3 + (x - 6.5) * .8;
      pod(b, x, 1.5, z, 1.35, 10);
    }
    fin(b, 15, .8, 3, 4.5, 5.5, 2.2, 3.5, .5);
    // belly turret and missile racks
    b.set('paint2'); b.ellipsoid([4, -1.6, 2], [1.3, 1, 1.6], 10, 6);
    b.set('dark'); b.tube([4, -1.9, 3], [4, -2.4, 6.5], .18, .14, { seg: 6 });
    b.set('paint2'); b.box([9, -1.3, 3], [2.4, 1, 5], { ch: .2 });
    b.set('glow', .8); b.box([18, .75, 4.2], [3, .5, .3]);
    b.set('light', s > 0 ? 1 : 0); b.ellipsoid([24, 1.2, 9], [.3, .3, .5], 6, 4);
  });
  b.set('paint2'); b.ellipsoid([0, -1.8, 6], [1.6, 1.2, 2], 10, 6);
  b.set('dark'); for (const x of [-.4, .4]) b.tube([x, -2.1, 7], [x, -2.3, 12], .2, .16, { seg: 6 });
  b.set('glow', 1); b.box([0, 2.45, 2], [.5, .2, 6]);
  return done(b, { nozzles: [[6.5, 1.5, 7, .8], [-6.5, 1.5, 7, .8], [10.5, 1.5, 10.2, .8], [-10.5, 1.5, 10.2, .8]], tips: [[24, 1.2, 11], [-24, 1.2, 11]], span: 48, plate: .05 }, 48);
}

export function missileModel() {
  const b = new Builder(0.8);
  missile(b, 3.6, 0.14, 8);
  return done(b, {}, 0);
}

// ------------------------------------------------------------------ surface
function launcher(b, x, y, z, s = 1, tilt = 0.7) {
  b.at([x, y, z], () => {
    b.set('paint2'); b.tube([0, 0, 0], [0, 1.2, 0], 1.6, 1.4, { seg: 10 });
    b.set('paint'); b.box([0, 1.8, 0], [2.2, 1.4, 2.6], { ch: .2 });
    const c = Math.cos(tilt), n = Math.sin(tilt);
    b.frame([0, 3, 0], [1, 0, 0], [0, c, n], [0, -n, c], () => {
      b.set('paint'); b.box([0, 0, 0], [3.4, 2, 5], { ch: .15 });
      b.set('dark');
      for (const i of [-1, 0, 1]) for (const j of [-.45, .45]) b.box([i * 1.05, j, -2.52], [.8, .7, .1]);
      b.set('accent'); b.box([0, 1.02, 1.5], [3.0, .08, .8]);
    });
  }, s);
}

function dish(b, x, y, z, r) {
  b.set('metal'); b.tube([x, y, z], [x, y + r, z], r * .12, r * .1, { seg: 6 });
  b.frame([x, y + r * 1.3, z], [1, 0, 0], [0, .8, .6], [0, -.6, .8], () => {
    b.set('store');
    const n = b.seg(14, 8);
    const g = [[0, .01], [.1, .5], [.35, 1]].map(([d, k]) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * 6.283) * r * k, Math.sin(i / n * 6.283) * r * k, -d * r]));
    b.surface(g, { closed: true, inside: [0, 0, 5] });
    b.surface(g.map(row => row.map(p => [p[0], p[1], p[2] + .05 * r])), { closed: true, inside: [0, 0, -50] });
  });
}

// Land SAM site.
export function samSite(lod = 0.7) {
  const b = new Builder(lod);
  const oct = (r, k = 8) => Array.from({ length: k }, (_, i) => [Math.cos((i + .5) / k * 6.2832) * r, Math.sin((i + .5) / k * 6.2832) * r]);
  b.set('concrete'); b.prism(oct(14), -8, 1.5, { inset: .2, bottom: false });
  b.set('deck'); b.prism(oct(10.5), 1.5, 1.7, { bottom: false });
  launcher(b, -3.5, 1.7, 1, 1.5);
  launcher(b, 4.5, 1.7, 3, 1.2, .9);
  b.set('paint2'); b.box([4, 3.2, -5], [5, 3, 4], { ch: .3 });
  dish(b, 4, 4.7, -5, 2.2);
  b.set('concrete');
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .3; b.frame([Math.cos(a) * 10, 2.4, Math.sin(a) * 10], [-Math.sin(a), 0, Math.cos(a)], [0, 1, 0], [-Math.cos(a), 0, -Math.sin(a)], () => b.box([0, 0, 0], [6, 1.6, 1.2], { taper: [1, .6] })); }
  b.set('light', 4); b.ellipsoid([-6, 9, -6], [.5, .5, .5], 6, 4);
  b.set('metal'); b.tube([-6, 1.7, -6], [-6, 9, -6], .2, .12, { seg: 5 });
  return done(b, { span: 26 });
}

function hull(b, len, beam, depth, free) {
  const secs = [];
  const N = b.seg(16, 8);
  for (let i = 0; i <= N; i++) {
    const u = i / N, z = (u - .5) * len;
    const w = beam / 2 * (u < .4 ? Math.sin((u / .4) * Math.PI / 2) ** .8 : u > .85 ? 1 - (u - .85) * 1.2 : 1);
    const sheer = free * (1 + .5 * Math.max(0, 1 - u / .35) ** 2);
    secs.push({ z, w: Math.max(.15, w), sheer, d: depth * (u < .1 ? .4 + u * 6 : 1) });
  }
  const ring = s => [[s.w, s.sheer, s.z], [s.w * .97, s.sheer * .4, s.z], [s.w * .9, 1.2, s.z], [s.w * .82, -s.d * .5, s.z], [s.w * .4, -s.d, s.z], [-s.w * .4, -s.d, s.z], [-s.w * .82, -s.d * .5, s.z], [-s.w * .9, 1.2, s.z], [-s.w * .97, s.sheer * .4, s.z], [-s.w, s.sheer, s.z]];
  const g = secs.map(ring);
  b.set('hull');
  b.surface(g, { closed: false, crease: 40, inside: [0, 0, 0] });
  b.cap(g[N], [0, 0, 0]);
  b.set('deck');
  b.surface(secs.map(s => [[s.w, s.sheer, s.z], [0, s.sheer + .2, s.z], [-s.w, s.sheer, s.z]]), { inside: [0, -50, 0] });
}

function gunTurret(b, x, y, z, s = 1, back = false) {
  b.frame([x, y, z], [back ? -s : s, 0, 0], [0, s, 0], [0, 0, back ? -s : s], () => {
    b.set('paint'); b.box([0, 1.2, 0], [4, 2.4, 5], { ch: .5, taper: [.7, .7], skew: .5 });
    b.set('metal'); b.tube([0, 1.4, -1.5], [0, 2.6, -8], .25, .18, { seg: 6 });
  });
}

function mast(b, x, y, z, h) {
  b.set('paint2'); b.box([x, y + h * .3, z], [h * .22, h * .6, h * .22], { taper: [.4, .4] });
  b.set('metal'); b.tube([x, y + h * .6, z], [x, y + h, z], h * .025, h * .012, { seg: 5 });
  b.box([x, y + h * .7, z], [h * .5, h * .02, h * .03]);
  b.set('store'); b.ellipsoid([x, y + h * .62, z], [h * .09, h * .09, h * .09], 8, 6);
  b.set('light', 4); b.ellipsoid([x, y + h, z], [.5, .5, .5], 6, 4);
}

// Missile boat.
export function boat(lod = 0.7) {
  const b = new Builder(lod);
  hull(b, 44, 9, 2.5, 3.2);
  b.set('paint'); b.box([0, 5, -3], [6.5, 4, 13], { ch: .6, taper: [.8, .8] });
  b.box([0, 8.2, -5], [5, 2.6, 6], { ch: .4, taper: [.85, .8] });
  b.set('glass'); b.box([0, 8.6, -7.75], [4, .9, .5]);
  mast(b, 0, 9.4, -3, 9);
  gunTurret(b, 0, 3.6, -14, .8);
  launcher(b, 0, 3.2, 10, 1.1, .5);
  b.set('accent'); b.box([0, 7.05, 1], [5, .15, 2]);
  return done(b, { span: 44 });
}

// Guided-missile cruiser.
export function cruiser(lod = 0.8) {
  const b = new Builder(lod);
  hull(b, 150, 20, 6, 7);
  b.set('paint');
  b.box([0, 11, -18], [15, 8, 34], { ch: 1.5, taper: [.85, .92] });
  b.box([0, 18.5, -24], [11, 7, 16], { ch: 1.2, taper: [.8, .85] });
  b.box([0, 24, -26], [13, 4, 8], { ch: .8, taper: [.9, .9] });
  b.set('glass'); b.box([0, 24.5, -29.8], [11, 1.4, .6]);
  b.set('dark'); for (const s of [-1, 1]) b.box([s * 5.2, 19, -28], [.6, 4, 4]);
  mast(b, 0, 26, -24, 20);
  b.set('paint'); b.box([0, 13, 6], [9, 12, 12], { ch: 1, taper: [.7, .8] });
  b.set('dark'); b.box([0, 19.5, 6], [5, 1.5, 7]);
  b.set('paint'); b.box([0, 11, 30], [15, 8, 22], { ch: 1, taper: [.9, .95] });
  mast(b, 0, 15, 26, 14);
  gunTurret(b, 0, 8, -52, 1.5);
  gunTurret(b, 0, 15, 36, 1.2, true);
  b.set('deck'); b.box([0, 7.6, -40], [9, 1.2, 9]);
  for (const s of [-1, 1]) { launcher(b, s * 5, 7, 14 + 4, 1.3, .5); b.set('store'); b.ellipsoid([s * 6, 17, -14], [2, 2, 2], 10, 6); }
  b.set('accent'); b.box([0, 7.3, 58], [10, .2, 1.5]); b.box([0, 7.3, 58], [1.5, .2, 10]);
  b.set('glow', .6); for (const s of [-1, 1]) b.box([s * 7.3, 12, -18], [.3, .6, 20]);
  return done(b, { span: 150 }, 56);
}

// Hovering flak platform for the storm stage.
export function skyFort(lod = 0.7) {
  const b = new Builder(lod);
  b.set('paint');
  b.ellipsoid([0, 0, 0], [7, 3.2, 9], 14, 8);
  b.set('paint2'); b.ellipsoid([0, -2.5, 0], [3.5, 2.5, 4], 10, 6);
  b.set('glow', 1.2); b.ellipsoid([0, -4.6, 0], [1.6, .6, 1.6], 8, 4);
  launcher(b, 0, 2.4, 0, 1.3, .3);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 12, z = Math.sin(a) * 12;
    b.set('paint2'); b.tube([x * .4, 0, z * .4], [x, 0, z], 1, .7, { seg: 6 });
    b.frame([x, 0, z], [1, 0, 0], [0, 0, -1], [0, 1, 0], () => {
      b.set('paint'); b.lathe([[-1.5, 3.6], [-1.2, 4.2], [1.2, 4.2], [1.5, 3.6]], { seg: 14 });
      b.set('dark'); b.lathe([[1.5, 3.6], [-1.5, 3.6]], { seg: 14, inward: true });
      const fan = Array.from({ length: 12 }, (_, k) => [Math.cos(k / 12 * 6.2832) * 3.6, Math.sin(k / 12 * 6.2832) * 3.6, 0]);
      b.set('dark'); b.cap(fan, [0, 0, -5]);
      b.set('burner'); b.cap(fan, [0, 0, 5]);
    });
  }
  b.set('light', 4); b.ellipsoid([0, 0, 9], [.6, .6, .6], 6, 4);
  return done(b, { span: 30 });
}

// ------------------------------------------------------------------ fortress
// Model space matches BOSS_PARTS with z flipped (model +Z faces the player).
export function fortress(lod = 0.8) {
  const b = new Builder(lod);
  let seed = 11; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // central hull
  const f = rows([[-120, 2, 1, 1, 0, 2, 2], [-95, 16, 7, 6, 0, 2.5, 3], [-60, 26, 13, 11, 0, 3, 3.5], [-10, 30, 16, 14, 0, 3, 3.5], [30, 28, 15, 14, 0, 3, 3.5], [50, 22, 11, 11, 0, 3, 3]], 22, K);
  b.set('paint'); b.loft(f, { seg: 20, caps: [false, true], crease: 35 });
  // dorsal citadel
  b.set('paint2'); b.box([0, 18, -20], [26, 10, 70], { ch: 3, taper: [.8, .9] });
  b.set('paint'); b.box([0, 27, -28], [16, 10, 34], { ch: 2, taper: [.75, .8] });
  b.box([0, 35, -30], [22, 6, 12], { ch: 1.5, taper: [.9, .85] });
  b.set('glow', .7); b.box([0, 35.5, -24.3], [18, 1.4, .8]); b.box([0, 35.5, -35.7], [18, 1.4, .8]);
  mast(b, 0, 38, -32, 22);
  b.set('store'); for (const s of [-1, 1]) b.ellipsoid([s * 8, 26, 2], [4, 4, 4], 10, 6);
  // reactor housing
  b.set('paint2'); b.lathe([[44, 17], [50, 17], [54, 14]], { y: -8, seg: 20 });
  b.set('dark'); b.cap(Array.from({ length: 16 }, (_, k) => [Math.cos(k / 16 * 6.283) * 14, -8 + Math.sin(k / 16 * 6.283) * 14, 54.2]), [0, -8, 0]);

  const nozzles = [];
  b.mirror((b, s) => {
    // main wing
    b.set('paint');
    b.wing([st(20, 0, -70, 115, .16), st(60, 2, -35, 80, .15), st(105, 5, 0, 48, .13), st(150, 9, 30, 20, .1)], { n: 9 });
    b.set('accent'); b.wing([st(150, 9, 30, 20, .08), st(162, 10, 40, 10, .08)], { n: 6 });
    // armour strakes
    b.set('paint2');
    b.wing([st(30, 7, -40, 60, .08), st(70, 7.5, -10, 36, .08)], { n: 5 });
    b.wing([st(28, -8, -30, 70, .1), st(55, -8, -5, 50, .1)], { n: 5 });
    // engine banks
    for (const [x, y, z, rr] of [[60, 2, 0, 9], [98, 5, 14, 7.5], [128, 8, 28, 5.5]]) {
      pod(b, x, y, z, rr, 52 - (x - 60) * .3, 14);
      nozzles.push([x * s, y, z + 52 - (x - 60) * .3, rr * .6]);
    }
    fin(b, 112, 8, 8, 34, 40, 14, 26, .45);
    fin(b, 24, 12, 10, 22, 30, 12, 18, .3, false);
    // ventral pylons for turrets
    b.set('paint2');
    b.box([78, -2, 10], [18, 12, 24], { ch: 2 });
    b.box([40, -10, 30], [18, 14, 26], { ch: 2 });
    // ventral keel fins and sponsons
    b.set('paint'); b.wing([st(30, -8, -50, 80, .12), st(34, -30, -10, 36, .1)], { up: [1, 0, 0], n: 6 });
    b.set('paint2'); b.loft(rows([[-70, 2, 2, 2, -4], [-50, 9, 7, 8, -6], [0, 11, 8, 10, -7], [40, 8, 6, 7, -6]], 8, ['z', 'w', 'ht', 'hb', 'y']).map(q => ({ ...q, x: 62, e: 3 })), { seg: 10, caps: [true, true], crease: 35 });
    b.set('glow', .8); b.box([62, -17.2, -5], [3, 1, 50]);
    for (let i = 0; i < 5; i++) { b.set('metal'); b.tube([20 + i * 3, 14, -60 + i * 4], [20 + i * 3, 30 + (i % 2) * 8, -58 + i * 4], .6, .3, { seg: 4 }); }
    // greebles
    for (let i = 0; i < 46; i++) {
      const u = r(), x = 26 + u * 110, le = lerp(-62, 14, u), ch = lerp(105, 40, u);
      const z = le + ch * (.15 + r() * .6), top = r() < .6;
      const th = ch * .055 * (1 - Math.abs(((z - le) / ch) - .3));
      const y = lerp(0, 7, u) + (top ? th : -th) * .8;
      b.set(r() < .5 ? 'paint2' : r() < .8 ? 'paint' : 'metal');
      b.box([x, y, z], [3 + r() * 8, 2 + r() * 3, 5 + r() * 14], { taper: [.8, .85] });
    }
    // light strips
    b.set('glow', .8);
    for (let i = 0; i < 6; i++) { const u = i / 6; b.box([34 + u * 100, lerp(-5.5, 4, u), lerp(38, 46, u)], [10, 1.2, 3]); }
    for (let i = 0; i < 8; i++) b.box([29.5 - Math.max(0, i - 5), 4, -50 + i * 11], [1.5, 1.5, 6]);
    b.set('light', s > 0 ? 1 : 0); b.ellipsoid([162, 10, 44], [1.5, 1.5, 2], 6, 4);
    b.set('light', 4); b.ellipsoid([127, 39, 40], [1.2, 1.2, 1.2], 6, 4);
  });
  return done(b, { nozzles, span: 320, plate: 0.018 }, 64);
}

export function bossTurret(lod = 0.8) {
  const b = new Builder(lod);
  b.set('paint2'); b.tube([0, 8, 0], [0, 2, 0], 8, 7, { seg: 12 });
  b.set('paint'); b.ellipsoid([0, -2, 0], [9, 6.5, 10], 14, 8);
  b.set('metal');
  for (const x of [-3, 3]) { b.tube([x, -3, 6], [x, -5, 24], 1.2, .9, { seg: 8 }); b.tube([x, -4.8, 21], [x, -5.1, 25], 1.5, 1.5, { seg: 8 }); }
  b.set('glow', 1.5); b.ellipsoid([0, -1, 9.2], [2.2, 1.6, 1.2], 8, 6);
  b.box([0, -8.2, 0], [8, .8, 8]);
  b.set('accent'); for (const x of [-8.6, 8.6]) b.box([x, -2, 0], [1.2, 3, 9]);
  return done(b, { span: 20, plate: .05 }, 32);
}

export function bossCore(lod = 0.8) {
  const b = new Builder(lod);
  b.set('glow', 1.6); b.ellipsoid([0, 0, 0], [11, 11, 7], 16, 10);
  b.set('metal');
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.2832, c = Math.cos(a), s = Math.sin(a);
    b.frame([0, 0, 0], [c, s, 0], [-s, c, 0], [0, 0, 1], () => b.box([11, 0, 3], [7, 2.2, 8], { ch: .5 }));
  }
  b.lathe([[2, 13.5], [5, 13.5], [6, 12]], { seg: 20 });
  return done(b, { span: 28, plate: .05 }, 0);
}

// ------------------------------------------------------------------ friendly
export function tanker(lod = 0.7) {
  const b = new Builder(lod);
  body(b, [[-24, .2, .2, .2, -.5, 2, 2], [-22, 1.6, 1.5, 1.5, -.3, 2, 2], [-18, 2.6, 2.7, 2.6, 0, 2, 2], [-10, 2.8, 2.9, 2.8, 0, 2, 2], [10, 2.8, 2.9, 2.8, 0, 2, 2], [18, 1.8, 1.8, 1.4, .8, 2, 2], [24, .4, .5, .4, 1.6, 2, 2]], -1e9, 1e9, 20);
  b.set('glass'); b.loft([{ z: -21.6, w: 1.75, ht: 1.75, hb: 1, y: -.25 }, { z: -20.4, w: 2.2, ht: 2.25, hb: 1, y: -.15 }], { seg: 10, arc: [.5, 2.64] });
  b.set('accent'); b.loft([{ z: 12, w: 2.72, ht: 2.8, hb: 2.65, y: .12 }, { z: 13.5, w: 2.55, ht: 2.62, hb: 2.4, y: .25 }], { seg: 20 });
  fin(b, 0, 2, 13, 9, 9, 3.5, 7, 0);
  b.mirror((b, s) => {
    b.set('paint'); b.wing([st(2, -1.2, -7, 10, .12), st(9, -.6, -2.5, 6.5, .11), st(24, 1.2, 7, 2.6, .09)], { n: 8 });
    b.wing([st(1, 1.2, 17, 5, .08), st(9, 2.2, 22.5, 2, .07)], { n: 6 });
    for (const [x, z, y] of [[9, -6.5, -2.6], [15.5, -2, -1.9]]) { pod(b, x, y, z, 1.25, 5.5); b.set('paint2'); b.box([x, y + 1.4, z + 3.5], [.4, 1.6, 4]); }
    b.set('light', s > 0 ? 1 : 0); b.ellipsoid([24, 1.2, 8], [.25, .25, .4], 6, 4);
  });
  b.set('metal'); b.tube([0, -1.2, 14], [0, -7, 27], .35, .22, { seg: 6 });
  b.set('accent'); b.mirror(() => b.wing([st(0, -5.6, 23.5, 1.4, .08), st(2, -4.6, 25, .7, .08)], { n: 4 }));
  b.set('glow', 1); for (let i = 0; i < 5; i++) b.box([0, -2.85, -8 + i * 3], [.8, .1, 1.2]);
  return done(b, { nozzles: [], span: 48, plate: .05 }, 48);
}

export function supply() {
  const b = new Builder(0.8);
  b.set('store'); b.lathe([[-2.2, .1], [-1.6, .8], [-1, 1], [1.2, 1], [1.8, .7], [2, .1]], { seg: 12 });
  b.set('glow', 1.5); b.lathe([[-.5, 1.04], [.5, 1.04]], { seg: 12 });
  b.set('accent');
  for (let i = 0; i < 4; i++) { const a = i * 1.5708 + .785, c = Math.cos(a), s = Math.sin(a); b.wing([st(c * .8, s * .8, .6, 1.3, .1), st(c * 1.9, s * 1.9, 1.5, .6, .1)], { up: [-s, c, 0], n: 3 }); }
  return done(b, {}, 0);
}

export function debris(seed = 1) {
  const b = new Builder(0.5);
  let s = seed * 977; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  b.set('paint');
  const pts = Array.from({ length: 5 }, (_, i) => { const a = i / 5 * 6.283; const k = .6 + r() * .8; return [Math.cos(a) * k * 1.6, Math.sin(a) * k]; });
  b.prism(pts, -.12, .12, { inset: .2 });
  return done(b, {}, 0);
}

// ------------------------------------------------------------------ scenery
export function pylon() {
  const b = new Builder(0.5);
  b.set('metal');
  const H = 70;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.tube([x * 7, -5, z * 7], [x * 1.5, H, z * 1.5], .5, .3, { seg: 4, caps: false });
  for (let i = 0; i < 7; i++) {
    const y0 = i * 10, y1 = y0 + 10, w0 = lerp(7, 1.5, (y0 + 5) / 75), w1 = lerp(7, 1.5, (y1 + 5) / 75);
    for (const z of [-1, 1]) { b.tube([-w0, y0, z * w0], [w1, y1, z * w1], .25, .25, { seg: 3, caps: false }); b.tube([w0, y0, z * w0], [-w1, y1, z * w1], .25, .25, { seg: 3, caps: false }); }
  }
  for (const y of [48, 60]) b.box([0, y, 0], [34, 1.6, 2], { taper: [.9, 1] });
  b.set('light', 4); b.box([0, H + 1, 0], [1.2, 1.2, 1.2]);
  return done(b, { span: 70 }, 0);
}

export function radarPost() {
  const b = new Builder(0.6);
  b.set('concrete'); b.box([0, 0, 0], [24, 16, 24]);
  b.set('paint'); b.tube([0, 8, 0], [0, 22, 0], 7, 6, { seg: 12 });
  b.set('store'); b.ellipsoid([0, 30, 0], [12, 12, 12], 16, 10);
  b.set('paint2'); b.box([22, 2, 6], [16, 14, 12]);
  b.set('metal'); b.tube([-18, -5, -8], [-18, 60, -8], .8, .3, { seg: 5 });
  b.set('light', 4); b.ellipsoid([-18, 61, -8], [1, 1, 1], 6, 4);
  return done(b, { span: 50, plate: .04 }, 32);
}
