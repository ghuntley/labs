// Desert Valley Medical. Exam room x -3..3, z -3..3; corridor z 3.2..6.4 running east to x 36.
import { place } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import * as D from '../arch/dress.js';
import { text, HAND } from '../arch/art.js';
import { HALL } from '../places.js';

const PI = Math.PI;
const GAS = ['#2a9a50', '#e0c020', '#f0f0f0', '#2a2a2a', '#c02a2a', '#2a6ac0'];

export const build = place(async k => {
  const H = 3, r = k.rand, A = k.atlas;
  const wall = k.m('drywall', '#b8c8cc', { dirt: 0.6, wear: 0.8 }), teal = k.m('drywall', '#24586a', { dirt: 0.7 }), tealD = k.m('painted_metal', '#24586a', { wear: 1.2 }), trim = k.m('brushed_metal');
  const floor = k.m('terrazzo', '#a8b4b6', { rough: 0.18, scale: 0.6, seams: false, recolor: 1, dirt: 0.6 }), ceil = k.m('ceiling_tile', '#c8d0d2', { dirt: 0.5, relief: false });
  const white = k.c('#dfe6e8'), cab = k.m('plastic', '#cfd8da', { wear: 0.25, dirt: 0.3, imperfections: 0.4 }), steel = k.c('#b4bcc0', 'metal'), dark = k.c('#2a3036'), grey = k.c('#8a989e');
  const O = { floor, ceil, base: k.c('#3a4a52'), bh: 0.12, frame: tealD, t: 0.1, fo: { d: 0.2 } };

  // ---------------------------------------------------------------- equipment
  const cable = (pts, col = '#22262a', rad = 0.007) => { if (!k.lo) k.tube(k.c(col), pts, rad, { smooth: 8, seg: 3 }); };
  const coil = (x, y, z, len = 0.5, col = '#22262a') => { if (k.lo) return; k.tube(k.c(col), Array.from({ length: 40 }, (_, i) => [x + Math.cos(i * 0.9) * 0.02, y - len * i / 40, z + Math.sin(i * 0.9) * 0.02]), 0.005, { seg: 3 }); };
  const vitals = (x, y, z, s = 1) => k.at(x, y, z, 0, () => {
    k.box(white, 0.46, 0.36, 0.16, 0, 0, 0, 0.02); k.box(dark, 0.42, 0.3, 0.01, 0, 0.03, 0.08, 0);
    k.pic(A.screen('vitals'), 0.36, 0.25, -0.02, 0.19, 0.087, 0, { glow: 1.5 });
    k.tube(grey, [[-0.15, 0.36, 0], [-0.15, 0.42, 0], [0.15, 0.42, 0], [0.15, 0.36, 0]], 0.012, { seg: 4 });
    k.ball(k.glow('#40ff80', 3), 0.012, 0.19, 0.3, 0.09, null, 5); k.cyl(grey, 0.02, 0.02, 0.19, 0.1, 0.085, { rx: PI / 2, seg: 8 });
  }, s);
  const device = (w, h, d, x, y, z, i = 0, col = '#d8dee0') => { k.box(k.c(col), w, h, d, x, y, z, 0.012); k.pic(D.cell(k, 'keys', i % 4), w * 0.8, h * 0.75, x, y + h / 2, z + d / 2 + 0.003, 0, { glow: 0.75 }); };
  const casters = (w, d) => { for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl(dark, 0.05, 0.03, a * w / 2 + 0.015, 0.05, b * d / 2, { rz: PI / 2, seg: 8 }); };
  // rolling monitor stand
  const stand = (x, z, ry) => k.at(x, 0, z, ry, () => {
    for (let i = 0; i < 5; i++) { const a = i * 1.2566; k.rod(steel, [0, 0.1, 0], [Math.sin(a) * 0.28, 0.06, Math.cos(a) * 0.28], 0.015, 4); k.ball(dark, 0.035, Math.sin(a) * 0.28, 0.035, Math.cos(a) * 0.28, null, 6); }
    k.cyl(steel, 0.02, 1.25, 0, 0.08, 0, { seg: 6 }); k.box(grey, 0.4, 0.03, 0.3, 0, 1.3, 0, 0); vitals(0, 1.33, 0, 0.9);
    k.box(steel, 0.3, 0.14, 0.2, 0, 0.95, 0.12, 0); k.box(k.c('#2a4a7a', 'cloth'), 0.2, 0.1, 0.12, 0, 1.02, 0.12, 0.02);
    cable([[0.15, 1.4, 0.05], [0.25, 1.0, 0.15], [0.1, 0.7, 0.1], [0.05, 1.05, 0.15]]); cable([[-0.15, 1.4, 0.05], [-0.22, 0.9, 0.1], [-0.05, 1.0, 0.15]], '#c8c8c8');
    k.ao(0, 0, 0.5, 0.5, 0.35);
  });
  // crash cart or supply trolley
  const trolley = (x, z, ry, col = '#b8322a', i = 0) => k.at(x, 0, z, ry, () => {
    const body = k.c(col, 'gloss'); casters(0.6, 0.4);
    k.box(body, 0.72, 0.82, 0.5, 0, 0.12, 0, 0.015); k.box(grey, 0.76, 0.04, 0.54, 0, 0.94, 0, 0.01);
    for (const s of [-1, 1]) k.box(grey, 0.76, 0.05, 0.02, 0, 0.98, s * 0.26, 0);
    [0.22, 0.16, 0.12, 0.12, 0.12].reduce((y, h, j) => { k.box(k.c(i % 2 ? GAS[j] : '#c8ccd0'), 0.66, h - 0.015, 0.02, 0, y, 0.255, 0); k.box(steel, 0.4, 0.02, 0.03, 0, y + h - 0.05, 0.275, 0); k.box(white, 0.12, 0.035, 0.004, -0.2, y + 0.03, 0.267, 0); return y + h; }, 0.15);
    k.tube(steel, [[0.36, 0.85, -0.2], [0.44, 0.88, -0.2], [0.44, 0.88, 0.2], [0.36, 0.85, 0.2]], 0.014, { seg: 4 });
    if (i % 2 === 0) { device(0.36, 0.26, 0.26, -0.12, 0.98, -0.05, i, '#d8b030'); D.carton(k, 0.22, 0.98, 0.05, 0.2, 0.1, 0.13, i); k.cyl(k.c('#2a8a50', 'gloss'), 0.06, 0.7, -0.44, 0.2, 0, { seg: 10 }); k.cyl(steel, 0.025, 0.1, -0.44, 0.9, 0, { seg: 6 }); }
    else { D.top(k, 'clinic', 0, 0.98, 0, 0.66, 0.4, { gap: 0.24, fill: 1 }); k.box(k.c('#c82a2a', 'gloss'), 0.14, 0.3, 0.26, -0.44, 0.55, 0, 0.01); }
    k.ao(0, 0, 0.75, 0.5, 0.45);
  });
  const iv = (x, z, ry = 0) => k.at(x, 0, z, ry, () => {
    if (!k.piece('ivpole', 0, 0, 0, 0, { glass: k.c('#d8e8f0', 'gloss') })) k.cyl(steel, 0.012, 1.95, 0, 0, 0, { seg: 5 });
    k.box(k.c('#e8e0b0', 'gloss'), 0.1, 0.18, 0.04, -0.12, 1.72, 0, 0.015);
    device(0.16, 0.2, 0.12, 0, 1.15, 0.06, 1); device(0.16, 0.14, 0.12, 0, 0.98, 0.06, 2);
    cable([[0.12, 1.7, 0], [0.1, 1.5, 0.08], [0.05, 1.35, 0.1]], '#d8e0e4', 0.004); cable([[-0.12, 1.72, 0], [-0.1, 1.4, 0.1], [-0.04, 1.12, 0.1]], '#d8e0e4', 0.004);
  });
  const mayo = (x, z, ry) => k.at(x, 0, z, ry, () => {
    k.box(steel, 0.5, 0.03, 0.04, 0, 0.05, -0.2, 0); for (const s of [-1, 1]) k.box(steel, 0.04, 0.03, 0.45, s * 0.25, 0.05, 0, 0);
    k.box(steel, 0.04, 0.95, 0.04, 0, 0.05, -0.2, 0); D.tray(k, 0, 1.0, 0, 0.55, 0.4); k.box(k.c('#5a8ab0', 'cloth'), 0.5, 0.005, 0.36, 0, 1.011, 0, 0);
    D.jar(k, -0.15, 1.015, -0.05, '#e8f0f0', 0.8); for (let i = 0; i < 3; i++) k.box(white, 0.08, 0.02, 0.08, 0.02 + i * 0.07, 1.016, 0.06 - i * 0.05, { ry: i, b: 0 }); k.cyl(k.c('#e8e8e8'), 0.03, 0.1, 0.15, 1.045, -0.1, { rz: PI / 2, seg: 8 });
  });
  const workstation = (x, z, ry) => k.at(x, 0, z, ry, () => { // computer on wheels
    casters(0.45, 0.4); k.box(grey, 0.55, 0.06, 0.5, 0, 0.1, 0, 0.01); k.box(white, 0.14, 0.9, 0.14, 0, 0.15, -0.1, 0.01); k.box(white, 0.4, 0.3, 0.3, 0, 0.6, 0, 0.01);
    k.box(grey, 0.65, 0.03, 0.5, 0, 1.02, 0.05, 0.01); D.keyboard(k, -0.05, 1.05, 0.15); F.monitor(k, 0, 1.08, -0.12); k.ao(0, 0, 0.6, 0.5, 0.4);
  });
  const tanks = (x, z) => { for (let i = 0; i < 3; i++) { const px = x + (i - 1) * 0.17; k.cyl(k.c(i === 1 ? '#c8c8c0' : '#2a8a50', 'gloss'), 0.07, 0.8, px, 0.1, z, { seg: 10 }); k.ball(k.c('#2a8a50', 'gloss'), 0.07, px, 0.9, z, [1, 0.7, 1], 8); k.cyl(steel, 0.02, 0.12, px, 0.93, z, { seg: 6 }); k.pic(D.cell(k, 'gauge', i), 0.06, 0.06, px, 1.05, z + 0.03); } k.box(steel, 0.56, 0.04, 0.24, x, 0.06, z, 0); k.box(steel, 0.56, 0.04, 0.03, x, 0.7, z - 0.1, 0); for (const s of [-0.27, 0.27]) k.box(steel, 0.03, 1.0, 0.03, x + s, 0.06, z - 0.1, 0); };
  const hamper = (x, z, col = '#4a7aa0') => { for (const a of [-0.22, 0.22]) for (const b of [-0.22, 0.22]) k.rod(steel, [x + a, 0.05, z + b], [x + a, 0.9, z + b], 0.012, 4); k.cyl(k.c(col, 'cloth'), 0.2, 0.7, x, 0.2, z, { r2: 0.26, seg: 10 }); k.cyl(white, 0.27, 0.03, x, 0.9, z, { seg: 10 }); };
  const pedalBin = (x, z, col = '#c8ccd0') => { k.box(k.c(col), 0.36, 0.6, 0.32, x, 0, z, 0.02); k.box(k.c(col === '#c8ccd0' ? '#5a6a72' : '#e8e8e8'), 0.38, 0.04, 0.34, x, 0.6, z, 0.01); k.box(dark, 0.14, 0.03, 0.08, x, 0.03, z + 0.19, 0); };

  // wall fittings
  const headwall = (w, o = {}) => {
    k.box(k.c('#9aa8ae'), w, 0.5, 0.06, 0, 1.25, 0.03, 0.01); k.box(white, w - 0.04, 0.2, 0.03, 0, 1.5, 0.07, 0.005); k.box(steel, w, 0.04, 0.1, 0, 1.22, 0.05, 0.005); k.box(steel, w, 0.04, 0.1, 0, 1.76, 0.05, 0.005);
    const n = Math.floor(w / 0.2);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * w / n, col = GAS[i % 6];
      if (i % 3 === 2) { k.box(k.c(i % 2 ? '#c02a2a' : '#f4f4f0'), 0.08, 0.12, 0.015, x, 1.54, 0.09, 0); for (const d of [0.03, 0.07]) k.box(dark, 0.03, 0.02, 0.005, x, 1.54 + d, 0.099, 0); continue; }
      k.box(k.c(col, 'gloss'), 0.11, 0.11, 0.02, x, 1.545, 0.09, 0.005); k.cyl(steel, 0.03, 0.04, x, 1.6, 0.1, { rx: PI / 2, seg: 8 });
      if (i % 4 === 0) { k.cyl(k.c('#d8e8e8', 'gloss'), 0.018, 0.16, x, 1.56, 0.17, { seg: 6 }); k.cyl(k.c('#2a9a50'), 0.022, 0.03, x, 1.72, 0.17, { seg: 6 }); k.cyl(k.c('#c8e0f0', 'gloss'), 0.035, 0.12, x, 1.42, 0.17, { seg: 8 }); cable([[x, 1.45, 0.2], [x + 0.1, 1.1, 0.3], [x + 0.3, 0.9, 0.5]], '#a8d8b8', 0.006); }
      if (i % 4 === 1) { k.box(white, 0.08, 0.1, 0.08, x, 1.55, 0.16, 0.01); k.pic(D.cell(k, 'gauge', i % 3), 0.07, 0.07, x, 1.6, 0.202); k.cyl(k.c('#c8dce8', 'gloss'), 0.06, 0.24, x, 1.0, 0.16, { seg: 10 }); k.cyl(k.c('#2a6ac0'), 0.065, 0.03, x, 1.24, 0.16, { seg: 10 }); cable([[x, 1.55, 0.17], [x + 0.08, 1.4, 0.22], [x, 1.27, 0.17]], '#e0e8ec', 0.008); }
    }
    for (let i = 0; i < n; i += 2) k.box(k.c(['#e8e8e8', '#d8a020', '#c02a2a'][i % 3]), 0.07, 0.07, 0.02, -w / 2 + (i + 0.5) * w / n, 1.36, 0.07, 0);
    // bed light
    k.box(white, w * 0.7, 0.1, 0.16, 0, 2.05, 0.08, 0.02); k.box(k.glow('#d8f0ff', 1.6), w * 0.66, 0.02, 0.1, 0, 2.035, 0.09, 0);
    A.halo(0, 1.6, 0.012, w, 1.0, '#bfe4ff', 0.25, 0, 0, 13);
    if (o.monitor !== false) { const x = o.mx ?? w / 2 - 0.3; k.box(steel, 0.08, 0.5, 0.06, x, 1.8, 0.03, 0); k.rod(steel, [x, 2.2, 0.05], [x - 0.1, 2.25, 0.4], 0.025); k.at(x - 0.1, 2.2, 0.45, o.turn ?? -0.3, () => vitals(0, 0, 0, 1.15)); cable([[x, 2.2, 0.4], [x + 0.1, 1.7, 0.3], [x - 0.2, 1.3, 0.15]]); cable([[x - 0.2, 2.2, 0.4], [x - 0.3, 1.5, 0.35], [x - 0.5, 1.0, 0.6]], '#d0d0d0'); }
  };
  const gloves = (x, y) => { k.box(steel, 0.8, 0.02, 0.12, x, y, 0.06, 0); k.box(steel, 0.8, 0.02, 0.02, x, y + 0.1, 0.12, 0); for (let i = 0; i < 3; i++) { D.carton(k, x - 0.26 + i * 0.26, y + 0.02, 0.06, 0.24, 0.13, 0.1, [0, 4, 2][i]); k.ball(k.c(['#6a8ad8', '#9a7ad0', '#e8e8e0'][i]), 0.03, x - 0.26 + i * 0.26, y + 0.16, 0.07, [1.4, 0.7, 1], 6); } };
  const sharps = (x, y) => { k.box(k.c('#c8201a', 'gloss'), 0.28, 0.34, 0.16, x, y, 0.09, 0.015); k.box(k.c('#e8e8e0', 'gloss'), 0.3, 0.08, 0.18, x, y + 0.34, 0.09, 0.015); k.pic(A.sign('SHARPS', { w: 96, h: 48, bg: '#f0c020', fg: '#111111' }), 0.16, 0.08, x, y + 0.18, 0.172); };
  const diag = (x, y) => { // diagnostic station
    k.box(white, 0.5, 0.22, 0.08, x, y, 0.04, 0.015); k.pic(D.cell(k, 'gauge', 1), 0.15, 0.15, x - 0.14, y + 0.11, 0.083);
    for (const d of [0.05, 0.16]) { k.cyl(dark, 0.018, 0.14, x + d, y - 0.02, 0.11, { seg: 6 }); k.box(dark, 0.04, 0.04, 0.06, x + d, y + 0.12, 0.12, 0); coil(x + d, y - 0.02, 0.11, 0.45); }
    k.box(k.c('#2a4a7a', 'cloth'), 0.16, 0.24, 0.06, x - 0.14, y - 0.32, 0.06, 0.02); cable([[x - 0.14, y, 0.06], [x - 0.2, y - 0.2, 0.1], [x - 0.14, y - 0.1, 0.08]]);
  };
  const chartRack = (x, y, n = 3) => { for (let i = 0; i < n; i++) { const px = x + (i - (n - 1) / 2) * 0.3; k.box(k.c('#7a8a94'), 0.27, 0.22, 0.06, px, y, 0.03, 0.005); k.box(k.c(['#d8c080', '#c85a4a', '#5a8ac0', '#e8e8e0'][i % 4], 'matte'), 0.23, 0.3, 0.03, px, y + 0.03, 0.035, 0); } };
  const bumper = (x0, x1) => { D.handrail(k, x0, x1, 0.92, { flat: true, m: k.c('#7d9098'), bracket: steel, d: 0.07, h: 0.14 }); k.box(k.c('#6a7c84'), x1 - x0, 0.2, 0.015, (x0 + x1) / 2, 0.3, 0.008, 0); };
  const xray = A.cell('xray', 256, 160, (c, w, h) => {
    c.fillStyle = '#e8f4ff'; c.fillRect(0, 0, w, h);
    for (const ox of [14, 134]) { c.fillStyle = '#0c1218'; c.fillRect(ox, 10, 108, 140); }
    c.strokeStyle = 'rgba(220,230,240,.75)'; c.lineWidth = 5; c.beginPath(); c.moveTo(68, 20); c.lineTo(68, 140); c.stroke(); c.lineWidth = 3;
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(68, 36 + i * 12); c.quadraticCurveTo(68 + s * 44, 26 + i * 12, 68 + s * 40, 52 + i * 12); c.stroke(); }
    c.fillStyle = 'rgba(220,230,240,.8)'; c.fillRect(182, 20, 12, 55); c.fillRect(182, 88, 10, 52); c.beginPath(); c.arc(188, 76, 12, 0, 7); c.arc(187, 90, 10, 0, 7); c.fill();
  });
  const lightbox = (x, y) => { k.box(white, 1.0, 0.66, 0.08, x, y - 0.33, 0.04, 0.01); k.pic(xray, 0.92, 0.58, x, y, 0.083, 0, { glow: 1.25 }); };
  const info = (i) => A.cell('info' + i, 160, 208, (c, w, h, q) => {
    const [bg, fg, t, s] = [['#e8f2f4', '#1a6a7a', 'STOP', 'INFECTION'], ['#f4f0e4', '#b03a2a', 'FALL', 'RISK'], ['#1a4a7a', '#ffffff', 'VISITING', 'HOURS 9–8'], ['#eef4ea', '#2a7a4a', 'YOUR', 'RIGHTS']][i % 4];
    c.fillStyle = bg; c.fillRect(0, 0, w, h); text(c, t, w / 2, 34, 34, fg, { max: w - 20, w: 900 }); text(c, s, w / 2, 66, 20, fg, { max: w - 20 });
    c.strokeStyle = fg; c.lineWidth = 8; c.beginPath(); c.arc(w / 2, 118, 28, 0, 7); c.stroke(); c.fillStyle = fg; c.fillRect(w / 2 - 5, 100, 10, 36); c.fillRect(w / 2 - 18, 113, 36, 10);
    for (let j = 0; j < 4; j++) c.fillRect(20, 160 + j * 10, 60 + q() * 60, 4);
  });
  const patient = A.cell('patient', 320, 200, (c, w, h, q) => {
    c.fillStyle = '#f4f6f6'; c.fillRect(0, 0, w, h); c.fillStyle = '#24586a'; c.fillRect(0, 0, w, 34); text(c, 'ROOM 4   PATIENT CARE', w / 2, 18, 20, '#fff');
    ['Nurse: Dana', 'Doctor: Valsh', 'Goal: go home', 'Diet: soft'].forEach((t, i) => text(c, t, 16, 60 + i * 34, 22, i % 2 ? '#b02a2a' : '#2040a0', { a: 'left', f: HAND }));
    c.strokeStyle = '#2040a0'; c.lineWidth = 3; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(250 + (i % 2) * 40, 80 + (i >> 1) * 50, 15, 0, 7); c.stroke(); c.beginPath(); c.arc(250 + (i % 2) * 40, 82 + (i >> 1) * 50, 8, 0.2 + i, 2.9 + i); c.stroke(); }
  });
  const tag = (s, w, h, x, y, o = {}) => D.plaque(k, s, w, h, x, y, { bg: '#24586a', fg: '#ffffff', ...o });

  // ---------------------------------------------------------------- exam room
  k.room(wall, -3, -3, 3, 3, H, { ...O, n: teal, e: teal, doors: [{ side: 's', at: 1.5, w: 1.4, h: 2.3 }] });
  k.floor(floor, 0.8, 3, 2.2, 3.2);
  k.floor(k.c('#5a7a86', 'gloss'), -3, -3, 3, -2.7, 0.003); k.floor(k.c('#5a7a86', 'gloss'), -3, -3, -2.7, 3, 0.003);
  D.wearRoom(k, -3, -3, 3, 3, H, 0.9);

  // bed with raised head, rails and an overbed table
  F.put(k, 'hbed', -1.6, -1.6, 0, { accent: k.c('#b8c4ca'), accent2: k.m('fabric', '#6a8aa4') });
  k.at(-1.6, 0, -1.6, 0, () => {
    k.at(0, 0.78, -0.72, 0, () => { k.soft(k.c('#eef2f4', 'cloth'), 0.86, 0.14, 0.7, 0, 0, 0, 0.05); k.soft(k.c('#f8fafa', 'cloth'), 0.6, 0.14, 0.36, 0, 0.13, -0.12, 0.06); }, 1, 0.6);
    D.folded(k, -0.1, 0.75, 0.75, 2, ['#d8c8a0', '#8aa8b8'], 0.6, 0.35);
    for (const s of [-1, 1]) { k.box(k.c('#b8c4ca'), 0.04, 0.2, 0.5, s * 0.52, 0.72, 0.55, 0.015); if (s > 0) k.pic(D.cell(k, 'keys', 2), 0.16, 0.1, 0.545, 0.83, -0.3, PI / 2); }
    k.at(0, 0.62, 1.08, 0, () => { k.box(k.c('#8a6a48'), 0.24, 0.32, 0.01, 0, 0, 0, 0); k.pic(D.cell(k, 'chart', 0), 0.2, 0.26, 0, 0.15, 0.007); });
    k.box(dark, 0.6, 0.3, 1.2, 0, 0.15, 0, 0.02);
  });
  k.at(-2.6, 0, -1.6, 0, () => { k.box(cab, 0.45, 0.8, 0.45, 0, 0, 0, 0.01); for (const y of [0.3, 0.55]) k.box(steel, 0.02, 0.02, 0.2, 0.23, y, 0, 0); k.cyl(k.c('#d8a0a8', 'gloss'), 0.06, 0.2, -0.08, 0.8, -0.1, { seg: 10 }); D.drink(k, 0.1, 0.8, -0.1, '#e0c080'); D.tissues(k, 0, 0.8, 0.1, 1.4); });
  iv(-0.85, -2.6, 0.4); stand(-2.6, -2.55, 0.7);
  k.on('n', -3, -1.6, () => { headwall(2.5, { mx: 0.85 }); diag(-1.0, 2.25); k.box(steel, 0.05, 1.0, 0.05, -0.6, 1.8, 0.03, 0); k.box(steel, 0.05, 1.0, 0.05, 0.3, 1.8, 0.03, 0); tag('BAY 4', 0.5, 0.18, -0.15, 2.55); });
  // sink and supplies
  k.on('n', -3, 1.25, () => {
    F.counter(k, 1.5, 0, { h: 0.9, d: 0.55, body: cab, top: k.c('#7a9098', 'gloss'), handle: steel });
    k.box(k.m('tile_white', '#c8d8dc'), 1.5, 0.6, 0.01, 0, 0.9, 0.005, 0);
    k.box(steel, 0.5, 0.012, 0.36, -0.3, 0.9, 0.3, 0); k.box(k.c('#5a6468', 'metal'), 0.42, 0.004, 0.28, -0.3, 0.911, 0.3, 0);
    k.tube(k.m('chrome'), [[-0.3, 0.9, 0.08], [-0.3, 1.2, 0.08], [-0.3, 1.25, 0.18], [-0.3, 1.15, 0.26]], 0.013, { smooth: 8 });
    for (const s of [-1, 1]) k.box(steel, 0.12, 0.015, 0.02, -0.3 + s * 0.1, 0.98, 0.09, 0);
    D.top(k, 'clinic', 0.38, 0.9, 0.28, 0.7, 0.4, { gap: 0.23, fill: 1 }); D.pumpBottle(k, -0.65, 0.9, 0.15);
    k.box(white, 0.32, 0.4, 0.14, -0.5, 1.55, 0.07, 0.02); k.box(k.c('#c8b898', 'matte'), 0.2, 0.08, 0.01, -0.5, 1.48, 0.1, 0);
    D.dispenser(k, -0.15, 1.55); gloves(0.35, 1.62); 
    // upper cabinets, one glazed
    k.box(cab, 1.5, 0.6, 0.35, 0, 2.05, 0.175, 0.008);
    for (let i = 0; i < 3; i++) { const x = -0.5 + i * 0.5; k.box(cab, 0.48, 0.57, 0.02, x, 2.065, 0.36, 0.005); k.box(steel, 0.015, 0.12, 0.02, x + 0.18, 2.1, 0.38, 0); }
    k.pic(A.shelf('files'), 0.4, 0.2, 0, 2.25, 0.372); k.pic(A.shelf('files'), 0.4, 0.2, 0, 2.47, 0.372);
    k.box(k.glow('#d8f0ff', 1.4), 1.3, 0.015, 0.04, 0, 2.035, 0.25, 0);
    for (let i = 0; i < 4; i++) D.carton(k, -0.5 + i * 0.33, 2.65, 0.18, 0.3, 0.2, 0.28, i);
  });
  k.on('n', -3, 2.5, () => { sharps(0, 1.15); k.pic(info(0), 0.42, 0.55, 0, 1.95, 0.01); D.notices(k, 0, 2.5, 2); });
  k.on('n', -3, 0.1, () => { D.dispenser(k, 0, 1.2, '#e8ecec'); chartRack(0, 1.7, 1); D.lightSwitch(k, 0, 0.95, 2); });
  pedalBin(2.6, -2.7, '#b82a24');

  // west wall: window with blinds, visitor chairs
  k.on('w', -3, -1.3, () => {
    F.fakeWin(k, 0, 1.0, 2.0, 1.5, { k: 1.5, col: '#cfe6ff', frame: tealD });
    k.at(0, 0, 0.12, 0, () => F.blinds(k, 2.0, 1.5, 0, 1.0, { vertical: true, open: 1.05, m: k.c('#c8d4d8') }));
    k.box(white, 2.2, 0.08, 0.16, 0, 2.5, 0.1, 0.01); k.box(white, 2.2, 0.04, 0.2, 0, 0.94, 0.1, 0.01);
    D.budVase(k, -0.6, 0.98, 0.12, '#f0c040'); k.box(k.c('#e8a0b0', 'matte'), 0.12, 0.16, 0.01, -0.35, 0.98, 0.12, { ry: 0.3, b: 0 }); D.succulent(k, 0.7, 0.98, 0.12);
    bumper(-1.6, 1.3);
  });
  k.on('w', -3, 0.45, () => { F.board(k, patient, 1.0, 0.62, 0, 1.75); D.outlet(k, 0.3); });
  F.put(k, 'dchair', -2.65, 0.45, PI / 2, { cloth: k.m('fabric', '#2f5f78'), wood: steel });
  k.soft(k.c('#6a5a48', 'cloth'), 0.4, 0.12, 0.36, -2.65, 0.47, 0.45, 0.04);
  // supply shelving
  k.on('w', -3, 1.9, () => {
    for (const s of [-0.7, 0.7]) for (const z of [0.04, 0.44]) k.box(steel, 0.025, 2.0, 0.025, s, 0, z, 0);
    for (let j = 0; j < 5; j++) {
      const y = 0.15 + j * 0.44; k.box(steel, 1.42, 0.02, 0.42, 0, y, 0.24, 0);
      for (let i = 0; i < 4; i++) {
        const x = -0.52 + i * 0.35, t = (i + j * 2) % 5;
        if (t === 0 || t === 3) D.folded(k, x, y + 0.02, 0.24, 4, [['#a8c8d8', '#e8eef0', '#b8d0c0'][i % 3]], 0.3, 0.3);
        else if (t === 1) { k.box(k.c(['#3a7ab0', '#d8a030', '#c84a4a'][j % 3], 'gloss'), 0.3, 0.18, 0.36, x, y + 0.02, 0.24, 0.01); k.box(white, 0.14, 0.06, 0.004, x, y + 0.08, 0.422, 0); }
        else if (t === 2) { D.carton(k, x, y + 0.02, 0.26, 0.3, 0.14, 0.3, i + j); D.carton(k, x, y + 0.16, 0.26, 0.26, 0.12, 0.26, i + j + 1, 0.1); }
        else D.binders(k, x + 0.03, y + 0.02, 0.26, 5);
      }
    }
  });

  // east wall: counter, lightbox, screen
  k.on('e', 3, -1.3, () => {
    F.counter(k, 1.8, 0, { h: 0.95, d: 0.55, body: cab, top: k.c('#7a9098', 'gloss'), handle: steel });
    F.monitor(k, -0.45, 0.95, 0.18); D.keyboard(k, -0.5, 0.95, 0.42); D.phoneDesk(k, 0.0, 0.95, 0.2, 0.2);
    D.top(k, 'clinic', 0.5, 0.95, 0.28, 0.7, 0.4, { gap: 0.23, fill: 1 });
    lightbox(0.35, 1.75); diag(-0.55, 1.75);
    k.box(steel, 1.8, 0.03, 0.25, 0, 2.3, 0.125, 0); D.top(k, 'clinic', 0, 2.33, 0.13, 1.7, 0.2, { gap: 0.3, fill: 1 });
  });
  trolley(2.6, 0.25, -PI / 2, '#b8322a', 0);
  k.on('e', 3, 0.3, () => { tag('CRASH CART', 0.6, 0.16, 0, 1.75, { bg: '#b82a24' }); k.pic(info(1), 0.4, 0.52, 0, 2.2, 0.01); });
  k.on('e', 3, 1.75, () => {
    bumper(-0.9, 1.2);
    // glazed observation panel with blinds, as in the film
    k.box(tealD, 1.7, 1.5, 0.05, 0, 1.1, 0.025, 0.01); k.quad(k.glow('#8ab0c4', 0.55), 1.56, 1.36, 0, 1.17, 0.052);
    k.at(0, 0, 0.08, 0, () => F.blinds(k, 1.56, 1.36, 0, 1.17, { open: 0.75, m: k.c('#a8b8c0') })); k.box(tealD, 0.05, 1.36, 0.08, 0, 1.17, 0.08, 0);
  });
  // south wall
  k.on('s', 3, -1.1, () => {
    bumper(-1.8, 1.9);
    F.tv(k, 1.0, 0.5, 2.15); F.clock(k, -0.6, 2.35);
    F.board(k, A.cell('eye', 128, 192, (c, w, h) => { c.fillStyle = '#f8f8f4'; c.fillRect(0, 0, w, h); ['E', 'F P', 'T O Z', 'L P E D', 'P E C F D'].forEach((t, i) => text(c, t, w / 2, 30 + i * 34, 44 - i * 8, '#111', { max: w - 16 })); }), 0.4, 0.6, -0.6, 1.6, { tray: false });
    D.corkboard(k, 0.9, 0.6, 0.5, 1.45); k.pic(info(3), 0.4, 0.52, 1.45, 1.6, 0.01); chartRack(-1.35, 1.3, 1); D.dispenser(k, -1.6, 1.15); D.lightSwitch(k, -1.75, 1.15, 2);
    // bench seating
    for (let i = 0; i < 3; i++) { const x = -0.3 + i * 0.6; k.box(k.m('leather', '#2f5f78'), 0.54, 0.1, 0.48, x, 0.4, 0.32, 0.03); k.box(k.m('leather', '#2f5f78'), 0.54, 0.45, 0.08, x, 0.52, 0.1, 0.03); }
    k.box(steel, 1.8, 0.05, 0.06, 0.3, 0.35, 0.3, 0); for (const x of [-0.4, 1.0]) k.box(steel, 0.05, 0.36, 0.4, x, 0, 0.3, 0);
    D.magazine(k, 0.9, 0.5, 0.32, 0.4); D.tote(k, -0.3, 0.5, 0.3, 0.2, '#5a6a7a');
  });
  k.on('s', 3, 2.62, () => { D.coatHooks(k, 0, 1.75, 2, ['#eef2f2', '#4a7a8a']); k.pic(D.cell(k, 'evac'), 0.4, 0.3, 0, 2.2, 0.01); });
  k.on('s', 3, 1.5, () => { D.exitSign(k, 0, 2.62); tag('EXAM 4', 0.5, 0.16, -1.05, 2.0); });
  // privacy curtain on a ceiling track
  const cur = k.m('fabric', '#6a94a4', { double: true });
  k.tube(steel, [[-0.45, 2.85, -3], [-0.45, 2.85, -0.1], [-3, 2.85, -0.1]], 0.015);
  for (const [x, z] of [[-0.45, -1.5], [-0.45, -0.1], [-1.8, -0.1]]) k.rod(steel, [x, 2.85, z], [x, 3, z], 0.008, 4);
  k.drape(cur, 0.7, 2.2, -0.45, 0.3, -2.62, { ry: PI / 2, amp: 0.07, folds: 9 }); k.drape(cur, 0.8, 2.2, -2.6, 0.3, -0.1, { amp: 0.07, folds: 10 });
  k.drape(k.c('#d8e4e8', 'cloth'), 0.7, 0.33, -0.45, 2.5, -2.62, { ry: PI / 2, amp: 0.06, folds: 9 }); k.drape(k.c('#d8e4e8', 'cloth'), 0.8, 0.33, -2.6, 2.5, -0.1, { amp: 0.06, folds: 10 });
  // loose equipment
  mayo(0.75, -2.2, 0.3); workstation(-2.0, 0.9, 1.2);
  k.cyl(steel, 0.02, 0.5, -0.3, 0, -2.45); k.cyl(k.c('#2a3a40', 'gloss'), 0.18, 0.07, -0.3, 0.5, -2.45, { seg: 14 }); k.cyl(steel, 0.22, 0.03, -0.3, 0.04, -2.45, { seg: 10 });
  // ceiling: exam lamp on an arm, one live panel, one dim
  k.cyl(white, 0.15, 0.1, -1.2, 2.9, -1.2, { seg: 12 }); k.tube(white, [[-1.2, 2.9, -1.2], [-1.2, 2.6, -1.2], [-0.7, 2.55, -1.5], [-0.75, 2.3, -1.6]], 0.03);
  k.at(-0.75, 2.22, -1.6, 0.8, () => { k.cyl(white, 0.26, 0.1, 0, 0, 0, { r2: 0.15, seg: 16 }); k.cyl(k.glow('#e0f4ff', 2.5), 0.22, 0.01, 0, -0.008, 0, { seg: 16 }); }, 1, 0.35);
  F.troffer(k, 0.9, H, 0.6, 1.2, 0.6, '#d8eeff', 1.3); F.troffer(k, 0.9, H, -1.6, 1.2, 0.6, '#8a98a0', 0.25);
  D.diffuser(k, -1.5, H, 1.5); D.smoke(k, 2, H, 2); D.sprinkler(k, 0, H, 2); D.sprinkler(k, 2.2, H, -0.5);
  // cool, pooled light
  k.light([-0.7, 2.15, -1.5], '#d8eeff', 14, 6, { at: [-1.0, 0.8, -1.3], angle: 0.75, penumbra: 0.7, pri: 20, shadow: true });
  k.down(1.0, 2.8, 0.8, '#c8e4f4', 9, 6, { pri: 10 });
  k.light([-2.6, 1.8, -1.3], '#a8d0ff', 7, 6, { pri: 8 });
  k.light([-0.7, 2.3, -2.3], '#60e0c0', 1.5, 2.5); k.light([1.3, 1.95, -2.6], '#c8e8ff', 3, 3.5); k.light([2.6, 1.75, -0.95], '#c8e4ff', 2.5, 3);
  k.shaft([-2.9, 2.2, -1.3], [-0.6, 0.2, -0.9], [1.8, 1.2], '#bfe0ff', 0.5);

  // ---------------------------------------------------------------- corridor
  const C = { ...O, wains: k.m('drywall', '#8ea4ac', { dirt: 1 }), wh: 1.0, rail: k.c('#6a7c84'), panels: false };
  k.wall(wall, -6, 3.2, 36, 3.2, H, { ...C, holes: [{ at: 7.5, w: 1.4, y1: 2.3 }] });
  k.room(wall, -6, 3.2, 36, 6.4, H, { ...C, skip: 'n' });
  k.floor(k.c('#2f6a78', 'gloss'), -6, 4.75, 36, 4.85, 0.003); k.floor(k.c('#c8a040', 'gloss'), -6, 4.95, 30, 5.02, 0.003);
  for (const z of [3.2, 6.15]) k.floor(k.c('#5a7a86', 'gloss'), -6, z, 36, z + 0.25, 0.003);
  D.wearRoom(k, -6, 3.2, 36, 6.4, H, 1.1, { z: 0.02, max: 40 });
  const bay = A.cell('bay', 256, 192, (c, w, h) => { c.fillStyle = '#5a7a88'; c.fillRect(0, 0, w, h); c.fillStyle = '#8aa8b4'; c.fillRect(0, 0, w, 110); c.fillStyle = '#d8e4e8'; c.fillRect(60, 100, 130, 40); c.fillStyle = '#4a6a88'; c.fillRect(110, 95, 80, 30); c.fillStyle = '#445'; c.fillRect(70, 140, 6, 40); c.fillRect(175, 140, 6, 40); c.fillStyle = '#123'; c.fillRect(200, 40, 40, 30); c.fillStyle = '#4f8'; c.fillRect(204, 52, 30, 3); c.fillStyle = '#fc4'; c.fillRect(204, 60, 20, 3); for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#4a7a88' : '#5a8a98'; c.fillRect(i * 10, 0, 10, h); } c.fillStyle = '#dde'; c.fillRect(60, 60, 130, 14); for (let i = 0; i < 6; i++) { c.fillStyle = GAS[i]; c.fillRect(68 + i * 20, 63, 8, 8); } });
  const busy = (s, x, m) => HALL.some(([hx, side, , hw]) => side === s && Math.abs(hx - x) < m + hw / 2);
  let n = 0;
  for (let x = -4.2; x < 35; x += 3.6) for (const s of ['n', 's']) {
    const px = x + (s === 's' ? 1.8 : 0), i = n++;
    if (px > 34.6 || (s === 'n' && px > -0.4 && px < 3.6) || (s === 's' && Math.abs(px - 15) < 2.8)) continue;
    const blocked = busy(s, px, 0.7), kind = blocked ? 2 + (i % 2) : i % 4;
    k.on(s, s === 'n' ? 3.2 : 6.4, px, () => {
      if (kind === 0) {
        F.wallDoor(k, 0, { w: 1.3, h: 2.3, m: i % 8 ? tealD : k.m('wood_light', '#8a8478'), frame: trim, panels: false, handle: trim });
        k.box(k.c('#1a2a34', 'gloss'), 0.28, 0.7, 0.06, 0.3, 1.2, 0.03, 0); k.box(steel, 1.26, 0.3, 0.06, 0, 0.02, 0.03, 0); k.box(steel, 0.12, 0.35, 0.07, 0.5, 1.0, 0.03, 0);
        tag(`ER ${i + 2}`, 0.42, 0.16, 1.1, 1.75); chartRack(1.1, 1.25, 1); D.dispenser(k, -1.0, 1.15); D.blade(k, `${i + 2}`, -0.95, 2.45, { w: 0.36, h: 0.3 });
        k.pic(D.cell(k, 'notice', i % 4), 0.21, 0.28, -0.25, 1.55, 0.06);
      } else if (kind === 1) {
        k.box(tealD, 2.6, 1.5, 0.04, 0, 1.1, 0.02, 0); k.pic(bay, 2.4, 1.3, 0, 1.85, 0.045, 0, { glow: 0.5 });
        if (!k.lo) k.at(0, 0, 0.08, 0, () => F.blinds(k, 2.4, 1.3, 0, 1.2, { open: 1.0, m: k.c('#a8b8c0') })); k.box(tealD, 0.05, 1.3, 0.03, 0, 1.2, 0.06, 0);
        bumper(-1.7, 1.7);
      } else if (kind === 2) {
        if (i % 3) headwall(1.8, { monitor: i % 2 === 0, mx: 0.5 }); else { D.whiteboard(k, 1.8, 1.0, 0, 1.75, i % 3); F.clock(k, 1.35, 2.3); }
        bumper(-1.7, 1.7);
      } else {
        [() => D.corkboard(k, 1.3, 0.85, -0.3, 1.7, i % 2), () => lightbox(-0.3, 1.75), () => F.picture(k, A.art(i % 5, 'land'), 1.1, 0.75, -0.3, 1.75, { frame: trim })][i % 3]();
        k.pic(info(i % 4), 0.45, 0.58, 0.95, 1.7, 0.01); gloves(-0.3, 1.12); D.dispenser(k, 0.95, 1.12);
        if (i % 2) D.strobe(k, -1.4, 2.4); else D.alarm(k, 1.5);
        bumper(-1.7, 1.7);
      }
    }, 0.02);
  }
  for (let x = -2.4; x < 35; x += 3.6) for (const s of ['n', 's']) {
    const px = x + (s === 's' ? 1.8 : 0), i = Math.round(x * 10) + 100 + (s === 's' ? 1 : 0);
    if ((s === 'n' && px > -0.6 && px < 3.8) || (s === 's' && Math.abs(px - 15) < 3)) continue;
    k.on(s, s === 'n' ? 3.2 : 6.4, px, () => { [() => D.notices(k, 0, 1.6, 2, { i }), () => { sharps(0, 1.15); k.pic(D.cell(k, 'calendar', i % 3), 0.3, 0.42, 0, 1.95, 0.01); }, () => diag(0, 1.6), () => { chartRack(0, 1.3, 2); k.pic(info(i % 4), 0.36, 0.46, 0, 2.0, 0.01); }][i % 4](); }, 0.02);
  }
  k.on('n', 3.2, 1.5, () => { tag('EXAM 4', 0.5, 0.18, 1.15, 1.75); D.blade(k, '4', 1.0, 2.45, { w: 0.36, h: 0.3 }); D.dispenser(k, -1.05, 1.15); chartRack(1.15, 1.25, 1); bumper(1.0, 1.9); bumper(-1.9, -0.9); }, 0.02);

  // equipment parked along both walls
  const gs = { accent: k.m('leather', '#3a5a78') };
  const linen = ['#e8eef0', '#8ab0c8', '#a8c8b8', '#e8e0c8'];
  HALL.forEach(([x, s, kind, w], i) => {
    const z = s === 'n' ? 3.2 : 6.4, d = s === 'n' ? 1 : -1, ry = s === 'n' ? 0 : PI;
    if (kind === 'gurney') { F.put(k, 'gurney', x, z + d * 0.45, ry, gs); D.folded(k, x + 0.4 * d, 0.84, z + d * 0.45, 2, ['#8aa8c0', '#e8eef0'], 0.5, 0.5); iv(x + 1.25, z + d * 0.3); }
    else if (kind === 'rack') F.rack(k, w, 1.9, 0.4, x, z + d * 0.27, ry, { m: steel, shelf: steel, n: 5, fill: (bx, y, bw) => { const t = r(); if (t < 0.5) for (let j = 0; j < 3; j++) k.box(k.c(linen[(j + i) % 4], 'cloth'), bw - 0.08, 0.07, 0.3, bx, y + j * 0.075, 0, 0); else if (t < 0.8) D.carton(k, bx, y, 0, bw - 0.08, 0.2, 0.3, r.int(0, 4)); else k.box(k.c(r.pick(['#3a7ab0', '#d8a030', '#c84a4a']), 'gloss'), bw - 0.08, 0.18, 0.32, bx, y, 0, 0); } });
    else if (kind === 'trolley') trolley(x, z + d * 0.36, ry, ['#b8322a', '#3a6a9a', '#c8ccd0'][i % 3], i);
    else if (kind === 'stand') stand(x, z + d * 0.35, ry + 0.4);
    else if (kind === 'pc') workstation(x, z + d * 0.36, ry);
    else if (kind === 'chair') F.put(k, 'wheelchair', x, z + d * 0.42, PI / 2 + (i % 2) * PI, { cloth: k.c('#2a3a5a', 'cloth') });
    else if (kind === 'tanks') k.at(x, 0, z + d * 0.22, ry, () => tanks(0, 0));
    else if (kind === 'hamper') { hamper(x - 0.3, z + d * 0.35); hamper(x + 0.3, z + d * 0.35, '#c8b040'); }
    else if (kind === 'seats') k.at(x, 0, z, ry, () => { for (let j = 0; j < 3; j++) { const px = (j - 1) * 0.58; k.box(k.c('#2f5f78', 'gloss'), 0.52, 0.1, 0.46, px, 0.4, 0.32, 0.03); k.box(k.c('#2f5f78', 'gloss'), 0.52, 0.42, 0.08, px, 0.52, 0.12, 0.03); } k.box(steel, 1.7, 0.05, 0.06, 0, 0.35, 0.3, 0); for (const q of [-0.7, 0.7]) k.box(steel, 0.05, 0.36, 0.4, q, 0, 0.3, 0); });
    else if (kind === 'bins') { pedalBin(x - 0.22, z + d * 0.25); pedalBin(x + 0.22, z + d * 0.25, '#b82a24'); }
    else if (kind === 'cart') F.put(k, 'cart', x, z + d * 0.4, ry, { accent: k.c('#6aa0d0'), accent2: k.c('#d05a50') }, [1.1, 0.8, 1.0]);
  });
  // nurses' station
  k.at(15, 0, 5.95, PI, () => {
    k.box(k.m('wood_light', '#a89880'), 2.4, 1.05, 0.7, 0, 0, 0, 0.01); k.box(white, 2.5, 0.05, 0.85, 0, 1.05, 0, 0.01); k.box(tealD, 2.42, 0.15, 0.72, 0, 0.7, 0, 0);
    F.monitor(k, -0.7, 1.1, -0.15, PI); F.monitor(k, -0.05, 1.1, -0.2, PI + 0.3, 'vitals'); D.phoneDesk(k, 0.5, 1.1, -0.15, PI);
    D.top(k, 'office', 0.75, 1.1, 0.15, 0.9, 0.4, { gap: 0.28, fill: 1 }); D.clipboard(k, -0.6, 1.1, 0.22, 0.2); D.pumpBottle(k, -1.1, 1.1, 0.25); D.binders(k, 0.0, 1.1, 0.2, 4);
    for (let i = 0; i < 3; i++) k.pic(D.cell(k, 'notice', i), 0.21, 0.28, -0.7 + i * 0.7, 0.45, 0.356);
  });
  k.on('s', 6.4, 15, () => { D.whiteboard(k, 2.2, 0.9, 0, 1.95); tag('NURSES’ STATION', 2.2, 0.26, 0, 2.68, { lit: 0.5 }); for (const s of [-1, 1]) { chartRack(s * 1.75, 1.3, 2); chartRack(s * 1.75, 1.75, 2); } });
  F.put(k, 'wheelchair', -5.3, 3.9, 1.2, { cloth: k.c('#2a3a5a', 'cloth') });
  D.waterCooler(k, 17.3, 6.15, PI); D.wetFloor(k, 10.6, 6.0, 0.6);
  for (const x of [5.0, 30.3]) k.on('s', 6.4, x, () => D.extinguisherCab(k, 0, 0.9), 0.06);
  // ends of the corridor
  for (const [s, x] of [['e', 36], ['w', -6]]) k.on(s, x, 4.8, () => {
    F.wallDoor(k, 0, { w: 2.2, h: 2.3, double: true, m: tealD, frame: trim, panels: false, handle: trim });
    for (const d of [-0.55, 0.55]) { k.quad(k.glow('#c8e4ff', 1.3), 0.4, 0.8, d, 1.15, 0.06); k.box(steel, 1.05, 0.35, 0.02, d, 0.02, 0.065, 0); k.box(steel, 0.8, 0.06, 0.06, d, 1.0, 0.09, 0); }
    D.exitSign(k, 0, 2.7); tag(s === 'e' ? 'RESTRICTED' : 'STAIRS', 0.7, 0.16, 0, 2.15, { bg: '#b82a24', z: 0.12 });
  });
  const dirs = ['← RADIOLOGY    EMERGENCY →', '← LIFTS    OUTPATIENTS →', '← PHARMACY    WARD 3 →'];
  [6, 18.5, 29].forEach((x, i) => D.hangSign(k, dirs[i], 1.9, 0.34, x, 2.66, 4.8, PI / 2, { bg: '#24586a', lit: 0.5, ceil: H }));
  // ceiling services and pools of light
  for (let x = -4.5; x < 36; x += 3) { const dead = Math.round(x) % 4 === 1; F.troffer(k, x, H, 4.8, 1.2, 0.6, dead ? '#8090a0' : '#d8eeff', dead ? 0.2 : 1.5); if (!dead) D.sheen(k, x, 4.8, 1.0, 3.2, '#a8d4ff', 0.1, PI / 2); }
  for (let x = -3; x < 36; x += 6) { D.diffuser(k, x, H, 5.7); D.sprinkler(k, x + 0.2, H, 3.9); D.smoke(k, x + 3, H, 3.9); }
  D.domeCam(k, 13.5, H, 3.6); D.domeCam(k, 31.5, H, 6.0);
  for (let x = -4.5, i = 0; x < 36; x += 6, i++) k.down(x, 2.8, 4.8, i % 3 === 2 ? '#b0e4e0' : '#cce6f8', 17, 8, { pri: x > 9 && x < 30 ? 6 : 2, flicker: i === 4 ? 0.15 : undefined });
  k.light([35.5, 1.6, 4.8], '#b8dcff', 8, 8); k.light([15, 2.2, 5.6], '#d8f0ff', 5, 5);
  k.crowd(5, { kind: 'street', dress: 'medic', seed: 31 }, [[-4.6, 0, 4.3, 1.2, 'read'], [34.6, 0, 3.8, -1.2, 'talk'], [35.2, 0, 4.5, -2.2, 'listen'], [-1.2, 0, 6.05, PI, 'sit_slump', 0.5], [-2.2, 0, 3.6, 0.3, 'write']]);
  for (let i = 0; i < 16; i++) k.decal('scuff', [r.range(-5, 35), 0.004, r.range(3.5, 6.1)], [0, 1, 0], { size: 1.2, opacity: 0.5, turn: r() * 6 });
  return { env: { ceiling: H, exposure: -0.35, autoExposure: 0.35, key: 0.1, ambient: 0.42, ambientTint: [0.84, 1.0, 1.1], tint: [0.92, 1.02, 1.07], contrast: 1.16, sat: 0.8, vignette: 0.6, shadows: [-0.015, 0.004, 0.02], haze: 0.014, glow: 0.7, bloom: 0.08, reflect: 1.2, autoLight: false, charFill: 0.3,
    box: [-6, 0, -3, 36, H, 6.4], probe: { pos: [0.5, 1.6, 0.5], box: [-3, 0, -3, 3, H, 3] } } };
});
