// Fittings drawn over the city's streets: lamps, wear, signs, shopfronts, the Strangers' doors.
import { THREE, seg, lin, outBack, stag, inOut } from './scene.js';
import { rng } from '../../../core/util.js';
import { loadType, pane, dial, fill, grad, radial, dot, ring, grime, type } from './paint.js';
import * as A from './arch.js';
import { KERB, LAMP_AT } from './plan.js';
import { T } from './tuning.js';
import { ART } from './artmeta.js';
import { put, lit as glowing } from './kit.js';

const { TAU, PI, H } = A;

export function palette(S, more = {}) {
  S.palette({
    iron: ['iron', 0x2c2c2a], steel: ['steel', 0x55565a, { seam: false }], brass: 'brass', chrome: 'chrome', rust: ['rust', 0x4e3a2e],
    stone: ['limestone', { color: 0x8c8676, clip: false }], granite: ['stone', { color: 0x5c5a56, clip: false }], dark: ['matte', 0x080808],
    wood: ['wood', 0x5a4634], glass: ['glass', { opacity: 0.04, grime: 0.3 }], ...more,
  });
}

// One atlas for a set's signs and windows. `lit` cells glow; `flat` cells only take light; `cut` cells are cut-outs.
// o.views lets rooms traced ahead of time stand in for the painted panes; o.flatArt and o.cutArt are sheets that do the same for the rest.
export async function sheet(S, { lit = {}, flat = {}, cut = {} } = {}, o = {}) {
  await loadType();
  const out = {};
  const cap = S.tier(256, 1024, 2048, 2048);
  const V = o.views ? await S.art('views', { mat: 'views', lit: (o.k ?? 1.4) * T.viewGain, rough: 0.12, color: 0x181818, deep: n => DEPTH[n] ?? 0.5 }) : null;
  const over = (fn, A, alias = {}) => {
    if (!A) return fn;
    const f = n => { const q = alias[n] || n; return A.has(q) ? A.cell(q) : fn ? fn(n) : A.cell(Object.keys(ART.views)[0]); };
    f.has = n => A.has(alias[n] || n); f.art = A; return f;
  };
  const rest = (cells, A, alias = {}) => (A ? Object.fromEntries(Object.entries(cells).filter(([n]) => !A.has(alias[n] || n))) : cells);
  lit = rest(lit, V, ALIAS); flat = rest(flat, o.flatArt); cut = rest(cut, o.cutArt);
  if (Object.keys(lit).length) { const a = S.atlas(lit, { bg: '#000', cap, w: o.w || 2048 }); S.def('lit', S.paint(a.tex, { lit: o.k ?? 1.4, rough: 0.25, color: 0x606060 })); out.lit = n => ['lit', a.uv(n)]; out.litMat = S.get('lit'); out.litTex = a; }
  if (Object.keys(flat).length) { const a = S.atlas(flat, { bg: '#222', cap: cap / 2 * (o.flatK || 1), w: 1024 }); S.def('flat', S.paint(a.tex, { rough: 0.6, lit: o.flatLit ?? 0.08, kind: 'paint' })); out.flat = n => ['flat', a.uv(n)]; }
  if (Object.keys(cut).length) { const a = S.atlas(cut, { cap: cap / 2, w: 1024 }); S.def('cut', S.paint(a.tex, { cut: 0.4, rough: 0.5, lit: o.cutLit ?? 0.25, side: THREE.DoubleSide })); out.cut = n => ['cut', a.uv(n)]; }
  out.lit = over(out.lit, V, ALIAS); out.flat = over(out.flat, o.flatArt); out.cut = over(out.cut, o.cutArt);
  return out;
}
// How far behind the glass each traced view seems to lie, in metres.
const DEPTH = { sheer: 0.12, pale: 0.12, frost: 0, wire: 0.15, blind: 0.15, shade: 0.2, lace: 0.25, drape2: 0.2, drape: 0.4, hall: 0.9, factory: 0.9, shop0: 0.8, shop1: 0.8, shop2: 0.8, mirror: 0.7, dark: 0.3 };
const ALIAS = { v0: 'shop0', v1: 'shop1', v2: 'shop2', v3: 'shop1', wire2: 'factory' };
export const PANES = {
  sheer: [128, 224, pane('sheer')], drape: [128, 224, pane('drape')], drape2: [128, 224, pane('drape', { drape: '30,50,40' })], blind: [128, 224, pane('blind')],
  shade: [128, 224, pane('shade')], room: [128, 224, pane('room')], lace: [128, 224, pane('lace')], dark: [64, 112, pane('dark')],
  pale: [128, 224, pane('sheer', { warm: ['#f4f0dc', '#c8c8a8', '#6a6a50'] })],
};
export function card(m, [mat, uv], x, y, z, w, h, k = 1) { m.use(mat); if (k !== 1) m.grey(k); m.card(x, y, z, w, h, uv); }

// Halos and, near the action, shafts for lamps handed to the city.
export function lampGlow(S, F, o = {}) {
  const c = o.color || 0xffb870;
  for (const l of F.lamps) {
    const col = l.p.glow || c;
    S.halo(l.x, l.y, l.z, o.halo ?? 2.4, col, (o.k ?? 0.2) * (l.p.k ?? 1));
    if (o.shaft && (!o.near || o.near(l))) S.shaft([l.x, l.y - 0.15, l.z], { dir: [0, -1, 0], length: l.y - l.p.y, radius: 2.8, radius0: 0.25, color: col, intensity: o.shaft, min: 2 });
  }
}
// A lone lamp of the city with a light of its own.
export function lamp(S, x, z, yaw, o = {}) {
  const y = o.y ?? KERB, [h, f] = LAMP_AT[o.variant ?? 0], c = o.color || 0xffb870;
  const lx = x + Math.sin(yaw) * f, lz = z + Math.cos(yaw) * f, ly = y + h;
  S.street('lamp', x, y, z, yaw, { variant: o.variant ?? 0, ...(o.prop || {}) });
  const L = S.light(lx, ly - 0.3, lz, { color: c, intensity: o.i ?? 55, range: o.range ?? 18, ...(o.l || {}) });
  S.halo(lx, ly, lz, 2.4, c, 0.2);
  return L;
}
// Draws in the frame of a front laid out by plan.frame().
export const on = (m, f, fn, u = 0, out = 0) => { const [x, z] = f(u, out); return m.at(x, f.y, z, f.yaw, fn); };
// A light placed in a front's frame.
export const lit = (S, f, u, h, out, o) => S.light(...f.p(u, h, out), o);
// A decal on a front.
export const mark = (S, f, kind, u, h, size, out = 0.01) => S.decal(kind, ...f.p(u, h, out), size, { n: [Math.sin(f.yaw), 0, Math.cos(f.yaw)] });
// The body of a street storey left open by the city, behind whatever rooms are cut into its front.
export function body(m, f, depth = 0, mat = 'brickDark') { m.use(mat).box(0, -KERB, -(depth + f.d) / 2, f.w, f.G + 0.05, f.d - depth, { skip: 'b', bev: 0 }); }

// Wear along a kerb running in z at x, the road lying toward dir.
export function gutter(S, x, z0, z1, dir, o = {}) {
  const r = S.r, m = S.m;
  for (let z = z0 + r() * 6; z < z1; z += 6 + r() * 9) {
    S.decal(r.pick(['grime', 'oil', 'leaves', 'papers', 'puddle', 'stain']), x + dir * r.range(0.4, 1), 0.012, z, r.range(0.8, 2.2));
    if (r() < 0.35 && !S.bare) { // a drain
      m.m('iron').box(x + dir * 0.3, 0, z, 0.45, 0.012, 0.8, { bev: 0, skip: 'b' });
      m.use('dark'); for (let i = 0; i < 7; i++) m.flat(x + dir * 0.3, 0.014, z - 0.33 + i * 0.11, 0.36, 0.05);
    }
  }
}
export function wear(S, x0, z0, x1, z1, n, kinds = ['puddle', 'puddle', 'oil', 'crack', 'stain'], y = 0.012, s = [1, 3]) {
  for (let i = 0; i < n; i++) S.decal(S.r.pick(kinds), S.r.range(x0, x1), y, S.r.range(z0, z1), S.r.range(...s));
}
// Wires slung across a street.
export function wires(S, a, b, n = 3) {
  if (S.bare) return; const m = S.m.use('dark');
  for (let i = 0; i < n; i++) m.cable([a[0], a[1] + i * 0.25, a[2] + i * 0.3], [b[0], b[1] + i * 0.2, b[2] - i * 0.4], 0.015, 0.6 + i * 0.25);
}
// Street name on a post.
export function namepost(S, x, z, yaw, one, two, y = KERB) {
  const m = S.m;
  m.at(x, y, z, yaw, () => {
    m.m('paint', 0x1e2a24).cyl(0, 0, 0, 0.04, 3.1, { n: 8 }).cyl(0, 0, 0, 0.09, 0.5, { top: 0.06, n: 8 }).ball(0, 3.12, 0, 0.06, { rows: 3 });
    [[one, 2.95, 0], [two, 2.7, H]].forEach(([c, h, a]) => c && m.at(0, h, 0, a, () => { m.m('paint', 0x1e2a24).cbox(0, 0, 0, 1.1, 0.22, 0.02, { bev: 0 }); card(m, c, 0, 0, 0.012, 1.08, 0.2); m.at(0, 0, 0, PI, () => card(m, c, 0, 0, 0.012, 1.08, 0.2)); }));
  });
}

// A shopfront in a wall frame. Returns the openings so that the caller can fill the room behind.
// o: w, h, tint, sign [mat, uv], door (x of the door), depth of the room, sill.
export function shopfront(m, o = {}) {
  const w = o.w || 6, h = o.h || 4.2, top = h - 1.0, sill = o.sill ?? 0.55, dw = o.dw || 1.1, dx = o.door ?? w / 2 - 1.0, tint = o.tint ?? 0x24382c, pier = 0.35;
  const P = () => m.m(o.mat || 'paint', tint);
  P();
  for (const s of [-1, 1]) { m.box(s * (w / 2 - pier / 2), 0, 0, pier, top, 0.4); m.box(s * (w / 2 - pier / 2), 0, 0.02, pier + 0.06, 0.4, 0.44); A.corbel(m, s * (w / 2 - pier / 2), top - 0.1, pier, 0.9, 0.45); }
  m.box(0, top, 0.05, w - pier * 2, 0.8, 0.4); m.mould(A.SEC.ogee(1.4), -w / 2 - 0.05, w / 2 + 0.05, top + 0.8, 0.1, { ret: 0.3 }); m.box(0, top + 0.8, -0.05, w, 0.45, 0.3, { bev: 0 });
  m.box(0, top - 0.06, 0.1, w - pier * 2, 0.08, 0.4);
  if (o.sign) card(m, o.sign, 0, top + 0.4, 0.256, Math.min(w - pier * 2 - 0.2, 0.66 * (o.aspect || 6)), 0.66);
  const spans = [[-w / 2 + pier, dx - dw / 2 - 0.06], [dx + dw / 2 + 0.06, w / 2 - pier]].filter(([a, b]) => b - a > 0.3);
  for (const [a, b] of spans) {
    const c = (a + b) / 2, sw = b - a; P();
    m.box(c, 0, 0, sw, sill, 0.24); m.box(c, sill, 0.02, sw, 0.06, 0.32);
    if (m.hi) { const n = Math.max(1, Math.round(sw / 1.2)); for (let i = 0; i < n; i++) m.on(a + (i + 0.5) * sw / n, 0.12, sw / n - 0.16, sill - 0.22, 0.03, { z: 0.12 }); }
    for (const x of [a + 0.04, b - 0.04]) m.box(x, sill, 0, 0.08, top - sill, 0.12);
    m.box(c, top - 0.55, 0, sw, 0.07, 0.12);
    const n = o.bays || Math.max(1, Math.round(sw / 1.8));
    for (let i = 1; i < n; i++) m.box(a + i * sw / n, sill, 0, 0.06, top - sill, 0.1);
    if (m.hi) for (let i = 1; i < n * 3; i++) m.box(a + i * sw / (n * 3), top - 0.5, 0, 0.03, 0.45, 0.06, { bev: 0 });
    if (o.glass !== false && !m.bare) m.use('glass').face(c, (sill + top) / 2, 0, sw, top - sill);
  }
  P(); for (const s of [-1, 1]) m.box(dx + s * (dw / 2 + 0.03), 0, 0, 0.08, top, 0.2);
  m.box(dx, 2.4, 0, dw, top - 2.4 > 0.3 ? 0.1 : top - 2.4, 0.16);
  if (top - 2.5 > 0.2) { m.box(dx, top - 0.08, 0, dw, 0.08, 0.12); if (!m.bare) m.use('glass').face(dx, (2.5 + top) / 2, 0, dw, top - 2.5); }
  if (o.leaf !== false) { P(); m.at(dx - dw / 2, 0, -0.05, o.open ?? 0, () => { m.box(dw / 2, 0, 0, dw, 0.9, 0.06); m.box(dw / 2, 2.25, 0, dw, 0.15, 0.06); for (const x of [0.07, dw - 0.07]) m.box(x, 0.9, 0, 0.14, 1.35, 0.06); if (!m.bare) m.use('glass').face(dw / 2, 1.57, 0, dw - 0.28, 1.35); m.use('brass').box(dw - 0.1, 1.0, 0.05, 0.03, 0.3, 0.04); }); }
  m.use('granite').box(dx, -0.05, 0.1, dw + 0.2, 0.07, 0.5);
  return { spans, top, sill, dx, dw };
}
// The shell of a room behind a front.
export function roomBox(m, w, h, d, o = {}) {
  const x0 = -w / 2, x1 = w / 2, z0 = -d;
  m.m(o.floor || 'checker', o.floorTint).flat(0, 0.01, z0 / 2, w, d);
  m.m(o.wall || 'plaster', o.tint).wall(x0, z0, x1, z0, 0, h).wall(x0, 0, x0, z0, 0, h).wall(x1, z0, x1, 0, 0, h);
  m.m(o.ceil || 'plaster', o.ceilTint || o.tint).flat(0, h, z0 / 2, w, d, { down: true });
  if (o.dado) { m.m(o.dado, o.dadoTint); const y = o.dadoH || 1.1; m.wall(x0, z0 + 0.01, x1, z0 + 0.01, 0, y).wall(x0 + 0.01, 0, x0 + 0.01, z0, 0, y).wall(x1 - 0.01, z0, x1 - 0.01, 0, 0, y); }
}

// A barber's pole on a bracket. The stripes turn while the world is awake.
export function barberPole(S, x, y, z, yaw) {
  const t = S.tex(128, 256, (c, w, h) => { fill(c, '#e8e4d8', 0, 0, w, h); for (let i = -4; i < 8; i++) { c.fillStyle = i % 2 ? '#b01818' : '#1c3a8a'; c.beginPath(); const o = i * 64; c.moveTo(0, o); c.lineTo(w, o - 128); c.lineTo(w, o - 96); c.lineTo(0, o + 32); c.fill(); } }, { repeat: true });
  S.def('pole', S.paint(t, { lit: 0.9, rough: 0.2 }));
  const m = S.m;
  m.at(x, y, z, yaw, () => {
    if (!put(m, 'pole', 0, 0, 0, 0, { brass: 'chrome', iron: 'chrome', bulb: glowing(0xfff0d8, 1.6) }, { hero: true })) {
      m.use('chrome').lathe(0, -0.16, 0.25, [[0, 0], [0.06, 0.02], [0.13, 0.1], [0.13, 0.16], [0.1, 0.16]]).lathe(0, 0.9, 0.25, [[0.1, 0], [0.13, 0], [0.13, 0.06], [0.08, 0.14], [0, 0.16]]);
      for (const h of [-0.05, 0.95]) m.rod([0, h, 0], [0, h, 0.25], 0.02);
      m.glow(0xfff0d8, 2).ball(0, 1.16, 0.25, 0.11);
    }
    m.use('pole').lathe(0, 0, 0.25, [[0.1, 0], [0.1, 0.9]], { uv: [0, 0, 1, 1.5], n: 16 });
  });
  S.on(dt => { if (!S.g.frozen) t.offset.y -= dt * 0.4; });
}

// A painted glimpse of a shop interior for fronts nobody enters.
export const shopView = (kind = 0) => (x, w, h, r) => {
  const warm = [['#f0c880', '#a06a30'], ['#d8e0c0', '#708060'], ['#f0b070', '#8a4020'], ['#e8d8b0', '#806848']][kind % 4];
  fill(x, grad(x, 0, 0, 0, h, warm[1], warm[0], warm[1]), 0, 0, w, h);
  for (let i = 0; i < 3; i++) { const lx = w * (0.2 + i * 0.3); fill(x, radial(x, lx, h * 0.15, 0, w * 0.25, 'rgba(255,250,230,.9)', 'rgba(255,250,230,0)'), 0, 0, w, h); fill(x, '#3a2a18', lx - 1, 0, 2, h * 0.12); dot(x, lx, h * 0.14, h * 0.04, '#fff8e0'); }
  for (let s = 0; s < 3; s++) { const y = h * (0.42 + s * 0.14); fill(x, 'rgba(60,35,20,.8)', w * 0.05, y, w * 0.9, h * 0.015); for (let i = w * 0.07; i < w * 0.92; i += w * (0.02 + r() * 0.03)) { const bh = h * (0.04 + r() * 0.07); fill(x, `hsla(${r() * 360},35%,${25 + r() * 30}%,.85)`, i, y - bh, w * 0.018, bh); } }
  fill(x, 'rgba(50,30,18,.92)', 0, h * 0.8, w, h * 0.2); fill(x, 'rgba(255,220,160,.3)', 0, h * 0.8, w, 3);
  if (kind % 2) for (let i = 0; i < 3; i++) { const px = w * (0.2 + i * 0.3); fill(x, 'rgba(30,20,15,.85)', px - w * 0.05, h * 0.62, w * 0.1, h * 0.2); dot(x, px, h * 0.57, w * 0.03, 'rgba(30,20,15,.85)'); }
  fill(x, radial(x, w / 2, h / 2, h * 0.3, w * 0.7, 'rgba(0,0,0,0)', 'rgba(0,0,0,.6)'), 0, 0, w, h);
};

// ---------------------------------------------------------------- the Strangers' door
// The opening a wall must leave for `portal`: [cx, w, y0, y1] in the wall's frame.
export const portalHole = (cx = 0, w = 2.0, h = 3.2) => [cx, w, 0, h];

// A doorway that unscrews itself out of a blank wall. Thing `name` stands at the foot of the opening
// facing out; its value opens it. The masonry filling the hole is drawn inward in a spiral, an iron
// frame winds out around it, and behind lies a ribbed passage running off into cold light.
// o: w, h, wall (material of the plug), color, depth.
export function portal(S, name, o = {}) {
  const th = S.thing(name); if (!th) return null;
  const w = o.w || 2.0, h = o.h || 3.2, col = o.color || 0x78d0d8, r = rng(name), spring = h - w / 2, D = o.depth || 7;
  const root = S.group(th.pos, null, th.yaw);
  S.palette({ alien: ['alienMetal', 0x56605e, { clip: false }], alienS: ['alienStone', 0x46504e, { clip: false }] });
  const seam = S.lamp('seam:' + name, col, 2.2), deep = S.lamp('deep:' + name, col, 1.6);

  // the passage
  const way = S.part(m => {
    const hw = w / 2 + 0.05;
    m.use('alienS').flat(0, 0.012, -D / 2, hw * 2, D).flat(0, h + 0.1, -D / 2, hw * 2, D, { down: true });
    m.wall(-hw, 0, -hw, -D, 0, h + 0.1).wall(hw, -D, hw, 0, 0, h + 0.1);
    // ribs like the inside of a throat, narrowing as they go
    for (let z = -0.5, i = 0; z > -D + 0.3; z -= 0.8, i++) {
      const q = 1 - i * 0.025, rr = (hw - 0.05) * q, pts = [[-rr, 0, z]];
      for (let j = 0; j <= 10; j++) { const a = PI - j / 10 * PI; pts.push([Math.cos(a) * rr, spring * q + Math.sin(a) * rr, z]); }
      pts.push([rr, 0, z]);
      m.use('alien').tube(pts, 0.08, { cuts: S.lo ? 10 : 18, n: 6 });
      if (i % 2) { m.glow(0xffffff, 0.4 + i * 0.15, 'deep:' + name); for (const s of [-1, 1]) m.box(s * (hw - 0.02), 1.1, z - 0.4, 0.03, 0.6, 0.4, { bev: 0 }); }
      m.glow(0xffffff, 0.15 + i * 0.08, 'deep:' + name).flat(0, 0.016, z - 0.4, 0.08, 0.5);
    }
    m.glow(0xffffff, 1.6, 'deep:' + name).face(0, h / 2, -D + 0.02, hw * 2, h + 0.4);
    // spandrels closing the corners above the arch
    m.use(o.wall || 'brickDark'); A.spandrel(m, 0, spring, w, h, 0.3, { z: -0.02 });
  }, { parent: root, shadow: false });

  // the plug of masonry
  const cols = S.lo ? 3 : 4, rows = S.lo ? 6 : 8, bw = w / cols, bh = h / rows, cells = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = -w / 2 + (i + 0.5) * bw, y = (j + 0.5) * bh, dx = x / (w / 2), dy = (y - h / 2) / (h / 2);
    cells.push({ x, y, d: Math.hypot(dx, dy) / 1.42, a: Math.atan2(dy, dx), s: r() });
  }
  const plug = S.many(m => m.use(o.wall || 'brickDark').cbox(0, 0, -0.15, bw, bh, 0.3, { bev: 0, skip: 'k' }), cells.length, { parent: root, shadow: true });
  // a skin over the joints while it rests
  const skin = S.part(m => { m.use(o.wall || 'brickDark'); m.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], { uv: [(o.cx || 0) - w / 2, 0, (o.cx || 0) + w / 2, h] }); }, { parent: root });

  // segments of the frame
  const n = S.lo ? 11 : 15, R = w / 2 + 0.16, per = 2 * spring + PI * R, L = per / n;
  const along = s => { if (s < spring) return [-R, s, 0]; if (s < spring + PI * R) { const a = PI - (s - spring) / R; return [Math.cos(a) * R, spring + Math.sin(a) * R, a - PI]; } return [R, per - s, -PI]; };
  const segs = Array.from({ length: n }, (_, i) => along((i + 0.5) * L));
  const frameM = S.many(m => {
    m.use('alien').cbox(0, 0, 0, 0.42, L * 0.96, 0.5, { bev: 0.04 }).cbox(-0.05, 0, 0.28, 0.26, L * 0.7, 0.1, { bev: 0.02 });
    m.m('gilt', 0x9a7c48).cbox(-0.05, 0, 0.34, 0.1, L * 0.5, 0.04, { bev: 0 }).cbox(-0.26, 0, 0, 0.14, L * 0.4, 0.3, { bev: 0 });
    m.glow(0xffffff, 1, 'seam:' + name).cbox(0.215, 0, 0.1, 0.02, L * 0.8, 0.12);
  }, n, { parent: root, shadow: true });
  // a wheel over the keystone
  const wheel = S.part(m => { m.m('gilt', 0x8a7040); A.gear(m, 0, 0, 0, 0.5, 0.12, { teeth: 16 }); }, { parent: root, at: [0, h + 0.55, 0.2] });

  const light = S.light(0, 1.7, 1.0, { color: col, intensity: o.i ?? 26, range: 12, parent: root, cast: false, priority: 3, haze: 1.3 });
  const inner = S.light(0, 1.2, -D + 2.5, { color: col, intensity: 30, range: 9, parent: root, cast: false, priority: 2, min: 1 });
  const beam = S.shaft([0, 1.4, 0.1], { dir: [0, -0.22, 1], length: 7, size: [w, h * 0.9], shape: 'arch', color: col, intensity: 0.35, parent: root });
  const glow = S.bare ? null : S.glows([[0, 1.4, 0.3, 3.2, col, 0.16]], { parent: root });

  let last = -1;
  const apply = v => {
    const open = v > 0.001;
    skin.visible = !open; plug.show(open && v < 0.75); way.visible = open; frameM.show(open); wheel.visible = open;
    if (open) {
      cells.forEach((c, i) => {
        const k = inOut(stag(lin(v, 0.02, 0.72), c.d * 10, 11, 0.65)), a = c.a + k * 3.2, d = (1 - k) * c.d * 1.42;
        plug.put(i, Math.cos(a) * d * w / 2, h / 2 + Math.sin(a) * d * h / 2, -k * 2.5 - Math.sin(k * PI) * 0.2, k * 2 * c.s, k * 3, k * 3.2, Math.max(0.001, 1 - k * 0.95));
      });
      plug.done();
      segs.forEach(([x, y, a], i) => {
        const order = 1 - Math.abs(i - (n - 1) / 2) / ((n - 1) / 2);
        const k = outBack(stag(lin(v, 0.3, 1), order * 10, 11, 0.6)), sw = (1 - k) * 2.2, c = Math.cos(sw), s = Math.sin(sw), dx = x * k, dy = (y - h / 2) * k;
        frameM.put(i, dx * c - dy * s, h / 2 + dx * s + dy * c, 0.08 - (1 - k) * 0.8, 0, 0, a + sw, Math.max(0.001, k));
      });
      frameM.done();
      const g = outBack(lin(v, 0.55, 1)); wheel.scale.setScalar(Math.max(0.001, g)); wheel.rotation.z = v * 6; wheel.position.y = h * 0.6 + (h * 0.4 + 0.55) * g;
    }
    const k = seg(v, 0.1, 0.8);
    light.k(k); inner.k(k); beam.k(seg(v, 0.4, 1)); seam.dim(seg(v, 0.5, 1)); deep.dim(k);
    if (glow) { glow.k.value = k; glow.mesh.visible = k > 0.01; }
  };
  S.on(() => {
    const v = th.show ? th.v : 0; if (v === last) return;
    if (last >= 0 && last < 0.05 && v >= 0.05 && v < 0.5) {
      const p = root.localToWorld(new THREE.Vector3(0, 1.3, 0.3)).toArray(), nrm = [Math.sin(th.yaw), 0, Math.cos(th.yaw)];
      if (o.dust !== false) S.burst('dust', p, { scale: 1.4, normal: nrm, exact: true }); S.burst('grit', p, { scale: o.dust === false ? 0.7 : 1.2, normal: nrm, exact: true });
    }
    last = v; apply(v);
  });
  return root;
}

// Hands for many clocks. list: [{ p, R, yaw }]. They stand at twelve while the city sleeps and run on after.
export function hands(S, list, o = {}) {
  if (!list.length) return;
  const H2 = S.many(m => { m.m('matte', 0x0c0a08).box(0, -0.12, 0, 0.07, 1.12, 0.03, { bev: 0 }); }, list.length * 2);
  let mins = S.g.frozen ? 0 : (o.start ?? 3), last = -1;
  S.on(dt => {
    if (!S.g.frozen) mins += dt * (o.rate ?? 0.5);
    const q = Math.floor(mins * 4) / 4; if (q === last) return; last = q;
    list.forEach(({ p, R, yaw }, i) => {
      const t = q + (S.g.frozen ? 0 : ((i * 7) % 5 - 2) * 0.25);
      H2.put(i * 2, p[0], p[1], p[2], 0, yaw, -(t / 60) * TAU, R, R * 0.82, R);
      H2.put(i * 2 + 1, p[0], p[1], p[2], 0, yaw, -(t / 720) * TAU, R * 1.5, R * 0.55, R);
    });
    H2.done();
  });
}
// A clock case with a dial, in a wall frame. kind 0 round, 1 octagon, 2 regulator, 3 mantel.
export function clock(m, x, y, z, R, kind, face, out, k = 0.8) {
  const wood = () => m.m('paint', [0x3a2214, 0x24160e, 0x4a2c18][Math.floor(Math.abs(x * 7 + y * 3)) % 3]);
  if (kind === 0) { wood(); m.cyl(x, y, z - 0.04, R * 1.14, 0.08, { axis: 'z', n: 20 }); }
  if (kind === 1) { wood(); m.at(x, y, z - 0.04, 0, () => m.cyl(0, -0.04, 0, R * 1.25, 0.08, { fixed: 8, facet: true, a0: PI / 8 }), H); }
  if (kind === 2) { wood(); m.at(x, y, z - 0.06, 0, () => m.cyl(0, -0.06, 0, R * 1.25, 0.12, { fixed: 8, facet: true, a0: PI / 8 }), H);
    m.ext([[x - R * 0.6, y - R * 0.8], [x + R * 0.6, y - R * 0.8], [x + R * 0.45, y - R * 2.6], [x, y - R * 2.9], [x - R * 0.45, y - R * 2.6]], 0.1, z - 0.12, { back: false });
    m.use('dark').face(x, y - R * 1.8, z - 0.015, R * 0.5, R * 1.0); m.m('gilt', 0xb08a40).disc(x, y - R * 2.05, z - 0.01, R * 0.18, { n: 10 }); }
  if (kind === 3) { wood(); m.ext([...A.archPts(x, y - R * 1.3, R * 2.5, y, 0, 8)], 0.14, z - 0.14, { back: false }); m.box(x, y - R * 1.45, z - 0.07, R * 2.9, R * 0.18, 0.18, { bev: 0 }); }
  m.m('gilt', 0xb08a40).hoop(x, y, z + 0.005, R * 1.02, Math.max(0.008, R * 0.05), { m: 4, n: 20 });
  m.use(face[0]).grey(k).disc(x, y, z + 0.004, R, { uv: face[1], n: 20 });
  if (out) out.push({ p: m.world(x, y, z + 0.02), R, yaw: Math.atan2(...(d => [d[0], d[2]])(m.dir(0, 0, 1))) });
}

// Grit and dust shaken from buildings that move near the camera, and light leaking under them.
export function upheaval(S, o = {}) {
  if (S.bare || !S.g.city || !T.on.upheaval) return;
  const c = S.g.city, r = rng(91), reach = o.reach || 70;
  const L = S.light(0, -30, 0, { color: o.color || 0xffa050, intensity: o.i ?? 220, range: o.range || 28, dynamic: true, bounce: false, haze: 0.8 }); L.k(0);
  let acc = 0, k = 0;
  S.on(dt => {
    if (!dt) return;
    const cam = S.R.camera.position; let best = null, bk = 0;
    for (const b of c.list) {
      if (b.moving < 0.15 || b.h < 1 || (o.only && !o.only(b))) continue;
      const d = Math.hypot(b.x - cam.x, b.z - cam.z); if (d > reach) continue;
      const s = b.moving / (1 + d * 0.05); if (s > bk) { bk = s; best = b; }
    }
    k += ((best ? Math.min(1, bk * 1.6) : 0) - k) * Math.min(1, dt * 3);
    // it casts no shadow, so it is kept out of rooms
    L.k(o.indoors?.(cam) ? 0 : k);
    if (!best) return;
    const b = best, [lx, lz] = b.local(cam.x, cam.z), ex = Math.abs(lx) / b.w > Math.abs(lz) / b.d;
    const at = j => b.world(ex ? Math.sign(lx) * (b.w / 2 + 1) : j * b.w * 0.8, ex ? j * b.d * 0.8 : Math.sign(lz) * (b.d / 2 + 1));
    const [x, z] = at(0); L.obj.position.set(x, b.y + 1.5, z);
    if ((acc += dt) > 0.45) {
      acc = 0; const [px, pz] = at(r() - 0.5), nrm = [px - b.x, 0, pz - b.z];
      if (r() < 0.5) S.burst('grit', [px, b.y + r.range(4, Math.min(16, b.h)), pz], { scale: 2.5, normal: nrm });
      else S.burst('dust', [px, b.y + 0.4, pz], { scale: 3, normal: nrm });
    }
  });
}
export { dial, type, grime, ring, dot };
