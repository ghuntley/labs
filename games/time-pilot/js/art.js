// Hand-built vector aircraft, baked once into sprites. Every craft points +x.
import { canvas, poly, blob, lin, rad, ell, circ, line, rrect, ink, INK, rgba, mix, sym, silhouette } from './paint.js';
import { rng } from './tuning.js';
import { blastFrames as blast } from './sky.js';

export const COATS = [
  { name: 'Azure', body: '#f4f7ff', trim: '#1f8bff', dark: '#17407e', glow: '#5fd4ff', mark: 'circle' },
  { name: 'Jade', body: '#f1fff6', trim: '#16c784', dark: '#0d5c48', glow: '#6dffc0', mark: 'diamond' },
  { name: 'Violet', body: '#faf3ff', trim: '#a45cff', dark: '#4a2384', glow: '#d3a6ff', mark: 'triangle' },
  { name: 'Rose', body: '#fff3f8', trim: '#ff4f9a', dark: '#7d1a4c', glow: '#ff9cc8', mark: 'square' },
];

const RES = 3;

function bake(w, h, draw, res = RES, meta = {}) {
  const c = canvas(w * res, h * res), g = c.getContext('2d');
  g.scale(res, res); g.translate(w / 2, h / 2);
  g.lineJoin = 'round'; g.lineCap = 'round';
  draw(g);
  return { c, w, h, ...meta, get white() { return (this._w ||= silhouette(c, '#ffffff')); },
    get shadow() { return (this._s ||= silhouette(c, '#0a0820')); } };
}

const both = (g, fn) => { fn(1); g.save(); g.scale(1, -1); fn(-1); g.restore(); };
const shade = (g, y0, y1, col, hi = 0.35, lo = 0.4) => lin(g, 0, y0, 0, y1, mix(col, '#ffffff', hi), col, mix(col, '#000000', lo));
function clip(g, path, fn) { g.save(); path(); g.clip(); fn(); g.restore(); }
function glass(g, x, y, rx, ry, col = '#7fd8ff') {
  ell(g, x, y, rx, ry);
  ink(g, lin(g, x - rx, y - ry, x + rx, y + ry, '#e8fbff', col, '#1b2a55'), 1.1);
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 0.9;
  g.beginPath(); g.ellipse(x, y, rx * 0.65, ry * 0.55, 0, 3.5, 4.6); g.stroke();
}
function roundel(g, x, y, r, a, b, c) {
  circ(g, x, y, r); g.fillStyle = a; g.fill();
  circ(g, x, y, r * 0.64); g.fillStyle = b; g.fill();
  circ(g, x, y, r * 0.32); g.fillStyle = c; g.fill();
}

// ---------------------------------------------------------------- player
function hero(coat) {
  return bake(64, 60, g => {
    const { body, trim, dark, glow } = coat;
    // swept wings
    const wing = () => poly(g, sym([12, 0, 4, -6, -12, -25, -19, -25, -16, -8, -20, 0]));
    wing(); ink(g, lin(g, 0, -25, 0, 25, '#ffffff', body, '#b9c4dc'), 1.8);
    clip(g, wing, () => {
      both(g, () => {
        poly(g, [2, -9, -12, -26, -16, -26, -5, -9]); g.fillStyle = trim; g.fill();
        poly(g, [-13, -18, -22, -18, -22, -27, -10, -27]); g.fillStyle = dark; g.fill();
        g.strokeStyle = 'rgba(20,30,70,.35)'; g.lineWidth = 0.7;
        line(g, -8, -8, -15, -17); line(g, -14, -9, -13, -16);
      });
      g.fillStyle = 'rgba(20,30,80,.16)'; g.fillRect(-30, 0, 60, 30);
    });
    wing(); ink(g, null, 1.8);
    // canards
    both(g, () => { poly(g, [16, -3, 9, -11, 6, -11, 8, -3]); ink(g, trim, 1.3); });
    // engine pods
    both(g, s => {
      rrect(g, -22, -10, 20, 6, 2.5); ink(g, s > 0 ? shade(g, -10, -4, '#c9d3e8') : shade(g, -4, -10, '#aab5cf'), 1.4);
      g.fillStyle = dark; g.fillRect(-23, -9.5, 4, 5);
      g.fillStyle = glow; g.fillRect(-23.5, -8.6, 1.6, 3.2);
    });
    // fuselage
    const fus = () => blob(g, sym([29, 0, 18, -3.6, 4, -6, -14, -5.5, -21, -3, -21, 0]), true, 0.4);
    fus(); ink(g, lin(g, 0, -6, 0, 6, '#ffffff', body, '#9aa8c8'), 1.8);
    clip(g, fus, () => {
      g.fillStyle = trim; g.fillRect(-24, -1.3, 60, 2.6);
      poly(g, [30, 0, 21, -5, 23, 0, 21, 5]); g.fillStyle = trim; g.fill();
    });
    fus(); ink(g, null, 1.8);
    // chrono core
    circ(g, -9, 0, 3.6); ink(g, rad(g, -9, 0, 0, 3.6, '#ffffff', glow, dark), 1.1);
    glass(g, 8, 0, 8, 3.1, glow);
    // wingtip lights
    both(g, () => { circ(g, -15.5, -24, 1.5); g.fillStyle = glow; g.fill(); });
  }, RES, { top: true, engines: [[-24, -7], [-24, 7]] });
}

// ---------------------------------------------------------------- 1910
function biplane(col, trim, ace) {
  return bake(56, 60, g => {
    // tail
    blob(g, sym([-14, 0, -17, -11, -23, -11, -24, 0]), true, 0.6); ink(g, shade(g, -11, 11, trim), 1.5);
    g.fillStyle = '#f6ecd2'; g.fillRect(-23.5, -8, 2.5, 16);
    // lower wing (offset)
    rrect(g, -5, -23, 11, 46, 4); ink(g, mix(col, '#000000', 0.35), 1.5);
    // fuselage
    const fus = () => blob(g, sym([20, 0, 19, -4.5, 6, -5.5, -22, -1.8, -24, 0]), true, 0.4);
    fus(); ink(g, shade(g, -5, 5, ace ? col : '#b98a55'), 1.6);
    rrect(g, 14, -5, 7, 10, 2.5); ink(g, shade(g, -5, 5, '#8d8f99'), 1.3);
    // pilot
    circ(g, -6, 0, 3.4); ink(g, '#4a2f22', 1);
    circ(g, -6, 0, 2.2); g.fillStyle = '#c98d5a'; g.fill();
    // upper wing(s)
    const wingAt = (x, span, c) => {
      const p = () => rrect(g, x, -span, 13, span * 2, 4.5);
      p(); ink(g, lin(g, x + 13, 0, x, 0, mix(c, '#ffffff', 0.3), c, mix(c, '#000000', 0.25)), 1.7);
      clip(g, p, () => {
        g.strokeStyle = 'rgba(40,20,10,.28)'; g.lineWidth = 0.7;
        for (let y = -span + 4; y < span; y += 4.5) line(g, x, y, x + 13, y);
        g.fillStyle = trim; g.fillRect(x, -span, 13, 5); g.fillRect(x, span - 5, 13, 5);
        g.fillStyle = 'rgba(30,10,30,.15)'; g.fillRect(x, 0, 13, span);
      });
      p(); ink(g, null, 1.7);
    };
    if (ace) wingAt(-3, 22, mix(col, '#000000', 0.2));
    wingAt(1, 26, col);
    both(g, () => ace ? roundel(g, 7.5, -15, 4.2, '#1a1a1a', '#f4f4f4', '#1a1a1a') : roundel(g, 7.5, -15, 4.4, '#c8322b', '#f6ecd2', '#27408b'));
  }, RES, { top: true, prop: [[22, 0, 10]] });
}

function goliath() {
  return bake(136, 76, g => {
    const col = '#8a8f4e', dk = '#55592f', cloth = '#d9c48e';
    // far wing
    poly(g, [0, -18, 18, -18, 40, -32, 26, -32]); ink(g, mix(cloth, '#000000', 0.35), 1.5);
    g.strokeStyle = '#3b2a1c'; g.lineWidth = 1.6; line(g, 30, -28, 30, -8); line(g, 36, -30, 36, -8);
    // tail
    blob(g, [-40, -4, -50, -22, -60, -22, -60, 0], true, 0.3); ink(g, shade(g, -22, 0, '#b5452f'), 1.6);
    g.fillStyle = '#f1e4c3'; g.fillRect(-59, -13, 12, 4);
    // gear
    g.strokeStyle = INK; g.lineWidth = 2; line(g, 14, 8, 18, 22); line(g, 24, 8, 18, 22);
    circ(g, 18, 23, 5.5); ink(g, '#2b2630', 1.4); circ(g, 18, 23, 2.2); g.fillStyle = '#b9a27a'; g.fill();
    for (const x of [44, -16]) { circ(g, x, -11, 3.6); ink(g, '#6b4630', 1.2); g.fillStyle = '#e8c070'; g.fillRect(x + 1, -12.5, 2.5, 2); }
    g.strokeStyle = INK; g.lineWidth = 1.6; line(g, 47, -12, 60, -15);
    const fus = () => blob(g, [58, 2, 52, -8, 20, -11, -30, -7, -62, -3, -62, 2, -20, 9, 30, 12, 54, 9], true, 0.35);
    fus(); ink(g, shade(g, -11, 12, col), 2);
    clip(g, fus, () => {
      g.fillStyle = 'rgba(70,45,60,.35)';
      ell(g, -40, -2, 10, 6); g.fill(); ell(g, 0, 0, 12, 7); g.fill(); ell(g, 36, -4, 9, 6); g.fill();
      g.fillStyle = '#e8d9b0'; g.fillRect(-64, 6, 130, 10);
      g.fillStyle = '#b5452f'; g.fillRect(50, -12, 12, 26);
    });
    fus(); ink(g, null, 2);
    roundel(g, -30, 0, 5, '#c8322b', '#f6ecd2', '#27408b');
    // near lower wing, struts, engine, upper wing
    const wing = (y, c) => {
      const p = () => poly(g, [26, y, 6, y, -12, y + 16, 6, y + 16]);
      p(); ink(g, lin(g, 16, y, -4, y + 16, mix(c, '#ffffff', 0.25), c, mix(c, '#000000', 0.2)), 1.7);
      g.strokeStyle = 'rgba(60,40,20,.3)'; g.lineWidth = 0.8;
      for (let i = 1; i < 5; i++) line(g, 6 - i * 3.6, y + i * 3.2, 26 - i * 4, y + i * 3.2);
    };
    wing(8, mix(cloth, '#000000', 0.15));
    g.strokeStyle = '#3b2a1c'; g.lineWidth = 1.8;
    for (const [x, y] of [[-6, 22], [4, 22], [8, 12], [20, 11]]) line(g, x, y, x, y - 28);
    g.strokeStyle = 'rgba(20,16,34,.45)'; g.lineWidth = 0.7; line(g, -6, -6, 4, 22); line(g, 4, -6, -6, 22);
    rrect(g, 4, -6, 28, 10, 5); ink(g, shade(g, -6, 4, '#70727c'), 1.5);
    wing(-22, cloth);
    ell(g, 4, -12, 6, 3); g.fillStyle = '#c8322b'; g.fill(); ell(g, 4, -12, 3.4, 1.7); g.fillStyle = '#f6ecd2'; g.fill();
  }, 2.5, { prop: [[34, -1, 11]] });
}

function zeppelin() {
  return bake(340, 150, g => {
    const hull = () => { g.beginPath(); g.moveTo(160, 0); g.bezierCurveTo(158, -40, 90, -50, 10, -50); g.bezierCurveTo(-80, -50, -140, -26, -165, 0); g.bezierCurveTo(-140, 26, -80, 50, 10, 50); g.bezierCurveTo(90, 50, 158, 40, 160, 0); g.closePath(); };
    // fins behind
    poly(g, [-100, -30, -150, -62, -166, -60, -160, -4]); ink(g, shade(g, -62, 0, '#b23a2e'), 2.4);
    poly(g, [-100, 30, -150, 62, -166, 60, -160, 4]); ink(g, shade(g, 0, 62, '#8e2c26'), 2.4);
    // gondola struts
    g.strokeStyle = INK; g.lineWidth = 2;
    for (const x of [40, 60, 80]) line(g, x, 44, x + 4, 56);
    // engine cars
    for (const x of [-50, 0]) {
      g.strokeStyle = INK; g.lineWidth = 1.8; line(g, x, 40, x + 4, 54); line(g, x + 14, 42, x + 12, 54);
      ell(g, x + 8, 57, 15, 6.5); ink(g, shade(g, 50, 64, '#8a6a48'), 1.8);
    }
    rrect(g, 34, 52, 62, 15, 7); ink(g, shade(g, 52, 67, '#7a5a3c'), 2);
    for (let i = 0; i < 6; i++) { rrect(g, 42 + i * 8.5, 56, 6, 5, 1); g.fillStyle = '#ffd98a'; g.fill(); }
    hull(); ink(g, lin(g, 0, -50, 0, 50, [0, '#fff4dc'], [0.25, '#e9d6b0'], [0.6, '#b9a184'], [1, '#6e5a5c']), 0);
    clip(g, hull, () => {
      // gores
      g.strokeStyle = 'rgba(90,60,50,.28)'; g.lineWidth = 1.3;
      for (let i = -4; i <= 4; i++) {
        const y = Math.sin(i / 4.5 * 1.57) * 50;
        g.beginPath(); g.moveTo(162, 0); g.bezierCurveTo(150, y * 0.9, 90, y, 10, y); g.bezierCurveTo(-80, y, -140, y * 0.55, -166, 0); g.stroke();
      }
      for (let x = -150; x < 160; x += 22) { g.beginPath(); g.ellipse(x, 0, 7, 52, 0, -1.57, 1.57); g.stroke(); }
      // livery band
      g.fillStyle = '#b8322a'; g.fillRect(-180, -9, 360, 15);
      g.fillStyle = '#e8b04a'; g.fillRect(-180, -12, 360, 3); g.fillRect(-180, 6, 360, 3);
      // nose cap
      g.fillStyle = lin(g, 0, -40, 0, 40, '#f0c36a', '#a8702c', '#5a3a20');
      g.beginPath(); g.ellipse(168, 0, 34, 50, 0, 0, 7); g.fill();
      // emblem
      circ(g, 40, -1, 22); ink(g, '#f6ead0', 2.5, '#5a1c1c');
      circ(g, 40, -1, 17); ink(g, '#b8322a', 0);
      g.fillStyle = '#f6ead0';
      poly(g, [40, -15, 44, -5, 55, -5, 46, 2, 49, 12, 40, 6, 31, 12, 34, 2, 25, -5, 36, -5]); g.fill();
      // shading over livery
      g.fillStyle = lin(g, 0, -50, 0, 50, [0, 'rgba(255,240,200,.35)'], [0.4, 'rgba(255,255,255,0)'], [1, 'rgba(40,20,50,.5)']);
      g.fillRect(-180, -60, 360, 120);
      g.fillStyle = 'rgba(255,255,255,.35)'; ell(g, 20, -36, 100, 6); g.fill();
    });
    hull(); ink(g, null, 2.8);
    // side fin
    poly(g, [-108, 0, -158, 14, -168, 10, -150, -2]); ink(g, '#c9483a', 2);
    // top gun nests
    for (const x of [-40, 70]) {
      g.beginPath(); g.arc(x, -48, 9, Math.PI, 0); g.closePath(); ink(g, '#6d6470', 1.8);
      g.strokeStyle = INK; g.lineWidth = 3; line(g, x + 4, -53, x + 18, -60);
    }
  }, 2, { prop: [[-58, 57, 10], [-8, 57, 10]] });
}

// ---------------------------------------------------------------- 1940
function mono(col, trim, ace) {
  return bake(60, 62, g => {
    const tail = () => blob(g, sym([-15, 0, -18, -10, -22, -11, -24, 0]), true, 0.7);
    tail(); ink(g, shade(g, -11, 11, col), 1.5);
    const wing = () => ace ? poly(g, sym([10, 0, 7, -27, 0, -28, -7, 0])) : blob(g, sym([11, 0, 10, -14, 5, -27, 0, -27, -6, -14, -8, 0]), true, 0.8);
    wing(); ink(g, lin(g, 10, 0, -8, 0, mix(col, '#ffffff', 0.25), col, mix(col, '#000000', 0.3)), 1.7);
    clip(g, wing, () => {
      g.fillStyle = 'rgba(30,40,30,.35)';
      ell(g, 3, -10, 6, 5, 0.5); g.fill(); ell(g, 2, 12, 7, 4, -0.4); g.fill(); ell(g, 5, 22, 4, 4); g.fill();
      g.fillStyle = trim; g.fillRect(-10, -30, 24, 7); g.fillRect(-10, 23, 24, 7);
      g.fillStyle = 'rgba(10,10,30,.18)'; g.fillRect(-10, 0, 24, 30);
    });
    wing(); ink(g, null, 1.7);
    both(g, () => {
      if (ace) { poly(g, [3, -19, 4.5, -15.5, 8, -15, 4.5, -14, 3, -10, 1.5, -14, -2, -15, 1.5, -15.5]); g.fillStyle = '#ffd34d'; g.fill(); }
      else roundel(g, 3, -15, 4, '#1f3f8f', '#f2f2f2', '#d23a2e');
    });
    const fus = () => blob(g, sym([25, 0, 20, -4.5, 6, -5.5, -14, -3.5, -26, 0]), true, 0.6);
    fus(); ink(g, shade(g, -5, 5, col), 1.7);
    clip(g, fus, () => { g.fillStyle = trim; g.fillRect(17, -6, 10, 12); g.fillRect(-17, -6, 3, 12); });
    fus(); ink(g, null, 1.7);
    glass(g, 1, 0, 7, 2.8, '#9fd0e8');
    g.strokeStyle = INK; g.lineWidth = 0.8; line(g, 2, -2.8, 2, 2.8);
  }, RES, { top: true, prop: [[25, 0, 11]] });
}

function bomber(scale, col, big) {
  // side three-quarter bomber, drawn in a 140x70 frame and scaled
  const W = 150, H = 84;
  return bake(W * scale, H * scale, g => {
    g.scale(scale, scale);
    const lw = big ? 1.1 : 1.7;
    const dk = mix(col, '#000000', 0.35), belly = '#aab3bd';
    // far wing
    if (!big) { poly(g, [-2, -6, 24, -6, 46, -22, 36, -23]); ink(g, dk, lw); }
    const nac = (x, y, c) => { rrect(g, x - 12, y - 4.5, 24, 9, 4.5); ink(g, shade(g, y - 4.5, y + 4.5, c), lw); g.fillStyle = '#2a2a30'; g.fillRect(x + 9, y - 3.5, 3, 7); };
    if (!big) nac(32, -13, dk);
    if (big) { // far tail and dorsal spine
      blob(g, [-34, -8, -44, -30, -53, -31, -56, -6], true, 0.3); ink(g, dk, lw);
      poly(g, [-44, -7, -10, -13, 30, -13, 30, -8]); ink(g, dk, lw);
    }
    // tail fin
    blob(g, [-38, -6, -52, -30, -62, -31, -64, -4], true, 0.3); ink(g, shade(g, -31, -4, col), lw);
    g.fillStyle = big ? '#e8b23a' : '#d8452f'; poly(g, [-53, -27, -61, -28, -62, -20, -49, -20]); g.fill();
    if (big) { g.fillStyle = INK; poly(g, [-57, -26, -54, -21, -60, -21]); g.fill(); }
    const fus = big ? () => blob(g, [72, 3, 64, -9, 40, -14, -20, -13, -68, -6, -71, 1, -40, 9, 10, 15, 56, 13], true, 0.5)
      : () => blob(g, [70, 2, 62, -7, 40, -11, -20, -10, -68, -5, -70, 0, -40, 6, 10, 11, 55, 10], true, 0.5);
    fus(); ink(g, shade(g, -11, 11, col), lw);
    clip(g, fus, () => {
      g.fillStyle = lin(g, 0, 2, 0, 14, belly, '#6c7480'); g.fillRect(-80, big ? 5 : 3, 160, 14);
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 0.6;
      for (let x = -60; x < 60; x += 9) line(g, x, -16, x, 16);
      line(g, -70, -2, 70, -2);
      if (big) {
        g.fillStyle = '#c8322b'; g.fillRect(-49, -16, 7, 34); g.fillStyle = '#e8b23a'; g.fillRect(-41, -16, 2.5, 34);
        g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(-60, -11, 110, 2.5);
        for (let i = 0; i < 6; i++) { g.fillStyle = '#e8b23a'; g.fillRect(36 + (i % 3) * 4, -3 + ((i / 3) | 0) * 5, 2.4, 3.6); }
      }
      // nose glass
      g.fillStyle = lin(g, 58, -8, 70, 8, '#d8f4ff', '#5d8fb0', '#23344f'); g.fillRect(60, -16, 16, 34);
    });
    fus(); ink(g, null, lw);
    g.strokeStyle = INK; g.lineWidth = lw * 0.6; line(g, 60, big ? -11 : -8, 60, big ? 12 : 9); line(g, 60, 1, 71, 2); line(g, 65, -6, 65, 9 - (big ? 0 : 2));
    if (big) g.translate(0, -3);
    // cockpit
    poly(g, [50, -9, 44, -15, 34, -15, 30, -10]); ink(g, lin(g, 0, -15, 0, -9, '#d8f4ff', '#4d7fa0'), lw * 0.8);
    line(g, 40, -15, 40, -10);
    // turrets
    g.beginPath(); g.arc(22, -11, 5.5, Math.PI, 0); g.closePath(); ink(g, '#7fa8c0', lw * 0.8);
    g.strokeStyle = INK; g.lineWidth = 1.6; line(g, 24, -14, 34, -17);
    if (big) {
      g.beginPath(); g.arc(-14, -12, 5, Math.PI, 0); g.closePath(); ink(g, '#7fa8c0', lw * 0.8);
      g.lineWidth = 1.4; line(g, -16, -15, -26, -18);
      g.translate(0, 3);
      g.beginPath(); g.arc(30, 14, 5.5, 0, Math.PI); g.closePath(); ink(g, '#5d6b78', lw * 0.8);
      g.lineWidth = 1.5; line(g, 32, 17, 42, 20); line(g, -70, -2, -74, -2);
      for (let i = 0; i < 4; i++) { rrect(g, -22 + i * 7, -5, 4, 3.5, 1); g.fillStyle = '#26303c'; g.fill(); }
    }
    // insignia
    const ix = big ? -32 : -26;
    g.fillStyle = '#f2f2f2'; if (big) g.fillRect(ix - 8, -3.5, 16, 3.5);
    roundel(g, ix, -2, 5, '#1f3f8f', '#f2f2f2', '#d23a2e');
    // tailplane
    poly(g, [-52, -2, -62, -2, -70, 8, -64, 8]); ink(g, col, lw);
    // near wing
    const nw = () => poly(g, [22, 3, -2, 3, -26, 36, -14, 37]);
    nw(); ink(g, lin(g, 10, 3, -20, 37, mix(col, '#ffffff', 0.2), col, dk), lw);
    clip(g, nw, () => {
      g.fillStyle = 'rgba(20,30,20,.3)'; ell(g, 0, 16, 10, 5, 0.6); g.fill(); ell(g, -14, 28, 7, 4); g.fill();
      g.fillStyle = big ? '#e8b23a' : '#d8452f'; g.fillRect(-30, 32, 30, 8);
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 0.7; line(g, 3, 3, -22, 37);
    });
    nw(); ink(g, null, lw);
    nac(14, 13, col); if (big) nac(2, 25, col);
  }, big ? 2 : 2.5, { prop: (big ? [[27, 13, 11], [15, 25, 11]] : [[27, 13, 11], [45, -13, 9]]).map(p => p.map(v => v * scale)) });
}

// ---------------------------------------------------------------- 1970
function chopper(col, trim, kind) {
  // kind 0 light, 1 hunter, 2 assault
  const S = kind === 2 ? 1.75 : kind === 1 ? 1.15 : 1;
  return bake(76 * S, 50 * S, g => {
    g.scale(S, S); g.translate(4, 3);
    const lw = 1.6 / Math.sqrt(S);
    const dk = mix(col, '#000000', 0.4);
    // tail boom
    poly(g, [-6, -6, -36, -5, -38, -15, -34, -15, -30, -1, -6, 4]); ink(g, shade(g, -8, 4, col), lw);
    g.fillStyle = trim; g.fillRect(-26, -5, 4, 5);
    poly(g, [-30, -2, -22, -2, -25, 2, -32, 2]); ink(g, dk, lw * 0.8);
    // skids / gear
    g.strokeStyle = INK; g.lineWidth = 1.8;
    if (kind === 2) { for (const x of [-6, 14]) { line(g, x, 8, x, 14); circ(g, x, 15, 3); ink(g, '#26262c', 1); } }
    else { line(g, -2, 8, -4, 15); line(g, 12, 8, 14, 15); g.beginPath(); g.moveTo(-12, 15); g.lineTo(20, 15); g.quadraticCurveTo(24, 15, 25, 12); g.stroke(); }
    // mast
    g.fillStyle = INK; g.fillRect(2, -17, 3, 8);
    // body
    const body = kind === 1
      ? () => blob(g, [30, 4, 22, -3, 10, -10, -8, -10, -12, 0, -6, 8, 18, 9], true, 0.5)
      : () => blob(g, [26, 3, 20, -8, 6, -12, -10, -10, -14, 0, -8, 10, 16, 10], true, 0.6);
    body(); ink(g, shade(g, -12, 10, col), lw);
    clip(g, body, () => {
      g.fillStyle = 'rgba(40,30,10,.3)'; ell(g, -4, -4, 8, 5); g.fill(); ell(g, 10, 6, 8, 4); g.fill();
      g.fillStyle = trim; g.fillRect(-20, 4, 60, 2.5);
      if (kind === 1) { g.fillStyle = '#fff'; poly(g, [18, 5, 30, 3, 30, 10, 18, 9]); g.fill(); g.fillStyle = '#d02a2a'; poly(g, [20, 6, 30, 5, 30, 8, 21, 8]); g.fill(); }
    });
    body(); ink(g, null, lw);
    // engine hump
    rrect(g, -10, -15, 18, 7, 3.5); ink(g, shade(g, -15, -8, dk), lw);
    // canopy
    if (kind === 1) {
      blob(g, [24, -1, 16, -8, 12, -8, 12, -1], true, 0.4); ink(g, lin(g, 12, -8, 24, 0, '#fff2c0', '#d99a30', '#5a3410'), lw * 0.8);
      blob(g, [11, -4, 8, -12, 2, -12, 2, -4], true, 0.4); ink(g, lin(g, 2, -12, 11, -4, '#fff2c0', '#d99a30', '#5a3410'), lw * 0.8);
    } else {
      blob(g, [25, 1, 19, -8, 10, -9, 10, 1], true, 0.4); ink(g, lin(g, 10, -9, 25, 1, '#e6fbff', '#62a9b8', '#1d3a48'), lw * 0.8);
      g.strokeStyle = INK; g.lineWidth = lw * 0.6; line(g, 16, -9, 17, 1);
      if (kind === 2) for (let i = 0; i < 3; i++) { rrect(g, -9 + i * 6, -5, 4, 5, 1.2); ink(g, '#2c4a55', 0.6); }
      else { rrect(g, -3, -6, 10, 10, 1.5); ink(g, '#262a24', lw * 0.7); }
    }
    // stub wing + pod
    rrect(g, -2, 3, 14, 5, 2.5); ink(g, shade(g, 3, 8, '#55585e'), lw * 0.8);
    g.fillStyle = '#e04a2a'; g.fillRect(11, 4, 2.5, 3);
  }, 2.6, { rotor: [[7.5 * S, -14.5 * S, 32 * S]], tailRotor: [-32 * S, -10 * S, 7 * S] });
}

function chinook() {
  return bake(320, 150, g => {
    const col = '#5f6b3c', dk = '#39422a';
    // rear pylon
    poly(g, [-120, -20, -128, -58, -96, -60, -60, -24]); ink(g, shade(g, -60, -20, col), 2.6);
    g.fillStyle = '#e0a030'; poly(g, [-126, -50, -127, -56, -98, -57, -92, -50]); g.fill();
    // front pylon
    poly(g, [70, -24, 80, -44, 104, -44, 116, -22]); ink(g, shade(g, -44, -22, col), 2.4);
    g.fillStyle = INK; g.fillRect(-114, -68, 6, 10); g.fillRect(89, -52, 6, 10);
    // gear
    for (const x of [-80, 70]) { g.strokeStyle = INK; g.lineWidth = 5; line(g, x, 30, x, 46); circ(g, x, 48, 9); ink(g, '#232328', 2); circ(g, x, 48, 3.5); g.fillStyle = '#8a8a80'; g.fill(); }
    const body = () => { g.beginPath(); g.moveTo(-130, -26); g.lineTo(100, -28); g.quadraticCurveTo(140, -26, 150, 8); g.quadraticCurveTo(152, 30, 120, 34); g.lineTo(-90, 34); g.quadraticCurveTo(-125, 26, -138, 0); g.closePath(); };
    body(); ink(g, shade(g, -28, 34, col, 0.3, 0.45), 0);
    clip(g, body, () => {
      const r = rng(5);
      for (let i = 0; i < 16; i++) { ell(g, r.range(-140, 150), r.range(-30, 34), r.range(14, 34), r.range(7, 14), r.range(-0.4, 0.4)); g.fillStyle = i % 2 ? 'rgba(40,36,20,.4)' : 'rgba(150,130,70,.35)'; g.fill(); }
      g.fillStyle = '#2c3222'; g.fillRect(-150, 22, 320, 20);
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.2;
      for (let x = -120; x < 140; x += 26) line(g, x, -30, x, 36);
      g.fillStyle = '#e0a030'; g.fillRect(-70, -30, 10, 70); g.fillRect(-54, -30, 4, 70);
      g.fillStyle = lin(g, 0, -28, 0, 34, 'rgba(255,230,180,.25)', 'rgba(0,0,0,0)', 'rgba(0,0,0,.35)'); g.fillRect(-150, -30, 320, 70);
    });
    body(); ink(g, null, 3);
    // sponson
    rrect(g, -84, 14, 170, 16, 8); ink(g, shade(g, 14, 30, dk, 0.3), 2.2);
    // windows
    for (let i = 0; i < 7; i++) { circ(g, -36 + i * 20, -6, 6); ink(g, rad(g, -38 + i * 20, -8, 0, 7, '#ffe9b0', '#c98a3a', '#4a3020'), 2); }
    // cockpit
    poly(g, [112, -20, 128, -18, 144, 2, 112, 2]); ink(g, lin(g, 112, -20, 140, 2, '#fff0c8', '#d99040', '#4a2a20'), 2.2);
    g.lineWidth = 1.8; line(g, 126, -19, 126, 2);
    // engine
    rrect(g, -112, -34, 52, 18, 9); ink(g, shade(g, -34, -16, '#6c6f66'), 2.2);
    ell(g, -62, -25, 4, 7); ink(g, '#1a1a1a', 1.5);
    // rocket pods
    for (const x of [10, 50]) {
      g.fillStyle = INK; g.fillRect(x + 8, 28, 6, 10);
      rrect(g, x - 6, 36, 40, 13, 5); ink(g, shade(g, 36, 49, '#4a4d52'), 2);
      g.fillStyle = '#e8502a'; g.fillRect(x + 28, 38, 5, 9);
    }
    // nose gun
    circ(g, 128, 34, 7); ink(g, '#3a3c40', 2); g.strokeStyle = INK; g.lineWidth = 4; line(g, 132, 36, 152, 42);
    // shark mouth
    poly(g, [118, 12, 148, 10, 146, 20, 124, 22]); ink(g, '#b3202a', 1.6);
    g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { poly(g, [122 + i * 5, 12, 127 + i * 5, 12, 124.5 + i * 5, 17]); g.fill(); }
  }, 2, { rotor: [[-111, -68, 92], [92, -52, 92]] });
}

// ---------------------------------------------------------------- 1982
function jet(col, trim, ace) {
  return bake(64, 56, g => {
    const dk = mix(col, '#000000', 0.4);
    poly(g, sym([-12, 0, -22, -13, -27, -13, -25, 0])); ink(g, shade(g, -13, 13, dk, 0.3), 1.5);
    const wing = ace ? () => poly(g, sym([10, 0, 4, -8, -10, -24, -15, -24, -10, 0])) : () => poly(g, sym([12, 0, -14, -22, -18, -22, -16, 0]));
    wing(); ink(g, lin(g, 0, -22, 0, 22, mix(col, '#ffffff', 0.3), col, dk), 1.7);
    clip(g, wing, () => {
      both(g, () => { poly(g, [-6, -14, -20, -14, -20, -18, -10, -18]); g.fillStyle = trim; g.fill(); });
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 0.7; both(g, () => line(g, -12, -4, -15, -20));
    });
    wing(); ink(g, null, 1.7);
    both(g, () => { const y = ace ? -24 : -22; rrect(g, -20, y - 1.2, 14, 2.4, 1); ink(g, '#e8e8e8', 0.8); });
    const fus = () => blob(g, sym([30, 0, 16, -3.5, 6, -6, -24, -5, -26, 0]), true, 0.4);
    fus(); ink(g, shade(g, -6, 6, col), 1.7);
    clip(g, fus, () => { g.fillStyle = '#2c2c38'; g.fillRect(23, -5, 10, 10); g.fillStyle = trim; g.fillRect(-14, -6, 4, 12); });
    fus(); ink(g, null, 1.7);
    g.fillStyle = '#33303a'; g.fillRect(-28, -4, 4, 8);
    if (ace) both(g, () => { g.strokeStyle = INK; g.lineWidth = 2; line(g, -24, -4, -12, -4); });
    glass(g, 12, 0, 7, 2.7, '#ffc860');
  }, RES, { top: true, engines: [[-28, 0]] });
}

function bigJet(scale, col, trim, boss) {
  const W = 160, H = 80;
  return bake(W * scale, H * scale, g => {
    g.scale(scale, scale);
    const lw = boss ? 1.1 : 1.6, dk = mix(col, '#000000', 0.4);
    if (!boss) { poly(g, [24, -5, 2, -5, -6, -20, 2, -20]); ink(g, dk, lw); }
    const pod = (x, y, c) => { rrect(g, x - 8, y - 3.5, 17, 7, 3); ink(g, shade(g, y - 3.5, y + 3.5, c), lw * 0.9); g.fillStyle = '#1c1c24'; g.fillRect(x + 7, y - 2.5, 2, 5); };
    if (!boss) pod(16, -12, dk);
    // fin
    poly(g, [-44, -6, -64, -32, -73, -32, -70, -4]); ink(g, shade(g, -32, -4, col), lw);
    poly(g, [-63, -30, -72, -30, -71.5, -24, -58.5, -24]); g.fillStyle = trim; g.fill();
    if (boss) { poly(g, [-40, -8, -58, -30, -66, -30, -64, -6]); ink(g, dk, lw); }
    const fus = boss ? () => blob(g, [79, 4, 68, -7, 50, -13, -40, -11, -77, -5, -77, 2, -40, 10, 40, 13, 70, 10], true, 0.5)
      : () => blob(g, [78, 3, 66, -6, 48, -10, -40, -8, -76, -4, -76, 1, -40, 7, 40, 10, 68, 8], true, 0.5);
    fus(); ink(g, shade(g, -10, 10, col, 0.3, 0.45), lw);
    clip(g, fus, () => {
      if (boss) {
        const r = rng(11);
        for (let i = 0; i < 12; i++) { ell(g, r.range(-70, 60), r.range(-10, 4), r.range(8, 16), r.range(3, 6)); g.fillStyle = i % 2 ? 'rgba(30,40,35,.45)' : 'rgba(160,140,110,.35)'; g.fill(); }
        g.fillStyle = lin(g, 0, 4, 0, 14, '#e4e6ee', '#8a8ea0'); g.beginPath(); g.moveTo(-80, 5); for (let x = -80; x <= 80; x += 10) g.lineTo(x, 5 + Math.sin(x) * 1.2); g.lineTo(80, 16); g.lineTo(-80, 16); g.fill();
        g.fillStyle = trim; for (let i = 0; i < 3; i++) { poly(g, [-52 + i * 7, -14, -48 + i * 7, -14, -54 + i * 7, 14, -58 + i * 7, 14]); g.fill(); }
      }
      g.fillStyle = trim; g.fillRect(-80, boss ? 2 : 0, 160, boss ? 2.2 : 1.6);
      g.fillStyle = '#23232e'; g.fillRect(71, -14, 10, 30);
      g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = 0.5; for (let x = -60; x < 70; x += 12) line(g, x, -14, x, 14);
    });
    fus(); ink(g, null, lw);
    if (boss) {
      poly(g, [67, -6, 57, -12, 45, -12.5, 46, -6]); ink(g, lin(g, 46, -12, 64, -6, '#fff0c0', '#e09040', '#402040'), lw * 0.8);
      g.lineWidth = 0.8; line(g, 53, -12, 53, -6); line(g, 59, -11, 59, -6);
      rrect(g, -20, 11, 40, 4, 2); ink(g, '#2a2a36', lw * 0.7);
      for (let i = 0; i < 4; i++) { circ(g, -24 + i * 8, -5, 1.4); g.fillStyle = '#ffcf6a'; g.fill(); }
    } else { poly(g, [64, -5, 56, -9.5, 49, -9.5, 50, -5]); ink(g, lin(g, 50, -10, 62, -5, '#fff0c0', '#e09040', '#402040'), lw * 0.7); }
    poly(g, [-58, -2, -70, -2, -78, 8, -72, 8]); ink(g, col, lw);
    // star
    circ(g, 34, -2, 3.6); g.fillStyle = '#1e2a55'; g.fill(); circ(g, 34, -2, 1.6); g.fillStyle = '#fff'; g.fill();
    const nw = () => poly(g, [22, 0, -2, 0, -34, 34, -25, 35]);
    if (boss) { pod(10, 14, dk); pod(-6, 26, dk); } else pod(6, 16, dk);
    nw(); ink(g, lin(g, 10, 0, -30, 35, mix(col, '#ffffff', 0.25), col, dk), lw);
    clip(g, nw, () => { g.fillStyle = trim; g.fillRect(-40, 29, 30, 3); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 0.6; line(g, 3, 0, -30, 34); });
    nw(); ink(g, null, lw);
    if (!boss) { rrect(g, -6, 14, 20, 3.5, 1.5); ink(g, '#eee', 0.8); }
  }, boss ? 2 : 2.5, { engines: (boss ? [[1, 14], [-15, 26], [-77, -1]] : [[-3, 16], [-77, -1]]).map(p => p.map(v => v * scale)) });
}

// ---------------------------------------------------------------- 2001
function saucer(R, col, glow, kind) {
  const W = R * 2.5, H = R * 1.5;
  const res = R > 60 ? 2 : 3;
  return bake(W, H, g => {
    const lw = Math.max(1.4, R / 40);
    const dk = mix(col, '#0a0420', 0.6);
    // under glow dome
    ell(g, 0, R * 0.2, R * 0.42, R * 0.2); ink(g, rad(g, 0, R * 0.28, 0, R * 0.45, '#ffffff', glow, dk), lw);
    if (kind === 2) {
      // tripod legs
      for (const s of [-1, 0, 1]) {
        g.strokeStyle = INK; g.lineWidth = R * 0.16; g.beginPath(); g.moveTo(s * R * 0.4, R * 0.1); g.quadraticCurveTo(s * R * 0.9, R * 0.3, s * R * 0.7, R * 0.68); g.stroke();
        g.strokeStyle = col; g.lineWidth = R * 0.08; g.stroke();
      }
    }
    if (kind === 3) {
      // spires
      for (const s of [-1, 1]) {
        poly(g, [s * R * 0.5, -R * 0.1, s * R * 0.62, -R * 0.5, s * R * 0.7, -R * 0.08]); ink(g, lin(g, 0, -R * 0.5, 0, 0, '#e0d8ff', dk), lw);
        poly(g, [s * R * 0.3, R * 0.15, s * R * 0.36, R * 0.55, s * R * 0.44, R * 0.15]); ink(g, lin(g, 0, R * 0.1, 0, R * 0.55, col, dk), lw);
      }
    }
    // dome
    g.beginPath(); g.ellipse(0, -R * 0.08, R * (kind === 1 ? 0.55 : 0.46), R * (kind === 3 ? 0.46 : 0.42), 0, Math.PI, 0); g.closePath();
    ink(g, rad(g, -R * 0.15, -R * 0.35, 0, R * 0.6, '#ffffff', glow, mix(glow, '#100830', 0.7)), lw);
    if (kind >= 2) { circ(g, 0, -R * 0.24, R * 0.11); ink(g, rad(g, 0, -R * 0.24, 0, R * 0.12, '#fff', '#ff4fd8', '#400830'), lw * 0.7); }
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = lw;
    g.beginPath(); g.ellipse(0, -R * 0.08, R * 0.34, R * 0.32, 0, 3.6, 4.3); g.stroke();
    // disc
    const disc = () => { g.beginPath(); g.moveTo(-R, 0); g.quadraticCurveTo(-R * 0.6, -R * 0.26, 0, -R * 0.24); g.quadraticCurveTo(R * 0.6, -R * 0.26, R, 0); g.quadraticCurveTo(R * 0.6, R * 0.3, 0, R * 0.3); g.quadraticCurveTo(-R * 0.6, R * 0.3, -R, 0); g.closePath(); };
    disc(); ink(g, lin(g, 0, -R * 0.25, 0, R * 0.3, [0, mix(col, '#ffffff', 0.6)], [0.4, col], [0.55, mix(col, '#000000', 0.3)], [1, dk]), 0);
    clip(g, disc, () => {
      g.strokeStyle = 'rgba(10,5,30,.35)'; g.lineWidth = lw * 0.6;
      const n = kind === 3 ? 14 : 6;
      for (let i = -n / 2; i <= n / 2; i++) { const x = (i / (n / 2)) * R; g.beginPath(); g.moveTo(x * 0.4, -R * 0.25); g.quadraticCurveTo(x * 1.05, 0, x * 0.5, R * 0.3); g.stroke(); }
      g.fillStyle = 'rgba(10,5,30,.55)'; g.beginPath(); g.ellipse(0, R * 0.02, R * 1.05, R * 0.1, 0, 0, Math.PI); g.lineTo(-R * 1.05, R * 0.02); g.ellipse(0, -R * 0.03, R * 1.05, R * 0.08, 0, Math.PI, 0, true); g.fill();
    });
    disc(); ink(g, null, lw * 1.2);
    if (kind === 1) for (const s of [-1, 1]) { poly(g, [s * R * 0.8, -R * 0.05, s * R * 1.2, -R * 0.3, s * R * 1.05, R * 0.08]); ink(g, glow, lw); }
    if (kind === 3) {
      g.beginPath(); g.ellipse(0, -R * 0.16, R * 0.62, R * 0.1, 0, 0, Math.PI); g.lineWidth = lw * 2.2; g.strokeStyle = glow; g.stroke();
    }
  }, res, { lights: R, glow, hover: true });
}

function rock(seed) {
  return bake(64, 64, g => {
    const r = rng(seed), pts = [];
    for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, d = r.range(19, 27); pts.push(Math.cos(a) * d, Math.sin(a) * d); }
    const p = () => blob(g, pts, true, 0.5);
    p(); ink(g, rad(g, -9, -10, 2, 34, '#b7a6c9', '#6f6088', '#2e2542'), 0);
    clip(g, p, () => {
      for (let i = 0; i < 6; i++) {
        const x = r.range(-16, 16), y = r.range(-16, 16), s = r.range(3, 7);
        circ(g, x, y, s); g.fillStyle = 'rgba(30,20,50,.45)'; g.fill();
        g.strokeStyle = 'rgba(220,200,255,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, s, 0.2, 2); g.stroke();
      }
    });
    p(); ink(g, null, 2);
  }, 2.5, { top: true });
}

// ---------------------------------------------------------------- pickups
function chute(a, b, suit = '#ff8a1f') {
  return bake(56, 64, g => {
    g.strokeStyle = 'rgba(20,16,34,.8)'; g.lineWidth = 0.9;
    for (const x of [-22, -11, 0, 11, 22]) line(g, x, -8, x * 0.12, 12);
    const can = () => { g.beginPath(); g.moveTo(-24, -8); g.bezierCurveTo(-24, -36, 24, -36, 24, -8); for (let i = 0; i < 4; i++) g.quadraticCurveTo(18 - i * 12, -14, 12 - i * 12, -8); g.closePath(); };
    can(); ink(g, b, 0);
    clip(g, can, () => {
      g.fillStyle = a;
      for (const i of [-2, 0]) { const x0 = i * 12, x1 = x0 + 12; g.beginPath(); g.moveTo(0, -31); g.quadraticCurveTo(x0 * 1.05 - (i ? 4 : 0), -26, x0 - (i ? 2 : 0), -6); g.lineTo(x1, -6); g.quadraticCurveTo(x1 * 0.9, -24, 0, -31); g.fill(); }
      g.fillStyle = lin(g, -24, -30, 24, -8, 'rgba(255,255,255,.45)', 'rgba(255,255,255,0)', 'rgba(40,20,60,.35)'); g.fillRect(-26, -34, 52, 30);
    });
    can(); ink(g, null, 1.8);
    // pilot
    g.strokeStyle = INK; g.lineWidth = 4.4; line(g, -2, 20, -4, 28); line(g, 2, 20, 4, 28); line(g, -3, 14, -6, 9);
    g.strokeStyle = suit; g.lineWidth = 2.4; line(g, -2, 20, -4, 28); line(g, 2, 20, 4, 28); line(g, -3, 14, -6, 9);
    rrect(g, -4.5, 12, 9, 11, 3.5); ink(g, suit, 1.4);
    circ(g, 0, 9, 4.6); ink(g, '#ffffff', 1.4);
    rrect(g, -2.5, 7.5, 6, 3.4, 1.5); g.fillStyle = '#1d2b55'; g.fill();
  }, 3);
}
function pod(glow) {
  return bake(56, 56, g => {
    circ(g, 0, 0, 17); ink(g, rad(g, -5, -6, 1, 20, 'rgba(255,255,255,.9)', rgba(glow, 0.45), rgba(glow, 0.8)), 1.8);
    rrect(g, -5, 0, 10, 11, 4); ink(g, '#ff8a1f', 1.3);
    circ(g, 0, -4, 5.5); ink(g, '#fff', 1.3);
    rrect(g, -3, -6, 7, 4, 2); g.fillStyle = '#1d2b55'; g.fill();
    ell(g, 0, 15, 13, 4); ink(g, '#c9d3e8', 1.4);
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 13, 3.6, 4.4); g.stroke();
  }, 3);
}

// ---------------------------------------------------------------- effects
function glowSprite(col, size = 64) {
  const c = canvas(size, size), g = c.getContext('2d'), h = size / 2;
  g.fillStyle = rad(g, h, h, 0, h, [0, rgba(col, 1)], [0.25, rgba(col, 0.55)], [0.6, rgba(col, 0.15)], [1, rgba(col, 0)]);
  g.fillRect(0, 0, size, size);
  return c;
}
function puff(seed, col) {
  const c = canvas(64, 64), g = c.getContext('2d'), r = rng(seed);
  for (let i = 0; i < 7; i++) {
    const a = r() * 6.28, d = r.range(0, 11), x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d, s = r.range(11, 19);
    g.fillStyle = rad(g, x, y, 0, s, [0, rgba(col, 0.75)], [0.6, rgba(col, 0.45)], [1, rgba(col, 0)]);
    g.fillRect(0, 0, 64, 64);
  }
  return c;
}
function ordnance() {
  const o = {};
  const orb = (R, core, edge) => bake(R * 4, R * 4, g => {
    g.fillStyle = rad(g, 0, 0, R * 0.5, R * 2, rgba(edge, 0.7), rgba(edge, 0)); circ(g, 0, 0, R * 2); g.fill();
    circ(g, 0, 0, R); ink(g, edge, 2, '#2a0010');
    circ(g, 0, 0, R * 0.58); g.fillStyle = core; g.fill();
  }, 3);
  o.bullet = orb(5.5, '#fff6d0', '#ff3b30');
  o.shell = orb(6.5, '#fff0c0', '#ff7a1a');
  o.plasma = bake(30, 30, g => {
    g.fillStyle = rad(g, 0, 0, 3, 15, 'rgba(255,60,200,.7)', 'rgba(255,60,200,0)'); circ(g, 0, 0, 15); g.fill();
    poly(g, [10, 0, 0, -7, -10, 0, 0, 7]); ink(g, '#ff3fc8', 1.8, '#2a0030');
    poly(g, [5, 0, 0, -3.5, -5, 0, 0, 3.5]); g.fillStyle = '#fff'; g.fill();
  });
  o.orb = orb(11, '#f0ffe0', '#8dff3a');
  o.flak = orb(7, '#ffffff', '#ffcc00');
  o.bomb = bake(30, 30, g => {
    poly(g, [-8, 0, -14, -7, -14, 7]); ink(g, '#c8c8c8', 1.4);
    ell(g, 1, 0, 11, 6.5); ink(g, shade(g, -6, 6, '#4a4f5a', 0.5), 1.8);
    g.fillStyle = '#ffcc00'; g.fillRect(3, -5.5, 3, 11);
    circ(g, 10, 0, 2.5); g.fillStyle = '#ff3b30'; g.fill();
  });
  const missile = (len, col) => bake(len + 12, 20, g => {
    const h = len / 2;
    poly(g, [-h + 6, 0, -h - 2, -7, -h - 2, 7]); ink(g, '#ff3b30', 1.3);
    rrect(g, -h, -3.5, len, 7, 3.5); ink(g, shade(g, -3.5, 3.5, col), 1.5);
    g.beginPath(); g.moveTo(h - 6, -3.5); g.quadraticCurveTo(h + 4, 0, h - 6, 3.5); g.closePath(); ink(g, '#ff3b30', 1.3);
  });
  o.missile = missile(22, '#f0f0f0');
  o.rocket = missile(15, '#ffb347');
  return o;
}

function bolt(col) {
  const c = canvas(96, 32), g = c.getContext('2d');
  g.fillStyle = lin(g, 0, 0, 96, 0, rgba(col, 0), rgba(col, 0.9));
  rrect(g, 0, 7, 94, 18, 9); g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = lin(g, 0, 7, 0, 25, [0, 'rgba(0,0,0,.8)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.8)']); g.fillRect(0, 0, 96, 32);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = lin(g, 20, 0, 92, 0, 'rgba(255,255,255,0)', '#ffffff');
  rrect(g, 20, 12, 72, 8, 4); g.fill();
  return c;
}

export function buildArt() {
  const eras = [
    { fighter: biplane('#e3c27a', '#c8322b'), wing: biplane('#9fc46a', '#27408b'), ace: biplane('#e0342c', '#1c1c1c', true), heavy: goliath(), boss: zeppelin() },
    { fighter: mono('#7d8f6a', '#f0c040'), wing: mono('#8a97a8', '#e8e8e8'), ace: mono('#3d4a63', '#ffcf33', true), heavy: bomber(0.95, '#6f7f5c'), boss: bomber(2.5, '#6d7c8c', true) },
    { fighter: chopper('#7d8a45', '#e8d9a0', 0), wing: chopper('#a08a55', '#3a5a40', 0), ace: chopper('#4a4f58', '#ff7a1a', 1), heavy: chopper('#6b6a4a', '#e0a030', 2), boss: chinook() },
    { fighter: jet('#a9b4c6', '#e8452c'), wing: jet('#c9b48a', '#2c6ad8'), ace: jet('#3a3550', '#ffcc33', true), heavy: bigJet(0.95, '#8c7f8f', '#ff8a3a'), boss: bigJet(2.5, '#59646e', '#ff5a3a', true) },
    { fighter: saucer(22, '#b8c0e0', '#4dffd2', 0), wing: saucer(21, '#d8c0a0', '#ffd84d', 0), ace: saucer(26, '#8a70c0', '#ff5ad8', 1), heavy: saucer(42, '#7f8fb0', '#8dff3a', 2), boss: saucer(150, '#9a8cc8', '#4de8ff', 3) },
  ];
  const glows = {};
  const art = {
    heroes: COATS.map(hero),
    eras,
    rocks: [rock(3), rock(8), rock(21)],
    chute: chute('#ff7a1a', '#fff8e8'),
    pod: pod('#6dffc0'),
    crewChutes: COATS.map(c => chute(c.trim, '#ffffff', c.trim)),
    shots: ordnance(),
    bolts: COATS.map(c => bolt(c.glow)),
    hotBolt: bolt('#ffc93a'),
    boltShade: (() => { const c = canvas(64, 16), g = c.getContext('2d'); g.fillStyle = lin(g, 0, 0, 64, 0, 'rgba(20,16,50,0)', 'rgba(20,16,50,.45)'); rrect(g, 0, 4, 62, 8, 4); g.fill(); return c; })(),
    smoke: [puff(1, '#3a3440'), puff(2, '#4a4450'), puff(3, '#2e2a36')],
    steam: [puff(4, '#ffffff'), puff(5, '#f0f0f0')],
    blast: [1, 2, 3].map(s => blast(s, ['#ffffff', '#fff3a0', '#ffc23a', '#ff7a24', '#d8402a', '#6a3a3a', '#3e3440'])),
    blastCool: [4, 5, 6].map(s => blast(s, ['#ffffff', '#d8fbff', '#7fe8ff', '#c86aff', '#7a3ad8', '#3a2a70', '#241c48'])),
    glow(col) { return (glows[col] ||= glowSprite(col)); },
  };
  return art;
}
