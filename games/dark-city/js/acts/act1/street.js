// The night street: the hotel, a dress shop, the Automat's neon front, two alleys and the elevated railway.
import { define, N, S, E, W, flashK, motion, dim } from './set.js';
import { PR, C, crate, cut, reveal, leaf } from './arch.js';
import { ART, text, fill, vgrad, blob, age, spiral } from './art.js';
import { halos, cones } from './pieces.js';
import { signFiles, board, frame, lampGlows, wavingArm, CUT, TIMBER, TIMBER_DARK } from './sign.js';
import { arc } from './geo.js';
import { vehicleThing } from '../../sets/common.js';
import { T } from './tune.js';
import { rng, clamp } from '../../core/util.js';

const K = 0.14, F = 10.5; // kerb height, building line
const IRON = ['iron', { color: 0x2a302c, grime: 1.4 }];
const STEEL = ['chrome', { color: 0xa0a4a4, rough: 0.3 }];
const BLACK = ['marble', { color: 0x1c2024, rough: 0.25 }];
const BRICK = ['brickDark', { color: 0x4a3c34, grime: 1.5 }];
const LAMP = 0xffc080, RED = 0xff3020, BLUE = 0x4a8cff;

// The sign stands on the derelict warehouse beside the west alley, turned to face up the street.
const SIGN = { x: -13.2, y: 20.4 + 3.2, z: -11, yaw: E - 0.3, s: 0.75, roof: 20.4 };
export const STREET = { K, sign: [SIGN.x, SIGN.y + 3.5, SIGN.z], shop: [-F, -24.5], auto: [F, 20], boards: [-19.5, -2.5], lamp: [-7.5, 8], hotel: [-F, -40] };

const look = { fog: 0.012, fogCol: [0.016, 0.022, 0.018], haze: 1.2, wet: 0.85, lampCast: 0.4, coolCast: 0.1, tame: 0.1, olive: 0.6, mid: [1.0, 1.09, 0.84], rim: [0.09, 0.11, 0.11], fill: [0.07, 0.075, 0.07], meter: 0.014, exp: 1.45 };

// ---------------------------------------------------------------- pictures
const neonWord = (s, c, o = {}) => (g, w, h) => {
  fill(g, w, h, '#000');
  const L = o.vertical ? [...s] : [s];
  L.forEach((l, i) => {
    const y = h * (i + 0.5) / L.length, z = (h / L.length) * (o.k || 0.78);
    const opt = { font: o.font || 'geo', weight: o.weight ?? '700', max: w * 0.92 };
    g.save();
    const size = text(g, l, w / 2, y, z, { ...opt, color: c, glow: c, blur: z * 0.3 });
    g.font = `${opt.weight} ${size}px ${o.font === 'script' ? 'A1script, cursive' : o.font === 'cond' ? 'A1cond, Impact' : o.font === 'deco' ? 'Deco, serif' : 'Geo, Futura, sans-serif'}`;
    g.shadowColor = c; g.shadowBlur = z * 0.12; g.lineJoin = 'round';
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(l, w / 2, y);
    g.strokeStyle = c; g.lineWidth = Math.max(3, size * 0.09); g.strokeText(l, w / 2, y);
    g.shadowBlur = 0; g.strokeStyle = 'rgba(255,240,230,.75)'; g.lineWidth = Math.max(1.2, size * 0.035); g.strokeText(l, w / 2, y);
    g.restore();
  });
};
const pane = (c, kind) => (g, w, h, r) => {
  fill(g, w, h, '#120c08'); blob(g, w * (0.3 + r() * 0.4), h * 0.4, h * 0.8, c, '#1a100a');
  g.fillStyle = 'rgba(20,10,6,.8)';
  if (kind === 0) g.fillRect(0, 0, w, h * (0.25 + r() * 0.3));
  if (kind === 1) for (const q of [0, 1]) { g.beginPath(); g.moveTo(q * w, 0); g.lineTo(q ? w * 0.6 : w * 0.4, 0); g.quadraticCurveTo(q ? w * 0.85 : w * 0.15, h * 0.5, q ? w * 0.8 : w * 0.2, h); g.lineTo(q * w, h); g.fill(); }
  if (kind === 2) for (let y = 0; y < h * 0.7; y += 10) g.fillRect(0, y, w, 5);
  if (kind === 3) { g.fillStyle = 'rgba(120,10,10,.6)'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(20,0,0,.7)'; for (let x = 4; x < w; x += 9) g.fillRect(x, 0, 3, h); }
  g.fillStyle = '#0c0a08'; g.fillRect(w / 2 - 3, 0, 6, h); g.fillRect(0, h / 2 - 4, w, 8);
};
// The wall of little lit windows seen through the Automat's glass.
const cells = (g, w, h, r) => {
  vgrad(g, 0, 0, w, h, '#c8b888', '#a89870');
  const cols = 24, rows = 5, cw = w / cols, ch = (h * 0.62) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = i * cw, y = h * 0.14 + j * ch;
    g.fillStyle = '#8a8a80'; g.fillRect(x + 2, y + 2, cw - 4, ch - 4);
    g.fillStyle = r() < 0.12 ? '#6a6048' : '#fff0c8'; g.fillRect(x + 6, y + 6, cw - 12, ch - 14);
    g.fillStyle = r.pick(['#a0602a', '#c8a060', '#7a8a40', '#8a3a2a', '#e0d0b0']); g.fillRect(x + cw * 0.3, y + ch - 18, cw * 0.4, 9);
  }
  g.fillStyle = '#5a4a34'; g.fillRect(0, h * 0.78, w, h * 0.22);
  text(g, 'A U T O M A T', w / 2, h * 0.07, h * 0.09, { font: 'deco', color: '#7a5a20' });
};

// ---------------------------------------------------------------- pieces
function neonTube(b, pts, c, k = 4, r = 0.03) { b.keep(() => { b.glow(c, k); b.tube(pts, r, { hard: true, seg: 5 }); }); }

// A blade sign standing out from the wall along local +Z.
function blade(b, name, y, h, w = 0.9, c = RED) {
  b.use(IRON); b.box(0, y, 0.3 + w / 2, 0.22, h, w, { bev: 0.03 });
  for (const yy of [y + 0.3, y + h - 0.3]) b.box(0, yy, 0.15, 0.06, 0.06, 0.3, { bev: 0 });
  for (const q of [-1, 1]) b.at(q * 0.115, 0, 0.3 + w / 2, q * Math.PI / 2, () => { b.card(name, 0, y + h / 2, 0, w - 0.12, h - 0.16); neonTube(b, [[-w / 2 + 0.04, y + 0.05, 0.02], [w / 2 - 0.04, y + 0.05, 0.02], [w / 2 - 0.04, y + h - 0.05, 0.02], [-w / 2 + 0.04, y + h - 0.05, 0.02], [-w / 2 + 0.04, y + 0.05, 0.02]], c, 2.5, 0.018); });
}

// The elevated railway, running along local X.
function railway(b, len, H = 7.5) {
  const Wd = 7, x0 = -len / 2;
  b.use(IRON);
  for (let x = x0 + 6; x < len / 2; x += 13.2) for (const q of [-1, 1]) {
    const z = q * 3.1;
    b.box(x, 0, z, 0.8, 0.6, 0.8); b.box(x, 0.6, z, 0.4, H - 2, 0.4, { bev: 0 });
    if (b.level) for (const d of [-1, 1]) b.box(x + d * 0.22, 0.6, z, 0.05, H - 2, 0.5, { bev: 0 });
    for (const d of [-1, 1]) b.tube([[x, H - 3.6, z], [x + d * 0.5, H - 2.2, z], [x + d * 2.2, H - 1.5, z]], 0.11, { n: 6, seg: 4 });
    b.tube([[x, H - 3.4, z], [x, H - 2.2, z - q * 0.5], [x, H - 1.6, z - q * 1.8]], 0.1, { n: 6, seg: 4 });
    if (q > 0) b.box(x, H - 1.7, 0, 0.4, 0.8, Wd + 0.4, { bev: 0 });
  }
  for (const z of [-3.1, -0.8, 0.8, 3.1]) {
    b.box(0, H - 1.4, z, len, 1.1, 0.14, { bev: 0 }); b.box(0, H - 1.45, z, len, 0.07, 0.5, { bev: 0 }); b.box(0, H - 0.34, z, len, 0.07, 0.5, { bev: 0 });
    if (b.level > 1 && Math.abs(z) > 3) for (let x = -30; x < 30; x += 1.2) b.box(x, H - 1.4, z, 0.07, 1.1, 0.4, { bev: 0 });
  }
  for (const q of [-1, 1]) { b.box(0, H + 1, q * 3.6, len, 0.07, 0.07, { bev: 0 }); b.box(0, H + 0.5, q * 3.6, len, 0.05, 0.05, { bev: 0 }); for (let x = x0; x <= len / 2; x += 2.5) b.box(x, H - 0.3, q * 3.6, 0.06, 1.35, 0.06, { bev: 0 }); }
  b.use(['steel', { color: 0x6a6a68 }]); for (const z of [-2.6, -1.2, 1.2, 2.6]) b.box(0, H - 0.12, z, len, 0.12, 0.08, { bev: 0 });
  b.use(TIMBER_DARK);
  const step = b.level > 1 ? 0.6 : 1.5;
  for (let x = x0; x < len / 2; x += Math.abs(x) < 30 ? step : 3) b.box(x, H - 0.28, 0, Math.abs(x) < 30 ? 0.24 : 2.6, 0.16, Wd, { bev: 0 });
}

// A dress form, used when no figures are to be had.
function form(b, c) {
  b.use(IRON); b.cyl(0, 0, 0, 0.18, 0.03, { seg: 10 }); b.cyl(0, 0, 0, 0.015, 0.9, { seg: 5 });
  C.cloth(b, c); b.loft([[0.3, 0.26, 0.22], [1.0, 0.13, 0.1], [1.25, 0.17, 0.12], [1.4, 0.18, 0.09], [1.46, 0.05, 0.05]], { seg: 12 });
  C.matte(b, 0xc8b8a0); b.cyl(0, 1.45, 0, 0.04, 0.1, { seg: 8 }); b.ball(0, 1.62, 0, 0.1, { sy: 1.2, seg: 10 });
}

export default define({ look: 'night', lookOpts: look, env: { center: [0, 0, 0], shadowRange: 30 }, mats: ['paving', 'brickDark', 'iron', 'chrome', 'marble'] }, (s, k, o) => {
  const r = rng(o.seed || 11), B = [], glows = [];
  const CZ = -68; // the cross street under the railway

  // ---------------------------------------------------------------- buildings
  const lot = (side, a, c, p = {}) => {
    const { back = 0, ...rest } = p, d = p.d || r.range(15, 21), h = p.h || Math.round(r.range(17, 44) / 3.4) * 3.4;
    const style = p.style || r.pick(['tenement', 'tenement', 'victorian', 'office', 'deco', 'hotel', 'warehouse']);
    B.push({ id: `s${side > 0 ? 'e' : 'w'}${Math.round(a)}`, x: side * (F + back + d / 2), z: (a + c) / 2, w: c - a, d, h, yaw: side > 0 ? W : E, style, seed: r.int(1, 1e6), lit: r.range(0.2, 0.45), sign: r() < 0.4 ? r.pick(['BAR', 'DRUGS', 'ROOMS', 'CAFE', 'LOANS', 'DINER', 'BOOKS', 'SHOES', 'CIGARS', 'PAWN']) : '', ...rest });
  };
  const fillIn = (side, a, c, p) => { let z = a; while (c - z > 3) { let w = Math.min(c - z, r.range(11, 18)); if (c - z - w < 8) w = c - z; lot(side, z, z + w, p); z += w + 0.2; } };
  // west side
  fillIn(-1, -100, CZ - 7);
  lot(-1, CZ + 7, -49, { style: 'victorian', h: 20.4, sign: 'DINER', d: 16 });
  lot(-1, -49, -31, { id: 'hotel', style: 'hotel', h: 40.8, d: 16, fixed: true, sign: 'HOTEL', lit: 0.4, hero: true, seed: 4242 });
  lot(-1, -31, -18, { style: 'victorian', h: 20.4, d: 16, back: 2.2, sign: '', seed: 977 });
  lot(-1, -18, -4, { style: 'warehouse', h: SIGN.roof, d: 20, sign: '', lit: 0.05, walk: true, crown: 'none', form: 'building', seed: 613 });
  lot(-1, 4, 19, { style: 'tenement', h: 17, d: 20, sign: '', seed: 318 });
  lot(-1, 19, 38, { style: 'office', h: 30.6, d: 18, sign: '', seed: 2051 });
  fillIn(-1, 38, 100);
  // east side
  fillIn(1, -100, CZ - 7); fillIn(1, CZ + 7, -30);
  lot(1, -30, -10, { id: 'tower', style: 'gothic', h: 61.2, d: 18, fixed: true, sign: '', lit: 0.35, seed: 777 });
  lot(1, -10, 12, { style: 'tenement', h: 23.8, d: 18, sign: 'TAILOR', seed: 1290 });
  lot(1, 12, 27, { id: 'automat', style: 'deco', h: 17, d: 14, back: 6, fixed: true, sign: '', lit: 0.3, seed: 5150 });
  lot(1, 35, 52, { style: 'warehouse', h: 20.4, d: 18, sign: '', seed: 864 });
  fillIn(1, 52, 100);
  // along the cross street and closing the ends
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 3; i++) B.push({ x: sx * (40 + i * 20), z: CZ + sz * 16, w: 19.5, d: 17, h: r.range(20, 45), yaw: sz > 0 ? N : 0, style: r.pick(['tenement', 'warehouse', 'office', 'industrial']), seed: r.int(1, 1e6), solid: false, lit: 0.3 });
  for (const sz of [-1, 1]) for (let i = -1; i <= 1; i++) B.push({ x: i * 26, z: sz * 112, w: 25, d: 20, h: i ? r.range(35, 60) : 75, yaw: sz > 0 ? N : 0, style: i ? r.pick(['office', 'tenement', 'hotel']) : 'deco', seed: r.int(1, 1e6), lit: 0.35, sign: i ? '' : sz > 0 ? 'GRAND' : '' });
  for (const sx of [-1, 1]) for (let z = -110; z < 120; z += 32) if (Math.abs(z - CZ) > 20) B.push({ x: sx * (58 + r() * 18), z, w: 24, d: 24, h: r.range(45, 110), style: r.pick(['deco', 'gothic', 'office', 'spire']), seed: r.int(1, 1e6), solid: false, lit: 0.3 });
  k.city({ seed: o.seed || 11, buildings: B, view: { streets: false, traffic: false } });

  // ---------------------------------------------------------------- pictures
  signFiles(s, { lit: 0.35, mid: 1024, low: 512 });
  s.pic('automat', 768, 128, neonWord('AUTOMAT', '#ff3a24'), 'lit');
  s.pic('food', 128, 448, neonWord('FOOD', '#ff4a2a', { vertical: true }), 'lit');
  s.pic('bar', 128, 384, neonWord('BAR', '#40e0b0', { vertical: true }), 'lit');
  s.pic('rooms', 128, 512, neonWord('ROOMS', '#ffb040', { vertical: true }), 'lit');
  s.pic('open', 192, 80, neonWord('OPEN', '#ff5040'), 'lit');
  s.pic('cells', 1024, 256, cells, 'lit');
  ['#ffc070', '#ffb060', '#e8d8a0', '#ff6040', '#a8c8b0'].forEach((c, i) => s.pic('pane' + i, 96, 144, pane(c, [0, 1, 2, 3, 1][i]), 'lit'));
  s.pic('lobby', 256, 256, (g, w, h) => { vgrad(g, 0, 0, w, h, '#e8b870', '#8a5a30', '#3a2414'); blob(g, w / 2, 50, 90, 'rgba(255,240,200,.9)'); g.fillStyle = 'rgba(40,20,10,.7)'; g.fillRect(40, 150, 176, 60); for (let i = 0; i < 6; i++) g.fillRect(70 + i * 20, 90, 14, 40); }, 'lit');
  s.pic('fascia', 768, 96, (g, w, h, rr) => { fill(g, w, h, '#1a2a24'); text(g, 'MADAME ROUX  ·  GOWNS', w / 2, h / 2 + 4, 58, { font: 'serif', color: '#c8a860', max: w * 0.9 }); g.strokeStyle = '#c8a860'; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16); age(g, w, h, rr, 0.8); });
  s.pic('price', 128, 80, ART.label('New Season\n$12.50', { bg: '#d8d0b8', font: 'serif', weight: '' }));
  s.pic('condemned', 256, 160, ART.label('CONDEMNED\nNO ENTRY', { bg: '#c8b890', fg: '#8a1a12', font: 'cond', weight: '', age: 1.6, border: '#8a1a12' }));
  s.pic('menu', 192, 256, (g, w, h, rr) => { fill(g, w, h, '#d8d0b4'); text(g, 'MENU', w / 2, 30, 34, { font: 'deco', color: '#8a1a12' }); ['Pie 10¢', 'Beans 10¢', 'Coffee 5¢', 'Sandwich 15¢', 'Soup 10¢'].forEach((t, i) => text(g, t, w / 2, 80 + i * 32, 22, { font: 'serif' })); age(g, w, h, rr); });
  [['JAZZ', 'TONIGHT AT THE LIMBO', '#7a1e1a', '#d8c8a0', 0], ['VOTE', 'FOR A CLEANER CITY', '#2a3a5a', '#d0c8b0', 2], ['MISSING', 'HAVE YOU SEEN HER', '#3a3a34', '#cfc6ae', 3], ['BOXING', 'FRIDAY NIGHT', '#8a5a1c', '#dccca8', 1]].forEach((a, i) => s.pic('post' + i, 192, 256, ART.poster(...a)));
  for (let i = 0; i < 3; i++) s.photo('news' + i, 'news' + i, 128, 160);
  s.pic('chalk', 256, 256, (g, w, h, rr) => { g.strokeStyle = 'rgba(220,220,210,.6)'; g.lineWidth = 7; g.lineCap = 'round'; spiral(g, w / 2, h / 2, 110, 4.5, { r: rr, wob: 3 }); }, 'clear');
  s.sheetOpts = { lit: { k: 1.6 } };

  // ---------------------------------------------------------------- ground
  for (const sx of [-1, 1]) for (const [z0, z1] of [[-104, CZ - 5], [CZ + 5, 104]]) {
    k.box(sx * (7 + 1.75), 0, (z0 + z1) / 2, 3.5, K, z1 - z0, null, { solid: true, cam: false });
    s.g(b => {
      const xa = sx * 7.3, xb = sx * (F + 0.6);
      b.use(['paving', { color: 0x55544e }]); b.flat((xa + xb) / 2, K, (z0 + z1) / 2, Math.abs(xb - xa), z1 - z0);
      b.use(['stone', { color: 0x6a6860 }]);
      b.span(sx * 7, 0, z0, xa, K + 0.004, z1, { bev: 0.02, skip: 'd' });
      if (b.level > 1) { C.matte(b, 0x1a1a18); for (let z = z0 + 1.5; z < z1; z += 1.8) if (Math.abs(z) < 75) b.flat(sx * 7.15, K + 0.006, z, 0.3, 0.02); }
      // gutter
      b.use(['cobble', { color: 0x3a3a36 }]); b.flat(sx * 6.7, 0.008, (z0 + z1) / 2, 0.6, z1 - z0);
      const ze = z0 < CZ ? z1 : z0, dir = z0 < CZ ? -1 : 1;
      b.use(['paving', { color: 0x55544e }]); b.flat(sx * 50, K, ze + dir * 1.2, 80, 2.4);
      b.use(['stone', { color: 0x6a6860 }]); b.box(sx * 50, 0, ze + dir * 1.2, 80, K - 0.004, 2.4, { bev: 0, skip: 'td' });
    });
    k.block(sx * 12, 0, CZ, 1, 4, 14);
  }
  // tram rails down the middle
  s.g(b => { b.use(['steel', { color: 0x70706c, rough: 0.35 }]); for (const x of [-2.6, -1.15, 1.15, 2.6]) b.flat(x, 0.01, 0, 0.07, 200); C.matte(b, 0x0c0c0c); for (const x of [-2.54, -1.21, 1.21, 2.54]) b.flat(x, 0.009, 0, 0.05, 200); });
  for (let i = 0; i < 26; i++) s.decal(r.pick(['puddle', 'puddle', 'oil', 'crack', 'manhole', 'stain']), r.range(-6, 6), 0.012, r.range(-70, 70), r.range(1.2, 3.4), { rot: r() * 6 });
  for (let z = -66; z < 70; z += 7) { const sx = r() < 0.5 ? -1 : 1; s.decal(r.pick(['grime', 'papers', 'leaves', 'puddle']), sx * 6.5, 0.014, z + r() * 5, r.range(1, 2), { rot: r() * 6 }); if (r() < 0.5) s.decal(r.pick(['grime', 'stain', 'crack']), sx * 8.8, K + 0.005, z, r.range(1, 2.2), { rot: r() * 6 }); }
  // drains and steaming manholes
  const vents = [[2.2, -27], [-3.4, 38], [3.5, 58]];
  s.g(b => {
    for (const [x, z] of vents) { b.use(IRON); b.cyl(x, 0, z, 0.45, 0.02, { seg: 16 }); C.matte(b, 0x080808); for (let i = -2; i <= 2; i++) b.flat(x + i * 0.14, 0.022, z, 0.06, 0.5); }
    for (const [sx, z] of [[-1, -34], [1, -12], [-1, 20], [1, 40], [-1, 52]]) { b.use(IRON); b.box(sx * 6.72, 0, z, 0.5, 0.02, 0.9, { bev: 0 }); C.matte(b, 0x080808); for (let i = 0; i < 6; i++) b.flat(sx * 6.72, 0.022, z - 0.36 + i * 0.145, 0.4, 0.07); }
  });
  for (const [x, z] of vents) s.emit('steam', x, 0, z, 1.2, { rate: 0.6 });

  // ---------------------------------------------------------------- lamps
  const lamps = [[-1, -46], [-1, -28], [-1, -11], [-1, 8], [-1, 27], [-1, 45], [-1, 63], [1, -48], [1, -33], [1, -16], [1, 0], [1, 11], [1, 37], [1, 55], [-1, -80], [1, -82]];
  for (const [sx, z] of lamps) {
    k.street('lamp', sx * 7.5, z, sx > 0 ? W : E, { y: K, variant: 0 });
    const hero = sx < 0 && z === 8;
    s.light(sx * 6.75, K + 4.3, z, hero ? 70 : 55, LAMP, 19, hero ? { priority: 2 } : {});
    glows.push([sx * 6.75, K + 4.35, z, 2.2, LAMP, 0.8]);
  }
  s.spot(-6.9, K + 4.2, 8.3, [-8.4, 0, 9.6], 60, 0xffd8a0, 0.5, { penumbra: 0.6, range: 10, priority: 1 });

  // ---------------------------------------------------------------- the railway overhead
  s.g(b => b.at(0, 0, CZ, 0, () => { railway(b, 180); for (const x of [-4, 4]) { b.glow(LAMP, 4); b.ball(x, 5.6, 0, 0.12, { seg: 8 }); b.use(IRON); b.cyl(x, 5.7, 0, 0.02, 0.5, { seg: 4 }); } }));
  for (const x of [-4.8, 8.4]) for (const q of [-1, 1]) k.block(x, 0, CZ + q * 3.1, 0.8, 6, 0.8);
  s.light(0, 5.2, CZ, 45, LAMP, 16); for (const x of [-4, 4]) glows.push([x, 5.6, CZ, 1.5, LAMP, 0.8]);
  // a train crosses now and then
  s.hook(async c => {
    if (!c.vehicle) return;
    const cars = [];
    for (let i = 0; i < 2; i++) { const m = await c.vehicle('train', { lights: 1, beam: false, shadow: false, seed: i, lod: 1 }); if (!m) return; m.rotation.y = E; m.visible = false; c.root.add(m); cars.push(m); }
    let t = 7.5;
    return { update(dt) {
      if (!c.game.frozen) t += dt;
      const u = (t % T.trainEverySec) * T.trainMps, x = -130 + u, on = x < 180;
      cars.forEach((m, i) => { m.visible = on; if (on) { m.position.set(x - i * 16.6, 7.5, CZ + 1.9); m.userData.update?.(dt, { speed: T.trainMps, lights: 1 }); } });
    }, dispose: () => cars.forEach(m => m.userData.dispose?.()) };
  }, 2);

  // ---------------------------------------------------------------- the hotel entrance
  s.light(-F + 2, 3.2, -40, 30, 0xffb870, 12);
  s.g(b => { b.use(['carpet', { color: 0x5a1a18 }]); b.flat(-F + 1.9, K + 0.012, -40, 2.6, 1.6); });

  // ---------------------------------------------------------------- the dress shop
  const SZ0 = STREET.shop[1];
  k.box(-F - 1.2, 0, SZ0, 2.4, 5, 13, null, { solid: true });
  s.g(b => b.at(-F, K, SZ0, E, () => {
    const green = ['woodPainted', { color: 0x1e3028, wear: 1.2 }], holes = [{ x: -3.4, w: 4.4, y: 0.6, h: 2.6 }, { x: 3.4, w: 4.4, y: 0.6, h: 2.6 }, { x: 0, w: 1.4, y: 0, h: 3.0 }];
    b.use(green); for (const [a, c, p, q] of cut(-6.5, 6.5, -K, 4.6, holes)) b.span(a, p, -0.2, c, q, 0, { bev: 0 });
    b.box(0, 4.6, -1.1, 13, 0.2, 2.6); b.mould(PR.crown(0.3, 0.3), -6.5, 6.5, 4.8);
    for (const q of [-1, 1]) b.box(q * 6.4, 0, -1.1, 0.2, 4.6, 2.2, { bev: 0 });
    for (const x of [-6.05, -0.95, 0.95, 6.05]) { b.box(x, 0, 0.06, 0.36, 3.5, 0.14); b.box(x, 3.3, 0.1, 0.44, 0.25, 0.22); }
    b.card('fascia', 0, 4.0, 0.02, 8, 1.0);
    b.use('brass'); b.box(0, 3.47, 0.05, 13, 0.05, 0.1, { bev: 0 });
    // door
    b.use(green); reveal(b, 0, 0, 1.4, 3.0, 1.2, false); b.at(0, 0, -1.2, 0, () => { b.face(0, 1.5, 0, 1.4, 3); b.card('lobby', 0, 1.6, 0.01, 0.8, 1.3, { k: 0.25 }); });
    b.use(['checker', { color: 0x6a6a60 }]); b.flat(0, 0.005, -0.6, 1.4, 1.2);
    for (const x of [-3.4, 3.4]) {
      b.use(green); reveal(b, x, 0.6, 4.4, 2.6, 0.2);
      b.use('brass'); b.frame(PR.plain(0.05, 0.03), x, 1.9, 0, 4.4, 2.6);
      // the display
      b.use(['parquet', { color: 0x5a4030 }]); b.flat(x, 0.6, -1.2, 4.4, 2);
      b.use(['plaster', { color: 0x8a7a60 }]); b.flat(x, 3.2, -1.2, 4.4, 2, { down: true });
      for (const q of [-1, 1]) b.at(x + q * 2.2, 0, -1.2, -q * Math.PI / 2, () => b.face(0, 1.9, 0, 2, 2.6));
      b.use(['velvet', { color: x < 0 ? 0x5a4a2a : 0x4a2a2a }]); b.drape(x, 0.6, -2.1, 4.4, 2.6, { folds: 14, depth: 0.06 });
      b.glow(0xffd8a0, 2); b.box(x, 3.15, -0.5, 3.8, 0.04, 0.08);
      b.at(x + 1.5, 0.75, -0.5, -0.2, () => b.card('price', 0, 0, 0, 0.36, 0.22), -0.3);
      if (b.level) b.with('glass', () => b.face(x, 1.9, -0.1, 4.4, 2.6));
      if (!b.level) for (const q of [-1, 1]) b.at(x + q, 0.6, -1.2, 0, () => form(b, q > 0 ? 0x2a3a4a : 0x6a2a2a));
      // hat stands
      b.at(x - 1.7, 0.6, -1.5, 0, () => { b.use('brass'); b.cyl(0, 0, 0, 0.01, 1.1, { seg: 5 }); C.cloth(b, 0x7a2a2a); b.lathe(0, 1.1, 0, [[0.2, 0], [0.2, 0.015], [0.1, 0.03], [0.09, 0.13], [0, 0.14]], { seg: 12 }); });
    }
  }));
  for (const q of [-3.4, 3.4]) s.light(-F - 0.6, K + 2.9, SZ0 - q, 9, 0xffd8a0, 7);
  s.extras([[-F - 1.3, K + 0.6, SZ0 + 3.9, E - 0.3, 'still'], [-F - 1.3, K + 0.6, SZ0 - 3.2, E + 0.2, 'still'], [-F - 1.5, K + 0.6, SZ0 + 2.7, E + 0.4, 'handsHips']], 'rich', { seed: 3, max: 3, frozen: true });

  // ---------------------------------------------------------------- the Automat
  const AZ = 20.25, AW = 16.5, AH = 9.5;
  k.box(F + 3, 0, AZ, 6, AH, AW, null, { solid: true });
  s.g(b => b.at(F, K, AZ, W, () => {
    // local +X runs toward +Z in the world
    const hw = AW / 2, holes = [{ x: -4.1, w: 5.6, y: 0.75, h: 2.5 }, { x: 4.1, w: 5.6, y: 0.75, h: 2.5 }, { x: 0, w: 1.8, y: 0, h: 2.9 }];
    b.use(BLACK); for (const [a, c, p, q] of cut(-hw, hw, -K, 5.2, holes)) b.span(a, p, -0.3, c, q, 0, { bev: 0 });
    for (const h of holes) { b.use(BLACK); reveal(b, h.x, h.y, h.w, h.h, 0.3, h.y > 0); b.use(STEEL); b.frame(PR.deco(0.12, 0.05), h.x, h.y + h.h / 2, 0, h.w, h.h, { open: !h.y }); }
    b.use(STEEL);
    for (const x of [-4.1, 4.1]) { for (const q of [-0.93, 0.93]) b.box(x + q, 0.75, -0.15, 0.06, 2.5, 0.08, { bev: 0 }); b.box(x, 2.7, -0.15, 5.6, 0.06, 0.08, { bev: 0 }); b.box(x, 0.7, 0.05, 5.9, 0.06, 0.2); if (b.level) b.with('glass', () => b.face(x, 2.0, -0.15, 5.6, 2.5)); }
    for (let i = 0; i < 3; i++) for (const [a, c] of [[-hw, -1.1], [1.1, hw]]) b.box((a + c) / 2, 0.2 + i * 0.14, 0.02, c - a, 0.04, 0.04, { bev: 0 });
    // doors
    b.use(STEEL); for (const q of [-1, 1]) { b.frame(PR.plain(0.1, 0.06), q * 0.45, 1.2, -0.25, 0.7, 2.2); b.rod([q * 0.15, 0.9, -0.12], [q * 0.15, 1.4, -0.12], 0.02); }
    b.box(0, 2.4, -0.22, 1.8, 0.08, 0.08); if (b.level) b.with('glass', () => b.face(0, 1.45, -0.22, 1.8, 2.9));
    b.card('menu', -1.12, 1.6, 0.06, 0.3, 0.4); b.card('open', 2.4, 2.3, -0.2, 0.8, 0.33);
    // inside
    b.use(['terrazzo', { color: 0x8a8070 }]); b.flat(0, 0.01, -3, 15, 5.6);
    b.use(['plaster', { color: 0xa89870, emit: 0x6a5a38, emitK: 0.5 }]); b.flat(0, 3.6, -3, 15, 5.6, { down: true });
    for (const q of [-1, 1]) b.at(q * 7.5, 0, -3, -q * Math.PI / 2, () => b.face(0, 1.8, 0, 5.6, 3.6));
    b.at(0, 0, -0.3, Math.PI, () => { for (const [a, c, p, q] of cut(-7.5, 7.5, 0, 3.6, holes)) b.face((a + c) / 2, (p + q) / 2, 0, c - a, q - p); });
    b.card('cells', 0, 1.8, -5.7, 15, 3.6, { k: 0.55 });
    b.glow(0xf0f0d0, 3); for (const z of [-1.5, -3, -4.5]) b.box(0, 3.5, z, 13, 0.05, 0.1);
    for (const x of [-5.5, -3, 3, 5.5]) for (const z of [-1.8, -3.6]) {
      b.use(STEEL); b.cyl(x, 0, z, 0.04, 0.75, { seg: 6 }); b.cyl(x, 0, z, 0.25, 0.03, { seg: 10 });
      C.gloss(b, 0xb8b098); b.cyl(x, 0.75, z, 0.4, 0.04, { seg: 14 });
      for (const q of [-1, 1]) { b.use(STEEL); b.cyl(x + q * 0.65, 0.42, z, 0.2, 0.04, { seg: 8 }); b.box(x + q * 0.85, 0.45, z, 0.04, 0.45, 0.38, { bev: 0 }); b.cyl(x + q * 0.65, 0, z, 0.03, 0.42, { seg: 5 }); }
    }
    // the marquee band with its neon
    b.use(BLACK); b.prism([[-hw, -0.3], [hw, -0.3], [hw, 0.2], ...arc(hw - 0.6, 0.2, 0.6, 0, Math.PI / 2, 5), ...arc(-hw + 0.6, 0.2, 0.6, Math.PI / 2, Math.PI, 5), [-hw, 0.2]], 1.5, 3.55);
    b.use(STEEL); for (const y of [3.5, 5.05]) b.box(0, y, 0.3, AW, 0.07, 1.1, { bev: 0 });
    b.card('automat', 0, 4.3, 0.81, 6.6, 1.1, { k: 1.6 });
    for (const q of [-1, 1]) for (let i = 0; i < 3; i++) { const y = 3.95 + i * 0.35; neonTube(b, [[q * 3.6, y, 0.86], [q * (hw - 0.6), y, 0.86], ...arc(q * (hw - 0.6), 0.2, 0.66, Math.PI / 2, q > 0 ? 0 : Math.PI, 5).map(p => [p[0], y, p[1]]), [q * (hw + 0.06), y, -0.2]], BLUE, 4, 0.035); }
    b.glow(0xffe0b0, 1.5); b.flat(0, 3.49, 0.4, AW - 1.5, 0.5, { down: true });
    // upper storey: May's windows
    const up = []; for (let i = 0; i < 6; i++) up.push({ x: -6.25 + i * 2.5, w: 1.3, y: 6.2, h: 2.0 });
    b.use(['limestone', { color: 0x6e6a60 }]); for (const [a, c, p, q] of cut(-hw, hw, 5.2, AH, up)) b.span(a, p, -0.3, c, q, 0, { bev: 0 });
    up.forEach((h, i) => { b.use(['limestone', { color: 0x6e6a60 }]); reveal(b, h.x, h.y, h.w, h.h, 0.2); b.box(h.x, h.y - 0.1, 0.05, 1.5, 0.1, 0.14);
      if (i === 4 || i === 5) b.card('pane3', h.x, h.y + 1, -0.2, 1.3, 2, { k: 0.8 }); else if (i === 1) b.card('pane0', h.x, h.y + 1, -0.2, 1.3, 2, { k: 0.5 }); else b.with('window', () => b.face(h.x, h.y + 1, -0.2, 1.3, 2)); });
    b.use(['limestone', { color: 0x6e6a60 }]); for (let i = 0; i <= 6; i++) b.box(-7.5 + i * 2.5, 5.2, 0.08, 0.4, AH - 5.0, 0.16);
    b.mould(PR.step(0.4, 0.3), -hw, hw, AH); b.box(0, AH - 0.2, -3, AW, 0.2, 6, { bev: 0 });
    for (const q of [-1, 1]) { b.use(BRICK); b.box(q * (hw - 0.15), -K, -3.1, 0.3, AH, 5.8, { bev: 0 }); }
    // stepped crest and the blade
    b.use(BLACK); b.extrude([[-2.5, 0], [2.5, 0], [2.5, 0.5], [1.5, 0.5], [1.5, 1.0], [-1.5, 1.0], [-1.5, 0.5], [-2.5, 0.5]], 0.3, 0, 5.1, 0.3);
    b.at(-7.5, 0, 0.1, 0, () => blade(b, 'food', 5.6, 3.8, 1.1));
    // low railing before the windows
    b.use(STEEL); for (const [a, c] of [[-7, -1.4], [1.4, 3.6]]) { b.rod([a, 0.9, 0.45], [c, 0.9, 0.45], 0.025, { seg: 6 }); for (let x = a; x <= c + 0.01; x += (c - a) / Math.round((c - a) / 0.3)) b.rod([x, 0, 0.45], [x, 0.9, 0.45], 0.012, { seg: 4, open: true }); }
  }));
  k.block(F - 0.25, K, AZ - 4.2, 0.5, 1, 5.6); k.block(F - 0.25, K, AZ + 2.5, 0.5, 1, 2.2);
  s.light(F + 2.5, 3.0, AZ, 40, 0xfff0d0, 12, { cast: false });
  s.light(F - 1.8, 2.6, AZ - 3.5, 30, 0xffe8c0, 13, { priority: 2 }); s.light(F - 1.8, 2.6, AZ + 4, 30, 0xffe8c0, 13, { priority: 2 });
  s.lamp('neonR', F - 2.5, 4.8, AZ, { color: RED, intensity: 40, range: 16, cast: false, priority: 2 });
  s.light(F - 2, 4.6, AZ - 6, 22, BLUE, 11, { cast: false }); s.light(F - 2, 4.6, AZ + 6, 22, BLUE, 11, { cast: false });
  glows.push([F - 1, 4.45, AZ - 1.8, 3.2, RED, 0.7], [F - 1, 4.45, AZ + 1.8, 3.2, RED, 0.7], [F - 1, 4.45, AZ - 5.8, 3, BLUE, 0.6], [F - 1, 4.45, AZ + 5.8, 3, BLUE, 0.6], [F - 0.9, 7.6, AZ - 7.6, 2.6, RED, 0.6]);

  // ---------------------------------------------------------------- more neon down the street
  const blades = [[-1, 17, 'rooms', 0xffb040, 4.2], [1, 40, 'bar', 0x40e0b0, 3.2], [1, -40, 'rooms', 0xffb040, 4.2]];
  for (const [sx, z, n, c, h] of blades) { s.g(b => b.at(sx * F, 0, z, sx > 0 ? W : E, () => blade(b, n, 4.8, h, 0.9, c))); s.light(sx * (F - 1.6), 6, z, 18, c, 11, { cast: false }); glows.push([sx * (F - 0.8), 4.8 + h / 2, z, 2.4, c, 0.5]); }

  // ---------------------------------------------------------------- alleys
  const alley = (sx, zc, end) => {
    const x0 = sx * F, x1 = sx * end, len = end - F, mid = (x0 + x1) / 2, top = q => (sx < 0 ? (q > 0 ? 10 : 14) : q > 0 ? 13 : 9.6);
    s.solid(x1 + sx * 0.5, 0, zc, 1, 14, 7);
    for (const q of [-1, 1]) s.solid(mid, 0, zc + q * 3.2, len, 14, 1.4);
    s.g(b => {
      b.use(['cobble', { color: 0x44423c }]); b.flat(mid, 0.012, zc, len + 0.4, 5);
      b.use(BRICK);
      for (const q of [-1, 1]) b.box(mid + sx * 0.1, 0, zc + q * 3.3, len, top(q), 1.6, { bev: 0, skip: 'd' });
      b.box(x1 + sx * 2, 0, zc, 4, 15, 9, { bev: 0, skip: 'd' });
      b.use(['stone', { color: 0x5a5850 }]); for (const q of [-1, 1]) { b.box(mid + sx * 0.1, top(q), zc + q * 3.3, len + 0.1, 0.25, 1.8, { bev: 0 }); b.box(mid, 4.3, zc + q * 2.47, len, 0.18, 0.08, { bev: 0 }); }
      // pipes, a sagging line of washing, windows
      b.use(IRON); b.pipe([[x0 + sx * 1, 0, zc - 2.4], [x0 + sx * 1, top(-1), zc - 2.4]], 0.06, { flange: 3 }); b.pipe([[x0 + sx * 2, 3.9, zc - 2.4], [x1, 3.9, zc - 2.4]], 0.05, { flange: 3 });
      for (let i = 0; i < 4; i++) { const q = i % 2 ? 1 : -1, x = x0 + sx * (3 + i * 2.6); b.at(x, 0, zc + q * 2.49, q > 0 ? N : 0, () => { const y = Math.min(top(q) - 1.6, 5.8 + (i % 3) * 2.6); if (i === 1 || i === 2) b.card('pane' + (sx > 0 ? 3 : i), 0, y, 0.01, 1.1, 1.6, { k: 0.45 }); else b.with('window', () => b.face(0, y, 0.01, 1.1, 1.6)); b.use(['stone', { color: 0x5a5850 }]); b.box(0, y - 0.9, 0.06, 1.3, 0.1, 0.14); }); }
      if (b.level) for (const d of [5, 9]) { b.use('rubber'); b.cable([x0 + sx * d, 6.5, zc - 2.5], [x0 + sx * (d + 1), 6.8, zc + 2.5], 0.5, 0.01); for (let i = 1; i < 5; i++) { const t = i / 5; C.cloth(b, [0x8a8478, 0x5a4a4a, 0x6a7078, 0x9a9080][i - 1]); b.at(x0 + sx * (d + t), 0, zc - 2.5 + t * 5, Math.PI / 2, () => b.drape(0, 6.5 + t * 0.3 - 2 * t * (1 - t) - 0.8, 0, 0.6, 0.8, { folds: 3, depth: 0.03, two: true, nv: 2 })); } }
      for (let i = 0; i < 5; i++) { const q = i % 2 ? 1 : -1; b.at(x0 + sx * (1.2 + i * 0.75 + (i > 2 ? 4 : 0)), 0, zc + q * 2.49, q > 0 ? N : 0, () => b.card('post' + ((i + (sx > 0 ? 1 : 0)) % 4), 0, 1.7 + (i % 2) * 0.15, 0.012, 0.6, 0.8, { rz: (i - 2) * 0.03, k: 0.7 })); }
    });
    s.decal('puddle', mid, 0.02, zc, 2.5); s.decal('grime', x0 + sx * 3, 0.02, zc + 1, 2.5, { rot: 1 });
    s.decal('leak', mid + 2, 4, zc - 2.49, 3, { n: [0, 0, 1] }); s.decal('soot', mid - 3, 3, zc + 2.49, 3, { n: [0, 0, -1] });
  };

  // west alley: the way up to the sign
  alley(-1, 0, 24);
  const [bx, bz] = STREET.boards;
  s.g(b => b.at(bx, 0, bz, 0, () => {
    b.use(['stone', { color: 0x5a564c }]); for (const q of [-1, 1]) b.box(q * 0.95, 0, 0.1, 0.3, 2.7, 0.25); b.box(0, 2.7, 0.12, 2.3, 0.35, 0.3); b.box(0, 0, 0.3, 2.0, 0.15, 0.6);
    b.use('rubber'); b.face(0, 1.35, 0.02, 1.6, 2.7);
    b.at(0, 0.15, 0.06, 0, () => leaf(b, 1.5, 2.5, { mat: ['woodPainted', { color: 0x2e3a34, wear: 1.6 }], one: true, metal: 'iron' }));
    b.use(IRON); b.tube([[1.6, 3.4, 0], [1.6, 3.6, 0.5], [1.6, 3.4, 0.7]], 0.02, { n: 6 }); b.lathe(1.6, 3.25, 0.7, [[0.25, 0], [0.05, 0.15], [0, 0.16]], { seg: 10 }); b.glow(0xd8e890, 6); b.ball(1.6, 3.25, 0.7, 0.06, { seg: 8 });
  }));
  s.light(bx + 1.6, 3.0, bz + 1.2, 14, 0xd8e090, 12, { priority: 1, flicker: 0.15 });
  glows.push([bx + 1.6, 3.25, bz + 0.7, 1.2, 0xd8e890, 0.8]);
  k.thing('boards', { at: [bx, 0, bz + 0.2], size: 1.2, lift: 1.3 }, t => t.draw(async c => {
    const P = [], rr = rng(4), spec = [[0.6, 0.05], [1.2, -0.08], [1.9, 0.1], [2.4, -0.04], [1.4, 0.75], [1.4, -0.7]];
    await Promise.all(spec.map(([y, a], i) => s.piece(b => { b.use(TIMBER); b.box(0, 0, 0, i > 3 ? 2.8 : 2.3, 0.24, 0.05, { c: true, grain: true, k: 0.8 + (i % 3) * 0.15 }); if (i === 2) b.card('condemned', 0.2, 0, 0.03, 0.6, 0.375); }, { at: [0, y, i * 0.012 + (i > 3 ? 0.05 : 0)], then: g => { g.rotation.z = a; P[i] = { g, y, a, z: g.position.z, at: [0.3, 0.95, 0.62, 0.95, 0.3, 0.62][i], t: -1, dx: (i % 2 ? 1 : -1) * rr.range(0.8, 1.8), dz: rr.range(1.2, 2.6), sp: rr.range(-1, 1) }; } })(c)));
    let first = true;
    return { update(dt, time) {
      const v = c.thing.v;
      for (const p of P) {
        if (v >= p.at) { if (p.t < 0) p.t = first ? 5 : 0; p.t += dt; } else p.t = -1;
        if (p.t < 0) { const j = v > 0 ? 0.02 * v * motion(c) : 0; p.g.position.set(Math.sin(time * 40 + p.y) * j, p.y, p.z + Math.abs(Math.sin(time * 31 + p.y * 3)) * j * 3); p.g.rotation.set(0, 0, p.a + Math.sin(time * 23 + p.y) * j); continue; }
        const u = clamp(p.t / 0.6, 0, 1);
        p.g.position.set(p.dx * u, Math.max(0.05 + p.z, p.y * (1 - u * u) + Math.sin(u * Math.PI) * 0.3), p.z + p.dz * u);
        p.g.rotation.set(-Math.PI / 2 * u, 0, p.a + p.sp * u);
      }
      first = false;
    } };
  }));
  s.g(b => b.at(-14.5, 0, 2.49, N, () => b.card('chalk', 0, 0.75, 0.01, 0.7, 0.7)));
  k.street('fireEscape', -15, -2.5, 0, { y: 4.2, open: true });
  s.g(b => { crate(b, -23.2, 0, 1.8, 1, 0.9, 0.9, 0.2, TIMBER); crate(b, -22.1, 0, 2.0, 0.8, 0.7, 0.7, -0.1, TIMBER_DARK); crate(b, -23.1, 0.9, 1.8, 0.7, 0.6, 0.7, 0.5, TIMBER); crate(b, 19, 0, 29.1, 1, 0.9, 0.9, 0.1, TIMBER); crate(b, 20.1, 0, 29.0, 0.8, 0.7, 0.7, 0.3, TIMBER_DARK); });
  k.block(-22.7, 0, 1.9, 2.2, 1, 1); k.block(19.5, 0, 29.05, 2.2, 1, 1);
  s.prop('trash', -12.5, -2.1, 0, { y: 0 }); s.prop('trash', -13.2, -2.15, 1, { y: 0, variant: 'open' }); s.prop('barrel', -23.4, -1.9, 0, { y: 0, variant: 'drum' });
  s.scatter('alley', -23.5, -2.3, -11, 2.3, { y: 0.01, count: 12, edges: 0.8, items: ['newspaper', 'scraps', 'bottleDown', 'trashbag', 'tin', 'planks', 'cardboard', 'smallcrate'] });
  s.emit('steam', -22.5, 0, 0.3, 0.8, { rate: 0.4 }); s.emit('drips', -15, 4.2, -1.6, 2);

  // east alley: the stair to May's rooms
  alley(1, 31, 24.5);
  k.stairs(16, 0, 32.8, 1.2, 5, 3.2, E, null); s.slab(21, 32.1, 23.2, 33.5, 3.2, 0.15);
  k.block(22.1, 3.2, 32.05, 2.2, 1.2, 0.1); k.block(23.25, 3.2, 32.8, 0.1, 1.2, 1.4);
  s.g(b => {
    b.use(IRON);
    for (const z of [32.22, 33.38]) b.beam([16, -0.05, z], [21, 3.15, z], 0.06, 0.22, { bev: 0 });
    for (let i = 0; i < 16; i++) b.box(16 + (i + 0.5) * 5 / 16, (i + 1) * 0.2 - 0.04, 32.8, 0.3, 0.04, 1.16, { bev: 0 });
    b.box(22.1, 3.1, 32.8, 2.2, 0.1, 1.4, { bev: 0 });
    for (const x of [21.05, 23.15]) b.box(x, 0, 32.15, 0.08, 4.2, 0.08, { bev: 0 });
    b.rod([16, 1, 32.2], [21, 4.2, 32.2], 0.025, { seg: 6 }); b.rod([21, 4.2, 32.15], [23.2, 4.2, 32.15], 0.025, { seg: 6 }); b.rod([23.2, 4.2, 32.15], [23.2, 4.2, 33.5], 0.025, { seg: 6 });
    for (let i = 0; i <= 10; i++) { const t = i / 10; b.rod([16 + t * 5, t * 3.2, 32.2], [16 + t * 5, t * 3.2 + 1, 32.2], 0.012, { seg: 4, open: true }); }
    for (let i = 1; i < 8; i++) b.rod([21 + i * 0.28, 3.2, 32.15], [21 + i * 0.28, 4.2, 32.15], 0.012, { seg: 4, open: true });
    b.at(22.1, 3.2, 33.49, N, () => {
      leaf(b, 1.0, 2.15, { mat: ['woodPainted', { color: 0x4a1e1a, wear: 1.4 }], one: true });
      b.use(TIMBER_DARK); b.frame(PR.plain(0.12, 0.08), 0, 1.08, 0, 1.0, 2.16, { open: true });
      b.card('pane3', 0, 1.6, 0.04, 0.5, 0.6, { k: 0.7 });
      b.use(IRON); b.box(0.85, 2.2, 0.1, 0.12, 0.12, 0.2); b.glow(RED, 7); b.ball(0.85, 2.15, 0.24, 0.08, { seg: 8 });
    });
  });
  s.light(21.25, 5.2, 32.9, 22, RED, 11, { cast: false, priority: 1 }); glows.push([21.25, 5.35, 33.25, 1.4, RED, 1]);
  s.light(14, 4, 30, 12, 0xc8c890, 12);
  s.g(b => { b.use(IRON); b.box(14, 4.1, 28.7, 0.08, 0.08, 0.4); b.glow(0xd8d8a0, 5); b.ball(14, 4.0, 28.9, 0.07, { seg: 8 }); });
  s.prop('trash', 13, 28.95, 0, { y: 0 }); s.prop('trash', 13.7, 28.9, 2, { y: 0, variant: 'poor' });
  s.scatter('alley', 11, 28.7, 24, 31.8, { y: 0.01, count: 10, edges: 0.8, items: ['newspaper', 'scraps', 'bottleDown', 'trashbag', 'tin', 'bottlecrate', 'cardboard'] });
  s.emit('steam', 23.5, 0, 30, 0.8, { rate: 0.4 });

  // ---------------------------------------------------------------- the sign on the roof
  s.g(b => {
    b.at(SIGN.x, SIGN.y, SIGN.z, SIGN.yaw, () => { board(b); frame(b, (SIGN.y - SIGN.roof) / SIGN.s, { back: 3 }); }, 0, 0, SIGN.s);
  });
  const sc = Math.cos(SIGN.yaw), sn = Math.sin(SIGN.yaw), SW = (x, y, z) => [SIGN.x + (x * sc + z * sn) * SIGN.s, SIGN.y + y * SIGN.s, SIGN.z + (-x * sn + z * sc) * SIGN.s];
  k.draw(c => { c.root.position.set(...SW(CUT.pivot[0], CUT.pivot[1], 0.28)); c.root.rotation.y = SIGN.yaw; c.root.scale.setScalar(SIGN.s); return wavingArm(s)(c); });
  s.spot(...SW(0, 9, 6), SW(0, 3, 0), 500, 0xffdcae, 0.9, { range: 30, cast: false, penumbra: 0.8 });
  glows.push(...lampGlows(SIGN.x, SIGN.y, SIGN.z, SIGN.yaw, SIGN.s));

  // ---------------------------------------------------------------- street furniture and traffic at rest
  k.street('newsstand', 9.3, -8, W, { y: K, w: 2.5, d: 1.5 });
  s.g(b => { for (let i = 0; i < 3; i++) { const x = 9.0 + i * 0.48, z = -9.7, h = 0.14 + ((i * 2) % 3) * 0.09; C.paper(b, 0xa8a090); b.box(x, K, z, 0.42, h, 0.32, { bev: 0 }); b.lie('news' + i, x, K + h + 0.004, z, 0.3, 0.38, Math.PI / 2); } });
  k.street('phoneBooth', -9.9, 14, E, { y: K, w: 1, d: 1 });
  k.street('subwayEntrance', 8.8, 48.5, S, { y: K });
  k.street('hydrant', -7.5, -15, 0, { y: K }); k.street('hydrant', 7.5, 42.5, 1, { y: K });
  k.street('mailbox', 7.6, 5, W, { y: K }); k.street('callbox', 7.6, -44, W, { y: K });
  k.street('trash', 7.7, 1.5, 0, { y: K }); k.street('trash', -7.7, 33, 0, { y: K });
  k.street('clock', 7.8, -24, W, { y: K });
  k.street('cart', -9.2, -55, E, { y: K, w: 1.6, d: 1.6 });
  for (const [x, z] of [[10.1, -3], [10.1, -2.3], [-10.1, 36], [10.1, 54]]) s.prop('trash', x, z, x, { y: K });
  for (const [sx, z, y] of [[1, 4, 4.6], [1, 45, 4.8], [-1, 60, 5]]) k.street('fireEscape', sx * F, z, sx > 0 ? W : E, { y });
  const parked = [['sedan', -5.8, -48, 0], ['cab', 5.8, -36, 0], ['sedan', 5.8, -21, 1], ['cab', -5.8, -5, 0], ['sedan', -5.8, 30, 2], ['truck', 5.7, 62, 0], ['cab', -5.8, 56, 0]];
  parked.forEach(([kind, x, z, v], i) => k.car(kind, x, z, x > 0 ? S : N, { y: 0, variant: v, seed: i + 3, ...(Math.abs(z) > 34 ? { lod: 1 } : {}) }));
  // wires across the street
  s.some(b => { b.use('rubber'); for (const [z, y] of [[-36, 11], [-14, 13], [6, 10], [34, 12], [50, 14]]) { b.cable([-F, y, z], [F, y + 1.5, z + 6], 1.6, 0.02, 12); b.cable([-F, y + 0.6, z + 1], [F, y + 1, z + 4], 1.3, 0.015, 12); } });

  if (o.crowd !== false) k.crowd(14, -9, -60, 9, 60, { paths: [[[-8.7, K, -50], [-8.7, K, 65]], [[8.7, K, 44], [8.7, K, -4]], [[8.7, K, -12], [8.7, K, -60]]] });

  // the car some scenes call for
  const car = vehicleThing(k, 'car', o.car || 'sedan', 5.5, -55, S, { show: !!o.car });
  if (o.car === 'police') {
    car.ops[0].beacon = 1;
    k.within('car', t => t.draw(c => {
      const l = c.R.light({ type: 'point', pos: [0, 2.3, 0], color: 0xff2010, intensity: 20, range: 14, parent: c.root, cast: false });
      return { update(dt, time) { const f = flashK(c); l?.set({ intensity: 14 + 14 * f * Math.max(0, Math.sin(time * 9)) }); }, dispose: () => l?.remove() };
    }));
    // a second patrol car and onlookers held back down the street
    k.car('police', -4.5, 31, 0.5, { y: 0, lights: 1, beacon: 1 });
    s.light(-4.5, 2.4, 31, 18, 0xff2010, 14, { cast: false, flicker: 'pulse' });
    s.extras([[9.2, K, 36.5, N, 'armsCrossed'], [8.4, K, 37.4, N + 0.2, 'idle'], [9.6, K, 38, N - 0.2, 'idle2'], [-8.5, K, 20, E, 'armsCrossed'], [-8.8, K, 22, E - 0.3, 'smoke'], [9, K, 8, 0.3, 'idle']], ['cop', 'man', 'woman', 'man2', 'man3', 'cop2'], { seed: 8 });
  }

  s.hook(c => {
    halos(c, glows, { k: 0.11 });
    const cn = cones(c, lamps.filter(([, z]) => Math.abs(z) < 50).map(([sx, z]) => [[sx * 6.75, K + 4.3, z], [sx * 6.6, 0, z], 0.2, 2.6, LAMP, 1]), { k: 0.022 });
    return { update(dt, t) { cn.update(dt, t); dim(s.live.neonR, 0.9 + 0.1 * Math.sin(t * T.neonBreathHz * 6.28)); } };
  }, 1);

  // ---------------------------------------------------------------- places
  k.area(-F - 14, -70, F + 14, 70); k.bounds = [-F - 20, 0, -70, F + 20, 60, 70];
  s.marks([['lean', 10.15, 26.4, W, K], ['newsF', 7.7, -8, E, K], ['booth', -8.9, 14, W, K], ['automat', 9.3, 20.25, E, K], ['subway', 8.8, 45.5, S, K]]);
  k.shot('canyon', [1.5, 26, -92], [0, 4, -25], { to: [0.5, 15, -78], at2: [-5, 2, -36], dur: 7, fov: 55 });
  k.shot('neon', [1.5, 1.6, 7], [10, 3.6, 20], { fov: 50 });
  k.shot('up', [9, 9, -2], [STREET.sign[0], STREET.sign[1] - 2.5, STREET.sign[2]], { fov: 46, to: [8, 12, -3], at2: [STREET.sign[0], STREET.sign[1] - 1, STREET.sign[2]], dur: 6 });
  s.inherit();
});
