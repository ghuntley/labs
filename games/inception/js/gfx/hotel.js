// Level two: Hotel Aurel, cut open like a doll's house.
import { Chunks, Mesh, MAT, scalec, norm } from './kit.js';
import { rng } from '../util.js';

const ZB = -4.5, ZF = 2.6;
const BRASS = '#b08440', CREAM = '#b9a888', WALNUT = '#3a2014';
const PAL = {
  lobby: { wall: '#7c6a54', trim: WALNUT, floor: 'marble', drape: '#4e1418' },
  corridor: { wall: '#6e3c24', trim: '#2e180e', floor: 'carpet', drape: '#4a1216' },
  atrium: { wall: '#75644f', trim: '#3a2214', floor: 'marble', drape: '#2a3a36' },
  gallery: { wall: '#64402c', trim: '#30190f', floor: 'carpet', drape: '#4e1418' },
  mirror: { wall: '#2c4444', trim: '#18201f', floor: 'marble', drape: '#6a5224' },
  shaft: { wall: '#40382f', trim: '#22201e', floor: 'wood', drape: '#333' },
  bar: { wall: '#4a261c', trim: '#22120c', floor: 'wood', drape: '#6a3e12' },
  suite: { wall: '#5a5060', trim: '#261e28', floor: 'carpet', drape: '#30243e' },
};

export function hotelEnv() {
  return {
    skyTop: [0.03, 0.02, 0.015], skyMid: [0.06, 0.04, 0.03], skyHor: [0.10, 0.06, 0.035],
    sunDir: norm([-0.3, 0.8, 0.5]), sunCol: [0.42, 0.31, 0.22], sunGlow: [0, 0, 0], sunSize: 0,
    ambSky: [0.15, 0.115, 0.10], ambGround: [0.09, 0.06, 0.05],
    fogCol: [0.03, 0.02, 0.015], fogSun: [0, 0, 0], fog: [0.03, 0.0, 30, 0.9],
    cloud: 0, below: [0.02, 0.012, 0.01],
    misc: [0, 0.12, 0, 1], envRefl: 2.5, shadowR: 22,
    post: { exposure: 1.3, bloom: 0.14, sat: 0.95, vig: 0.6, contrast: 0.3, lift: [0.02, 0.01, 0.008], gain: [1.04, 1.0, 0.95] },
  };
}

function sconce(m, x, y, z, out, power = 1) {
  m.set(BRASS, MAT.metal); m.box(x - 0.08, y - 0.3, z, x + 0.08, y + 0.1, z + 0.08); m.box(x - 0.03, y - 0.1, z, x + 0.03, y - 0.04, z + 0.35);
  m.set('#ffd9a0', MAT.glow, 3.2); m.cyl(x, y - 0.05, z + 0.35, 0.12, 0.2, 0.32, 8, 2);
  out.glows.push([x, y + 0.1, z + 0.5, 1.8, 1.0, 0.62, 0.3, 0.45 * power]);
}
function painting(m, r, x, y, w, h, z) {
  m.set(BRASS, MAT.metal); m.box(x - w / 2 - 0.12, y - h / 2 - 0.12, z, x + w / 2 + 0.12, y + h / 2 + 0.12, z + 0.1, 'b');
  const sky = r.pick(['#3a4a5a', '#6a5a40', '#2a3a34', '#5a3a30', '#80705a']);
  m.set(sky, MAT.cloth); m.rect(x - w / 2, y - h / 2, x + w / 2, y + h / 2, z + 0.11);
  m.set(scalec(sky, 0.5), MAT.cloth); m.prism([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y - h * 0.1], [x + w * 0.1, y + h * 0.15], [x - w / 2, y - h * 0.15]], z + 0.11, z + 0.12, 'f');
  m.set(r.pick(['#d8b070', '#c8c0b0', '#b05030']), MAT.plain, 0.15); m.at(x + w * (r() - 0.5) * 0.5, y + h * 0.2, z + 0.13, 0, 1, 0, Math.PI / 2); m.cyl(0, 0, 0, h * 0.1, h * 0.1, 0.01, 10); m.pop();
}
function door(m, x, y, z, P) {
  m.set(scalec(P.trim, 1.3), MAT.wood); m.box(x - 0.85, y, z, x + 0.85, y + 2.7, z + 0.1, 'bd');
  m.set('#5e3520', MAT.wood); m.box(x - 0.68, y, z, x + 0.68, y + 2.55, z + 0.14, 'bd');
  m.set('#4a2816', MAT.wood); for (const [a, b] of [[0.25, 1.1], [1.35, 2.3]]) m.box(x - 0.5, y + a, z + 0.14, x + 0.5, y + b, z + 0.17, 'b');
  m.set(BRASS, MAT.metal); m.ball(x + 0.52, y + 1.15, z + 0.2, 0.05); m.box(x - 0.15, y + 2.0, z + 0.17, x + 0.15, y + 2.12, z + 0.18);
}
function tallWindow(m, x, y0, y1, w, z, P, out) {
  // night city beyond, rain-streaked: the level above bleeding through
  m.set('#0e1626', MAT.glow, 1.0); m.rect(x - w / 2, y0, x + w / 2, y1, z + 0.03, [1, 1, 1, 1]);
  m.set('#1a2a44', MAT.glow, 1.0); m.rect(x - w / 2, y0, x + w / 2, y0 + (y1 - y0) * 0.55, z + 0.035);
  m.set('#080c14', MAT.plain); for (let i = 0; i < 4; i++) { const bw = w / 4, hh = (y1 - y0) * (0.25 + 0.3 * Math.abs(Math.sin(x * 3.1 + i * 1.7))); m.rect(x - w / 2 + i * bw, y0, x - w / 2 + (i + 1) * bw - 0.05, y0 + hh, z + 0.04); }
  m.set('#e8a860', MAT.glow, 1.0); for (let i = 0; i < 12; i++) { const a = Math.sin(x * 12.9 + i * 78.2) * 43758.5, f = a - Math.floor(a), g = (f * 7.31) % 1; m.rect(x - w / 2 + f * (w - 0.2), y0 + g * (y1 - y0) * 0.22, x - w / 2 + f * (w - 0.2) + 0.08, y0 + g * (y1 - y0) * 0.22 + 0.1, z + 0.05); }
  m.set(CREAM, MAT.plain);
  m.box(x - w / 2 - 0.15, y0 - 0.15, z, x + w / 2 + 0.15, y0, z + 0.25, 'b'); m.box(x - w / 2 - 0.15, y1, z, x + w / 2 + 0.15, y1 + 0.2, z + 0.2, 'b');
  m.box(x - w / 2 - 0.12, y0, z, x - w / 2, y1, z + 0.15, 'b'); m.box(x + w / 2, y0, z, x + w / 2 + 0.12, y1, z + 0.15, 'b');
  m.box(x - 0.04, y0, z, x + 0.04, y1, z + 0.1, 'b');
  for (let y = y0 + 1.2; y < y1 - 0.3; y += 1.2) m.box(x - w / 2, y, z, x + w / 2, y + 0.06, z + 0.1, 'b');
  m.set(P.drape, MAT.cloth);
  for (const s of [-1, 1]) {
    // pleated drape, gathered at a tie-back
    const n = 7, top = y1 + 0.3, tie = y0 + (y1 - y0) * 0.3, bot = y0 - 0.8;
    for (let i = 0; i < n; i++) {
      const P3 = (k, y, wd) => [x + s * (w / 2 + 0.55 - (k / n) * wd), y, z + 0.32 + (k % 2) * 0.12];
      const sh = i % 2 ? 0.6 : 1;
      for (const [ya, wa, yb, wb] of [[bot, 0.75, tie, 0.4], [tie, 0.4, top, 1.25]]) {
        const A = P3(i, ya, wa), Bq = P3(i + 1, ya, wa), Cq = P3(i + 1, yb, wb), D = P3(i, yb, wb);
        if (s > 0) m.quad(Bq, A, D, Cq, [0, 0, 1], [sh * 0.7, sh * 0.7, sh, sh]); else m.quad(A, Bq, Cq, D, [0, 0, 1], [sh * 0.7, sh * 0.7, sh, sh]);
      }
    }
  }
  m.box(x - w / 2 - 0.7, y1 + 0.25, z, x + w / 2 + 0.7, y1 + 0.7, z + 0.5, 'b');
  m.set(BRASS, MAT.metal); m.box(x - w / 2 - 0.7, y1 + 0.22, z + 0.5, x + w / 2 + 0.7, y1 + 0.28, z + 0.52, 'b');
  out.shafts.push([x, (y0 + y1) / 2, z, w, y1 - y0]);
}
function armchair(m, x, y, z, col, ry = 0) {
  m.at(x, y, z, ry); m.set(col, MAT.cloth);
  m.box(-0.5, 0.15, -0.45, 0.5, 0.5, 0.45); m.box(-0.5, 0.5, -0.45, 0.5, 1.15, -0.25); m.box(-0.55, 0.15, -0.45, -0.38, 0.75, 0.45); m.box(0.38, 0.15, -0.45, 0.55, 0.75, 0.45);
  m.set(WALNUT, MAT.wood); m.box(-0.45, 0, -0.4, 0.45, 0.15, 0.4); m.pop();
}
function plant(m, x, y, z) {
  m.set(BRASS, MAT.metal); m.cyl(x, y, z, 0.25, 0.35, 0.6, 8);
  m.set('#2e4a2a', MAT.foliage); for (let i = 0; i < 6; i++) { const a = i * 1.05; m.beam([x, y + 0.6, z], [x + Math.cos(a) * 0.6, y + 1.5 + (i % 2) * 0.5, z + Math.sin(a) * 0.5], 0.22, 0.04); }
}

export function chandelierMesh(s = 1) {
  const m = new Mesh(800);
  m.set(BRASS, MAT.metal); m.cyl(0, -1.6 * s, 0, 0.03, 0.03, 1.6 * s, 5, false);
  m.lathe(0, -2.6 * s, 0, [[0.02, 0], [0.15 * s, 0.3 * s], [0.25 * s, 0.6 * s], [0.1, 1.0 * s]], 8);
  for (const [r, y, n] of [[1.1, -2.3, 8], [0.65, -1.8, 6]]) {
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, px = Math.cos(a) * r * s, pz = Math.sin(a) * r * s;
      m.set(BRASS, MAT.metal); m.beam([0, (y - 0.1) * s, 0], [px, y * s, pz], 0.04); m.beam([px, y * s, pz], [Math.cos(b) * r * s, y * s, Math.sin(b) * r * s], 0.04);
      m.set('#ffe2b0', MAT.glow, 4); m.ball(px, y * s + 0.15, pz, 0.09, 0.13, 0.09, 6, 4);
      m.set('#fff4e0', MAT.glow, 1.2); m.cyl(px, y * s - 0.4, pz, 0.0, 0.06, 0.35, 4, false);
    }
  }
  return m;
}

export function buildHotel(L, det, seed) {
  const r = rng(seed + 202), C = new Chunks(40), out = { chunks: C, lights: [], glows: [], dyn: [], env: hotelEnv(), shafts: [], swingers: [], floaters: [], backdrop: [] };
  const zoneOf = b => L.zones.find(z => z.k !== 'corridor' && b.x1 > z.x0 - 2.1 && b.x0 < z.x1 + 2.1 && b.y1 > z.y0 - 2.1 && b.y0 < z.y1 + 2.1) || L.zones.find(z => b.x1 > z.x0 && b.x0 < z.x1);

  // ---- structure
  for (const b of L.boxes) {
    const m = C.at((b.x0 + b.x1) / 2), z = zoneOf(b), P = PAL[z?.k] || PAL.corridor;
    if (b.m === 'hfloor' || b.m === 'hceil' || b.m === 'wall') {
      // dark poche on the cut, plaster inside
      m.set('#17100c', MAT.plain); m.rect(b.x0, b.y0, b.x1, b.y1, ZF);
      m.set(BRASS, MAT.metal, 0.15);
      const e = 0.06;
      if (b.m === 'hfloor') m.rect(b.x0, b.y1 - e, b.x1, b.y1, ZF + 0.01);
      if (b.m === 'hceil') m.rect(b.x0, b.y0, b.x1, b.y0 + e, ZF + 0.01);
      if (b.m === 'wall') { m.rect(b.x0, b.y0, b.x0 + e, b.y1, ZF + 0.01); m.rect(b.x1 - e, b.y0, b.x1, b.y1, ZF + 0.01); }
      const fm = P.floor === 'marble' ? MAT.marble : P.floor === 'carpet' ? MAT.carpet : MAT.wood;
      const fc = P.floor === 'marble' ? '#a89c88' : P.floor === 'carpet' ? (z?.k === 'suite' ? '#4e4466' : '#6e4630') : '#6a3e24';
      if (b.m === 'hfloor') { m.set(fc, fm, 0, 1); m.top(b.x0, ZB, b.x1, ZF, b.y1); }
      if (b.m === 'hceil') { if (L.rooms.some(q => q.x0 === z?.x0)) m.set(fc, fm, 0, 1); else m.set(CREAM, MAT.plain); m.quad([b.x0, b.y0, ZB], [b.x1, b.y0, ZB], [b.x1, b.y0, ZF], [b.x0, b.y0, ZF], [0, -1, 0]); }
      if (b.m === 'wall') {
        const roll = L.rooms.some(q => q.x0 === b.x1 || q.x1 === b.x0);
        m.set(roll ? fc : P.wall, roll ? fm : MAT.paper, 0, 1);
        m.quad([b.x1, b.y0, ZF], [b.x1, b.y0, ZB], [b.x1, b.y1, ZB], [b.x1, b.y1, ZF], [1, 0, 0]);
        m.quad([b.x0, b.y0, ZB], [b.x0, b.y0, ZF], [b.x0, b.y1, ZF], [b.x0, b.y1, ZB], [-1, 0, 0]);
        m.set(P.trim, MAT.wood); m.box(b.x0, b.y0, ZB, b.x1, b.y1, ZF, 'fblr');
      }
      if (b.m !== 'wall') { m.set('#17100c'); m.box(b.x0, b.y0, ZB, b.x1, b.y1, ZF, 'fbtd'); }
    } else if (b.m === 'hledge') {
      m.set(CREAM, MAT.marble); m.box(b.x0, b.y0, ZB, b.x1, b.y1, 1.6);
      m.set(BRASS, MAT.metal); m.box(b.x0 - 0.08, b.y0, ZB, b.x1 + 0.08, b.y0 + 0.2, 1.68);
    } else if (b.m === 'grate') {
      m.set('#3a3632', MAT.metal); m.box(b.x0, b.y0, -2, b.x1, b.y1, 1.4); m.set('#c89a30'); m.box(b.x0, b.y1 - 0.08, 1.4, b.x1, b.y1, 1.43);
      m.set('#2a2624', MAT.metal); m.beam([b.x0 + 0.3, b.y0, -1.8], [b.x0 + 0.3, b.y0 - 1.5, ZB], 0.1); m.beam([b.x1 - 0.3, b.y0, -1.8], [b.x1 - 0.3, b.y0 - 1.5, ZB], 0.1);
    } else if (b.m === 'mezz') {
      m.set(WALNUT, MAT.wood); m.box(b.x0, b.y0 - 0.15, ZB, b.x1, b.y1, 1.4);
      m.set(BRASS, MAT.metal); m.box(b.x0, b.y1 + 1, -2.2, b.x1, b.y1 + 1.06, -2.14); for (let x = b.x0; x <= b.x1; x += 0.8) m.box(x, b.y1, -2.2, x + 0.04, b.y1 + 1, -2.16);
      m.box(b.x0, b.y0 - 0.15, 1.4, b.x1, b.y0 - 0.08, 1.43);
    } else if (b.m === 'table') {
      m.set('#2a1a12', MAT.wood); m.box(b.x0, b.y0, -1.5, b.x1, b.y1, 1.2); m.set(BRASS, MAT.metal); m.box(b.x0, b.y0 - 0.02, 1.2, b.x1, b.y0 + 0.05, 1.22);
      m.set('#1a100c', MAT.wood); for (const x of [b.x0 + 0.4, b.x1 - 0.4]) m.box(x - 0.1, b.y1 - 1.8, -1.3, x + 0.1, b.y0, -1.1);
    }
  }

  // ---- dressing per zone
  for (const z of L.zones) {
    const P = PAL[z.k], w = z.x1 - z.x0, h = z.y1 - z.y0, m = C.at((z.x0 + z.x1) / 2);
    const room = L.rooms.find(q => q.x0 === z.x0 && q.y0 === z.y0);
    m.aoFn = (x, y) => { const d = Math.min(x - z.x0, z.x1 - x, y - z.y0, z.y1 - y); return 0.4 + 0.6 * Math.min(1, Math.max(0, d) / 3); };
    m.set(P.wall, z.k === 'shaft' ? MAT.concrete : z.k === 'lobby' || z.k === 'atrium' ? MAT.stone : MAT.paper);
    m.grid(z.x0, z.y0, z.x1, z.y1, ZB, det ? 1.5 : 4);
    m.aoFn = null;
    // wainscot and cornice; mirrored onto the ceiling in rooms that turn over
    const band = (y, s) => {
      const Y = (a, b) => s > 0 ? [y + a, y + b] : [y - b, y - a];
      let [a, b] = Y(0, 1.1); m.set(P.trim, MAT.wood); m.box(z.x0, a, ZB, z.x1, b, ZB + 0.08, 'b');
      [a, b] = Y(1.1, 1.2); m.set(BRASS, MAT.metal); m.box(z.x0, a, ZB, z.x1, b, ZB + 0.14, 'b');
      if (det > 1) { m.set(scalec(P.trim, 1.35), MAT.wood); [a, b] = Y(0.25, 0.9); for (let x = z.x0 + 0.4; x < z.x1 - 1.4; x += 1.6) m.rect(x, a, x + 1.2, b, ZB + 0.09); }
    };
    if (z.k !== 'shaft') {
      band(z.y0, 1);
      if (room && room.cycle.includes(2)) band(z.y1, -1);
      else { m.set(CREAM, MAT.plain); m.box(z.x0, z.y1 - 0.4, ZB, z.x1, z.y1, ZB + 0.3, 'bt'); m.set(BRASS, MAT.metal); m.box(z.x0, z.y1 - 0.48, ZB, z.x1, z.y1 - 0.4, ZB + 0.2, 'b'); }
      if (room && room.cycle.includes(1)) { m.set(P.trim, MAT.wood); m.box(z.x1 - 1.1, z.y0, ZB, z.x1, z.y1, ZB + 0.08, 'b'); m.set(BRASS, MAT.metal); m.box(z.x1 - 1.2, z.y0, ZB, z.x1 - 1.1, z.y1, ZB + 0.14, 'b'); }
    }
    const light = (x, y, k = 1, rad = 16) => out.lights.push([x, y, -1.2, rad * 0.85, 2.5 * k, 1.5 * k, 0.75 * k]);

    if (z.k === 'corridor') {
      for (let x = z.x0 + 3.5; x < z.x1 - 2.5; x += 4) { door(m, x, z.y0, ZB, P); sconce(m, x + 1.6, z.y0 + 2.3, ZB, out); }
      light((z.x0 + z.x1) / 2, z.y0 + 2.8, 0.7, 10);
      continue;
    }
    if (z.k === 'shaft') {
      m.set('#1e1c1a', MAT.metal); for (const x of [z.x0 + 10, z.x0 + 11]) m.box(x, z.y0, ZB + 0.5, x + 0.05, z.y1, ZB + 0.55);
      for (let y = z.y0 + 3; y < z.y1; y += 6) { m.set('#ffb060', MAT.glow, 3); m.box(z.x1 - 0.3, y, -1, z.x1, y + 0.4, -0.6); out.lights.push([z.x1 - 2, y, 0, 10, 1.6, 0.9, 0.4]); }
      m.set('#6a5a40', MAT.metal); m.box(z.x0 + 9.6, z.y1 - 5, ZB + 0.2, z.x1 - 0.2, z.y1 - 4.6, ZB + 2.5); m.box(z.x0 + 9.4, z.y0 + 6, ZB + 0.3, z.x0 + 10.6, z.y0 + 8.5, ZB + 1);
      continue;
    }
    // pilasters
    const bays = Math.max(2, Math.round(w / 6)), bw = w / bays;
    for (let i = 0; i <= bays; i++) {
      const x = Math.min(z.x1 - 0.35, Math.max(z.x0 + 0.35, z.x0 + i * bw));
      m.set(z.k === 'bar' || z.k === 'gallery' ? scalec(P.trim, 1.4) : CREAM, z.k === 'bar' || z.k === 'gallery' ? MAT.wood : MAT.marble);
      m.box(x - 0.35, z.y0, ZB, x + 0.35, z.y1, ZB + 0.35, 'btd');
      m.set(BRASS, MAT.metal); m.box(x - 0.42, z.y1 - 0.9, ZB, x + 0.42, z.y1 - 0.6, ZB + 0.42, 'b'); m.box(x - 0.42, z.y0 + 1.2, ZB, x + 0.42, z.y0 + 1.4, ZB + 0.42, 'b');
      // ceiling beams
      if (i > 0 && i < bays && !room) { m.set(scalec(CREAM, 0.9)); m.box(x - 0.25, z.y1 - 0.35, ZB, x + 0.25, z.y1, ZF, 'tb'); }
    }
    for (let i = 0; i < bays; i++) {
      const x = z.x0 + (i + 0.5) * bw;
      switch (z.k) {
        case 'lobby': case 'suite':
          if (i % 2 === 0) tallWindow(m, x, z.y0 + 1.8, z.y1 - 2, 2.6, ZB, P, out); else { painting(m, r, x, z.y0 + 3.6, 2.4, 3, ZB); sconce(m, x - 2, z.y0 + 3, ZB, out); sconce(m, x + 2, z.y0 + 3, ZB, out); }
          if (z.k === 'lobby' && i % 2 === 0) { armchair(m, x - 1, z.y0, ZB + 1.3, '#4e1a1a', 0.4); armchair(m, x + 1, z.y0, ZB + 1.3, '#4e1a1a', -0.4); }
          if (z.k === 'lobby' && i % 2) plant(m, x + 2.2, z.y0, ZB + 0.9);
          break;
        case 'gallery':
          door(m, x - 1.2, z.y0, ZB, P); painting(m, r, x + 1.3, z.y0 + 2.6, 1.3, 1.7, ZB); sconce(m, x + 0.1, z.y0 + 2.8, ZB, out);
          // the same again, upside down
          m.push([1, 0, 0, 0, 0, -1, 0, z.y0 + z.y1, 0, 0, 1, 0]);
          flipped(m, () => { door(m, x + 1.2, z.y0, ZB, P); painting(m, r, x - 1.3, z.y0 + 2.6, 1.3, 1.7, ZB); sconce(m, x - 0.1, z.y0 + 2.8, ZB, { glows: [] }); });
          m.pop();
          out.glows.push([x - 0.1, z.y1 - 2.9, ZB + 0.5, 1.8, 1.0, 0.62, 0.3, 0.45]);
          break;
        case 'atrium':
          for (let y = z.y0 + 2; y < z.y1 - 9; y += 6.5) tallWindow(m, x, y, y + 4.2, 2.2, ZB, P, out);
          if (i !== 1) painting(m, r, x, z.y1 - 3.2, 1.8, 2.4, ZB);
          break;
        case 'mirror': {
          // tall deco mirrors with a sunburst
          const cy = (z.y0 + z.y1) / 2;
          m.set(BRASS, MAT.metal); m.prism([[x, cy - 4.6], [x + 1.9, cy - 3], [x + 1.9, cy + 3], [x, cy + 4.6], [x - 1.9, cy + 3], [x - 1.9, cy - 3]], ZB, ZB + 0.12, 'f');
          m.set('#3c4c50', MAT.metal, 0.05); m.prism([[x, cy - 4.3], [x + 1.7, cy - 2.9], [x + 1.7, cy + 2.9], [x, cy + 4.3], [x - 1.7, cy + 2.9], [x - 1.7, cy - 2.9]], ZB, ZB + 0.16, 'f');
          m.set('#d8f0ff', MAT.glow, 0.06); m.quad([x - 1.2, cy - 1, ZB + 0.17], [x - 0.9, cy - 1.3, ZB + 0.17], [x + 1.2, cy + 1.6, ZB + 0.17], [x + 0.9, cy + 1.9, ZB + 0.17]);
          sconce(m, x + bw / 2 - 0.0, cy, ZB + 0.35, out);
          break;
        }
        case 'bar':
          if (i < bays - 2) { // back bar shelves
            m.set('#c8702a', MAT.glow, 0.3); m.rect(x - bw / 2 + 0.6, z.y0 + 1.4, x + bw / 2 - 0.6, z.y0 + 4.6, ZB + 0.05);
            for (let s = 0; s < 4; s++) {
              const y = z.y0 + 1.5 + s * 0.8; m.set(WALNUT, MAT.wood); m.box(x - bw / 2 + 0.5, y, ZB, x + bw / 2 - 0.5, y + 0.07, ZB + 0.4, 'b');
              if (det) for (let bx = x - bw / 2 + 0.8; bx < x + bw / 2 - 0.8; bx += 0.28 + r() * 0.15) { m.set(r.pick(['#3a6a2a', '#8a3a10', '#c8a040', '#2a3a6a', '#6a1a1a']), MAT.glass, 0.5); const bh = 0.3 + r() * 0.2; m.cyl(bx, y + 0.07, ZB + 0.22, 0.08, 0.07, bh, 5); m.cyl(bx, y + 0.07 + bh, ZB + 0.22, 0.03, 0.03, 0.12, 4, false); }
            }
          } else { painting(m, r, x, z.y0 + 6, 2.6, 1.8, ZB); armchair(m, x, z.y0, ZB + 1.2, '#2a4a3a'); }
          break;
      }
    }
    if (z.k === 'bar') {
      const d = L.decor.find(q => q.k === 'barcounter');
      m.set('#3a1e12', MAT.wood); m.box(d.x - 8, z.y0, -3.2, d.x + 3, z.y0 + 1.15, -2.5, 'd'); m.set('#1a1a1a', MAT.marble); m.box(d.x - 8.1, z.y0 + 1.15, -3.3, d.x + 3.1, z.y0 + 1.25, -2.35);
      m.set(BRASS, MAT.metal); m.box(d.x - 8, z.y0 + 0.25, -2.4, d.x + 3, z.y0 + 0.3, -2.35);
      for (let x = d.x - 7; x < d.x + 3; x += 1.8) { m.set(BRASS, MAT.metal); m.cyl(x, z.y0, -1.9, 0.04, 0.04, 0.8, 5); m.set('#7a1a1a', MAT.cloth); m.cyl(x, z.y0 + 0.8, -1.9, 0.25, 0.25, 0.12, 8, 2); }
    }
    if (z.k === 'lobby') { const d = L.decor.find(q => q.k === 'desk'); m.set(WALNUT, MAT.wood); m.box(d.x - 3, 0, -3.4, d.x + 3, 1.2, -2.6, 'd'); m.set(CREAM, MAT.marble); m.box(d.x - 3.1, 1.2, -3.5, d.x + 3.1, 1.3, -2.5); m.set('#ffd9a0', MAT.glow, 3); m.cyl(d.x - 2, 1.5, -3, 0.25, 0.15, 0.3, 8); }
    if (z.k === 'atrium') { // a great clock on the back wall
      const cx = (z.x0 + z.x1) / 2, cy = z.y1 - 3.2;
      out.clocks = (out.clocks || []).concat([{ x: cx, y: cy, z: ZB + 0.6 }]);
      m.at(cx, cy, ZB + 0.3, 0, 1, 0, Math.PI / 2); m.set(BRASS, MAT.metal); m.cyl(0, 0, 0, 2.3, 2.3, 0.2, 24); m.set('#a89c84', MAT.plain, 0.0); m.cyl(0, 0.2, 0, 2.05, 2.05, 0.03, 24); m.pop();
      m.set('#1a1410'); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; m.beam([cx + Math.cos(a) * 1.7, cy + Math.sin(a) * 1.7, ZB + 0.55], [cx + Math.cos(a) * 1.95, cy + Math.sin(a) * 1.95, ZB + 0.55], 0.08, 0.02); }
    }
    const n = Math.max(1, Math.round(w / 11));
    for (let i = 0; i < n; i++) light(z.x0 + (i + 0.5) * w / n, z.y0 + Math.min(h * 0.6, 7), 1, Math.max(15, h + 4));
    if (h > 12) light((z.x0 + z.x1) / 2, z.y1 - 4, 0.8, 16);

    if (room) for (let i = 0; i < (det ? 7 : 3); i++) out.floaters.push({ room: room.id, x: z.x0 + 2 + r() * (w - 4), y: z.y0, z: -3.6 + r() * 1.6, k: i % 4, s: 0.7 + r() * 0.5 });
  }
  for (const d of L.decor) if (d.k === 'chandelier') {
    const room = L.rooms.find(q => d.x > q.x0 && d.x < q.x1 && Math.abs(q.y1 - d.y) < 0.1);
    if (room && room.cycle.includes(2)) { // flush ceiling lamps survive being walked on
      const m = C.at(d.x); for (const [y, s] of [[room.y1, -1], [room.y0, 1]]) { m.set('#ffd9a0', MAT.glow, 2.5); m.box(d.x - 1, Math.min(y, y + s * 0.08), ZB + 0.6, d.x + 1, Math.max(y, y + s * 0.08), ZB + 1.4); }
      continue;
    }
    out.swingers.push({ x: room ? d.x - 4.5 : d.x, y: d.y, z: -1.8, room: room ? room.id : -1, s: room ? 1.2 : 1.1 });
  }

  // ---- outside the cutaway: more hotel dissolving into the dark, and the poche mass
  // Around the cutaway: further storeys of the same hotel, sunk in shadow.
  const bb = L.bounds;
  for (let x = bb.x0 - 48; x < bb.x1 + 48; x += 24) {
    const m = C.at(x + 1, 1);
    m.set('#0d0907'); m.rect(x, bb.y0 - 48, x + 24, bb.y1 + 48, ZB - 9);
    for (let y = Math.floor(bb.y0) - 36; y < bb.y1 + 40; y += 8) for (let k = 0; k < 3; k++) {
      const cx = x + k * 8, lit = r() < 0.16, d = ZB - 8 + (r() < 0.5 ? 0 : 1.5);
      m.ao = 0.5; m.set(lit ? '#6a4a30' : '#2a1e18', MAT.paper); m.rect(cx + 0.4, y + 0.4, cx + 7.6, y + 7.6, d);
      m.set('#1c130e', MAT.plain); m.box(cx, y, d, cx + 8, y + 0.5, d + 3, 'b'); m.box(cx, y, d, cx + 0.5, y + 8, d + 3, 'b');
      m.set('#120c09'); m.rect(cx + 3.2, y + 0.5, cx + 4.8, y + 3.6, d + 0.02);
      if (lit) { m.set('#ffb060', MAT.glow, 0.5 + r()); m.rect(cx + 5.6, y + 3.4, cx + 6.0, y + 3.9, d + 0.05); m.rect(cx + 0.5, y + 0.5, cx + 7.6, y + 0.56, d + 0.05); }
      m.ao = 1;
    }
  }
  return out;
}

// Mirroring flips winding; emit through a proxy that swaps it back.
function flipped(m, fn) {
  const start = m.idx.length; fn();
  for (let i = start; i < m.idx.length; i += 3) { const t = m.idx[i + 1]; m.idx[i + 1] = m.idx[i + 2]; m.idx[i + 2] = t; }
}

export function floaterMesh(k) {
  const m = new Mesh(300);
  if (k === 0) armchair(m, 0, 0, 0, '#5a1c1a');
  else if (k === 1) { m.set(WALNUT, MAT.wood); m.cyl(0, 0.7, 0, 0.6, 0.6, 0.06, 10, 2); m.cyl(0, 0, 0, 0.06, 0.06, 0.7, 6); m.cyl(0, 0, 0, 0.3, 0.3, 0.05, 8); m.set('#e8e0d0', MAT.glass, 0.4); m.cyl(0.2, 0.76, 0, 0.06, 0.08, 0.14, 6); }
  else if (k === 2) { m.set('#6a3a1e', MAT.wood); m.box(-0.45, 0, -0.18, 0.45, 0.6, 0.18); m.set(BRASS, MAT.metal); m.box(-0.3, 0, -0.19, -0.25, 0.61, 0.19); m.box(0.25, 0, -0.19, 0.3, 0.61, 0.19); }
  else { m.set(BRASS, MAT.metal); m.cyl(0, 0, 0, 0.25, 0.2, 0.05, 8); m.cyl(0, 0, 0, 0.03, 0.03, 1.6, 5); m.set('#ffcf90', MAT.glow, 2); m.cyl(0, 1.5, 0, 0.35, 0.22, 0.4, 8, 2); }
  return m;
}
