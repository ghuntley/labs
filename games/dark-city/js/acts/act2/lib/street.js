// Laying out streets for the city to build, and the fittings drawn over them.
import * as THREE from '../../../vendor/three.js';
import { rng } from '../../../core/util.js';
import { solid } from '../../../core/world.js';
import { SEC, girder, bar, truss, q3, cable, railing, polar, TAU, PI } from './parts.js';
import { fill, text, lin, rad, disc, blotches, streaks, aged } from './paint.js';

export const KERB = 0.14;
const MIX = ['tenement', 'tenement', 'brownstone', 'deco', 'victorian', 'warehouse', 'office', 'hotel'];
const SIGNS = ['BAR', 'DRUGS', 'FOOD', 'ROOMS', 'CAFE', 'LOANS', 'TAILOR', 'DINER', 'BOOKS', 'SHOES', 'HOTEL', 'BANK', 'CIGARS', 'LAUNDRY', 'PAWN'];

// A row of buildings along a line. `along` is 'z' (row runs north-south at x = at) or 'x'.
// face: +1 or -1, the direction the fronts look across the line.
// lots: [[from, to, { id, ...props } | null]] reserved stretches (null leaves a gap).
export function row(B, r, { along = 'z', at, from, to, face, lots = [], low = 14, high = 45, styles = MIX, depth = [14, 22], width = [11, 20], signs = 0.4, lit = [0.2, 0.5], extra = {}, tag = 's' }) {
  const put = (a, b, p = {}) => {
    const d = p.d || r.range(...depth), w = b - a, c = (a + b) / 2, off = at - face * (d / 2 + (p.back || 0));
    const h = p.h ?? Math.round(r.range(low, high) / 3.4) * 3.4;
    const o = { id: p.id || `${tag}${B.length}`, w, d, h, style: r.pick(styles), seed: r.int(1, 1e6), lit: r.range(...lit), sign: r() < signs ? r.pick(SIGNS) : '', ...extra, ...p };
    o.h = h; o.d = d; delete o.back;
    if (along === 'z') Object.assign(o, { x: off, z: c, yaw: face > 0 ? PI / 2 : -PI / 2 }); else Object.assign(o, { x: c, z: off, yaw: face > 0 ? 0 : PI });
    B.push(o); return o;
  };
  const fillIn = (a, b) => { let z = a; while (b - z > 3) { let w = Math.min(b - z, r.range(...width)); if (b - z - w < width[0] * 0.7) w = b - z; put(z, z + w); z += w + 0.3; } };
  let z = from;
  for (const [a, b, p] of [...lots].sort((p, q) => p[0] - q[0])) { fillIn(z, a); if (p) put(a, b, { fixed: true, sign: '', ...p }); z = b; }
  fillIn(z, to);
  return B;
}
// Pavement slab (collision only; drawn by `pave`).
export function walk(k, x0, z0, x1, z1) { return k.world.add(solid((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.abs(x1 - x0), KERB, Math.abs(z1 - z0), { cam: false })); }
export function lamp(k, x, z, yaw, o = {}) {
  k.street('lamp', x, z, yaw, { y: o.y ?? KERB, variant: o.variant ?? 0 });
  const f = (o.variant ?? 0) === 0 ? 0.75 : 0;
  k.light(x + Math.sin(yaw) * f, (o.y ?? KERB) + 4.3, z + Math.cos(yaw) * f, { color: o.color || 0xffb870, intensity: o.i ?? 60, range: o.range ?? 20, ...(o.l || {}) });
}

// ---------------------------------------------------------------- drawn fittings
export function streetPalette(S) {
  S.palette({ pave: 'paving', kerb: ['stone', 0x77746c], iron: ['painted', 0x1f2a26, { rough: 0.5 }], steel: ['iron', 0x3a3a38, { scale: 2 }], rust: ['rust', 0x4a3a30, { scale: 2 }],
    wood: ['wood', 0x4a3a2c], brass: 'brass', stone: ['limestone', 0x8a8474], dark: ['matte', 0x0c0c0c], paint: ['painted', 0x5a1c18], white: ['enamel', 0xcfc8b0], chrome: 'chrome', glass: 'glass' });
}
// A pavement with a dressed kerb on the sides named in `kerbs` ('nsew').
export function pave(b, x0, z0, x1, z1, kerbs = '', y = KERB) {
  const t = 0.3, i = s => (kerbs.includes(s) ? t : 0);
  b.use('pave'); b.quad([x0 + i('w'), y, z1 - i('s')], [x1 - i('e'), y, z1 - i('s')], [x1 - i('e'), y, z0 + i('n')], [x0 + i('w'), y, z0 + i('n')], { uv: [x0, -z1, x1, -z0] });
  b.use('kerb');
  if (i('w')) b.span(x0, 0, z0, x0 + t, y + 0.005, z1, { skip: 'b', bev: 0.02 });
  if (i('e')) b.span(x1 - t, 0, z0, x1, y + 0.005, z1, { skip: 'b', bev: 0.02 });
  if (i('n')) b.span(x0, 0, z0, x1, y + 0.005, z0 + t, { skip: 'b', bev: 0.02 });
  if (i('s')) b.span(x0, 0, z1 - t, x1, y + 0.005, z1, { skip: 'b', bev: 0.02 });
}
// Gutter grime, drains and puddles along a kerb running in z at x (road on side `dir`).
export function gutter(S, b, x, z0, z1, dir) {
  const r = S.r;
  for (let z = z0 + r() * 8; z < z1; z += 9 + r() * 10) {
    S.decal(r.pick(['grime', 'oil', 'leaves', 'papers', 'puddle']), x + dir * 0.6, 0.012, z, 1 + r() * 1.5);
    if (r() < 0.3) { b.use('steel'); b.box(x + dir * 0.35, 0, z, 0.5, 0.015, 0.9, { bev: 0, skip: 'b' }); b.use('dark'); for (let i = 0; i < 6; i++) b.flat(x + dir * 0.35, 0.017, z - 0.35 + i * 0.14, 0.4, 0.06); }
  }
}
export function roadWear(S, x0, z0, x1, z1, n) {
  const r = S.r;
  for (let i = 0; i < n; i++) S.decal(r.pick(['puddle', 'puddle', 'oil', 'crack', 'crack', 'manhole', 'stain']), r.range(x0, x1), 0.012, r.range(z0, z1), r.range(1.2, 3.5));
}

// An elevated railway running along local x, centred on the origin. Returns the rail height.
export function el(S, b, len, o = {}) {
  const H = o.h || 7, W = o.w || 7, bay = o.bay || 12, n = Math.round(len / bay), L = n * bay, x0 = -L / 2;
  const cols = o.cols || Array.from({ length: n + 1 }, (_, i) => x0 + i * bay);
  b.use('iron');
  for (const x of cols) {
    for (const s of [-1, 1]) {
      const z = s * (W / 2 - 0.4);
      b.box(x, 0, z, 0.7, 0.5, 0.7); b.box(x, 0.5, z, 0.42, H - 1.6, 0.42);
      if (S.hi) { for (const d of [-1, 1]) b.box(x + d * 0.23, 0.5, z, 0.04, H - 1.6, 0.5, { bev: 0 }); }
      // knee braces
      for (const d of [-1, 1]) bar(b, q3([x, H - 3.2, z], [x, H - 1.4, z], [x + d * 2, H - 1.25, z], 5), 0.18, 0.22);
      bar(b, q3([x, H - 3, z], [x, H - 1.5, z], [x, H - 1.3, z - s * 1.8], 5), 0.18, 0.22);
    }
    b.box(x, H - 1.5, 0, 0.4, 0.9, W + 0.4);
  }
  // longitudinal plate girders
  for (const z of [-W / 2 + 0.4, -0.9, 0.9, W / 2 - 0.4]) {
    b.box(0, H - 1.3, z, L, 1.0, 0.12, { bev: 0 }); b.box(0, H - 1.35, z, L, 0.06, 0.45, { bev: 0 }); b.box(0, H - 0.34, z, L, 0.06, 0.45, { bev: 0 });
    if (S.hi) for (let x = x0; x < -x0; x += 1.5) b.box(x, H - 1.3, z, 0.06, 1.0, 0.36, { bev: 0, skip: 'tb' });
  }
  // guard rails
  for (const s of [-1, 1]) { b.box(0, H + 0.9, s * (W / 2 + 0.1), L, 0.06, 0.06, { bev: 0 }); b.box(0, H + 0.45, s * (W / 2 + 0.1), L, 0.04, 0.04, { bev: 0 }); for (let x = x0; x <= -x0; x += 3) b.box(x, H - 0.3, s * (W / 2 + 0.1), 0.06, 1.25, 0.06, { bev: 0 }); }
  // sleepers and rails
  b.use('wood');
  const step = S.hi ? 0.6 : 1.2;
  for (let x = x0; x < -x0; x += step) for (const s of [-1, 1]) b.box(x, H - 0.28, s * 1.75, 0.24, 0.2, 2.8, { bev: 0, skip: 'lr' });
  b.use('steel');
  for (const s of [-1, 1]) for (const d of [-0.72, 0.72]) b.box(0, H - 0.08, s * 1.75 + d, L, 0.14, 0.08, { bev: 0 });
  b.use('wood'); b.box(0, H - 0.1, 0, L, 0.05, 0.7, { bev: 0 });
  return { H, cols, W };
}

// A theatre marquee projecting from a wall (local +z outward). `sign` is the material and uv of its lettering.
export function marquee(S, b, sign, uv, o = {}) {
  const w = o.w || 9, d = o.d || 3, y = o.y || 3.6, h = o.h || 1.8;
  b.use('paint'); b.box(0, y, d / 2, w, h, d, { bev: 0.05 });
  b.use('brass'); b.box(0, y - 0.14, d / 2, w + 0.2, 0.14, d + 0.2); b.box(0, y + h, d / 2, w + 0.2, 0.14, d + 0.2);
  b.at(0, y + h + 0.14, d - 0.2, 0, () => b.extrude([[-w / 2, 0], [w / 2, 0], [w / 2, 0.25], [w * 0.22, 0.45], [w * 0.12, 0.9], [0, 1.5], [-w * 0.12, 0.9], [-w * 0.22, 0.45], [-w / 2, 0.25]], 0.15, 0));
  b.use('steel'); for (const s of [-1, 1]) b.rod([s * w * 0.4, y + h, d - 0.2], [s * w * 0.4, y + h + 4, 0], 0.03);
  b.use(sign); b.face(0, y + h / 2, d + 0.01, w - 0.5, h - 0.4, { uv });
  for (const s of [-1, 1]) b.at(s * (w / 2 + 0.01), y + h / 2, d / 2, s * PI / 2, () => b.face(0, 0, 0, d - 0.4, h - 0.4, { uv: o.side || uv }));
  // bulbs
  b.glow(0xffd9a0, 4);
  const n = Math.round(w / (S.hi ? 0.3 : 0.6));
  for (let i = 0; i <= n; i++) for (const yy of [y + 0.1, y + h - 0.1]) b.box(-w / 2 + 0.1 + i / n * (w - 0.2), yy - 0.04, d + 0.03, 0.08, 0.08, 0.06, { bev: 0 });
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) b.box(-w / 2 + (i + 0.5) * w / 6, y - 0.2, (j + 0.5) * d / 3, 0.16, 0.06, 0.16, { bev: 0 });
  return [0, y - 0.6, d / 2];
}
export const marqueeText = (title, l2, l3) => (x, w, h, r) => {
  fill(x, lin(x, 0, 0, 0, h, '#fff6dc', '#f0dcae', '#fff2d0'), 0, 0, w, h);
  for (let i = 1; i < 4; i++) fill(x, 'rgba(0,0,0,.18)', 0, h * i / 4, w, 2);
  text(x, 'NOW SHOWING', w * 0.36, h * 0.14, h * 0.13, { font: 'sans', color: '#222', track: 4 });
  text(x, title, w * 0.36, h * 0.42, h * 0.36, { font: 'sans', color: '#111', max: w * 0.62 });
  text(x, l2, w * 0.36, h * 0.78, h * 0.2, { font: 'sans', color: '#a01818', max: w * 0.62 });
  fill(x, '#222', w * 0.7, h * 0.1, 4, h * 0.8);
  text(x, 'COMING', w * 0.85, h * 0.25, h * 0.14, { font: 'sans', color: '#222' }); text(x, 'ATTRACTION', w * 0.85, h * 0.42, h * 0.14, { font: 'sans', color: '#222', max: w * 0.26 });
  text(x, l3, w * 0.85, h * 0.72, h * 0.18, { font: 'sans', color: '#a01818', max: w * 0.26 });
  blotches(x, w, h, r, 10, '120,90,40', 0.12);
};
// A shopfront set against a wall: stall riser, glazing, fascia and door. Local +z faces the street.
export function shopfront(S, b, w, o = {}) {
  const h = o.h || 3.4, d = o.d || 0.5, sill = 0.6, top = h - 0.8, dw = 1.2, dx = o.door ?? w / 2 - 1.0, m = o.mat || 'paint';
  b.use(m);
  b.box(0, top, d / 2, w, 0.8, d); b.box(0, h, d / 2 + 0.05, w + 0.2, 0.15, d + 0.15);
  for (const s of [-1, 1]) b.box(s * (w / 2 - 0.15), 0, d / 2, 0.3, top, d);
  const spans = [[-w / 2 + 0.3, dx - dw / 2], [dx + dw / 2, w / 2 - 0.3]].filter(([a, c]) => c - a > 0.4);
  for (const [a, c] of spans) {
    const cx = (a + c) / 2, sw = c - a;
    b.use(m); b.box(cx, 0, d * 0.4, sw, sill, d * 0.8); b.box(cx, sill, d * 0.45, sw, 0.06, d * 0.9);
    b.box(a + 0.04, sill, d * 0.7, 0.08, top - sill, 0.1); b.box(c - 0.04, sill, d * 0.7, 0.08, top - sill, 0.1); b.box(cx, top - 0.5, d * 0.7, sw, 0.06, 0.1);
    if (o.view) { b.use(o.view[0]); b.face(cx, (sill + top) / 2, 0.04, sw, top - sill, { uv: o.view[1] }); }
    if (o.glass !== false && S.hi) { b.use('glass'); b.face(cx, (sill + top) / 2, d * 0.7, sw, top - sill); }
  }
  b.use(m); b.box(dx, 2.3, d * 0.3, dw, top - 2.3, 0.1);
  b.use('wood'); b.box(dx, 0, 0.1, dw, 2.3, 0.08);
  if (o.view) { b.use(o.view[0]); b.face(dx, 1.5, 0.15, dw * 0.65, 1.2, { uv: o.view[1] }); }
  b.use('brass'); b.box(dx + 0.4, 1.0, 0.17, 0.04, 0.25, 0.05);
  if (o.sign) { b.use(o.sign[0]); b.face(0, top + 0.4, d + 0.01, w - 0.4, 0.62, { uv: o.sign[1] }); }
  if (o.awning) awning(b, w - 0.4, top + 0.05, d, 1.4, o.awning);
}
export function awning(b, w, y, z, out, [mat, uv]) {
  b.use(mat);
  b.grid(8, 3, (u, v) => [(u - 0.5) * w, y - v * 0.6 - Math.sin(v * PI) * 0.05, z + v * out, 1, uv[0] + (uv[2] - uv[0]) * u, uv[1] + (uv[3] - uv[1]) * (1 - v * 0.8)]);
  b.quad([-w / 2, y - 0.85, z + out], [w / 2, y - 0.85, z + out], [w / 2, y - 0.6, z + out], [-w / 2, y - 0.6, z + out], { uv: [uv[0], uv[1], uv[2], uv[1] + (uv[3] - uv[1]) * 0.2] });
  b.use('steel'); for (const s of [-1, 1]) b.rod([s * w / 2, y - 1.1, z], [s * w / 2, y - 0.6, z + out], 0.015);
}
// A blade sign hung out from a wall, lettered on both faces.
export function bladeSign(b, mat, uv, y, w, h, out = 0.4) {
  b.use('steel'); b.box(0, y, out + w / 2, 0.22, h, w); for (const yy of [y + 0.3, y + h - 0.3]) b.box(0, yy, out / 2, 0.06, 0.06, out);
  b.use(mat); for (const s of [-1, 1]) b.at(s * 0.115, y + h / 2, out + w / 2, s * PI / 2, () => b.face(0, 0, 0, w - 0.1, h - 0.1, { uv }));
}
// Street name on a post.
export function streetSign(b, mat, uv, x, y, z, yaw = 0) {
  b.at(x, y, z, yaw, () => {
    b.use('iron'); b.lathe(0, 0, 0, [[0.12, 0], [0.1, 0.5], [0.05, 0.7], [0.04, 3.3], [0.07, 3.35], [0, 3.5]], { n: 8 });
    b.box(0, 2.85, 0, 1.3, 0.34, 0.03);
    b.use(mat); for (const s of [0, PI]) b.at(0, 3.02, 0, s, () => b.face(0, 0, 0.02, 1.26, 0.3, { uv }));
  });
}
export const nameSign = s => (x, w, h, r) => { fill(x, '#1c3a2a', 0, 0, w, h); x.strokeStyle = '#ddd'; x.lineWidth = 4; x.strokeRect(6, 6, w - 12, h - 12); text(x, s, w / 2, h * 0.54, h * 0.6, { font: 'geo', color: '#eee', max: w * 0.88 }); blotches(x, w, h, r, 6, '0,0,0', 0.3); };
// A barber's pole whose stripes climb until the city stops.
export function barberPole(S, at, parent) {
  const g = S.group(at, parent);
  S.part(b => { b.use('chrome'); b.lathe(0, 0, 0, [[0, -0.12], [0.1, -0.08], [0.14, 0], [0.14, 0.05], [0.11, 0.06]], { n: 14 }); b.lathe(0, 0.9, 0, [[0.11, 0], [0.14, 0.01], [0.14, 0.06], [0.08, 0.12], [0, 0.14]], { n: 14 }); b.glow(0xfff0d0, 2.5); b.ball(0, 1.14, 0, 0.1); }, { parent: g });
  const t = S.tex(128, 128, (x, w, h) => { fill(x, '#f4f0e8', 0, 0, w, h); for (let i = -2; i < 4; i++) for (const [o, c] of [[0, '#c01818'], [32, '#1838a0']]) { x.fillStyle = c; x.beginPath(); const p = i * 64 + o; x.moveTo(p, h); x.lineTo(p + 20, h); x.lineTo(p + 20 + w, 0); x.lineTo(p + w, 0); x.fill(); } }, { repeat: true });
  const geo = new THREE.CylinderGeometry(0.1, 0.1, 0.84, 16, 1, true); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 1.5);
  S.mesh(geo, S.glowMat(0xffffff, 0.9, { map: t }), [0, 0.48, 0], g);
  S.on(dt => { if (!S.g.frozen) t.offset.y -= dt * 0.5; });
  return g;
}
// Loads a vehicle or street fitting of the city into the scene.
export function car(S, kind, x, y, z, yaw, o = {}) {
  return S.wait(Promise.resolve(S.c.vehicle(kind, { x, z, ...o })).then(m => { if (!m) return null; m.position.set(x, y, z); m.rotation.y = yaw; (o.parent || S.root).add(m); m.userData.update?.(0, { speed: 0, lights: o.lights ?? 0 }); if (m.userData.dispose) S.end(() => m.userData.dispose()); return m; }));
}
export function fitting(S, kind, x, y, z, yaw, o = {}) {
  return S.wait(Promise.resolve(S.c.streetProp(kind, { x, z, t: 'street', ...o })).then(m => { if (!m) return null; m.position.set(x, y, z); m.rotation.y = yaw; (o.parent || S.root).add(m); if (m.userData.dispose) S.end(() => m.userData.dispose()); return m; }));
}
