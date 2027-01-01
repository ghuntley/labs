// Monster, boss and Aeon sprites, painted facing right. f = animation frame.
import { Pix, ramp, mix, C, alpha, hash, noise, bayer } from './pix.js';
import { figure, LOOKS } from './sprites.js';

const glow = c => [mix(c, '#000000', 0.5), mix(c, '#000000', 0.2), C(c), mix(c, '#ffffff', 0.5), C('#ffffff')];
const tex = (s, a = 0.18, k = 0.35) => (x, y) => (noise(x * k, y * k, s) - 0.5) * a;
function mk(w, h) {
  const p = new Pix(w, h);
  p.L = (fn, o) => p.part(fn, null, o ?? { lit: 0.6, shade: 0.82 });
  p.G = fn => p.part(fn, false); // unoutlined glow layer
  return p;
}
function eye(p, x, y, c = '#ffe060', w = 2, h = 2) { p.rect(x - 1, y - 1, w + 2, h + 2, '#1a0c18'); p.rect(x, y, w, h, c); p.px(x, y, '#ffffff'); }
function spikes(q, pts, c) { for (const [x, y, dx, dy, w] of pts) { const L = Math.hypot(dx, dy), nx = -dy / L * w, ny = dx / L * w; q.facet([x + nx, y + ny, x + dx, y + dy, x - nx, y - ny], c, { mid: 0.6 }); } }

// ------------------------------------------------------------ quadrupeds
function wolf(f, o = {}) {
  const s = o.s ?? 1, W = Math.round(48 * s), H = Math.round(40 * s), p = mk(W, H);
  const c = o.c ?? '#8aa4c8', m = o.m ?? '#e4eef8', b = (f % 2) * s, X = v => v * s;
  const leg = (x, y, dx, dark) => p.L(q => { q.limb(X(x), X(y), X(x + dx), X(36), X(2.6), X(1.7), c, { bias: dark ? -0.3 : 0 }); q.ell(X(x + dx + 1), X(37), X(2.6), X(1.5), ramp(c)[dark ? 0 : 1]); });
  const sw = f % 2 ? 1.5 : -1;
  leg(15, 24, -2 - sw, 1); leg(30, 24, 2 + sw, 1);
  p.L(q => q.curve([X(12), X(20), X(2), X(20), X(3), X(10 + sw)], X(3.4), X(1.2), m, { bias: -0.1 }));
  p.L(q => { q.ball(X(21), X(22) + b * 0.5, X(12), X(7), c, { tex: tex(3) }); q.ball(X(29), X(20) + b, X(8), X(8.5), c, { tex: tex(4) }); });
  leg(13, 25, -1 + sw, 0); leg(29, 25, 1 - sw, 0);
  if (o.mech) p.L(q => { for (let i = 0; i < 4; i++) q.box(X(13 + i * 4), X(15) + b * 0.5, X(3), X(9), o.plate ?? '#c89a48'); q.box(X(16), X(11), X(3), X(5), '#555060'); });
  else p.L(q => spikes(q, [[14, 17, -4, -6, 2.5], [19, 16, -3, -8, 2.5], [24, 15, -2, -8, 3]].map(a => a.map(X)), o.spike ?? '#a8e4ff'));
  p.L(q => { q.ball(X(31), X(22) + b, X(5.5), X(7), m, { tex: tex(5, 0.3) }); spikes(q, [[28, 26, -2, 6, 2], [32, 27, 0, 6, 2]].map(a => a.map(X)), m); });
  p.L(q => {
    const hy = X(15) + b;
    spikes(q, [[X(32), hy - X(3), X(-3), X(-8), X(2.5)]], ramp(c).map((v, i, a) => a[Math.max(0, i - 1)]));
    q.ball(X(35), hy, X(6.5), X(5.8), c);
    q.facet([X(37), hy - X(2), X(46), hy + X(1), X(46), hy + X(4), X(37), hy + X(5)], c, { mid: 0.6 });
    q.facet([X(37), hy + X(4), X(44), hy + X(5 + (f % 2)), X(37), hy + X(7)], ramp(m), { mid: 0.4 });
    spikes(q, [[X(35), hy - X(4), X(-1), X(-8), X(2.6)]], c);
  });
  const hy = Math.round(X(15) + b);
  p.rect(X(45), hy + X(1), Math.ceil(X(1.5)), Math.ceil(X(1.5)), '#1a1424');
  eye(p, Math.round(X(37)), hy - 1, o.eye ?? '#ff5040', Math.ceil(2 * s), Math.max(1, Math.round(1.5 * s)));
  p.px(X(42), hy + X(4), '#ffffff'); p.px(X(40), hy + X(4), '#ffffff');
  return p;
}

function rat(f) {
  const p = mk(40, 28), b = f % 2;
  p.L(q => q.curve([10, 20, 0, 22, 4, 12, 1, 8 + b], 1.6, 0.8, '#d89a9a'));
  p.L(q => { q.ell(14, 25, 3, 1.6, '#c88a8a'); q.ell(26, 25, 3, 1.6, '#c88a8a'); });
  p.L(q => { q.ball(18, 18 + b * 0.5, 11, 7.5, '#7a6a78', { tex: tex(2, 0.3, 0.6) }); q.ball(28, 18 + b, 6.5, 5.5, '#7a6a78'); q.facet([30, 15 + b, 38, 20 + b, 30, 23 + b], '#8a7a88'); });
  p.L(q => { q.ball(25, 12 + b, 3.5, 3.5, '#8a7a88'); q.ell(25, 12 + b, 2, 2, '#e0a0a8'); });
  eye(p, 30, 17 + b, '#ff4040', 2, 1); p.rect(37, 19 + b, 2, 2, '#f08090'); p.rect(34, 22 + b, 1, 2, '#ffffff');
  return p;
}

// ------------------------------------------------------------ bipeds & critters
function imp(f) {
  const p = mk(36, 38), b = f % 2 ? 1 : 0, c = '#6aa84a';
  p.L(q => { q.limb(14, 28, 12, 35, 2.2, 2, c, { bias: -0.2 }); q.limb(21, 28, 23, 35, 2.2, 2, c); q.ell(12, 36, 3, 1.5, '#4a6a30'); q.ell(24, 36, 3, 1.5, '#4a6a30'); });
  p.L(q => { q.ball(17, 25 + b, 7, 7, c); q.facet([10, 25 + b, 24, 25 + b, 22, 32, 17, 30, 12, 32], '#9a6a3a'); });
  p.L(q => { spikes(q, [[10, 13 + b, -9, -5, 3], [24, 13 + b, 9, -6, 3]], c); q.ball(17, 14 + b, 9, 8, c, { bias: 0.05 }); });
  p.L(q => { q.curve([17, 7 + b, 16, 2, 22, 1 + b], 1.5, 2.5, '#3a8a4a'); q.ball(13, 6 + b, 3, 2, '#4aa050'); });
  eye(p, 15, 13 + b, '#ffe040', 3, 3); eye(p, 21, 13 + b, '#ffe040', 2, 3);
  p.vl(16, 14 + b, 2, '#000000'); p.vl(22, 14 + b, 2, '#000000');
  p.hl(15, 19 + b, 8, '#1a2a10'); p.px(17, 20 + b, '#ffffff'); p.px(21, 20 + b, '#ffffff');
  p.L(q => { q.line(27, 34, 31, 14 + b, '#7a4a2a', 2); q.ball(31, 13 + b, 3, 3, '#c0c0c8'); });
  p.L(q => q.limb(22, 23 + b, 28, 25 + b, 2, 1.8, c));
  return p;
}
function shroom(f) {
  const p = mk(40, 40), b = f % 2;
  p.L(q => { q.ell(14, 37, 4, 2, '#c8b090'); q.ell(25, 37, 4, 2, '#c8b090'); });
  p.L(q => q.ball(20, 28, 9, 10, '#e8d8b8'));
  eye(p, 17, 26, '#ff6040', 2, 3); eye(p, 23, 26, '#ff6040', 2, 3);
  p.line(15, 23, 19, 25, '#3a2020'); p.line(26, 23, 23, 25, '#3a2020'); p.rect(19, 32, 4, 2, '#3a2020');
  p.L(q => {
    q.ball(20, 18 + b, 18, 13, '#8a4aa8', { tex: tex(7, 0.12) });
    for (let y = 21 + b; y < 40; y++) for (let x = 0; x < 40; x++) q.clear(x, y);
    q.ell(20, 21 + b, 16, 3, '#c8a8c0');
    for (const [x, y, r] of [[12, 12, 3], [22, 9, 2.5], [28, 15, 3], [17, 17, 2], [7, 18, 1.8]]) q.ball(x, y + b, r, r * 0.8, '#f0e0f0', { bias: 0.2 });
  });
  return p;
}
function wisp(f, c = '#60e0c0') {
  const p = mk(32, 40), g = glow(c);
  const w = [0, 1, 0, -1][f % 4];
  p.G(q => {
    q.curve([16, 24, 16 + w * 3, 14, 12 - w * 2, 8, 17 + w * 2, 2], 10, 1, g, { bias: -0.25 });
    q.curve([10, 24, 5, 18, 7 + w, 11], 4, 0.8, g, { bias: -0.25 });
    q.curve([22, 24, 27, 18, 25 - w, 12], 4, 0.8, g, { bias: -0.25 });
    q.ball(16, 25, 10, 10, g, { bias: -0.2 });
    q.curve([16, 26, 16, 18, 15 + w, 10], 6.5, 1, g, { bias: 0.15, lx: 0, ly: 0 });
    q.ell(16, 26, 6.5, 6.5, g[3]); q.ell(16, 27, 4, 4, g[4]);
  });
  p.rect(13, 23, 2, 4, '#10303a'); p.rect(19, 23, 2, 4, '#10303a'); p.rect(16, 29, 2, 2, '#10303a');
  return p;
}
function beetle(f) {
  const p = mk(48, 36), b = f % 2;
  p.L(q => { for (let i = 0; i < 3; i++) { const x = 12 + i * 9, o = (i + f) % 2 ? 2 : -1; q.line(x, 24, x + o - 2, 30, '#2a3040', 2); q.line(x + o - 2, 30, x + o, 34, '#2a3040', 2); } });
  p.L(q => { q.ball(35, 22 + b, 7, 6, '#3a4a6a'); q.curve([38, 20 + b, 48, 18 + b, 45, 6 + b], 3, 0.8, '#c8a050'); });
  p.L(q => {
    q.ball(20, 20 + b, 16, 12, '#3a6a9a', { bias: 0.05 });
    for (let y = 27 + b; y < 36; y++) for (let x = 0; x < 48; x++) q.clear(x, y);
    q.hl(6, 26 + b, 29, '#1a2a4a');
    q.line(20, 9 + b, 22, 26 + b, '#1a2a4a');
    for (let i = 0; i < 3; i++) { q.line(10 + i * 4, 14 + b - i, 9 + i * 4, 24 + b, '#2a4a7a'); }
    q.ell(14, 13 + b, 4, 2, '#b8e0ff'); q.px(26, 13 + b, '#b8e0ff');
  });
  eye(p, 37, 21 + b, '#ffb040', 2, 2);
  return p;
}
function drone(f) {
  const p = mk(40, 40), b = [0, 1, 2, 1][f % 4];
  p.L(q => { q.vl(20, 6 + b, 6, '#555555'); const w = f % 2 ? 14 : 6; q.rect(20 - w, 5 + b, w * 2, 2, '#b0b0b8'); });
  p.L(q => { q.line(13, 26 + b, 10, 34 + b, '#4a4040', 2); q.line(26, 26 + b, 29, 34 + b, '#4a4040', 2); });
  p.L(q => { q.ball(20, 19 + b, 11, 10, '#a8683a', { tex: tex(9, 0.35, 0.5) }); q.hl(10, 22 + b, 21, '#5a3020'); for (let i = 12; i < 30; i += 4) q.px(i, 24 + b, '#e0b080'); });
  p.L(q => q.ball(24, 18 + b, 5.5, 5.5, '#333038'));
  p.ball(25, 18 + b, 3.5, 3.5, glow('#ff4030'), { lx: 0, ly: 0, bias: 0.2 });
  return p;
}
function crawler(f) {
  const p = mk(56, 44), b = f % 2;
  p.L(q => { for (let i = 0; i < 3; i++) { const x = 14 + i * 12, o = (i + f) % 2 ? 2 : -2; q.limb(x, 26, x + o + 4, 32, 2, 2, '#4a4a50'); q.limb(x + o + 4, 32, x + o + 2, 41, 2, 1.2, '#4a4a50'); } });
  p.L(q => { q.box(10, 6 + b, 5, 12, '#5a5050'); q.box(9, 5 + b, 7, 3, '#3a3434'); });
  p.L(q => {
    q.facet([6, 30 + b, 10, 16 + b, 22, 11 + b, 38, 13 + b, 46, 22 + b, 46, 30 + b], '#7a8a6a', { tex: tex(11, 0.35, 0.3), mid: 0.55 });
    q.hl(8, 26 + b, 38, '#3a4030'); q.line(24, 12 + b, 22, 26 + b, '#4a5040'); q.line(34, 13 + b, 36, 26 + b, '#4a5040');
    for (let i = 10; i < 44; i += 5) q.px(i, 28 + b, '#c0c8a0');
    q.ell(16, 20 + b, 4, 3, '#9a5a30'); q.ell(29, 22 + b, 3, 2, '#9a5a30');
  });
  p.rect(37, 18 + b, 8, 4, '#1a1418'); p.rect(39, 19 + b, 5, 2, '#ffb030');
  p.L(q => { q.limb(44, 26 + b, 51, 28 + b, 2.5, 2, '#6a6a70'); spikes(q, [[51, 27 + b, 4, -5 + b * 2, 1.8], [51, 29 + b, 4, 4, 1.8]], '#b0b0b8'); });
  return p;
}
function ghost(f, c = '#6a6480', e = '#80f0ff') {
  const p = mk(40, 48), w = [0, 1, 0, -1][f % 4], r = ramp(c);
  p.L(q => {
    q.poly([20, 4, 28, 8, 31, 20, 34, 40, 29, 36 + w, 26, 45, 22, 38 - w, 18, 46, 15, 38 + w, 10, 44, 9, 36, 5, 40, 9, 20, 12, 8], (x, y) => {
      const l = 0.75 - (x - 8) / 40 - (y / 70) + Math.sin(x * 0.9 + y * 0.15) * 0.08;
      return r[Math.max(0, Math.min(4, Math.floor(l * 5 + (bayer(x, y) - 0.5) * 0.6)))];
    });
    q.ell(22, 16, 6, 7, '#120c1c');
  });
  p.L(q => { q.curve([26, 24, 34, 26, 37, 22 + w], 3, 1.5, c); q.curve([13, 24, 8, 30, 6, 33 - w], 3, 1.2, c, { bias: -0.2 }); });
  p.rect(19, 14, 2, 3, e); p.rect(24, 14, 2, 3, e); p.rect(22, 20, 2, 2, alpha(e, 0.6));
  return p;
}
function mask(f) {
  const p = mk(40, 44), b = [0, -1, -2, -1][f % 4];
  p.L(q => { for (const s of [-1, 1]) { q.curve([20 + s * 8, 14 + b, 20 + s * 20, 6 + b, 20 + s * 18, 24 + b * 2], 3, 1, '#c8a040'); q.curve([20 + s * 8, 20 + b, 20 + s * 18, 22 + b, 20 + s * 14, 36 + b], 2.5, 1, '#a03050'); } });
  p.L(q => {
    q.ball(20, 20 + b, 10, 13, '#f0e8e0', { bias: 0.1 });
    for (let y = 0; y < 44; y++) for (let x = 20; x < 40; x++) { const c = q.get(x, y); if (c) q.d[y * 40 + x] = mix(c, '#3a2a6a', 0.75); }
    q.facet([14, 9 + b, 20, 3 + b, 26, 9 + b, 20, 12 + b], '#e0b040');
  });
  p.poly([13, 17 + b, 18, 19 + b, 17, 21 + b, 13, 20 + b], '#1a1020'); p.poly([27, 17 + b, 22, 19 + b, 23, 21 + b, 27, 20 + b], '#ffe080');
  p.line(15, 26 + b, 20, 28 + b, '#a02040'); p.line(20, 28 + b, 25, 26 + b, '#ffe080');
  p.vl(15, 22 + b, 3, '#4080e0');
  return p;
}
function sentinel(f, s = 1, c = '#e8e0d0', g = '#d8a840', e = '#60c0ff') {
  const W = Math.round(48 * s), H = Math.round(60 * s), p = mk(W, H), X = v => v * s, b = (f % 2) * s;
  const cx = 22;
  p.L(q => { q.limb(X(cx - 5), X(38), X(cx - 7), X(55), X(3.5), X(3), c, { bias: -0.3 }); q.box(X(cx - 11), X(54), X(9), X(4), g, { bias: -1 }); });
  p.L(q => q.limb(X(cx - 9), X(22) + b, X(cx - 13), X(36) + b, X(3.5), X(3), c, { bias: -0.3 }));
  // halo
  p.G(q => { for (let a = 0; a < 6.28; a += 0.02) { const x = X(cx) + Math.cos(a) * X(11), y = X(13) + b + Math.sin(a) * X(11); q.rect(x, y, Math.ceil(s), Math.ceil(s), alpha(g, 0.9)); } });
  p.L(q => { q.limb(X(cx + 4), X(38), X(cx + 6), X(55), X(3.8), X(3.2), c); q.box(X(cx + 2), X(54), X(10), X(4), g); });
  p.L(q => {
    q.facet([X(cx - 8), X(34) + b, X(cx + 8), X(34) + b, X(cx + 10), X(45) + b, X(cx), X(42) + b, X(cx - 10), X(45) + b], g);
    q.facet([X(cx - 11), X(19) + b, X(cx + 11), X(19) + b, X(cx + 7), X(36) + b, X(cx - 7), X(36) + b], c, { mid: 0.6 });
    q.line(X(cx - 9), X(24) + b, X(cx + 1), X(30) + b, ramp(g)[2], Math.ceil(s)); q.line(X(cx + 10), X(24) + b, X(cx + 1), X(30) + b, ramp(g)[1], Math.ceil(s));
  });
  p.ball(X(cx + 1), X(27) + b, X(2.6), X(2.6), glow(e), { lx: 0, ly: 0, bias: 0.2 });
  p.L(q => { q.ball(X(cx + 1), X(13) + b, X(5.5), X(6.5), c); spikes(q, [[X(cx + 1), X(8) + b, 0, X(-7), X(2)], [X(cx - 3), X(10) + b, X(-6), X(-6), X(1.8)]], g); q.rect(X(cx), X(12) + b, X(7), X(2.2), '#1a1830'); });
  p.rect(X(cx + 3), X(12.5) + b, X(3), Math.max(1, X(1.2)), e);
  // shield arm + spear
  p.L(q => { q.line(X(cx + 14), X(58), X(cx + 16), X(8) + b, ramp(g)[1], Math.ceil(1.6 * s)); q.facet([X(cx + 13), X(12) + b, X(cx + 16), X(0) + b, X(cx + 19), X(12) + b, X(cx + 16), X(15) + b], glow(e)); });
  p.L(q => { q.limb(X(cx + 8), X(23) + b, X(cx + 14), X(32) + b, X(3.5), X(3), c); q.ball(X(cx + 15), X(32) + b, X(3), X(3), g); });
  p.L(q => { q.ball(X(cx + 8), X(21) + b, X(6.5), X(5), g); q.ball(X(cx - 9), X(21) + b, X(5.5), X(4.5), g, { bias: -0.15 }); });
  return p;
}
function ray(f) {
  const p = mk(56, 40), w = [0, -5, -8, -4][f % 4], c = '#5a7ad0';
  p.L(q => q.curve([18, 22, 8, 24, 6, 18 + w / 2, 1, 22], 1.5, 0.6, c));
  p.L(q => q.facet([22, 20, 30, 6 + w, 40, 4 + w, 38, 20], c, { mid: 0.4 }));
  p.L(q => { q.ball(30, 22, 15, 6, c); q.ell(31, 25, 11, 2.5, '#d8e0ff'); for (let i = 0; i < 4; i++) q.px(22 + i * 5, 20, '#a0f0ff'); });
  p.L(q => { q.facet([20, 22, 28, 34 - w, 42, 37 - w, 40, 22], c, { mid: 0.62, gy: -0.4 }); q.line(26, 24, 36, 33 - w, '#a0c0ff'); });
  p.L(q => spikes(q, [[43, 20, 8, -2, 1.5], [43, 24, 8, 2, 1.5]], c));
  eye(p, 41, 20, '#ffffff', 2, 1);
  return p;
}
function spawnling(f, s = 1) {
  const W = Math.round(48 * s), H = Math.round(44 * s), p = mk(W, H), X = v => v * s, b = (f % 2) * s;
  const c = '#5a4a6a', sh = '#8a6a5a';
  p.L(q => { for (let i = 0; i < 5; i++) { const x = 10 + i * 7, o = Math.sin(f * 1.6 + i) * 2; q.curve([X(x), X(28), X(x + o), X(36), X(x - o + 2), X(42)], X(3), X(1), '#7a4a7a'); } });
  p.L(q => spikes(q, [[12, 18, -8, -10, 3], [18, 13, -4, -12, 3.5], [25, 12, 1, -12, 3.5], [32, 15, 6, -10, 3]].map(a => [X(a[0]), X(a[1]) + b, X(a[2]), X(a[3]), X(a[4])]), '#c8b8a0'));
  p.L(q => { q.ball(X(23), X(24) + b, X(16), X(12), sh, { tex: tex(21, 0.4, 0.4 / s) }); for (let i = 0; i < 4; i++) q.curve([X(12 + i * 7), X(14) + b, X(9 + i * 7), X(22) + b, X(12 + i * 7), X(30) + b], X(0.7), X(0.7), '#4a3438'); });
  p.L(q => q.ball(X(31), X(28) + b, X(9), X(7), c));
  p.ell(X(33), X(30) + b, X(5), X(2.5 + (f % 2)), '#1a0810');
  for (let i = 0; i < 4; i++) p.px(X(29.5 + i * 2.4), X(28.5) + b, '#ffffff');
  p.ball(X(32), X(24) + b, X(3), X(3), glow('#ff5030'), { lx: 0, ly: 0, bias: 0.2 });
  p.vl(Math.round(X(32)), Math.round(X(22.5) + b), Math.round(X(3)), '#200000');
  return p;
}

// ------------------------------------------------------------ machines
export function strider(f, o = {}) {
  const s = o.s ?? 1, W = Math.round(64 * s), H = Math.round(68 * s), p = mk(W, H), X = v => Math.round(v * s), V = v => v * s;
  const c = o.c ?? '#7a6a58', d = o.d ?? '#4a4450', g = o.g ?? '#c8a050', e = o.e ?? '#ff6040';
  const ph = o.walk ? f % 4 : 0, b = o.walk ? (ph % 2) * s : (f % 2) * s;
  const st = o.walk ? [3, 0, -3, 0][ph] : 0;
  const leg = (x, k, dark) => p.L(q => {
    const bias = dark ? -0.3 : 0, lift = o.walk && ((dark && ph === 1) || (!dark && ph === 3)) ? 3 : 0;
    const kx = x + 8 + k, fx = x + k * 1.5;
    q.limb(V(x), V(38) + b, V(kx), V(48), V(5), V(4), dark ? d : c, { bias });
    q.limb(V(kx), V(48), V(fx), V(60 - lift), V(3.5), V(3), d, { bias });
    q.ball(V(kx), V(48), V(4), V(4), g, { bias });
    q.facet([V(fx - 7), V(66 - lift), V(fx - 4), V(59 - lift), V(fx + 4), V(59 - lift), V(fx + 11), V(66 - lift)], dark ? d : c, { mid: dark ? 0.35 : 0.55 });
  });
  leg(24, -st - 3, true);
  // back arm & exhaust
  p.L(q => { q.box(X(12), X(8 + b / s), X(5), X(16), d); q.box(X(11), X(7 + b / s), X(7), X(3), g, { bias: -1 }); q.box(X(18), X(12 + b / s), X(4), X(10), d); });
  p.L(q => { q.limb(V(36), V(28) + b, V(48), V(36) + b, V(3.5), V(3), d, { bias: -0.2 }); });
  // pilot
  if (o.pilot) {
    const L = LOOKS[o.pilot];
    p.L(q => {
      q.box(X(24), X(14) + Math.round(b), X(9), X(8), L.top);
      q.ball(V(29), V(11) + b, V(5), V(5), L.skin, { bias: 0.2 });
      if (L.helm) { q.ball(V(28.5), V(9) + b, V(5.8), V(4.5), L.helm); }
      else { q.ball(V(27.5), V(9) + b, V(6), V(4.8), L.hair); q.facet([V(22), V(9) + b, V(26), V(9) + b, V(25), V(19) + b, V(20), V(18) + b], L.hair); q.hl(X(25), X(8) + Math.round(b), X(9), '#e0c060'); q.px(X(33), X(8) + Math.round(b), '#ff2040'); }
    });
    p.rect(X(31), X(11) + Math.round(b), Math.max(1, X(1)), X(2), '#201018');
  }
  // hull
  p.L(q => {
    q.ball(V(29), V(30) + b, V(17), V(12), c, { tex: tex(31, 0.12, 0.3 / s), bias: 0.03 });
    q.facet([V(36), V(22) + b, V(52), V(26) + b, V(54), V(34) + b, V(38), V(40) + b], c, { mid: 0.55 });
    for (let x = 14; x < 52; x++) { q.over(X(x), X(33) + Math.round(b), ramp(g)[2]); if (s > 1) q.over(X(x), X(33) + Math.round(b) + 1, ramp(g)[1]); }
    for (let i = 0; i < 6; i++) q.over(X(16 + i * 6), X(36) + Math.round(b), ramp(c)[4]);
    q.line(X(26), X(19) + b, X(24), X(41) + b, ramp(c)[0]);
    for (let i = 0; i < 3; i++) q.rect(X(16 + i * 3), X(25) + Math.round(b), Math.max(1, X(1.4)), X(5), ramp(c)[0]);
    if (o.pilot) q.facet([V(20), V(21) + b, V(40), V(21) + b, V(37), V(17) + b, V(34), V(20) + b], g);
  });
  if (!o.pilot) p.L(q => { q.ball(V(30), V(18) + b, V(9), V(6), d); q.rect(X(31), X(16) + Math.round(b), X(8), X(2.5), e); });
  p.rect(X(44), X(28) + Math.round(b), X(7), X(3), '#1a1018'); p.rect(X(46), X(28.5) + Math.round(b), X(5), Math.max(1, X(2)), e);
  leg(30, st + 2, false);
  // front cannon arm
  p.L(q => {
    q.limb(V(32), V(32) + b, V(40), V(42) + b, V(4), V(3.5), d);
    q.box(X(38), X(38) + Math.round(b), X(18), X(8), c);
    q.box(X(55), X(39) + Math.round(b), X(6), X(6), d);
    q.box(X(42), X(37) + Math.round(b), X(3), X(10), g);
    q.ball(V(31), V(31) + b, V(6.5), V(6), g);
  });
  p.rect(X(60), X(41) + Math.round(b), Math.max(1, X(1.5)), X(2), e);
  return p;
}

function inkwell(f) {
  const p = mk(112, 100), c = '#8a4ab0', b = [0, 1, 2, 1][f % 4], w = f * 1.57;
  const tent = (i, dark) => p.L(q => {
    const x0 = 34 + i * 9, dir = (i - 2.5) / 2.5, sw = Math.sin(w + i * 1.3) * 5;
    const pts = [x0, 62, x0 + dir * 22, 78, x0 + dir * 30 + sw, 98, x0 + dir * 44 + sw, 84 - (i % 2) * 6 + sw * 0.5];
    q.curve(pts, 7, 1.8, c, { bias: dark ? -0.28 : 0, steps: 18 });
    if (!dark) for (let k = 1; k < 6; k++) { const t = k / 7, u = 1 - t; const bx = u * u * u * pts[0] + 3 * u * u * t * pts[2] + 3 * u * t * t * pts[4] + t * t * t * pts[6], by = u * u * u * pts[1] + 3 * u * u * t * pts[3] + 3 * u * t * t * pts[5] + t * t * t * pts[7]; q.ell(bx, by + 2, 1.6, 1.3, '#f0b8d8'); }
  });
  for (let i = 0; i < 6; i += 2) tent(i + 0.5, true);
  p.L(q => q.curve([70, 60, 96, 64, 100, 40 + Math.sin(w) * 4, 106, 34 + Math.sin(w) * 6], 6, 2, c, { bias: -0.1 }));
  p.L(q => {
    q.ball(54, 42 + b, 27, 27, c, { tex: tex(41, 0.1, 0.2), bias: 0.02 });
    for (const [x, y, r] of [[40, 30, 4], [48, 22, 2.5], [36, 44, 3], [62, 24, 3]]) q.ball(x, y + b, r, r, '#a868c8', { bias: 0.1 });
    q.ell(44, 26 + b, 5, 3, '#d8a8f0');
  });
  for (let i = 0; i < 6; i++) if (i !== 2) tent(i, false); else tent(i, false);
  // face
  const fy = 46 + b;
  for (const [x, big] of [[52, 0], [68, 1]]) {
    p.ell(x, fy, 6.5, 7.5, '#2a1030'); p.ell(x, fy, 5.5, 6.5, '#fff8e8');
    p.ell(x + 2, fy + 1, 2.6, 3.6, '#1a1020'); p.px(x + 1, fy - 1, '#ffffff');
    p.rect(x - 7, fy - 8, 14, 4, ramp(c)[1]);
    p.line(x - 6, fy - (big ? 9 : 6), x + 6, fy - (big ? 6 : 9), '#2a1030', 2);
  }
  // monocle
  for (let a = 0; a < 6.3; a += 0.05) { p.px(68 + Math.cos(a) * 8.5, fy + Math.sin(a) * 8.5, '#f0c040'); p.px(68 + Math.cos(a) * 9.3, fy + Math.sin(a) * 9.3, '#a07820'); }
  p.line(76, fy + 4, 80, fy + 20, '#f0c040');
  // moustache + mouth
  p.ell(61, fy + 15, 7, 3 + (f % 2), '#3a0c28'); p.rect(57, fy + 13, 8, 1, '#ffffff');
  p.L(q => { q.curve([61, fy + 10, 52, fy + 14, 46, fy + 8], 2.4, 1, '#2a2030'); q.curve([61, fy + 10, 70, fy + 14, 77, fy + 8], 2.4, 1, '#2a2030'); });
  // top hat
  p.L(q => {
    q.ell(52, 20 + b, 20, 4.5, '#2a2434'); q.ell(51, 19 + b, 17, 3, '#463e58');
    q.facet([40, 19 + b, 38, 0 + b + 1, 64, 0 + b + 1, 63, 19 + b], '#3a3248', { gx: 0.9, gy: 0.1 });
    q.poly([40, 13 + b, 63, 13 + b, 63, 18 + b, 40, 18 + b], '#c02a48'); q.rect(54, 13 + b, 5, 5, '#f0c040');
  });
  // bow tie
  p.L(q => { q.facet([60, 72 + b, 50, 67 + b, 50, 78 + b], '#d02a48'); q.facet([60, 72 + b, 70, 67 + b, 70, 78 + b], '#d02a48'); q.ball(60, 72 + b, 2.5, 2.5, '#f0c040'); });
  return p;
}

function engine(f) {
  const p = mk(112, 108), b = f % 2, iron = '#5a5a68', brass = '#b08040';
  p.L(q => { q.box(18, 8, 10, 40, iron); q.box(16, 6, 14, 5, brass); q.box(34, 18, 8, 30, iron); q.box(32, 16, 12, 4, brass); });
  p.G(q => { for (let i = 0; i < 3; i++) q.ell(23 + i * 3 + (f % 4), 4 - i + ((f + i) % 2), 4 - i, 2.5, alpha('#90e060', 0.5)); });
  // treads
  p.L(q => { q.box(10, 84, 84, 20, '#34303a'); for (let i = 0; i < 6; i++) { q.ball(20 + i * 13, 94, 7, 7, '#6a6470'); q.line(20 + i * 13, 94, 20 + i * 13 + Math.cos(f + i) * 5, 94 + Math.sin(f + i) * 5, '#2a2830'); } });
  // tank
  p.L(q => {
    q.box(14, 40 + b, 70, 46, iron, { grad: 1 });
    q.ball(49, 42 + b, 35, 14, iron, { bias: 0.05 });
    for (const y of [52, 76]) { q.rect(14, y + b, 70, 4, ramp(brass)[2]); q.hl(14, y + b, 70, ramp(brass)[4]); for (let x = 17; x < 84; x += 7) q.px(x, y + 2 + b, ramp(brass)[0]); }
  });
  // glass vat of bile
  p.L(q => {
    q.ball(46, 64 + b, 15, 15, brass);
    q.ball(46, 64 + b, 12, 12, glow('#70d040'), { bias: -0.1 });
    for (let i = 0; i < 6; i++) { const y = 74 - ((i * 7 + f * 3) % 20); q.ell(40 + (i * 5) % 13, y + b, 1.5, 1.5, '#e0ffb0'); }
    q.ell(41, 58 + b, 3, 2, '#f0ffe0');
  });
  // face / furnace
  p.L(q => { q.facet([70, 44 + b, 98, 50 + b, 100, 82 + b, 70, 86 + b], '#6a6070', { mid: 0.55 }); });
  p.rect(80, 56 + b, 14, 5, '#140c10'); p.rect(83, 57 + b, 9, 3, '#ffb030'); p.rect(88, 57 + b, 3, 1, '#ffffff');
  p.rect(80, 68 + b, 16, 10, '#140c10');
  for (let x = 81; x < 96; x += 3) { p.rect(x, 69 + b, 2, 8, (x + f) % 2 ? '#ff7020' : '#ffa030'); }
  // spout arm
  p.L(q => { q.curve([84, 46 + b, 100, 30 + b, 108, 40 + b], 4, 3.5, brass); q.box(103, 40 + b, 8, 6, iron); });
  p.G(q => { q.rect(106, 47 + b + (f % 4) * 3, 2, 3, '#90f060'); });
  p.L(q => { q.ball(66, 30 + b, 6, 6, brass); q.ell(66, 30 + b, 4, 4, '#f0e8d0'); q.line(66, 30 + b, 68 + (f % 2), 27 + b, '#c02020'); });
  return p;
}

function train(f) {
  const p = mk(150, 104), b = f % 2, c = '#3e3a58', g = '#b89a58', gl = '#70f0d0';
  // ghost smoke
  p.G(q => { for (let i = 0; i < 7; i++) { const t = ((i / 7) + f * 0.06) % 1; q.ell(112 - t * 80, 16 - Math.sin(t * 3) * 8 + 4, 5 + t * 9, 4 + t * 5, alpha(gl, 0.45 - t * 0.35)); } });
  // cab
  p.L(q => {
    q.box(8, 26 + b, 40, 56, c, { grad: 1 }); q.facet([2, 28 + b, 8, 18 + b, 50, 18 + b, 54, 28 + b], '#2a2640');
    q.rect(16, 34 + b, 22, 18, '#120c20'); q.rect(18, 36 + b, 18, 14, '#40c0b0'); q.rect(18, 36 + b, 18, 5, '#a0fff0'); q.vl(27, 34 + b, 18, '#120c20');
    q.rect(8, 60 + b, 40, 3, g);
  });
  // stack
  p.L(q => { q.facet([104, 44 + b, 100, 18 + b, 124, 18 + b, 118, 44 + b], c); q.box(98, 15 + b, 28, 6, g); q.ball(78, 40 + b, 9, 9, g); });
  // boiler
  p.L(q => {
    for (let y = 0; y < 38; y++) { const v = y / 37, k = v < 0.12 ? 3 : v < 0.25 ? 4 : v < 0.5 ? 2 : v < 0.8 ? 1 : 0; q.hl(44, 42 + y + b, 84, ramp(c)[k === 4 ? 3 : k]); if (k === 4) for (let x = 44; x < 128; x += 1) if ((x + y) % 3) q.px(x, 42 + y + b, ramp(c)[4]); }
    for (const x of [58, 76, 94, 112]) { q.rect(x, 42 + b, 3, 38, ramp(g)[2]); q.vl(x, 42 + b, 38, ramp(g)[3]); }
  });
  // skull face plate
  p.L(q => { q.ball(128, 60 + b, 13, 21, '#4a4668'); });
  p.ell(130, 54 + b, 5, 6, '#0c0814'); p.ell(131, 55 + b, 3, 3.5, gl); p.px(131, 54 + b, '#ffffff');
  p.ell(139, 55 + b, 2, 5, '#0c0814'); p.rect(139, 53 + b, 1, 4, gl);
  p.poly([124, 68 + b, 140, 66 + b, 138, 76 + b, 126, 76 + b], '#0c0814');
  for (let x = 126; x < 139; x += 3) { p.rect(x, 68 + b, 2, 3, '#e8e0d0'); p.rect(x, 73 + b, 2, 3, '#e8e0d0'); }
  p.L(q => { q.ball(128, 36 + b, 5, 5, g); }); p.ball(129, 36 + b, 3, 3, glow('#ffe080'), { lx: 0, ly: 0, bias: 0.3 });
  // cowcatcher
  p.L(q => { q.facet([118, 82, 134, 80, 149, 100, 116, 100], '#7a2a3a'); for (let i = 0; i < 5; i++) q.line(122 + i * 3, 83, 122 + i * 6, 99, '#2a1020'); });
  p.L(q => q.box(6, 78, 116, 7, '#2a2636'));
  for (const [x, r] of [[24, 10], [56, 12], [84, 12], [108, 9]]) p.L(q => {
    const y = 102 - r; q.ball(x, y, r, r, '#8a2a3a'); q.ell(x, y, r - 3, r - 3, '#1e1a2a');
    for (let k = 0; k < 4; k++) { const a = k * 0.785 + f * 0.4; q.line(x - Math.cos(a) * (r - 3), y - Math.sin(a) * (r - 3), x + Math.cos(a) * (r - 3), y + Math.sin(a) * (r - 3), ramp(g)[2]); }
    q.ball(x, y, 2.5, 2.5, g);
  });
  const o = Math.round(Math.cos(f * 1.57) * 4), o2 = Math.round(Math.sin(f * 1.57) * 4);
  p.L(q => q.line(56 + o, 90 + o2, 84 + o, 90 + o2, '#c8c8d8', 2));
  return p;
}

function tyrant(f) {
  const p = mk(140, 116), b = [0, 1, 2, 1][f % 4], c = '#8a3a2e', belly = '#d8a060', w = Math.sin(f * 1.57) * 3;
  p.L(q => { q.limb(62, 76, 70, 96, 9, 6, c, { bias: -0.3 }); q.limb(70, 96, 66, 110, 6, 5, c, { bias: -0.3 }); q.ell(72, 111, 10, 3.5, ramp(c)[0]); });
  p.L(q => q.curve([50, 70, 20, 80, 14, 96 + w, 2, 88 + w], 14, 2, c, { steps: 20, tex: tex(5, 0.2) }));
  p.L(q => spikes(q, [[14, 86, -4, -9, 3], [24, 78, -4, -12, 4], [34, 68, -5, -14, 4], [44, 58, -6, -16, 5], [54, 48, -6, -17, 5], [64, 40, -5, -16, 5], [76, 32, -4, -13, 4]].map(([x, y, dx, dy, k]) => [x, y + b, dx, dy, k]), '#f0a040'));
  p.L(q => {
    q.limb(48, 70 + b, 74, 50 + b, 18, 17, c, { tex: tex(6, 0.25, 0.3) });
    q.limb(58, 78 + b, 84, 56 + b, 9, 9, belly, { bias: -0.05 });
    for (let i = 0; i < 6; i++) q.line(58 + i * 5, 84 + b - i * 4.4, 64 + i * 5, 88 + b - i * 4.6, ramp(belly)[1]);
    q.limb(78, 50 + b, 92, 34 + b, 13, 11, c, { tex: tex(7, 0.25, 0.3) });
  });
  // glowing cracks
  for (const [x, y] of [[50, 62], [62, 54], [70, 44], [40, 70]]) { p.line(x, y + b, x + 4, y + 4 + b, '#ffb040'); p.line(x + 4, y + 4 + b, x + 3, y + 8 + b, '#ff7020'); }
  p.L(q => { q.ball(52, 80 + b, 14, 15, c, { tex: tex(8, 0.25, 0.3) }); q.limb(54, 88, 48, 106, 7, 6, c); q.facet([40, 114, 44, 105, 56, 105, 68, 114], c); });
  for (let i = 0; i < 3; i++) p.rect(60 + i * 3, 112, 2, 2, '#fff0d0');
  // head
  const hy = 30 + b, open = 4 + (f % 4 === 2 ? 5 : f % 2 ? 2 : 0);
  p.L(q => { q.curve([92, hy - 8, 80, hy - 22, 70, hy - 18], 4, 1, '#e8dcc0'); });
  p.poly([96, hy + 4, 132, hy + 4, 126, hy + 8 + open, 98, hy + 10], '#3a0c10');
  p.G(q => q.ell(108, hy + 8, 8, 2 + open / 3, alpha('#ffa030', 0.8)));
  p.L(q => q.facet([94, hy + 8, 128, hy + 8 + open, 126, hy + 13 + open, 96, hy + 16], c, { mid: 0.45 }));
  for (let x = 104; x < 126; x += 4) { const y = hy + 8 + (x - 94) / 34 * open; p.poly([x, y, x + 1.5, y - 4, x + 3, y], '#fff8e8'); }
  p.L(q => { q.ball(98, hy, 14, 12, c, { tex: tex(9, 0.2) }); q.facet([100, hy - 10, 132, hy - 4, 136, hy + 5, 100, hy + 7], c, { mid: 0.62 }); });
  for (let x = 106; x < 134; x += 4) p.poly([x, hy + 6, x + 1.5, hy + 10, x + 3, hy + 6], '#fff8e8');
  p.L(q => q.curve([96, hy - 8, 88, hy - 26, 76, hy - 26], 4.5, 1, '#f0e4c8'));
  p.line(98, hy - 7, 112, hy - 3, ramp(c)[0], 2);
  eye(p, 104, hy - 3, '#ffe040', 4, 3); p.vl(106, hy - 3, 3, '#000000');
  p.rect(130, hy - 1, 2, 2, '#2a0c0c');
  p.L(q => { q.limb(82, 62 + b, 94, 70 + b, 4, 3, c); q.line(95, 70 + b, 99, 74 + b, '#fff0d0'); q.line(94, 72 + b, 97, 76 + b, '#fff0d0'); });
  return p;
}

function erebon(f, o = {}) {
  const p = mk(176, 140), b = [0, 1, 2, 1][f % 4], sh = o.shell ?? '#7a6470', fl = o.flesh ?? '#6a3a6a', gl = o.glow ?? '#ff6a30';
  const w = f * 1.57;
  // tendrils
  for (let i = 0; i < 7; i++) p.L(q => { const x = 30 + i * 18, s = Math.sin(w + i) * 6; q.curve([x, 100, x + s, 118, x - s + 8, 128, x + 10 + s, 137], 7, 1.5, fl, { bias: i % 2 ? -0.2 : 0 }); });
  // rear spines
  const spines = [];
  for (let i = 0; i < 11; i++) { const a = Math.PI * (1.02 + i * 0.096); spines.push([84 + Math.cos(a) * 52, 92 + b + Math.sin(a) * 46, Math.cos(a) * (26 + (i % 2) * 12), Math.sin(a) * (26 + (i % 2) * 14), 7]); }
  p.L(q => spikes(q, spines, o.spine ?? '#c8b8a8'));
  p.L(q => {
    q.ball(84, 100 + b, 70, 62, sh, { tex: (x, y) => (noise(x * 0.12, y * 0.12, 3) - 0.5) * 0.35 + Math.sin(Math.hypot(x - 84, (y - 120) * 1.2) * 0.4) * 0.08, dither: 0.6 });
    for (let y = 112; y < 140; y++) for (let x = 0; x < 176; x++) if (y > 110 + Math.sin(x * 0.3) * 3) q.clear(x, y);
    // plate seams
    for (let i = -3; i <= 3; i++) q.curve([84 + i * 8, 42 + b, 84 + i * 26, 70 + b, 84 + i * 21, 110], 1, 1.2, [ramp(sh)[0], ramp(sh)[0], ramp(sh)[0], ramp(sh)[1], ramp(sh)[1]]);
  });
  // molten fissures
  for (let i = 0; i < 9; i++) {
    let x = 34 + hash(i, 1, 5) * 100, y = 56 + hash(i, 2, 5) * 40 + b;
    for (let k = 0; k < 5; k++) { const nx = x + (hash(i, k, 7) - 0.5) * 12, ny = y + 4 + hash(i, k, 8) * 4; if (p.get(nx | 0, ny | 0) && p.get(x | 0, y | 0)) { p.line(x, y, nx, ny, gl); if (k % 2 === 0) p.px(x, y, '#fff0a0'); } x = nx; y = ny; }
  }
  p.L(q => spikes(q, [[50, 62, -10, -22, 6], [70, 50, -3, -26, 6], [96, 50, 5, -24, 6], [116, 62, 12, -20, 6], [84, 70, 0, -18, 5], [60, 84, -8, -14, 4]].map(([x, y, dx, dy, k]) => [x, y + b, dx, dy, k]), o.spine ?? '#c8b8a8'));
  // maw
  p.L(q => { q.ball(122, 98 + b, 30, 22, fl, { tex: tex(12, 0.3, 0.25) }); });
  const open = 7 + (f % 4 === 1 || f % 4 === 2 ? 3 : 0);
  p.ell(130, 106 + b, 20, open + 2, '#1a0610');
  p.ell(130, 107 + b, 13, open - 2, mix(gl, '#400000', 0.5)); p.ell(131, 107 + b, 7, Math.max(1, open - 5), gl);
  for (let i = 0; i < 9; i++) { const x = 113 + i * 4, e = Math.sqrt(Math.max(0, 1 - ((x + 2 - 130) / 20) ** 2)) * (open + 2); p.poly([x, 106 + b - e - 1, x + 2, 106 + b - e + 5, x + 4, 106 + b - e - 1], '#f4ecd8'); p.poly([x, 106 + b + e + 1, x + 2, 106 + b + e - 4, x + 4, 106 + b + e + 1], '#f4ecd8'); }
  // the eye
  p.L(q => q.ball(118, 84 + b, 13, 11, ramp(sh).slice(0, 4).concat(ramp(sh)[3])));
  p.ell(119, 85 + b, 10, 8, '#1a0610');
  p.ball(120, 85 + b, 8, 7, glow(gl), { lx: 0, ly: 0, bias: 0.25 });
  p.ell(121, 85 + b, 1.8, 6, '#1a0000'); p.rect(116, 81 + b, 2, 2, '#ffffff');
  for (const [x, y] of [[98, 92], [140, 88], [100, 104]]) { p.ell(x, y + b, 3.5, 3, '#1a0610'); p.ell(x, y + b, 2.2, 2, gl); }
  return p;
}

function wing(q, x, y, s, dir, len, c, n = 7, spread = 1.3, base = -0.9, lift = 0) {
  // A fan of feathers from (x,y). dir -1 left, 1 right.
  for (let i = n - 1; i >= 0; i--) {
    const t = i / (n - 1), a = base + t * spread - lift, L = len * (1 - t * 0.45);
    const ex = x + Math.cos(a) * L * dir, ey = y + Math.sin(a) * L;
    const mx = x + Math.cos(a - 0.25) * L * 0.55 * dir, my = y + Math.sin(a - 0.25) * L * 0.55;
    q.curve([x, y, mx, my, ex, ey], 5.5 * s, 1.2 * s, c, { bias: 0.12 - t * 0.3, steps: 10 });
  }
}

function godRictus(f) {
  const p = mk(180, 160), b = [0, -1, -2, -1][f % 4], lift = [0, 0.06, 0.12, 0.06][f % 4], cx = 90;
  // halo clock
  p.G(q => {
    for (let a = 0; a < 6.283; a += 0.008) for (let r = 0; r < 2; r++) q.px(cx + Math.cos(a) * (40 + r), 52 + b + Math.sin(a) * (40 + r), r ? '#c89a30' : '#ffe890');
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; q.line(cx + Math.cos(a) * 34, 52 + b + Math.sin(a) * 34, cx + Math.cos(a) * 39, 52 + b + Math.sin(a) * 39, '#ffe890', i % 3 ? 1 : 2); }
    q.line(cx, 52 + b, cx + Math.cos(f * 0.4 - 1.6) * 30, 52 + b + Math.sin(f * 0.4 - 1.6) * 30, alpha('#ffe890', 0.7));
  });
  for (const d of [-1, 1]) {
    p.L(q => wing(q, cx + d * 10, 92 + b, 1, d, 58, '#6a3a9a', 6, 1.0, 0.1, -lift));
    p.L(q => wing(q, cx + d * 10, 74 + b, 1.1, d, 74, '#e8c060', 7, 1.1, -0.45, lift));
    p.L(q => wing(q, cx + d * 8, 64 + b, 1.2, d, 70, '#d8d0f0', 8, 1.0, -0.95, lift));
  }
  // robe
  p.L(q => {
    const r = ramp('#b02a48'), r2 = ramp('#2a8a6a');
    q.poly([cx - 14, 70 + b, cx + 14, 70 + b, cx + 22, 110, cx + 34, 150, cx + 18, 144, cx + 8, 156, cx, 146, cx - 8, 156, cx - 18, 144, cx - 34, 150, cx - 22, 110], (x, y) => {
      const R = x < cx ? r : r2, fold = Math.sin((x - cx) * 0.55 + y * 0.05) * 0.18;
      const l = 0.62 - (x - cx) / 90 - (y - 70) / 220 + fold;
      const dia = ((Math.floor((x + y) / 8) + Math.floor((x - y + 400) / 8)) % 2) && y > 118 ? -0.2 : 0;
      return R[Math.max(0, Math.min(4, Math.floor((l + dia) * 5)))];
    });
    q.line(cx, 72 + b, cx, 146, '#f0c040', 2);
    for (let y = 84; y < 140; y += 12) { q.poly([cx, y - 4 + b, cx + 3, y + b, cx, y + 4 + b, cx - 3, y + b], '#ffe070'); }
  });
  // arms spread like a conductor
  for (const d of [-1, 1]) {
    p.L(q => { q.limb(cx + d * 12, 76 + b, cx + d * 30, 84 + b, 6, 5, d < 0 ? '#b02a48' : '#2a8a6a'); q.limb(cx + d * 30, 84 + b, cx + d * 44, 70 + b - lift * 30, 5, 6, d < 0 ? '#b02a48' : '#2a8a6a'); });
    p.L(q => q.ball(cx + d * 46, 66 + b - lift * 30, 4, 4.5, '#f8f4f0'));
  }
  p.L(q => { q.line(cx + 47, 64 + b, cx + 62, 40 + b, '#ffffff', 1); });
  p.G(q => { q.ball(cx + 63, 39 + b, 4, 4, glow('#ff80c0'), { lx: 0, ly: 0, bias: 0.3 }); q.ball(cx - 47, 56 + b, 5, 5, glow('#a080ff'), { lx: 0, ly: 0, bias: 0.2 + lift }); });
  // mantle & ruff
  p.L(q => { q.ball(cx - 14, 74 + b, 9, 6, '#e8c060'); q.ball(cx + 14, 74 + b, 9, 6, '#e8c060'); });
  p.L(q => { for (let i = -4; i <= 4; i++) q.ball(cx + i * 3.4, 68 + b + Math.abs(i) * 0.6, 3.4, 4, '#faf4ec'); });
  // head
  p.L(q => { for (const d of [-1, 1]) q.curve([cx + d * 6, 46 + b, cx + d * 22, 40 + b, cx + d * 20, 66 + b], 5, 2, '#f0d040'); });
  p.L(q => q.ball(cx, 54 + b, 10, 12, '#f6f0f0', { bias: 0.15 }));
  for (const d of [-1, 1]) {
    p.poly([cx + d * 2, 53 + b, cx + d * 8, 50 + b, cx + d * 7, 55 + b, cx + d * 3, 55 + b], '#1a0820');
    p.rect(cx + d * 5 - (d < 0 ? 1 : 0), 52 + b, 2, 2, '#ff3060');
    p.line(cx + d * 5, 56 + b, cx + d * 6, 61 + b, d < 0 ? '#3050d0' : '#d01030');
  }
  p.line(cx - 6, 60 + b, cx, 63 + b, '#c01030'); p.line(cx, 63 + b, cx + 6, 60 + b, '#c01030'); p.hl(cx - 3, 62 + b, 7, '#ffffff'); p.hl(cx - 3, 63 + b, 7, '#c01030');
  // crown of three horns
  p.L(q => {
    q.curve([cx - 5, 46 + b, cx - 20, 22 + b, cx - 32, 34 + b], 5.5, 1.2, '#b02a48');
    q.curve([cx + 5, 46 + b, cx + 20, 22 + b, cx + 32, 34 + b], 5.5, 1.2, '#2a8a6a');
    q.curve([cx, 45 + b, cx - 2, 26 + b, cx + 4, 14 + b], 5, 1, '#5a2a8a');
    for (const [x, y] of [[-32, 36], [32, 36], [4, 13]]) q.ball(cx + x, y + b, 3, 3, '#f0c040');
    q.box(cx - 10, 42 + b, 20, 5, '#f0c040'); q.ball(cx, 44 + b, 2.2, 2.2, '#ff3060');
  });
  return p;
}

// ------------------------------------------------------------ Aeons (summons)
function aeon(id, f) {
  const p = mk(128, 112), cx = 64, lift = [0, 0.08, 0.16, 0.08][f % 4], b = [0, -1, -2, -1][f % 4];
  if (id === 'ember') {
    const fire = ['#a02018', '#e04a1c', '#ff8a2a', '#ffc84a', '#fff4b0'];
    for (let i = -1; i <= 1; i++) p.L(q => q.curve([cx, 66, cx + i * 10, 90, cx + i * 26 + lift * 30, 108], 5, 1, fire));
    for (const d of [-1, 1]) { p.L(q => wing(q, cx + d * 6, 56 + b, 1, d, 54, fire, 8, 1.2, -0.85, lift)); p.G(q => wing(q, cx + d * 6, 54 + b, 0.6, d, 36, fire.slice(2).concat([fire[4], fire[4]]), 5, 1.0, -0.9, lift)); }
    p.L(q => { q.ball(cx, 60 + b, 10, 15, fire); q.limb(cx, 52 + b, cx + 2, 36 + b, 6, 5, fire); q.ball(cx + 2, 33 + b, 7, 7, fire); spikes(q, [[cx, 28 + b, -6, -14, 2.5], [cx + 3, 27 + b, 2, -16, 2.5], [cx + 6, 28 + b, 8, -12, 2]], fire); });
    p.poly([cx + 7, 32 + b, cx + 15, 35 + b, cx + 7, 37 + b], '#ffe080'); p.rect(cx + 3, 31 + b, 2, 2, '#401010');
  } else if (id === 'rime' || id === 'aurenne' || id === 'grove') {
    const cfg = { rime: ['#8ad0f8', '#e8f8ff', '#3a78c8', '#bff0ff'], aurenne: ['#fff0c0', '#ffffff', '#e0a040', '#ff9a5a'], grove: ['#6ac07a', '#e8ffd8', '#8a5a3a', '#f0a0c0'] }[id];
    const [c1, c2, c3, hair] = cfg;
    if (id === 'grove') for (const d of [-1, 1]) p.L(q => { q.curve([cx + d * 4, 34 + b, cx + d * 20, 20, cx + d * 30, 6], 2.5, 1, c3); q.curve([cx + d * 16, 22, cx + d * 30, 22, cx + d * 38, 14], 1.8, 0.8, c3); q.curve([cx + d * 22, 15, cx + d * 18, 8, cx + d * 20, 2], 1.5, 0.8, c3); for (const [x, y] of [[30, 7], [38, 15], [20, 4], [26, 22]]) q.ball(cx + d * x, y, 4, 3.5, c1); });
    else for (const d of [-1, 1]) {
      if (id === 'rime') p.L(q => { for (let i = 0; i < 6; i++) { const a = -0.95 + i * 0.33 - lift, L = 52 - i * 5; const ex = cx + d * (8 + Math.cos(a) * L), ey = 50 + b + Math.sin(a) * L; const nx = -Math.sin(a) * 5 * d, ny = Math.cos(a) * 5; const mx = (cx + ex) / 2, my = (50 + ey) / 2; q.facet([cx + d * 6, 50 + b, mx + nx, my + ny, ex, ey, mx - nx, my - ny], c1, { mid: 0.65 - i * 0.05 }); q.line(cx + d * 6, 50 + b, ex, ey, c2); } });
      else { p.L(q => wing(q, cx + d * 6, 54 + b, 1, d, 54, '#e4dcf0', 8, 1.2, -0.9, lift)); p.L(q => wing(q, cx + d * 6, 62 + b, 0.8, d, 40, '#f0d890', 5, 0.9, 0.2, lift)); }
    }
    if (id === 'aurenne') p.G(q => { for (let a = 0; a < 6.283; a += 0.02) { q.px(cx + Math.cos(a) * 16, 30 + b + Math.sin(a) * 16, '#ffd860'); } for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + lift; q.line(cx + Math.cos(a) * 18, 30 + b + Math.sin(a) * 18, cx + Math.cos(a) * 23, 30 + b + Math.sin(a) * 23, '#ffd860'); } });
    p.L(q => q.curve([cx, 26 + b, cx - 4, 50 + b, cx + 6 + lift * 20, 84 + b], 11, 6, hair, { bias: -0.1 }));
    p.L(q => { for (const d of [-1, 1]) q.curve([cx + d * 5, 30 + b, cx + d * 16, 50 + b, cx + d * (14 + lift * 20), 72 + b], 5, 1.5, hair); });
    p.L(q => {
      const r = ramp(c1);
      q.poly([cx - 7, 42 + b, cx + 7, 42 + b, cx + 6, 56 + b, cx + 20, 100, cx + 8, 96, cx, 108, cx - 8, 96, cx - 20, 100, cx - 6, 56 + b], (x, y) => r[Math.max(0, Math.min(4, Math.floor((0.65 - (x - cx) / 50 - (y - 40) / 160 + Math.sin((x - cx) * 0.7) * 0.12) * 5)))]);
      q.line(cx, 46 + b, cx, 104, c3, 1); q.hl(cx - 6, 55 + b, 12, c3); q.hl(cx - 6, 56 + b, 12, c3);
      if (id === 'grove') for (let i = 0; i < 8; i++) q.ball(cx - 12 + hash(i, 3) * 24, 70 + hash(i, 4) * 26, 2, 2, hair);
    });
    for (const d of [-1, 1]) p.L(q => { q.limb(cx + d * 7, 45 + b, cx + d * 20, 54 + b - lift * 40, 2.6, 2, c1); q.ball(cx + d * 22, 54 + b - lift * 40, 2.2, 2.2, '#f8e0d0'); });
    p.L(q => { q.ball(cx, 32 + b, 6.5, 7.5, [ '#c89888', '#e8b8a8', '#f8dccc', '#fff0e8', '#ffffff']); });
    p.L(q => { q.ball(cx, 27 + b, 8, 5.5, hair); q.rect(cx - 8, 27 + b, 3, 12, ramp(hair)[2]); q.rect(cx + 5, 27 + b, 3, 12, ramp(hair)[1]); });
    p.hl(cx - 4, 33 + b, 2, '#4a3050'); p.hl(cx + 2, 33 + b, 2, '#4a3050'); p.px(cx, 37 + b, '#c06070');
    if (id === 'rime') p.L(q => spikes(q, [[cx - 5, 25 + b, -3, -9, 2], [cx, 24 + b, 0, -14, 2.5], [cx + 5, 25 + b, 3, -9, 2]], '#d8f4ff'));
  } else if (id === 'storm') {
    p.L(q => { for (let i = 0; i < 9; i++) q.ball(24 + i * 10, 88 + Math.sin(i * 2 + f) * 3, 13, 10, '#6a6a90'); });
    p.G(q => { for (const x of [30, 64, 98]) { let px = x, py = 92; for (let k = 0; k < 4; k++) { const nx = px + (hash(x, k, f) - 0.5) * 10; q.line(px, py, nx, py + 5, '#fff080', 1); px = nx; py += 5; } } });
    p.L(q => { q.facet([cx - 22, 90, cx - 16, 48 + b, cx + 16, 48 + b, cx + 22, 90], '#4a4a8a', { mid: 0.55 }); q.line(cx - 14, 52 + b, cx + 14, 84, '#e0c040', 3); });
    p.L(q => { q.limb(cx + 14, 54 + b, cx + 30, 40 + b, 5, 4, '#4a4a8a'); q.line(cx + 32, 70, cx + 32, 14 + b, '#a08050', 3); });
    p.G(q => { q.ball(cx + 32, 12 + b, 7, 7, glow('#ffe040'), { lx: 0, ly: 0, bias: 0.2 }); for (let i = 0; i < 5; i++) { const a = i * 1.3 + f; q.line(cx + 32, 12 + b, cx + 32 + Math.cos(a) * 13, 12 + b + Math.sin(a) * 11, '#ffffa0'); } });
    p.L(q => q.ball(cx + 31, 40 + b, 4.5, 4.5, '#d8a888'));
    p.L(q => q.ball(cx, 38 + b, 11, 12, '#d8a888'));
    p.L(q => { q.facet([cx - 12, 40 + b, cx + 12, 40 + b, cx + 8, 62 + b, cx, 78 + b, cx - 8, 62 + b], '#e8e8f4'); for (let i = -6; i <= 6; i += 4) q.line(cx + i, 46 + b, cx + i * 0.5, 66 + b, '#a8a8c8'); q.ball(cx, 29 + b, 12, 7, '#e8e8f4'); });
    p.rect(cx - 7, 35 + b, 5, 2, '#ffffff'); p.rect(cx + 2, 35 + b, 5, 2, '#ffffff'); p.rect(cx - 6, 37 + b, 3, 2, '#ffe040'); p.rect(cx + 3, 37 + b, 3, 2, '#ffe040');
  } else if (id === 'dusk') {
    p.G(q => { q.ell(cx, 44, 34, 34, alpha('#c8a0ff', 0.5)); q.ell(cx, 44, 31, 31, '#f0e0ff'); q.ell(cx + 3, 43, 29, 29, '#120a24'); });
    const w = wolf(f, { s: 2.3, c: '#3a3060', m: '#8a70d0', spike: '#c8a0ff', eye: '#80f0ff' });
    p.blit(w, 8, 18);
  }
  return p;
}

function humanoid(look, f, o = {}) {
  const src = figure(look, 3, o.pose ?? (f % 4 < 2 ? 'ready' : 'ready'), f % 2);
  return src.crop(8, 8, 44, 46);
}
function revenant(f) {
  const p = humanoid({ ...LOOKS.guard, skin: '#4a3a40', helm: '#3a3040', top: '#6a2a2a', trim: '#ff8a30', legs: '#2a2030', boots: '#1a1420', weapon: 'great', cape: '#ff6a20', eye: '#ffcc40' }, f);
  const out = new Pix(44, 50); out.blit(p, 0, 4);
  for (let i = 0; i < 10; i++) { const x = 10 + hash(i, f, 3) * 22, y = 8 + hash(i, f, 4) * 30; if (out.get(x | 0, (y + 6) | 0)) { out.px(x, y, i % 2 ? '#ffb040' : '#ff6020'); out.px(x, y + 1, '#ff8030'); } }
  return out;
}
function aura(src, c, f, pad = 8) {
  const out = new Pix(src.w + pad * 2, src.h + pad);
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.get(x, y)) {
    const up = 2 + Math.floor(noise(x * 0.4, f * 0.9, 2) * 7);
    for (let k = 1; k <= up; k++) out.px(x + pad, y + pad - k, alpha(c, 0.55 - k * 0.05));
    out.px(x + pad - 1, y + pad, alpha(c, 0.6)); out.px(x + pad + 1, y + pad, alpha(c, 0.6));
  }
  // clear inside then draw
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.get(x, y)) out.d[(y + pad) * out.w + x + pad] = src.get(x, y);
  return out;
}

export const PAINTERS = {
  wolf: f => wolf(f), sentry: f => humanoid({ ...LOOKS.guard, top: '#7a5a3a', helm: '#8a7a6a', cape: '#5a6a7a' }, f),
  trooper: f => humanoid('trooper', f),
  hound: f => wolf(f, { c: '#8a7a70', m: '#b0a090', mech: 1, eye: '#ff3020', s: 0.9 }),
  imp, shroom, wisp: f => wisp(f), beetle, drone, crawler, shade: f => ghost(f), rat, mask,
  seraph: f => sentinel(f, 0.8), ray, spawn: f => spawnling(f), revenant,
  b_strider: f => strider(f, { s: 1.5, c: '#6a4a4a', g: '#d0a040' }),
  b_inkwell: inkwell, b_engine: engine, b_train: train,
  b_rictus: f => aura(humanoid('rictus', f, { pose: f % 4 < 2 ? 'ready' : 'cast' }), '#ff60c0', f),
  b_cael: f => aura(humanoid('cael', f), '#9060ff', f),
  b_warden: f => sentinel(f, 1.8, '#f0e8d8', '#e0b040', '#ff6080'),
  b_shell: f => erebon(f), b_god: godRictus, b_tyrant: tyrant,
  b_echo: f => erebon(f, { shell: '#4a6a8a', flesh: '#3a4a8a', glow: '#40e0ff', spine: '#b0e0f0' }),
};
export const paintAeon = aeon;
export function monster(id, f = 0) { return PAINTERS[id](f); }

export function cat(f, dir = 3) {
  const p = mk(20, 16), c = '#e8a050', b = f % 2;
  p.L(q => { q.curve([5, 10, 1, 8, 3, 3 + b], 1.3, 1, c); });
  p.L(q => { for (const [x, o] of [[7, b], [13, -b]]) { q.rect(x + o, 11, 2, 4, '#c87838'); } q.ball(10, 10, 5.5, 3.5, c); });
  p.L(q => { spikes(q, [[13, 5, -1, -4, 1.5], [17, 5, 1, -4, 1.5]], c); q.ball(15, 7, 4, 3.6, c); });
  p.px(15, 7, '#201010'); p.px(17, 7, '#201010'); p.px(18, 8, '#ff90a0'); p.vl(9, 8, 2, '#b06028'); p.vl(11, 8, 2, '#b06028');
  return dir === 2 ? p.flip() : p;
}
