// Static paintings of each floor of Mammoth Tower, plus shared props.
import { W, FH, EXEC, LOBBY, BASE, LIFT_X, SPOT, floorDept } from './building.js';
import { DEPTS } from './content.js';
import { makeRng } from './rng.js';
import { INK, shade, mix } from './people.js';

export const WALL = 222; // where wall meets floor, within a band
export const FEET = 250;
export const TOP = 24;
export const DISPLAY = '"Bowlby One", "Arial Black", Impact, sans-serif';
export const SANS = 'Figtree, "Trebuchet MS", system-ui, sans-serif';
export const MONO = '"Courier Prime", "Courier New", monospace';

export const THEMES = {
  eng: { wall: '#3d5560', wall2: '#2c404b', floor: '#59606b', floor2: '#474d58', trim: '#3fb8af', light: '#9ff5e8' },
  lobby: { wall: '#f1dcc0', wall2: '#e2c39c', floor: '#c98f62', floor2: '#b57a50', trim: '#d9573b', light: '#fff1c9' },
  fin: { wall: '#cfe0c3', wall2: '#b5cba6', floor: '#7d8f6a', floor2: '#6c7e5b', trim: '#4f8f45', light: '#f4ffd9' },
  hr: { wall: '#f8dfb4', wall2: '#efc98f', floor: '#c99a6b', floor2: '#b98a5c', trim: '#e08a2b', light: '#fff0c4' },
  mkt: { wall: '#f6cfe0', wall2: '#eeb3cd', floor: '#8f7bb5', floor2: '#7f6ba6', trim: '#d94f86', light: '#ffe3f3' },
  sales: { wall: '#cdd8f5', wall2: '#b3c2ea', floor: '#5d6c9c', floor2: '#51608e', trim: '#4560d0', light: '#e3ecff' },
  exec: { wall: '#5a3550', wall2: '#47283f', floor: '#8a4b3c', floor2: '#78402f', trim: '#e8b84a', light: '#ffd98a' },
};
export const RACKS = [430, 640, 730];
export const FURNACE = 351;
export const themeOf = f => (f === LOBBY ? 'lobby' : f === EXEC ? 'exec' : DEPTS[floorDept(f)].id);

export function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
export function box(c, x, y, w, h, fill, r = 0, lw = 0, stroke = INK) { rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); } }
export function circ(c, x, y, r, fill, lw = 0, stroke = INK) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, 7); c.fillStyle = fill; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); } }
export function poly(c, pts, fill, lw = 0, stroke = INK) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fillStyle = fill; c.fill(); if (lw) { c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); } }
export function line(c, pts, col, lw = 2) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
export function text(c, s, x, y, size, col, { font = SANS, weight = 800, align = 'center', base = 'middle', max, stroke, sw = 4 } = {}) {
  c.font = `${font === DISPLAY ? '' : weight} ${size}px ${font}`; c.textAlign = align; c.textBaseline = base;
  if (stroke) { c.lineJoin = 'round'; c.lineWidth = sw; c.strokeStyle = stroke; max ? c.strokeText(s, x, y, max) : c.strokeText(s, x, y); }
  c.fillStyle = col; max ? c.fillText(s, x, y, max) : c.fillText(s, x, y);
}
const vgrad = (c, y0, y1, a, b) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };

// Windows are cut out of the static painting so the live sky shows through.
export function windowsOf(f) {
  if (f === BASE) return [];
  if (f === LOBBY) return [];
  if (f === EXEC) return [[300, 70, 510, 116], [1400, 56, 530, 130]];
  return [[300, 92, 120, 84], [575, 92, 110, 84], [1410, 92, 80, 76]];
}

function plant(c, x, y, s = 1, kind = 0) {
  c.save(); c.translate(x, y); c.scale(s, s);
  const leaf = (a, l, col) => { c.save(); c.translate(0, -26); c.rotate(a); c.beginPath(); c.ellipse(0, -l / 2, 8, l / 2, 0, 0, 7); c.fillStyle = col; c.fill(); c.lineWidth = 2; c.strokeStyle = '#1f3d2b88'; c.stroke(); c.restore(); };
  if (kind === 1) { for (let i = -2; i <= 2; i++) leaf(i * 0.22, 62 - Math.abs(i) * 10, i % 2 ? '#4c9a52' : '#3b8048'); }
  else { [[-1, 34], [1, 34], [-0.55, 46], [0.55, 46], [0, 54]].forEach(([a, l], i) => leaf(a, l, ['#3f8f55', '#4aa35e', '#57b368'][i % 3])); }
  poly(c, [[-15, -28], [15, -28], [11, 0], [-11, 0]], '#d9764a', 2.5); box(c, -17, -32, 34, 8, '#e88c5e', 3, 2.5);
  c.restore();
}
function poster(c, x, y, w, h, bg, fg, a, b) {
  box(c, x + 3, y + 4, w, h, '#0003', 2); box(c, x, y, w, h, '#fffaf0', 2, 2.5); box(c, x + 5, y + 5, w - 10, h - 10, bg);
  circ(c, x + w / 2, y + h * 0.36, w * 0.2, fg);
  poly(c, [[x + 8, y + h * 0.62], [x + w * 0.4, y + h * 0.36], [x + w * 0.6, y + h * 0.52], [x + w * 0.72, y + h * 0.42], [x + w - 8, y + h * 0.62]], '#0005');
  text(c, a, x + w / 2, y + h * 0.74, 11, '#fff', { max: w - 12, weight: 900 });
  if (b) text(c, b, x + w / 2, y + h * 0.86, 7, '#fffc', { max: w - 14, weight: 600 });
}
function shelf(c, x, y, w, rows, r, cols) {
  box(c, x, y, w, rows * 34 + 8, '#8a5a3c', 3, 2.5);
  for (let j = 0; j < rows; j++) { box(c, x + 5, y + 6 + j * 34, w - 10, 28, '#5e3b28'); let px = x + 8; while (px < x + w - 18) { const bw = r.int(7, 13), bh = r.int(17, 26); if (r.chance(0.12)) { px += 10; continue; } box(c, px, y + 34 + j * 34 - bh, bw, bh, r.pick(cols), 1); box(c, px + 2, y + 34 + j * 34 - bh + 5, bw - 4, 3, '#fff8'); px += bw + 1.5; } }
}
function cabinet(c, x, y, n = 3, col = '#9aa5b1') { box(c, x, y - n * 30, 46, n * 30, col, 3, 2.5); for (let i = 0; i < n; i++) { box(c, x + 4, y - n * 30 + 4 + i * 30, 38, 24, shade(col, 0.12), 2, 1.5, '#0004'); box(c, x + 16, y - n * 30 + 13 + i * 30, 14, 4, '#0005', 2); } }

export function desk(c, x, y, o = {}) {
  // drawn with the monitor facing left toward a sitter at x-30
  const top = o.top ?? '#e9d3b0', leg = o.leg ?? '#5b5566', w = o.w ?? 92;
  c.save(); c.translate(x, y);
  box(c, -w / 2 + 6, -46, 6, 46, leg); box(c, w / 2 - 12, -46, 6, 46, leg);
  box(c, w / 2 - 40, -44, 30, 34, shade(top, -0.15), 2, 2); box(c, w / 2 - 30, -34, 10, 3, '#0004'); box(c, w / 2 - 30, -22, 10, 3, '#0004');
  box(c, -w / 2, -52, w, 9, top, 3, 2.5);
  if (!o.bare) {
    const n = o.screens ?? 1;
    for (let i = 0; i < n; i++) { const mx = 6 + i * 30 - (n - 1) * 12; box(c, mx + 8, -64, 6, 12, '#444'); box(c, mx - 8, -96 - (i % 2) * 2, 40, 32, '#2f3140', 4, 2.5); box(c, mx - 4, -92 - (i % 2) * 2, 32, 23, o.glow ?? '#8fd3ff', 2); box(c, mx - 1, -88 - (i % 2) * 2, 16, 3, '#fff9'); box(c, mx - 1, -82 - (i % 2) * 2, 22, 3, '#fff7'); box(c, mx - 1, -76 - (i % 2) * 2, 12, 3, '#fff7'); }
    box(c, -30, -56, 26, 4, '#555a', 2);
    if (o.mug) { box(c, -42, -63, 10, 11, o.mug, 2, 2); }
  }
  c.restore();
}
export function chair(c, x, y, col = '#4a4e69', face = 1, big = false) {
  c.save(); c.translate(x, y); c.scale(face, 1);
  line(c, [[0, -26], [0, -8]], INK, 5); line(c, [[-14, -4], [14, -4]], INK, 5);
  box(c, -24, big ? -84 : -66, 13, big ? 62 : 44, col, 6, 2.5); box(c, -20, -30, 40, 10, col, 5, 2.5);
  c.restore();
}

function coffeeMachine(c, x, y, fancy) {
  box(c, x - 42, y - 62, 84, 62, fancy ? '#3b2233' : '#a9744f', 3, 2.5); box(c, x - 46, y - 68, 92, 10, fancy ? '#e8b84a' : '#e8dccb', 3, 2.5);
  box(c, x - 34, y - 52, 30, 44, '#0002', 2); box(c, x + 4, y - 52, 30, 44, '#0002', 2);
  box(c, x - 24, y - 128, 48, 60, fancy ? '#c9a24a' : '#c8402f', 7, 3); box(c, x - 17, y - 120, 34, 14, '#2a2230', 3); circ(c, x - 8, y - 113, 3, '#7CFC9A'); circ(c, x + 2, y - 113, 3, '#ffd166');
  box(c, x - 13, y - 100, 26, 28, '#2a2230', 3); box(c, x - 6, y - 86, 12, 13, '#fff', 2); box(c, x - 26, y - 134, 52, 9, '#3a3040', 3, 2);
  for (let i = 0; i < 3; i++) box(c, x + 28, y - 78 - i * 7, 12, 9, '#fff', 2, 1.5);
}
function silo(c, x, y, D) {
  // a literal grain silo, holding data
  const col = D.color, dk = D.dark, w = 124, h = 138, L = x - w / 2, T0 = y - h;
  const g = c.createLinearGradient(L, 0, L + w, 0); g.addColorStop(0, shade(col, -0.25)); g.addColorStop(0.3, shade(col, 0.35)); g.addColorStop(0.65, col); g.addColorStop(1, dk);
  c.beginPath(); c.moveTo(L, T0 + 10); c.bezierCurveTo(L, T0 - 52, L + w, T0 - 52, L + w, T0 + 10); c.closePath(); c.fillStyle = vgrad(c, T0 - 40, T0 + 10, '#f1f3f7', '#9aa3b5'); c.fill(); c.lineWidth = 3.5; c.strokeStyle = INK; c.stroke();
  circ(c, x, T0 - 38, 7, dk, 3);
  box(c, L, T0 + 6, w, h - 6, g, 4, 3.5);
  c.strokeStyle = '#00000030'; c.lineWidth = 3; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(L + 2, T0 + 6 + i * 25); c.lineTo(L + w - 2, T0 + 6 + i * 25); c.stroke(); }
  // sight glass full of "data"
  box(c, x + 22, T0 + 26, 22, 92, '#1d2233', 11, 3);
  for (let i = 0; i < 7; i++) box(c, x + 27, T0 + 104 - i * 11.5, 12, 8, i % 2 ? shade(col, 0.5) : '#ffe066', 2);
  // hatch
  box(c, x - 46, y - 72, 56, 72, dk, [26, 26, 0, 0], 3.5); box(c, x - 39, y - 64, 42, 64, shade(dk, -0.3), [20, 20, 0, 0]);
  // sign
  box(c, x - 58, T0 + 22, 76, 34, '#fffaf0', 4, 3); text(c, 'DATA', x - 20, T0 + 33, 13, INK, { font: DISPLAY }); text(c, 'SILO', x - 20, T0 + 47, 13, dk, { font: DISPLAY });
  // ladder
  line(c, [[L - 12, y], [L - 12, T0 + 10]], INK, 3); line(c, [[L - 2, y], [L - 2, T0 + 10]], INK, 3); for (let i = 0; i < 8; i++) line(c, [[L - 12, y - 10 - i * 16], [L - 2, y - 10 - i * 16]], INK, 2.5);
}

function stairs(c, th) {
  box(c, 20, TOP, 150, WALL - TOP + 10, shade(th.wall2, -0.3));
  box(c, 20, TOP, 150, WALL - TOP + 10, vgrad(c, TOP, WALL, '#0006', '#0000'));
  // switchback: lower flight climbs right to a landing, upper flight climbs back left
  const flight = (x0, y0, dir, n, col, side) => {
    const pts = [[x0, y0]]; for (let i = 0; i < n; i++) { pts.push([x0 + dir * i * 14, y0 - (i + 1) * 12], [x0 + dir * (i + 1) * 14, y0 - (i + 1) * 12]); }
    pts.push([x0 + dir * n * 14, y0 - n * 12 + 16], [x0 + dir * 14, y0 + 4]); poly(c, pts, side, 2.5);
    for (let i = 0; i < n; i++) box(c, Math.min(x0 + dir * i * 14, x0 + dir * (i + 1) * 14), y0 - (i + 1) * 12 - 1, 14, 5, col);
    line(c, [[x0, y0 - 44], [x0 + dir * n * 14, y0 - n * 12 - 34]], th.trim, 4);
    for (let i = 0; i <= n; i += 2) line(c, [[x0 + dir * i * 14, y0 - i * 12 - (i ? 36 : 44)], [x0 + dir * i * 14, y0 - i * 12 - 8]], '#0007', 3);
  };
  flight(140, 132, -1, 8, '#b8afa8', '#6f6680');
  box(c, 136, 132, 34, 14, '#8d8296', 0, 2.5);
  flight(28, 228, 1, 8, '#efe7dc', '#9a90a6');
  box(c, 112, 196, 54, 20, '#2fa866', 3, 2); text(c, 'STAIRS', 139, 207, 11, '#fff', { weight: 900 });
}
function liftFrame(c, th, f) {
  box(c, LIFT_X - 62, TOP, 124, WALL - TOP + 14, shade(th.wall2, -0.35));
  box(c, LIFT_X - 54, 78, 108, 158, '#b9bfcc', 4, 3); box(c, LIFT_X - 46, 88, 92, 148, '#2b2836', 2);
  box(c, LIFT_X - 30, 46, 60, 26, '#231d2b', 5, 2.5);
  box(c, LIFT_X + 58, 150, 12, 26, '#d9dde6', 3, 2); circ(c, LIFT_X + 64, 158, 3, '#ffb703'); circ(c, LIFT_X + 64, 168, 3, '#888');
}

function glassRoom(c, x0, x1, th, label, tint = '#bfe9ff') {
  box(c, x0, TOP, x1 - x0, WALL - TOP, mix(th.wall, '#ffffff', 0.25));
  box(c, x0, TOP, x1 - x0, WALL - TOP, vgrad(c, TOP, WALL, '#3a4a6a22', '#3a4a6a00'));
  box(c, x0, 150, x1 - x0, 72, '#00000010');
}
function glassFront(c, x0, x1, label, col) {
  // frame and sign only; panes stay clear
  c.fillStyle = '#d8f3ff26'; c.fillRect(x0, TOP, x1 - x0, 214);
  poly(c, [[x0 + 20, 238], [x0 + 70, TOP], [x0 + 96, TOP], [x0 + 46, 238]], '#ffffff22');
  poly(c, [[x1 - 90, 238], [x1 - 40, TOP], [x1 - 30, TOP], [x1 - 80, 238]], '#ffffff22');
  box(c, x0, 150, x1 - x0, 16, '#ffffff30');
  for (const x of [x0, x1]) box(c, x - 4, TOP, 8, 216, '#e9edf3', 0, 2);
  box(c, x0 - 4, TOP, x1 - x0 + 8, 8, '#e9edf3', 0, 2);
  c.font = `800 13px ${SANS}`; const w = c.measureText(label).width + 22;
  box(c, (x0 + x1) / 2 - w / 2, TOP + 8, w, 22, col, [0, 0, 6, 6], 2); text(c, label, (x0 + x1) / 2, TOP + 20, 13, '#fff');
}

const POSTERS = { eng: ['SHIP IT', 'then fix it in prod', '#264653', '#e9c46a'], fin: ['FISCAL ZEN', 'every cent accounted(ish)', '#2d4a2b', '#f2cc8f'], hr: ['WE’RE FAMILY', 'families restructure', '#9c4a1a', '#ffd166'], mkt: ['DISRUPT', 'the disruptors', '#5f0f40', '#fb8b24'], sales: ['HUSTLE', 'sleep is a churn risk', '#1d2d6b', '#ff6b6b'] };

function paintDept(c, f, r) {
  const D = DEPTS[floorDept(f)], th = THEMES[D.id], id = D.id;
  // department sign
  c.font = `22px ${DISPLAY}`; const label = D.name.toUpperCase(); const sw = c.measureText(label).width + 36;
  // back wall decor per dept
  const P = POSTERS[id];
  if (id === 'eng') {
    // pipes
    box(c, 170, 32, 668, 10, '#6d7f8a', 0, 2); for (let x = 240; x < 830; x += 150) box(c, x, 29, 10, 16, '#8796a0', 2, 2);
    // brick hints
    c.fillStyle = '#ffffff0c'; for (let y = 80; y < 220; y += 18) for (let x = 180 + ((y / 18) % 2) * 20; x < 830; x += 44) if (r.chance(0.5)) c.fillRect(x, y, 38, 13);
    // server racks behind desks
    for (const x of RACKS) { box(c, x, 104, 62, 118, '#232a36', 4, 3); for (let i = 0; i < 8; i++) { box(c, x + 7, 110 + i * 13.5, 48, 10, '#364152', 2); } }
    box(c, 520, 108, 96, 58, '#f4f4f0', 3, 2.5); line(c, [[530, 150], [552, 128], [570, 140], [604, 118]], '#e63946', 3); text(c, 'works on prod?', 568, 158, 9, '#333', { font: MONO, weight: 700 });
    // the furnace that heats the whole enterprise
    box(c, 318, 60, 22, 60, '#5a4a50', 0, 2.5); box(c, 296, 112, 110, 112, '#6a4a4a', [40, 40, 4, 4], 3); box(c, 290, 150, 122, 12, '#80605c', 3, 2.5);
    for (let i = 0; i < 5; i++) circ(c, 304 + i * 23, 156, 2.5, '#3a2a2a');
    circ(c, 378, 134, 10, '#f1e4c8', 2.5); line(c, [[378, 134], [384, 128]], '#e63946', 2.5);
  } else {
    poster(c, 462, 88, 72, 90, P[2], P[3], P[0], P[1]);
    if (id === 'fin') { cabinet(c, 716, 226, 4, '#8fa58a'); cabinet(c, 764, 226, 3, '#9db098'); for (let i = 0; i < 4; i++) box(c, 770 + (i % 2) * 3, 129 - i * 7, 34, 7, '#fffdf5', 1, 1.5); }
    if (id === 'hr') { // bunting and a sofa
      circ(c, 758, 122, 32, '#fff7e6', 3); c.save(); c.translate(758, 124); c.scale(2, 2); c.beginPath(); c.moveTo(0, 8); c.bezierCurveTo(-14, -2, -8, -14, 0, -6); c.bezierCurveTo(8, -14, 14, -2, 0, 8); c.fillStyle = '#ef6f6c'; c.fill(); c.restore();
      plant(c, 812, 228, 1.1, 1);
    }
    if (id === 'mkt') {
      circ(c, 758, 128, 42, '#ffd23f', 3); circ(c, 778, 114, 24, '#3bceac', 3); poly(c, [[722, 168], [762, 112], [800, 168]], '#ee4266', 3);
      c.fillStyle = '#ffffff55'; for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(200 + r.f() * 620, 70 + r.f() * 130, r.range(3, 9), 0, 7); c.fill(); }
    }
    if (id === 'sales') {
      box(c, 708, 88, 112, 84, '#fff', 3, 3); box(c, 708, 88, 112, 18, th.trim, 3, 2); text(c, 'LEADERBOARD', 764, 98, 10, '#fff', { weight: 900 });
      for (let i = 0; i < 4; i++) { box(c, 716, 114 + i * 13, 20, 7, '#99a'); box(c, 740, 114 + i * 13, 70 - i * 16, 7, i ? '#8fa3e8' : '#f2b705', 2); }
    }
  }
  // sign plate above the open plan
  const sx = 520;
  if (id !== 'eng') { box(c, sx - sw / 2, 42, sw, 34, th.trim, 6, 3); text(c, label, sx, 61, 22, '#fff', { font: DISPLAY }); }
  else { box(c, sx - sw / 2, 56, sw, 34, '#1d2a33', 5, 2.5, th.trim); text(c, label, sx, 75, 22, th.light, { font: DISPLAY }); }
  if (id === 'hr') for (let i = 0; i < 22; i++) { const x = 180 + i * 30; if (x > sx - sw / 2 - 26 && x < sx + sw / 2) continue; poly(c, [[x, 44], [x + 24, 44], [x + 12, 64]], ['#ef476f', '#ffd166', '#06d6a0', '#118ab2'][i % 4]); }
  coffeeMachine(c, SPOT.coffee, 232, false);

  // meeting room
  glassRoom(c, SPOT.roomL, SPOT.roomR, th);
  box(c, SPOT.roomL + 95, 70, 160, 92, '#2b2d3a', 5, 3); box(c, SPOT.roomL + 102, 77, 146, 78, '#f7f9fc', 2);
  // boss office
  box(c, SPOT.bossL, TOP, SPOT.bossR - SPOT.bossL, WALL - TOP, mix(th.wall2, th.trim, 0.18));
  shelf(c, 1530, 112, 76, 3, r, [th.trim, '#e9c46a', '#f4f1de', '#e76f51', '#264653']);
  if (id === 'eng') { box(c, 1410, 90, 84, 60, '#1d2a33', 4, 3); for (let i = 0; i < 6; i++) box(c, 1418, 98 + i * 8, r.int(20, 64), 4, ['#7CFC9A', '#8fd3ff', '#ffd166'][i % 3]); }
  // silo bay
  box(c, 1630, TOP, 350, WALL - TOP, mix(th.wall2, '#555566', 0.35));
  c.save(); c.beginPath(); c.rect(1630, 196, 350, 26); c.clip(); for (let x = 1600; x < 2000; x += 36) poly(c, [[x, 222], [x + 18, 222], [x + 40, 196], [x + 22, 196]], '#f2c14e'); c.restore();
  box(c, 1630, 196, 350, 26, '#00000022');
  silo(c, SPOT.silo + 20, 232, D);
  // keep-out sign
  box(c, 1650, 64, 96, 44, '#fffaf0', 4, 2.5); text(c, 'NEED TO', 1698, 78, 12, '#c1121f', { weight: 900 }); text(c, 'KNOW ONLY', 1698, 94, 12, '#c1121f', { weight: 900 });
}

function paintLobby(c, r) {
  const th = THEMES.lobby;
  // marble wall panels
  for (let x = 180; x < 830; x += 108) { box(c, x, 40, 100, 170, '#ffffff30', 2); }
  // revolving door
  box(c, 190, 70, 120, 164, '#6b4a3a', [50, 50, 0, 0], 3); box(c, 200, 82, 100, 152, vgrad(c, 82, 234, '#bfe6ff', '#fff3d1'), [44, 44, 0, 0], 2.5);
  // mammoth logo
  // reception
  box(c, 350, 40, 260, 66, '#7a2e2e', 8, 3); mammoth(c, 388, 74, 0.6, '#f2c14e'); text(c, 'MAMMOTH', 512, 64, 22, '#ffe9b0', { font: DISPLAY }); text(c, 'G L O B A L', 512, 90, 14, '#f2c14e', { weight: 900 });
  // kiosk
  box(c, 690, 150, 20, 84, '#555a6a', 2, 2.5); box(c, 664, 96, 72, 62, '#2f3140', 7, 3); box(c, 670, 102, 60, 48, '#e8f4ff', 3); text(c, 'WIKI', 700, 116, 15, '#1d4e89', { font: DISPLAY }); for (let i = 0; i < 3; i++) box(c, 678, 128 + i * 7, 44 - i * 10, 3, '#8aa');
  plant(c, 790, 230, 1.3, 0); plant(c, 610, 230, 0.9, 1);
  // cafeteria
  box(c, 975, TOP, 290, WALL - TOP, '#f6c177'); for (let x = 975; x < 1265; x += 24) for (let y = 130; y < 222; y += 24) if (((x - 975) / 24 + (y - 130) / 24) % 2 < 1) box(c, x, y, 24, 24, '#fff6');
  box(c, 1010, 44, 220, 62, '#2f3b35', 5, 4, '#8a5a3c'); text(c, 'CAFÉ SYNERGY', 1120, 62, 16, '#ffe9b0', { font: DISPLAY }); text(c, 'Soup of the day: Alignment', 1120, 82, 11, '#fff', { font: MONO, weight: 700 }); text(c, 'Free bananas (1)', 1120, 96, 11, '#ffd166', { font: MONO, weight: 700 });
  box(c, 990, 168, 260, 62, '#b5523b', 4, 3); box(c, 984, 160, 272, 12, '#f4ede1', 3, 2.5);
  for (let i = 0; i < 6; i++) circ(c, 1030 + i * 9, 154 - (i % 2) * 5, 7, '#ffd23f', 2);
  box(c, 1150, 132, 40, 28, '#cfd6de', 6, 2.5); box(c, 1205, 140, 30, 20, '#e76f51', 4, 2.5);
  // town hall stage
  box(c, 1275, TOP, 370, WALL - TOP, '#6d3b5e');
  for (let i = 0; i < 8; i++) box(c, 1275 + i * 46.25, TOP, 24, WALL - TOP, '#ffffff0d');
  box(c, 1320, 48, 280, 110, '#241a2e', 6, 4); text(c, 'ONE MAMMOTH', 1460, 88, 26, '#ffcf5c', { font: DISPLAY }); text(c, 'Many stakeholders. Infinite alignment.', 1460, 124, 14, '#f6d', { weight: 700 });
  box(c, 1275, 214, 370, 22, '#a0522d', 2, 2.5);
  // archive
  box(c, 1660, TOP, 320, WALL - TOP, '#b9a88f'); box(c, 1660, TOP, 320, WALL - TOP, vgrad(c, TOP, 222, '#3a2a1a66', '#3a2a1a11'));
  for (let s = 0; s < 3; s++) { const x = 1680 + s * 100; box(c, x, 70, 92, 160, '#6f6258', 2, 2.5); for (let j = 0; j < 4; j++) { box(c, x + 4, 106 + j * 40, 84, 5, '#4d433c'); for (let k = 0; k < 2; k++) { const bx = x + 8 + k * 40, by = 78 + j * 40; if (r.chance(0.15)) continue; box(c, bx, by, 36, 28, r.pick(['#d8b98a', '#c9a877', '#e3cba3']), 2, 2); box(c, bx + 10, by + 8, 16, 8, '#fff', 1); } } }
  box(c, 1740, 34, 160, 28, '#4d433c', 4, 2.5); text(c, 'THE ARCHIVE', 1820, 49, 16, '#f1dfc0', { font: DISPLAY });
}
export function mammoth(c, x, y, s, col, ink = INK) {
  c.save(); c.translate(x, y); c.scale(s, s); c.lineJoin = 'round';
  c.beginPath(); c.moveTo(-34, 30); c.lineTo(-34, 0); c.bezierCurveTo(-36, -34, 0, -44, 14, -34); c.bezierCurveTo(34, -40, 44, -18, 40, 0); c.bezierCurveTo(40, 14, 44, 26, 50, 30); c.lineTo(40, 34); c.bezierCurveTo(32, 26, 30, 16, 28, 10); c.lineTo(22, 12); c.lineTo(22, 30); c.lineTo(8, 30); c.lineTo(8, 16); c.lineTo(-14, 16); c.lineTo(-14, 30); c.closePath();
  c.fillStyle = col; c.fill(); c.lineWidth = 4; c.strokeStyle = ink; c.stroke();
  c.beginPath(); c.moveTo(24, 6); c.quadraticCurveTo(30, 26, 52, 20); c.lineWidth = 9; c.strokeStyle = ink; c.lineCap = 'round'; c.stroke(); c.lineWidth = 5; c.strokeStyle = '#fffaf0'; c.stroke();
  circ(c, 26, -14, 3.5, ink); c.beginPath(); c.ellipse(6, -10, 8, 12, 0.2, 0, 7); c.fillStyle = '#0003'; c.fill();
  c.restore();
}
function paintExec(c, r) {
  const th = THEMES.exec;
  for (let x = 180; x < 1980; x += 60) box(c, x, TOP, 2, 200, '#e8b84a22');
  box(c, 170, 196, 1810, 26, '#3a2033'); box(c, 170, 194, 1810, 4, th.trim);
  coffeeMachine(c, SPOT.coffee, 232, true);
  // boardroom
  box(c, SPOT.roomL, TOP, SPOT.roomR - SPOT.roomL, WALL - TOP, '#3d2a45');
  box(c, SPOT.roomL + 85, 66, 180, 100, '#c9a24a', 5, 3); box(c, SPOT.roomL + 92, 73, 166, 86, '#1e1b2e', 2);
  plant(c, 1400, 230, 1.3, 1); plant(c, 1950, 230, 1.2, 0); plant(c, 560, 228, 1, 1);
  // a suspiciously expensive rug and a putting green
  c.fillStyle = '#3f8f55'; c.beginPath(); c.ellipse(1500, 246, 90, 12, 0, 0, 7); c.fill(); circ(c, 1540, 246, 5, INK); line(c, [[1540, 246], [1540, 196]], '#eee', 3); poly(c, [[1540, 196], [1562, 204], [1540, 212]], '#e63946', 2);
}

export function paintFloor(f, scale = 1) {
  const cv = document.createElement('canvas'); cv.width = Math.ceil(W * scale); cv.height = Math.ceil(FH * scale);
  const c = cv.getContext('2d'); c.scale(scale, scale);
  const id = themeOf(f), th = THEMES[id], r = makeRng(f * 977 + 13);
  c.fillStyle = vgrad(c, TOP, WALL, th.wall, th.wall2); c.fillRect(0, 0, W, FH);
  box(c, 0, 176, W, 46, '#00000012'); box(c, 0, 174, W, 4, '#ffffff30');
  // floor
  c.fillStyle = vgrad(c, WALL, FH, th.floor2, th.floor); c.fillRect(0, WALL, W, FH - WALL);
  c.strokeStyle = '#00000018'; c.lineWidth = 2; c.beginPath(); for (let x = -400; x < W + 400; x += 70) { c.moveTo(x, WALL); c.lineTo(x + (x - W / 2) * 0.12, FH); } c.moveTo(0, 238); c.lineTo(W, 238); c.stroke();
  box(c, 0, WALL - 5, W, 7, shade(th.wall2, -0.3));
  if (f === LOBBY) paintLobby(c, r); else if (f === EXEC) paintExec(c, r); else paintDept(c, f, r);
  // cut windows
  for (const [x, y, w, h] of windowsOf(f)) {
    box(c, x - 7, y - 7, w + 14, h + 14, f === EXEC ? '#c9a24a' : '#f7f3ea', 4, 2.5);
    c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fillRect(x, y, w, h); c.restore();
    c.fillStyle = '#bfe3ff22'; c.fillRect(x, y, w, h);
    const n = Math.max(1, Math.round(w / 110)); c.fillStyle = f === EXEC ? '#c9a24a' : '#f7f3ea';
    for (let i = 1; i <= n; i++) if (n > 1 ? i < n : true) c.fillRect(x + (w * i) / (n > 1 ? n : 2) - 3, y, 6, h);
    poly(c, [[x + 10, y + h], [x + 40, y], [x + 58, y], [x + 28, y + h]], '#ffffff26');
    box(c, x - 11, y + h + 5, w + 22, 7, f === EXEC ? '#a8843a' : '#e2d9c8', 2, 2);
  }
  if (f === EXEC) { // furniture in front of the glass
    box(c, 1585, 70, 96, 116, '#c9a24a', 4, 3); box(c, 1593, 78, 80, 100, '#2f4858'); mammoth(c, 1630, 128, 0.8, '#e8b84a'); text(c, 'FOUNDER', 1633, 168, 10, '#e8b84a', { weight: 900 });
    text(c, 'EXECUTIVE SUITE', 555, 46, 17, '#ffd98a', { font: DISPLAY });
  }
  stairs(c, th); liftFrame(c, th, f);
  // ceiling shadow + slab
  c.fillStyle = vgrad(c, TOP, TOP + 40, '#00000055', '#00000000'); c.fillRect(0, TOP, W, 40);
  box(c, 0, 0, W, TOP, '#3a3142'); box(c, 0, 0, W, 5, '#574b60'); box(c, 0, TOP - 5, W, 5, '#251e2b');
  // side walls
  box(c, 0, 0, 20, FH, '#3a3142'); box(c, W - 20, 0, 20, FH, '#3a3142'); box(c, 16, TOP, 4, FH - TOP, '#251e2b'); box(c, W - 20, TOP, 4, FH - TOP, '#251e2b');
  return cv;
}

// Foreground frames drawn over characters'... kept behind for clarity, drawn right after the background.
export function paintFront(c, f) {
  const id = themeOf(f), th = THEMES[id];
  if (f === LOBBY) return;
  const D = DEPTS[floorDept(f)];
  glassFront(c, SPOT.roomL, SPOT.roomR, f === EXEC ? 'THE BOARDROOM' : `ROOM: ${D.room.toUpperCase()}`, f === EXEC ? '#a8843a' : D.dark);
}
export { plant, cabinet };
