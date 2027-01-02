// The subway: two vaulted stations joined by a passage, and the Express that never stops.
import { PI, H, arc, circle, rrect, archway, lerp } from './geo.js';
import { N, S, E, W, glow, wipe, wipeThing, unsolid, block, dressWith, text, age } from './kit.js';
import { PROF, holed, girder, railing, pipe, cable, leaf, casing } from './parts.js';
import { sheet, cell, show } from './art.js';
import { T } from './tuning.js';
import { live } from './shots.js';

const TILE = 'subwayTile', RED = 'subwayTile#6a2a20', DARKT = 'subwayTile#3a2a24', STEEL = 'paint#2c332e', LAMP = 0xffe0a8;
const SPRING = 3.3, CROWN = 6.2; // vault over each station
const vaultY = x => SPRING + (CROWN - SPRING) * Math.sqrt(Math.max(0, 1 - (x / 8) ** 2));

export const def = {
  look: 'subway',
  lookOpts: { amb: [0.13, 0.14, 0.09], gnd: [0.08, 0.075, 0.045], fog: 0.016, fogCol: [0.03, 0.032, 0.02], haze: 0.9, lampCol: [1, 0.93, 0.68], meter: 0.017, con: 1.14, mid: [1.02, 1.08, 0.84] },
  env: { wear: 0.6, probe: [24, 1.7, -8] },
};

// Spine walls down the middle of the platforms: [x, z0, z1]
const SPINES = [[0, -22, -14], [0, -4, 4], [24, -23, -15.5], [24, 6, 13]];
const PIERS = { 0: [-27, -10, 10, 15, 26], 24: [-27, -10.5, -2, 2.8, 16.5, 26] };
const POSTS = [-27.5, -16.5, -5.5, 5.5, 16.5, 26.5];

export function dress(k) {
  wipe(k);
  for (const n of ['trainA', 'trainA2', 'express']) wipeThing(k, n);
  unsolid(k, s => (s.hw < 0.25 && s.hd < 0.25) || (s.hw < 1 && s.hd < 1 && s.y1 < 1.2 && s.y0 > -0.1)); // columns and benches
  for (const [x, a, b] of SPINES) block(k, x, 0, (a + b) / 2, 0.5, 4, b - a, { cam: true, see: false });
  for (const x in PIERS) { for (const z of PIERS[x]) block(k, +x, 0, z, 0.7, 4, 0.7); for (const z of POSTS) for (const s of [-1, 1]) block(k, +x + s * 3.3, 0, z, 0.4, 4, 0.4); }
  // benches against the spines
  const bench = (x, z, yaw) => k.prop('bench', x, z, yaw, { variant: 'poor' });
  bench(0.6, 0, E); bench(-0.6, -18, W); bench(0.6, -18, E); bench(24.6, -19.5, E); bench(23.4, 9.5, W); bench(24.6, 9.5, E);
  k.mark('eddie', 24.6, -19.5, E); k.mark('eddieOut', 25.5, -19.0, E); k.mark('eddieStand', 25.5, -17.6, 0.5); k.mark('nearE', 26.3, -16.3, N + 0.55);
  k.bounds = [-8, -1.2, -32, 32, CROWN, 34];
  for (const n of ['trainA', 'trainA2']) { const t = k.things[n]; t.yaw = N; }
  k.shot('main', [-1.6, 1.2, 13], [-4, 1.8, -8], { to: [-1.8, 1.5, 10], dur: 6, fov: 55 });
  k.shot('tunnel', [26.6, 2.0, -4.5], [30, 1.8, 40], { to: [26.7, 1.9, -3.5], fov: 40, fov2: 46, dur: 3 });
  k.shot('empty', [27.5, 1.8, -8], [24.5, 1.4, -19], { fov: 50 });
  dressWith(k, draw, { atlas: 1, mats: ['tile', 'concrete', 'painted', 'gravel'] });
}

// ---------------------------------------------------------------- fittings
// Oval opal lamp on a wall.
function oval(g, x, y, k = 4) {
  g.at(x, y, 0, () => {
    g.use('paint#1e1e1c', () => g.ext(rrect(0.24, 0.46, 0.11, 4), 0, 0.05));
    g.use(glow(LAMP, k), () => g.ext(rrect(0.17, 0.38, 0.08, 4), 0.05, 0.1, { bev: 0.03, caps: 'f' }));
    g.halo(0, 0, 0.2, 1.1, LAMP, 0.16);
  });
}
function hanging(g, x, y, z, top) {
  g.use(STEEL, () => { g.rod([x, y, z], [x, top, z], 0.015); g.lathe([[0.3, 0], [0.28, 0.04], [0.1, 0.14], [0.04, 0.2], [0, 0.2]], x, y, z, { seg: 14 }); });
  g.use(glow(LAMP, 5), () => { g.lathe([[0, 0.1], [0.28, 0.01]], x, y, z, { seg: 14 }); g.ball(x, y - 0.02, z, 0.09, { seg: 8 }); });
  g.halo(x, y - 0.1, z, 1.8, LAMP, 0.14);
}
// Tiled wall with plinth and bands.
function tiled(g, x0, x1, y0, y1, holes = [], band = RED) {
  g.use(TILE, () => holed(g, x0, x1, y0, y1, holes, 0));
  const strip = (a, b, f, o = 0.012) => g.use(f, () => { for (const [p, q] of cut(x0, x1, holes, a, b)) g.box(p, a, 0, q, b, o, { bev: 0, skip: 'b' }); });
  strip(Math.max(y0, 0), 0.3, DARKT, 0.02);
  strip(2.55, 2.7, band); strip(2.8, 2.86, band); if (y1 > 3.1) strip(y1 - 0.12, y1, band, 0.03);
}
function cut(x0, x1, holes, a, b) {
  const out = []; let x = x0;
  for (const h of holes.filter(h => h[2] < b && h[3] > a).sort((p, q) => p[0] - q[0])) { if (h[0] - h[1] / 2 > x) out.push([x, h[0] - h[1] / 2]); x = Math.max(x, h[0] + h[1] / 2); }
  if (x < x1) out.push([x, x1]); return out;
}
function pier(g, x, z, top, band) {
  g.m(TILE); g.cb(x, 0, z, 0.7, top, 0.7, { skip: 'td', world: true });
  g.m(DARKT); g.cb(x, 0, z, 0.76, 0.35, 0.76, { skip: 'd' });
  g.m(band); g.cb(x, 2.55, z, 0.73, 0.15, 0.73, { bev: 0 }); g.cb(x, 2.8, z, 0.73, 0.06, 0.73, { bev: 0 });
  g.m(TILE); g.cb(x, top - 0.5, z, 0.85, 0.2, 0.85); g.cb(x, top - 0.3, z, 1.0, 0.3, 1.0);
  for (const s of [E, W]) g.at(x + Math.sin(s) * 0.35, 0, z, s, () => oval(g, 0, 2.05));
  g.shade(x, 0, z, 0.8, 0.8, 0.6, 0.4);
}
// Riveted lattice stanchion.
function stanchion(g, x, z, y0, y1) {
  g.m(STEEL);
  for (const s of [-1, 1]) g.cb(x + s * 0.16, y0, z, 0.04, y1 - y0, 0.36, { bev: 0, skip: 'td' });
  if (!g.min) for (const s of [-1, 1]) for (let y = y0; y < y1 - 0.4; y += g.lo ? 0.8 : 0.4) { const h = g.lo ? 0.8 : 0.4; g.beam([x - 0.15, y, z + s * 0.16], [x + 0.15, y + h, z + s * 0.16], 0.02, 0.06, { bev: 0, skip: 'fb' }); g.beam([x + 0.15, y, z + s * 0.16], [x - 0.15, y + h, z + s * 0.16], 0.02, 0.06, { bev: 0, skip: 'fb' }); }
  g.cb(x, y0, z, 0.5, 0.3, 0.5, { bev: 0 }); g.cb(x, y1 - 0.25, z, 0.6, 0.25, 0.6, { bev: 0 });
  for (const s of [-1, 1]) g.ext([[0, 0], [s * 0.9, 0], [0, -0.8]].map(([a, b]) => [a + x, b + y1]), z - 0.02, z + 0.02);
}
function board(g, D, str, x, y, z, yaw, w, h, o = {}) {
  const it = D.label(str, w, h, { fg: o.fg || '#f0ead8', bg: o.bg || '#16181a', font: o.font || 'sans', border: o.border, res: 128, age: 0.4, track: 0.04 });
  g.at(x, y, z, yaw, () => {
    g.m(STEEL); g.cc(0, 0, 0, w + 0.08, h + 0.08, 0.06, { bev: 0.01 });
    if (o.hang) for (const s of [-0.35, 0.35]) g.rod([s * w, h / 2, 0], [s * w, o.hang - y, 0], 0.012);
    g.art(it, 0, 0, 0.035, w, h, { lit: o.lit ?? 0.5 });
    if (o.both !== false) g.at(0, 0, 0, PI, () => g.art(it, 0, 0, 0.035, w, h, { lit: o.lit ?? 0.5 }));
  });
}
function mosaic(g, D, str, x, y, w = 3.2, c = '#5a2420') {
  const it = D.paint('mos' + str + c, 768, 160, (q, W_, H_, r) => {
    q.fillStyle = c; q.fillRect(0, 0, W_, H_); q.strokeStyle = '#c8a860'; q.lineWidth = H_ * 0.06; q.strokeRect(H_ * 0.08, H_ * 0.08, W_ - H_ * 0.16, H_ * 0.84);
    text(q, str, W_ / 2, H_ / 2, W_ * 0.86, H_ * 0.6, { font: 'serif', fg: '#e8dcc0', track: 0.08 });
    q.fillStyle = 'rgba(0,0,0,0.18)'; const s = H_ / 20; for (let i = 0; i < W_; i += s) q.fillRect(i, 0, 1, H_); for (let i = 0; i < H_; i += s) q.fillRect(0, i, W_, 1);
    age(q, W_, H_, 0.7);
  });
  g.art(it, x, y, 0.02, w, w * 160 / 768);
}
function posterAt(g, F, i, x, y, h = 1.5) {
  const w = h * 2 / 3;
  g.use('lacquer', () => g.frame(x - w / 2 - 0.06, y - h / 2 - 0.06, x + w / 2 + 0.06, y + h / 2 + 0.06, 0, 0.05, 0.06, { skip: 'b', bev: 0 }));
  show(g, F.posters, x, y, 0.02, w, h, cell(i, 3, 2));
}
function pictureLamp(g, x, y, w) { // a hooded lamp over a poster
  g.use('brass', () => { g.rod([x, y + 0.1, 0], [x, y + 0.25, 0.3], 0.012); g.at(x, y + 0.22, 0.32, { rz: H }, () => g.lathe([[0.06, -w / 4], [0.06, w / 4]], 0, 0, 0, { a0: -H, a1: H, seg: 8, both: true })); });
  g.use(glow(LAMP, 3), () => g.cc(x, y + 0.2, 0.32, w / 2 - 0.04, 0.02, 0.04));
}

// ---------------------------------------------------------------- rolling stock
// One carriage, 16 m long, facing +Z, wheels on y = 0.
function carriage(g, D, o = {}) {
  const L = 16, w = 1.45, f = 1.15, top = 3.9, body = o.body || 'paint#2a2420', trim = o.trim || 'paint#8a7440';
  const win = D.paint('carwin' + (o.lit || 1), 512, 128, (x, W_, H_, r) => {
    for (let i = 0; i < 4; i++) {
      const X = i * 128; const gr = x.createLinearGradient(0, 0, 0, H_); gr.addColorStop(0, '#fff0c8'); gr.addColorStop(1, '#a88a50'); x.fillStyle = gr; x.fillRect(X, 0, 128, H_);
      x.fillStyle = 'rgba(90,70,40,.5)'; x.fillRect(X, 90, 128, 40); x.fillRect(X + 60, 0, 4, 128);
      if (i % 2) { x.fillStyle = 'rgba(40,30,20,.85)'; x.beginPath(); x.arc(X + 40 + i * 10, 62, 15, 0, 7); x.fill(); x.fillRect(X + 18 + i * 10, 78, 46, 60); x.fillRect(X + 20 + i * 10, 50, 40, 6); x.fillRect(X + 28 + i * 10, 36, 24, 16); }
      x.fillStyle = 'rgba(60,40,20,.6)'; x.fillRect(X, 0, 128, 14 + r() * 20);
    }
  });
  // underframe and bogies
  g.m('paint#141414'); g.cb(0, 0.75, 0, 2.6, 0.4, L - 0.6, { bev: 0 });
  for (const z of [-5.2, 5.2]) { g.cb(0, 0.35, z, 2.2, 0.4, 3, { bev: 0 }); if (!g.min) for (const dz of [-1, 1]) for (const s of [-1, 1]) g.at(s * 0.75, 0.45, z + dz, { rz: H }, () => g.cyl(0, -0.07, 0, 0.45, 0.14, { seg: 12 })); }
  g.cb(0, 0.45, 0, 1.8, 0.35, 4, { bev: 0 });
  // sides
  const doors = [-5.6, 0, 5.6];
  for (const s of [-1, 1]) g.at(s * w, 0, 0, s * H, () => {
    g.m(body); g.box(-L / 2, f, -0.08, L / 2, 2.15, 0, { bev: 0, skip: 'b' }); g.box(-L / 2, 3.05, -0.08, L / 2, 3.5, 0, { bev: 0, skip: 'b' });
    g.m(trim); g.box(-L / 2, 2.08, 0, L / 2, 2.14, 0.015, { bev: 0, skip: 'b' }); g.box(-L / 2, 1.3, 0, L / 2, 1.34, 0.012, { bev: 0, skip: 'b' });
    let x = -L / 2, i = 0;
    const bays = [[-7.6, -6.6, 0]];
    doors.forEach((d, j) => { bays.push([d - 0.65, d + 0.65, 1]); if (j < 2) for (let q = 0; q < 4; q++) bays.push([d + 0.85 + q * 1.02, d + 1.7 + q * 1.02, 0]); });
    bays.push([6.6, 7.6, 0]);
    for (const [a, b, door] of bays) {
      g.m(body); g.box(x, 2.15, -0.08, a, 3.05, 0, { bev: 0, skip: 'btd' }); x = b;
      const c = (i++ * 7 + (s > 0 ? 1 : 0)) % 4;
      if (door) {
        g.m(body + '*1.25'); g.box(a, f, -0.1, b, 3.05, -0.04, { bev: 0, skip: 'b' });
        g.m('paint#101010'); g.box((a + b) / 2 - 0.01, f, -0.04, (a + b) / 2 + 0.01, 3.05, -0.03, { bev: 0 });
        for (const q of [-0.32, 0.32]) g.art(win, (a + b) / 2 + q, 2.6, -0.035, 0.36, 0.7, { lit: (o.lit || 1.3) * 0.6, crop: [c / 4, 0, c / 4 + 0.25, 1] });
      } else { g.art(win, (a + b) / 2, 2.6, -0.06, b - a, 0.9, { lit: (o.lit || 1.3) * 0.6, crop: [c / 4, 0, c / 4 + 0.25, 1] }); g.m(body); g.box(a, 2.72, -0.06, b, 2.76, -0.03, { bev: 0 }); }
    }
    g.m(body); g.box(x, 2.15, -0.08, L / 2, 3.05, 0, { bev: 0, skip: 'btd' });
    if (g.hi) { g.m(body + '*1.4'); for (let q = -L / 2 + 0.2; q < L / 2; q += 0.4) g.box(q, 3.2, 0, q + 0.03, 3.23, 0.012, { bev: 0, skip: 'b' }); }
    if (o.side) { const it = D.label(o.side, 3.4, 0.34, { fg: '#f0c860', bg: '#101010', font: 'sans', res: 96, age: 0 }); for (const q of [-2.8, 2.8]) g.art(it, q, 3.28, 0.02, 3.4, 0.34, { lit: 1.8 }); }
  });
  // clerestory roof
  g.m('paint#1c1a18');
  g.ext([[-w - 0.05, 3.5], ...arc(0, 3.5, w + 0.05, PI, 0, 10, 0.3).slice(1, -1), [w + 0.05, 3.5]], -L / 2, L / 2);
  g.cb(0, 3.7, 0, 1.5, 0.3, L - 2, { bev: 0.03 });
  if (!g.min) { g.m(glow(0xffd890, 0.8)); for (let z = -6.5; z <= 6.5; z += 1) for (const s of [-1, 1]) g.cc(s * 0.755, 3.86, z, 0.01, 0.12, 0.6); }
  g.m('paint#141414'); for (let z = -5; z <= 5; z += 2.5) g.cyl(0, top + 0.1, z, 0.15, 0.12, { seg: 8 });
  // ends
  for (const e of [1, -1]) g.at(0, 0, e * L / 2, e > 0 ? 0 : PI, () => {
    g.m(body); g.ext([[-w, f], [w, f], [w, 3.5], ...arc(0, 3.5, w, 0, PI, 10, 0.3).slice(1, -1), [-w, 3.5]], -0.1, 0.02);
    if (o.head && e > 0) {
      g.m(glow(0xfff0d0, 1.6)); g.wall(-0.42, 1.5, 0.42, 2.95, 0.03, { k: [1, 1, 0.7, 0.7] });
      g.m(body); g.frame(-0.5, 1.4, 0.5, 3.03, 0.02, 0.08, 0.08, { bev: 0 }); g.box(-0.02, 1.5, 0.03, 0.02, 2.95, 0.06, { bev: 0 });
      for (const s of [-1, 1]) { g.m('window'); g.rect(s * 0.98, 2.6, 0.03, 0.6, 0.7); g.m(trim); g.frame(s * 0.98 - 0.33, 2.22, s * 0.98 + 0.33, 2.98, 0.02, 0.05, 0.03, { bev: 0 }); g.m(STEEL); for (let i = 0; i < 4; i++) g.rod([s * (0.6 + i * 0.22), f, 0.25], [s * (0.6 + i * 0.22), 2.1, 0.25], 0.015); g.rod([s * 0.55, 2.1, 0.25], [s * 1.35, 2.1, 0.25], 0.02); }
      const it = D.paint('dest' + o.head, 768, 192, (x, W_, H_) => { x.fillStyle = '#0c0c0a'; x.fillRect(0, 0, W_, H_); text(x, o.line || 'GREEN LINE', W_ / 2, H_ * 0.22, W_ * 0.5, H_ * 0.22, { font: 'sans', fg: '#d8b050', track: 0.15 }); x.fillStyle = '#d8b050'; x.fillRect(W_ * 0.08, H_ * 0.21, W_ * 0.2, 4); x.fillRect(W_ * 0.72, H_ * 0.21, W_ * 0.2, 4); text(x, o.head, W_ / 2, H_ * 0.64, W_ * 0.92, H_ * 0.55, { font: 'sans', fg: '#ffd060', track: 0.05 }); });
      g.m('paint#101010'); g.cc(0, 3.32, 0.08, 2.3, 0.62, 0.14); g.art(it, 0, 3.32, 0.155, 2.2, 0.55, { lit: 2.2 });
      g.m(STEEL); g.at(0, 3.95, 0, { rx: H }, () => g.cyl(0, -0.3, 0, 0.24, 0.4, { seg: 14 }));
      g.m(glow(0xfff4e0, 8)); g.poly(circle(0.19, 16, 0, 3.95), 0.11); g.halo(0, 3.95, 0.4, 2.2, 0xfff0d8, 0.3, 1);
      for (const s of [-1, 1]) { g.m(glow(o.marker || 0x40ff70, 6)); g.ball(s * 1.2, 3.55, 0.05, 0.09, { seg: 8 }); g.halo(s * 1.2, 3.55, 0.2, 0.8, o.marker || 0x40ff70, 0.3); }
      g.m('paint#141414'); g.cb(0, 0.5, 0.2, 2.4, 0.5, 0.3); g.cb(0, 0.7, 0.5, 0.3, 0.25, 0.5);
    } else {
      g.m('paint#141414'); g.cb(0, f, 0.2, 1.2, 2.1, 0.4, { bev: 0 });
      if (o.tail && e < 0) for (const s of [-1, 1]) { g.m(glow(0xff2010, 8)); g.ball(s * 1.1, 3.3, 0.05, 0.1, { seg: 8 }); g.halo(s * 1.1, 3.3, 0.3, 1.5, 0xff2010, 0.4); }
    }
  });
}

function train(D, name, cars) {
  const th = D.th(name), grp = D.group(D.inner(name));
  D.part(g => cars.forEach(([z, o]) => g.at(0, 0, z, () => carriage(g, D, o))), grp, { shadow: false });
  const head = cars[0];
  if (head[1].head) {
    D.light([0, 3.9, head[0] + 8.6], { parent: grp, target: [0, 0.5, head[0] + 40], color: 0xfff0d8, intensity: 120, range: 50, angle: 0.28, penumbra: 0.8, priority: 2, haze: 0.1 });
  }
  for (const [z] of cars) for (const s of D.lo ? [head[1].lampSide || 1] : [-1, 1]) D.light([s * 2.4, 2.6, z], { parent: grp, color: 0xffd890, intensity: 8, range: 8, haze: 0.1 });
  let last = th.pos[2];
  D.tick((dt, t) => {
    const v = dt ? Math.abs(th.pos[2] - last) / dt : 0; last = th.pos[2];
    const k = Math.min(1, v / 10) * live.shake;
    grp.position.y = Math.sin(t * 31) * T.trainRumbleM * k; grp.rotation.z = Math.sin(t * 7) * 0.003 * k;
    if (v > 15 && D.hi && Math.abs(th.pos[2]) < 30 && D.r() < 0.15) D.burst('sparks', [th.pos[0] + 0.8, -0.9, th.pos[2] + D.r.range(-8, 8)], { scale: 0.8 });
  });
}

// ---------------------------------------------------------------- the stations
function track(g, x, z0, z1) {
  g.m('gravel*0.5'); g.floor(x - 2, z0, x + 2, z1, -1.2);
  if (!g.min) { g.m('timber#2e2620'); g.with({ jit: 0.2 }, () => { for (let z = Math.max(z0, -70); z < Math.min(z1, 70); z += g.lo || Math.abs(z) > 35 ? 1.4 : 0.7) g.cb(x, -1.2, z, 2.5, 0.1, 0.24, { bev: 0, skip: 'd' }); }); }
  for (const s of [-0.72, 0.72]) { g.m('paint#3a2c24'); g.box(x + s - 0.03, -1.1, z0, x + s + 0.03, -0.98, z1, { bev: 0, skip: 'd' }); g.m('metal#8a8a88'); g.box(x + s - 0.035, -0.98, z0, x + s + 0.035, -0.95, z1, { bev: 0, skip: 'd' }); }
  g.m('timber#3a3028'); g.box(x + 1.35, -0.85, z0, x + 1.6, -0.82, z1, { bev: 0 });
}
function tunnel(g, x, z0, z1) {
  g.m('slab#2a2826');
  g.surf(g.n(10, 6), 1, (u, v) => { const a = lerp(-0.25, PI + 0.25, u); return [x + Math.cos(a) * 2.5, 1.6 + Math.sin(a) * 2.6 - (u === 0 || u === 1 ? 2.2 : 0), lerp(z0, z1, v)]; }, { out: p => [x - p[0], 1.6 - p[1], 0] });
  if (!g.min) for (let z = z0 + 2; z < z1; z += 6) {
    g.m('slab#1e1c1a'); g.tube(arc(x, 1.6, 2.42, 0, PI, 10, 2.52).map(([a, b]) => [a, b, z]), 0.12, { seg: 4 });
    const c = (z / 6 | 0) % 3 ? 0xffc070 : 0xff3020; g.m(glow(c, 4)); g.ball(x + 2.3, 2.2, z + 1, 0.08, { seg: 6 }); g.halo(x + 2.2, 2.2, z + 1, 1.6, c, 0.25);
  }
}
function buffer(g, x, z) {
  g.at(x, -1.2, z, () => { g.m('paint#6a1e18'); g.cb(0, 0.9, 0, 2.6, 0.4, 0.3); g.m(STEEL); for (const s of [-0.72, 0.72]) { g.beam([s, 0, 1.6], [s, 1.1, 0.1], 0.15, 0.15); g.beam([s, 0, 0.1], [s, 1.1, 0.1], 0.15, 0.15); } g.m(glow(0xff2010, 6)); g.ball(0, 1.5, 0, 0.1, { seg: 8 }); g.halo(0, 1.5, -0.2, 1.2, 0xff2010, 0.3); });
}

async function draw(D) {
  const [map, expo, posters] = await Promise.all([sheet(D, 'transit', { lit: 0.05, rough: 0.4 }), sheet(D, 'exhibition', { lit: 0.1 }), sheet(D, 'posters', { lit: 0.06 })]);
  const F = { map, expo, posters };
  D.def('subwayTile', 'tile', { grime: 1.2, turn: true, scale: 1.3 }, 0xb8ab88);
  D.def('plat', 'concrete', { color: 0x5e5a52, grime: 1.5, rough: 0.5, seam: [2, 2, 0.006] });
  D.def('vault', 'plaster', { grime: 1.6 }, 0x8a8470);
  D.P.sub({ window: 'paint#0c0e10', ...(D.lo ? { brass: 'paint#8a7040', lacquer: 'paint#3a2216', metal: 'paint', timber: 'paint' } : {}) });
  D.partSubs = { metal: 'paint' };

  station(D, F, 0, { name: 'CENTRAL', num: 'PLATFORM 3', line: 'BLUE LINE', band: 'subwayTile#2c4468', css: '#24385a', through: [-1] });
  station(D, F, 24, { name: 'JUNCTION', num: 'PLATFORM 2', line: 'GREEN LINE', band: RED, css: '#5a2420', through: [1] });
  passage(D, F);

  train(D, 'trainA', [[0, { head: 'CENTRAL', line: 'BLUE LINE', marker: 0x4080ff, body: 'paint#232a30', lampSide: -1 }]]);
  train(D, 'trainA2', [[0, { tail: true, body: 'paint#232a30', lampSide: -1 }]]);
  train(D, 'express', [[0, { head: 'SHELL BEACH', side: 'EXPRESS · SHELL BEACH', lit: 1.8 }], [-17, { side: 'EXPRESS · SHELL BEACH', lit: 1.8 }], [-34, { side: 'EXPRESS · SHELL BEACH', lit: 1.8, tail: true }]]);
  D.faces({ k: 0.6, color: 0xfff0d0, rimColor: 0xd8d0b0, rim: 0.7 });
}

function station(D, F, X, o) {
  const g = D.geo(), r = g.r;
  g.at(X, 0, 0, () => {
    // platform
    g.m('plat'); g.floor(-4, -30, 4, 30, 0);
    for (const s of [-1, 1]) {
      g.m('slab#8a8478'); g.box(s * 4 - (s > 0 ? 0.45 : 0.05), -0.18, -30, s * 4 + (s > 0 ? 0.05 : 0.45), 0.008, 30, { bev: 0.01 });
      g.m('paint#a88a30'); g.floor(s * 3.45 - 0.06, -30, s * 3.45 + 0.06, 30, 0.007);
      g.m('slab#2a2826'); g.box(s * 3.7 - 0.1, -1.2, -30, s * 3.7 + 0.1, -0.18, 30, { bev: 0 });
    }
    // tracks and tunnels
    for (const s of [-1, 1]) {
      const thru = o.through.includes(s), z1 = thru ? 150 : 29.95;
      track(g, s * 6, -150, z1); tunnel(g, s * 6, -150, -32); if (thru) tunnel(g, s * 6, 32, 150); else buffer(g, s * 6, 27.5);
      // headwalls
      for (const e of [-1, 1]) g.at(s * 6, 0, e * (e > 0 && !thru ? 29.95 : 32), e > 0 ? PI : 0, () => {
        const open = e < 0 || thru;
        g.m('slab#4a463e');
        if (open) { g.poly([[-2.6, -1.2], [2.6, -1.2], [2.6, 7], [-2.6, 7]], 0, { holes: [archway(4.6, 5.3, 2.3, 12, 0, -1.19)] }); g.m(TILE); g.tube(arc(0, 1.8, 2.4, 0, PI, 12).map(([a, b]) => [a, b, 0.05]), 0.14, { seg: 6 }); }
        else tiled(g, -2.2, 2.2, -1.2, 7, [], o.band);
      });
    }
    // outer walls
    for (const s of [-1, 1]) g.at(s * 8, 0, 0, -s * H, () => {
      tiled(g, -32, 32, -1.2, SPRING, [], o.band);
      g.m('slab#2a2826'); g.box(-32, -1.2, 0, 32, 0.1, 0.04, { bev: 0, skip: 'b' });
      for (let i = -5; i <= 5; i++) {
        const x = i * 5.5;
        g.m(TILE); g.box(x + 2.5, -1.2, 0, x + 3.0, SPRING, 0.25, { skip: 'bd', bev: 0 });
        g.m(o.band); g.box(x + 2.48, 2.55, 0, x + 3.02, 2.7, 0.27, { bev: 0, skip: 'b' });
        const k = (i + 20 + (s > 0 ? 3 : 0) + X) % 6;
        if (i % 3 === 0) mosaic(g, D, o.name, x, 2.0, 3.6, o.css);
        else if (X === 24 && s > 0 && i === 3) { g.m('lacquer'); g.frame(x - 2.4, 0.75, x + 2.4, 2.35, 0, 0.06, 0.08, { skip: 'b' }); show(g, F.expo, x, 1.55, 0.02, 4.64, 1.45); }
        else if (k % 2) { posterAt(g, F, k, x - 0.8, 1.5, 1.6); posterAt(g, F, (k + 2) % 6, x + 0.8, 1.5, 1.6); }
        else posterAt(g, F, k === 0 ? 0 : (k + 1) % 6, x, 1.5, 1.7);
        if (i % 2 && g.hi) g.decal(r.pick(['leak', 'grime', 'stain']), x + r.range(-2, 2), r.range(0.6, 2.6), r.range(1, 2), { z: 0.03 });
      }
      if (!g.min) { g.m('paint#151515'); for (let j = 0; j < 3; j++) g.rod([-32, 0.3 + j * 0.12, 0.3], [32, 0.3 + j * 0.12, 0.3], 0.025); }
    });
    // vault with ribs
    g.m('vault');
    g.surf(g.n(20, 10), 1, (u, v) => { const a = u * PI; return [Math.cos(a) * 8, SPRING + Math.sin(a) * (CROWN - SPRING), lerp(-32, 32, v)]; }, { out: [0, -1, 0] });
    for (let z = -30.25; z <= 31; z += 5.5) {
      g.m('vault*0.8'); g.tube(arc(0, SPRING, 7.95, 0, PI, g.n(18, 8), CROWN - SPRING - 0.05).map(([a, b]) => [a, b, z]), 0.22, { seg: 4, flat: 0.7, up: [0, 0, 1] });
    }
    g.m(o.band); for (const a of [0.5, PI - 0.5, 1.2, PI - 1.2]) { const x = Math.cos(a) * 7.97, y = SPRING + Math.sin(a) * (CROWN - SPRING - 0.03); g.beam([x, y, -32], [x, y, 32], 0.25, 0.03, { bev: 0, up: [-Math.cos(a), -Math.sin(a), 0] }); }
    // steelwork over the platform edges
    for (const s of [-1, 1]) {
      const y = vaultY(3.3) - 0.35;
      g.m(STEEL); girder(g, [s * 3.3, y, -31], [s * 3.3, y, 31], 0.3, 0.5);
      for (const z of POSTS) { stanchion(g, s * 3.3, z, 0, y - 0.25); g.shade(s * 3.3, 0, z, 0.5, 0.5, 0.5, 0.3); }
    }
    // end walls of the platform: a stair up to the street at the north
    g.at(0, 0, -31, 0, () => {
      g.m(TILE); g.poly([[-4.2, -1.2], [4.2, -1.2], [4.2, 7], [-4.2, 7]], 0, { holes: [archway(3.4, 3.6, 1.2, 12, 0, 0.01)] });
      g.m(o.band); g.tube(archway(3.6, 3.7, 1.3, 12).map(([a, b]) => [a, b, 0.05]), 0.1, { seg: 6 });
      mosaic(g, D, 'TO STREET', 0, 4.5, 2.6, o.css);
      g.m('slab#6a665c'); g.floor(-1.7, -1, 1.7, 0, 0); for (let i = 0; i < 16; i++) g.cb(0, i * 0.18 - 0.2, -1 - i * 0.32, 3.4, 0.38, 0.32, { bev: 0, skip: 'db' }); g.cb(0, 2.7, -6.5, 3.4, 0.18, 1, { bev: 0 });
      g.m(TILE); g.box(-1.9, 0, -7, -1.7, 7, 0, { bev: 0 }); g.box(1.7, 0, -7, 1.9, 7, 0, { bev: 0 }); g.box(-1.9, 6.5, -7, 1.9, 7, 0, { bev: 0 });
      g.m(glow(0xc8c0a0, 0.5)); g.wall(-1.7, 2.8, 1.7, 6.5, -6.9, { k: [0.4, 0.4, 1.5, 1.5] });
      g.m('brass'); g.rod([0, 1, -1], [0, 3.9, -6.1], 0.025);
    });
    g.m('plat'); g.floor(-4, -31, 4, -30, 0);
    g.m(STEEL); railing(g, [[-4, 0, -30.1], [-1.8, 0, -30.1]], { gap: 0.15 }); railing(g, [[1.8, 0, -30.1], [4, 0, -30.1]], { gap: 0.15 });
    g.at(0, 0, 29.95, PI, () => { tiled(g, -4.2, 4.2, 0, 7, [[0, 7.6, 0, 3.0]], o.band); mosaic(g, D, o.name, 0, 4.4, 4, o.css); });

    // piers and spines
    for (const z of PIERS[X]) pier(g, 0, z, vaultY(0) + 0.1, o.band);
    SPINES.filter(s => s[0] === X).forEach(([, a, b], si) => {
      const L = b - a, zc = (a + b) / 2;
      g.m(TILE); g.cb(0, 0, zc, 0.46, 3.3, L, { skip: 'dlr' }); g.cb(0, 3.3, zc, 0.6, 0.2, L + 0.14); g.cb(0, 3.5, a + 0.3, 0.5, 3, 0.6, { bev: 0 }); g.cb(0, 3.5, b - 0.3, 0.5, 3, 0.6, { bev: 0 });
      g.shade(0, 0, zc, 0.5, L, 0.6, 0.5);
      for (const s of [-1, 1]) g.at(s * 0.23, 0, zc, s * H, () => {
        tiled(g, -L / 2, L / 2, 0, 3.3, [], o.band);
        oval(g, -L / 2 + 0.4, 2.05); oval(g, L / 2 - 0.4, 2.05);
        if (X === 24 && si === 0 && s > 0) { // Eddie's corner
          g.m('lacquer'); g.frame(-1.6, 1.05, 2.9, 2.5, 0, 0.06, 0.08, { skip: 'b' }); show(g, F.expo, 0.65, 1.775, 0.02, 4.34, 1.29); pictureLamp(g, 0.65, 2.5, 2.4);
          g.m('paint#b8b4a4'); g.cb(-2.5, 0, 0.15, 0.9, 2.0, 0.3); g.m('paint#202020'); g.box(-2.505, 0.1, 0.3, -2.495, 1.95, 0.305, { bev: 0 }); for (const q of [-0.2, 0.2]) g.box(-2.5 + q - 0.12, 1.5, 0.3, -2.5 + q + 0.12, 1.75, 0.305, { bev: 0 });
          g.m(STEEL); pipe(g, [[-1.85, 0, 0.15], [-1.85, 0.8, 0.15], [-1.85, 0.8, 0]], 0.09);
        } else {
          posterAt(g, F, (si * 2 + (s > 0 ? 1 : 0) + X / 8) % 6, -1.6, 1.65, 1.4); posterAt(g, F, (si * 2 + (s > 0 ? 3 : 4) + X / 8) % 6, 1.6, 1.65, 1.4);
          mosaic(g, D, o.name, 0, 1.9, 1.8, o.css);
          if (g.hi) pictureLamp(g, -1.6, 2.4, 1);
        }
      });
    });
    // the map
    g.at(0, 0, 20, () => {
      g.m('lacquer'); g.cb(0, 0.75, 0, 0.16, 1.65, 2.2, { bev: 0.02 }); g.cb(0, 2.4, 0, 0.26, 0.1, 2.35);
      g.m(STEEL); for (const s of [-0.9, 0.9]) { g.cb(0, 0, s, 0.1, 0.8, 0.1); g.cb(0, 0, s, 0.3, 0.06, 0.3); }
      for (const s of [-1, 1]) g.at(s * 0.08, 0, 0, s * H, () => { show(g, F.map, 0, 1.575, 0.005, 2.0, 1.465); g.m('brass'); g.frame(-1.03, 0.81, 1.03, 2.34, 0, 0.02, 0.03, { bev: 0 }); pictureLamp(g, 0, 2.5, 1.6); });
      g.shade(0, 0, 0, 0.4, 2.2, 0.5, 0.4);
    });
    // signs
    board(g, D, o.num, 1.9, 3.3, -7, 0, 2.4, 0.5, { hang: vaultY(1.9) }); board(g, D, o.num, -1.9, 3.3, 12, 0, 2.4, 0.5, { hang: vaultY(1.9) });
    board(g, D, o.line, 0, 3.4, 23, 0, 2.2, 0.5, { hang: CROWN, bg: X ? '#1e5a34' : '#24385a', border: '#e8e0c8' });
    board(g, D, 'EXIT  ↑', 0, 3.4, -24.5, 0, 1.6, 0.45, { hang: CROWN, both: false });
    board(g, D, X ? '←  TO PLATFORM 3' : 'TO PLATFORM 2  →', X ? -1.9 : 1.9, 3.2, 28.5, PI, 2.6, 0.45, { hang: vaultY(1.9), both: false, bg: X ? '#24385a' : '#1e5a34' });
    // lamps
    for (let z = -25; z <= 25; z += 10) for (const s of [-1, 1]) {
      hanging(g, s * 2, 3.7, z + (s > 0 ? 2.5 : -2.5), vaultY(2));
      if ((z + 25) / 10 % 2 === (s > 0 ? 1 : 0) || D.hi) D.light([X + s * 2, 3.5, z + (s > 0 ? 2.5 : -2.5)], { color: LAMP, intensity: D.hi ? 13 : 20, range: 13, haze: 0.8, shadow: D.hi && X === 24 && z === -15 && s > 0, flicker: X === 24 && z === -25 ? 0.5 : 0 });
    }
    // loudspeaker and clock
    g.at(0, 0, PIERS[X][2] + 0.36, () => { g.m(STEEL); g.aim([0, 3.3, 0], [0, -0.3, 1], () => g.lathe([[0.05, 0], [0.08, 0.2], [0.25, 0.45]], 0, 0, 0, { seg: 12, both: true })); });
    if (!g.min) { g.m('paint#151515'); cable(g, [-3.3, 4.6, -20], [3.3, 4.6, -18], 0.5, 0.015); cable(g, [-3.3, 4.6, 5], [3.3, 4.6, 8], 0.6, 0.015); }
  });
  D.prop('clockWall', X, 3.3, PIERS[X][1] + 0.36, 0, { variant: 'station', s: 1.6 });
  D.prop('trash', X + 0.6, 0, PIERS[X][3] + 0.2, 0, { lv: 1 }); D.prop('trash', X - 0.7, 0, PIERS[X][1] + 0.2, 0, { lv: 1, variant: 'open' });
  D.light([X + 0.9, 2.7, 20], { color: LAMP, intensity: 5, range: 5 });
  D.light([X, 4, -35], { color: 0xc8c0a0, intensity: 25, range: 12 });
  if (X === 24) D.light([X + 1.2, 2.6, -19.8], { target: [X + 0.2, 1.4, -19.8], color: LAMP, intensity: 10, range: 6, angle: 1.0 });
  D.litter(['stain', 'grime', 'papers', 'newspaper', 'scuff', 'crack'], 26, X - 3.5, -29, X + 3.5, 29, 0.01, 0.5, 1.8);
  for (const [, a, b] of SPINES.filter(s => s[0] === X)) D.clutter('alley', [X - 1.6, a - 1, X + 1.6, b + 1], { count: 5, items: ['newspaper', 'scraps', 'paperball', 'butts', 'cupDown'] });
  const grp = D.out(g);
  D.tick(() => { const cx = D.R.camera.position.x; grp.visible = Math.abs(cx - X) < 20; });
}

function passage(D, F) {
  const g = D.g;
  g.m('plat'); g.floor(-4, 30, 28, 34, 0);
  const h = 3.0;
  g.m('vault'); g.surf(10, 1, (u, v) => [lerp(-4, 28, v), h + Math.sin(u * PI) * 0.7, lerp(30.1, 33.9, u)], { out: [0, -1, 0] });
  for (let x = -2; x < 28; x += 4) { g.m('vault*0.8'); g.tube(arc(32, h, 1.88, 0, PI, 10, 0.68).map(([a, b]) => [x, b, a]), 0.1, { seg: 4 }); }
  g.at(12, 0, 33.9, N, () => { // south wall; local x = 12 - world x
    tiled(g, -16, 16, 0, h, []);
    [-12, -7, 6, 11].forEach((x, i) => posterAt(g, F, [0, 2, 4, 3][i], x, 1.55, 1.5));
    const it = D.label('←  PLATFORM 2 · GREEN LINE', 3.6, 0.5, { fg: '#f0ead8', bg: '#1e5a34', border: '#e8e0c8', res: 128 });
    g.art(it, 0, 2.1, 0.03, 3.6, 0.5, { lit: 0.3 });
    const it2 = D.label('PLATFORM 3 · BLUE LINE  →', 3.6, 0.5, { fg: '#f0ead8', bg: '#24385a', border: '#e8e0c8', res: 128 });
    g.art(it2, 0, 1.5, 0.03, 3.6, 0.5, { lit: 0.3 });
    for (const x of [-9.5, -3, 3, 8.5]) oval(g, x, 2.1);
  });
  g.at(12, 0, 30.1, S, () => {
    tiled(g, -8, 8, 0, h, [[0, 2.6, 0, 2.5]]);
    // the way to platform seven, chained shut
    g.m('paint#080808'); g.wall(-1.3, 0, 1.3, 2.5, -0.05);
    g.m(STEEL); g.frame(-1.4, 0, 1.4, 2.6, -0.05, 0.08, 0.1);
    if (!g.min) for (let i = 0; i <= 16; i++) { const x = -1.3 + i * 2.6 / 16; g.box(x - 0.015, 0, 0, x + 0.015, 2.5, 0.03, { bev: 0 }); if (i < 16) for (let y = 0.2; y < 2.3; y += 0.5) { g.beam([x, y, 0.02], [x + 0.1625, y + 0.25, 0.02], 0.015, 0.02, { bev: 0 }); g.beam([x, y + 0.25, 0.02], [x + 0.1625, y, 0.02], 0.015, 0.02, { bev: 0 }); } }
    const it = D.label('PLATFORM 7\nCLOSED', 1.3, 0.6, { fg: '#f0e8d8', bg: '#7a1e18', border: '#e8e0c8', res: 192 });
    g.at(0, 1.6, 0.06, { rz: 0.04 }, () => g.art(it, 0, 0, 0, 1.3, 0.6, { lit: 0.25 }));
    g.m(glow(0xff2010, 6)); g.ball(0, 2.78, 0.1, 0.08, { seg: 8 }); g.halo(0, 2.78, 0.2, 1, 0xff2010, 0.3);
    posterAt(g, F, 5, -4.5, 1.55, 1.4); posterAt(g, F, 1, 4.5, 1.55, 1.4);
    for (const x of [-6.5, -2.5, 2.5, 6.5]) oval(g, x, 2.1);
    if (g.hi) { g.decal('leak', 3, 2, 1.6, { z: 0.03 }); g.decal('grime', -6, 0.8, 1.8, { z: 0.03 }); }
  });
  g.at(-3.9, 0, 32, E, () => { tiled(g, -2, 2, 0, 3.8, []); posterAt(g, F, 0, 0, 1.6, 1.6); });
  g.at(27.9, 0, 32, W, () => { tiled(g, -2, 2, 0, 3.8, []); leaf(g, -0.5, 0, 1, 2.15, { z: 0.03, m: 'paint#3a4a40' }); g.m(STEEL); casing(g, -0.5, 0.5, 0, 2.15, 0, PROF.casing(0.1, 0.06)); });
  for (const x of [0, 8, 16, 24]) D.light([x, 2.8, 32], { color: LAMP, intensity: 9, range: 9 });
  D.light([12, 2.5, 30.9], { color: 0xff3020, intensity: 1.2, range: 4, cast: false, haze: 0.2 });
  D.litter(['stain', 'grime', 'papers', 'scuff'], 10, -3, 30.5, 27, 33.5, 0.01);
}
