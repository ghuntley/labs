// 48×48 dialogue busts, painted in the same palette language as the sprites.
import { Pix, C, mix, ramp, alpha, bayer, hash } from './pix.js';
import { LOOKS } from './sprites.js';

const BG = { lyra: '#7a2a3a', tam: '#2a4a7a', bram: '#2a5a4a', isolde: '#3a2a6a', hob: '#5a3a1a', rictus: '#4a1a4a', cael: '#1a1a3a', wick: '#3a3050', queen: '#6a5a2a', aurenne: '#8a5a3a' };

function backdrop(p, c) {
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    const d = Math.hypot(x - 18, y - 16) / 44, t = Math.floor(d * 6 + bayer(x, y) * 0.8) / 6;
    p.px(x, y, mix(mix(c, '#ffffff', 0.18), mix(c, '#08060e', 0.75), Math.min(1, t)));
  }
}
const skinR = c => [mix(c, '#4a1830', 0.6), mix(c, '#9a4048', 0.38), mix(c, '#c87060', 0.16), C(c), mix(c, '#fff8e8', 0.45)];

function humanBust(p, L, id) {
  const S = skinR(L.skin), H = ramp(L.hair), T = ramp(L.top), T2 = ramp(L.top2 ?? L.top), G = ramp(L.trim);
  const lay = fn => p.part(fn, null, { lit: 0.55, shade: 0.75 });
  const st = L.style, fem = !!L.fem;
  // back hair
  if (!L.hood && (st === 'long' || st === 'flare' || st === 'bob' || st === 'tail')) lay(q => {
    const len = st === 'bob' ? 34 : st === 'flare' ? 42 : 48;
    if (st === 'tail') q.curve([30, 10, 46, 10, 44, 30, 40, 44], 6, 2, H, { bias: -0.1 });
    else {
      q.facet([11, 16, 37, 16, 40, len - 4, 34, len, 24, len - 2, 14, len, 8, len - 4], H, { mid: 0.38 });
      for (let x = 12; x < 38; x += 4) q.line(x, 22, x + (x < 24 ? -2 : 2), len - 3, H[0]);
      if (st === 'flare') for (const [x, y, d] of [[10, 26, -1], [38, 26, 1], [10, 34, -1], [38, 34, 1]]) q.poly([x, y - 4, x + d * 7, y + 3, x, y + 4], H[1]);
    }
  });
  if (L.cape) lay(q => q.facet([4, 48, 10, 36, 38, 36, 46, 48], L.cape, { mid: 0.45 }));
  // shoulders
  lay(q => {
    q.facet([5, 48, 8, 41, 17, 37, 31, 37, 40, 41, 43, 48], T, { mid: 0.55, gx: 0.7 });
    if (L.top2) q.facet([24, 37, 31, 37, 40, 41, 43, 48, 24, 48], T2, { mid: 0.5 });
    q.poly([19, 37, 29, 37, 24, 46], L.coat ? G[3] : S[1]);
    q.line(18, 37, 24, 47, G[2]); q.line(30, 37, 24, 47, G[1]); q.line(17, 37, 23, 47, G[3]);
    if (L.top2) for (let i = 0; i < 6; i++) q.rect(10 + (i % 3) * 4 + (i > 2 ? 2 : 0), 42 + (i > 2 ? 3 : 0), 2, 2, G[3]);
  });
  if (L.pauldron) lay(q => { q.ball(10, 43, 7, 5, L.pauldron); q.ball(38, 43, 7, 5, L.pauldron, { bias: -0.1 }); });
  // neck
  lay(q => { q.rect(20, 28, 8, 11, S[1]); q.rect(20, 30, 8, 4, S[0]); q.rect(21, 34, 3, 4, S[2]); });
  if (L.scarf) lay(q => { q.ball(24, 38, 10, 4, L.scarf); q.facet([26, 39, 32, 39, 33, 48, 27, 48], L.scarf, { mid: 0.5 }); });
  if (L.ruff) lay(q => { for (let i = -4; i <= 4; i++) q.ball(24 + i * 3.3, 38 + Math.abs(i) * 0.5 - (i & 1), 3, 3.4, L.ruff); });
  // face: 3/4 view turned slightly left
  lay(q => {
    q.ell(34.5, 24.5, 2.2, 3, S[1]);
    const jaw = fem ? [13.5, 18, 14, 25, 16.5, 30, 21, 34, 24.5, 34.5, 29.5, 31.5, 33, 27, 34.5, 20, 34, 14, 24, 9, 14, 14] : [13.5, 18, 14, 26, 16, 31, 20.5, 34.5, 25.5, 34.5, 30.5, 32, 33.5, 28, 34.5, 20, 34, 14, 24, 9, 14, 14];
    q.poly(jaw, (x, y) => { const u = (x - 24) / 11 + (y - 24) / 30; return u > 0.75 ? S[1] : u > 0.42 ? S[2] : S[3]; });
    q.poly([14, 15, 34, 15, 34, 20, 14, 21], S[2]);
  });
  // eyes
  const eyeC = C(L.eye), lash = '#24121e';
  const fierce = ['cael', 'rictus', 'isolde', 'emperor', 'vance', 'trooper', 'guard', 'queen'].includes(id);
  const brow = mix(H[1], lash, 0.45);
  const eye = (x, y, w, right) => {
    p.rect(x, y, w, 4, '#f6eeec'); p.hl(x, y, w, '#cfc0c8');
    const iw = 3, jx = x + 1;
    p.rect(jx, y, iw, 4, eyeC); p.hl(jx, y, iw, mix(eyeC, lash, 0.6)); p.hl(jx, y + 3, iw, mix(eyeC, '#ffffff', 0.4));
    p.rect(jx + 1, y + 1, 1, 2, mix(eyeC, lash, 0.75)); p.px(jx, y + 1, '#ffffff');
    p.hl(x, y - 1, w, lash); p.px(right ? x + w : x - 1, y, lash);
    if (fem) { p.px(right ? x + w : x - 1, y - 1, lash); p.px(right ? x + w + 1 : x - 2, y - 2, lash); }
    if (!fem) { p.hl(x, y + 3, w, S[right ? 2 : 3]); p.hl(jx, y + 3, iw, mix(eyeC, S[1], 0.5)); }
    p.hl(x + 1, y + (fem ? 4 : 4), w - 2, alpha(S[0], 0.35));
    const by = y - 4;
    if (fierce) right ? p.line(x, by + 1, x + w, by - 1, brow) : p.line(x - 1, by - 1, x + w - 1, by + 1, brow);
    else { p.hl(x, by, w - 1, brow); p.px(right ? x + w - 1 : x - 1, by + 1, brow); }
  };
  eye(16, 23, 5, false); eye(26, 23, 5, true);
  // nose & mouth
  p.vl(23, 26, 3, S[2]); p.px(22, 28, S[1]); p.px(23, 29, S[1]);
  if (L.paint) {
    p.line(18, 30, 22, 32, '#c8102e'); p.line(22, 32, 26, 32, '#c8102e'); p.line(26, 32, 30, 29, '#c8102e'); p.hl(21, 31, 6, '#ffffff'); p.hl(22, 33, 4, '#8a0a20');
    p.vl(18, 28, 2, '#3050d0'); p.vl(28, 28, 2, '#d01030');
  } else {
    const lip = fem ? '#b04a58' : mix(S[0], '#802030', 0.3);
    if (id === 'tam' || id === 'vance') { p.hl(21, 31, 4, lip); p.px(25, 30, lip); }
    else { p.hl(21, 31, 4, lip); if (fem) p.hl(22, 32, 2, mix(lip, S[3], 0.5)); }
    if (fem) { p.rect(15, 28, 3, 1, alpha('#ff6070', 0.3)); p.rect(28, 28, 3, 1, alpha('#ff6070', 0.3)); }
  }
  if (L.beard) lay(q => { const B = ramp(L.beard), l = L.robe ? 12 : 3; q.facet([14, 24, 18, 30, 24, 29, 30, 30, 34, 24, 33, 31, 27, 36 + l * 0.6, 23, 38 + l, 19, 36 + l * 0.5, 15, 31], B, { mid: 0.55 }); for (let i = 0; i < 5; i++) q.line(18 + i * 3, 32, 20 + i * 2, 36 + l * 0.6, B[1]); q.hl(21, 32, 5, S[0]); });

  // front hair
  const strands = (q, list, r = H) => { for (const [x0, y0, x1, y1, x2, y2, w] of list) { q.curve([x0 + 0.8, y0 + 1, x1 + 0.8, y1 + 1, x2 + 0.8, y2 + 0.5], w, 0.6, [r[0], r[0], r[1], r[1], r[1]], { steps: 12 }); q.curve([x0, y0, x1, y1, x2, y2], w * 0.85, 0.5, r, { steps: 12, bias: x2 > 28 ? -0.08 : 0.06, dither: 0 }); } };
  if (L.hood) lay(q => { const K = ramp(L.hood); q.ball(24, 20, 15, 16, K); for (let y = 14; y < 40; y++) for (let x = 13; x < 35; x++) if (Math.hypot((x - 23.5) / 10, (y - 26) / 12) < 1) q.clear(x, y); q.facet([8, 48, 12, 32, 18, 36, 30, 36, 36, 32, 40, 48], K); });
  else if (st === 'helm') lay(q => { const K = ramp(L.helm); q.ball(24, 18, 13, 12, K); for (let y = 20; y < 34; y++) for (let x = 14; x < 34; x++) q.clear(x, y); q.rect(11, 18, 26, 3, K[1]); q.hl(11, 18, 26, K[3]); q.rect(22, 18, 3, 9, K[2]); q.rect(12, 20, 3, 10, K[2]); q.rect(33, 20, 3, 10, K[1]); q.curve([24, 7, 30, 0, 40, 6], 3, 1.5, T); });
  else if (st === 'jester') {
    lay(q => strands(q, [[14, 16, 11, 24, 13, 32, 3], [34, 16, 38, 24, 35, 32, 3]]));
    lay(q => { q.curve([20, 12, 8, -2, 3, 16], 7, 1.5, T); q.curve([28, 12, 40, -2, 45, 16], 7, 1.5, T2); q.curve([24, 10, 24, 2, 30, 1], 5, 2, ramp(L.cape)); q.ball(24, 13, 13, 7, T); q.facet([24, 6, 37, 10, 37, 17, 24, 17], T2); q.rect(11, 15, 26, 3, G[2]); q.hl(11, 15, 26, G[4]); for (let x = 13; x < 36; x += 5) q.px(x, 16, '#d01030'); q.ball(3, 18, 2.5, 2.5, G); q.ball(45, 18, 2.5, 2.5, G); });
  } else if (st === 'bald') lay(q => { q.ball(13.5, 23, 2.5, 5, H); q.ball(35, 23, 2.5, 5, H); });
  else {
    if (st === 'bun') lay(q => q.ball(27, 6, 6, 5, H));
    lay(q => {
      q.ball(24, 16, 13, 11, H, { bias: 0.05, dither: 0.2 });
      for (let y = 17; y < 30; y++) for (let x = 14; x < 35; x++) if (Math.hypot((x - 23.5) / 10, (y - 26) / 8.5) < 1) q.clear(x, y);
      const side = st === 'short' ? 26 : st === 'bob' ? 34 : st === 'bun' ? 27 : 40;
      if (st === 'tail' || st === 'bun') strands(q, [[24, 8, 14, 10, 14, 22, 4.5], [26, 8, 18, 12, 19, 19, 3.5], [27, 8, 35, 12, 34, 22, 4.5], [13, 18, 12, 26, 14, side + (st === 'tail' ? 6 : 0), 2.4], [35, 18, 36, 26, 34, side, 2.4]]);
      else if (st === 'long') strands(q, [[25, 8, 15, 10, 14, 23, 5], [26, 8, 20, 14, 20, 21, 3], [26, 8, 34, 11, 34, 23, 5], [27, 9, 30, 14, 29, 19, 3], [13, 18, 11, 30, 13, side, 3.2], [35, 18, 37, 30, 35, side, 3.2]]);
      else if (st === 'bob') strands(q, [[22, 8, 15, 12, 16, 21, 4], [24, 8, 20, 14, 21, 20, 3.5], [26, 8, 26, 14, 26, 20, 3.5], [27, 8, 32, 13, 31, 21, 4], [13, 16, 11, 28, 15, side, 4], [35, 16, 38, 28, 33, side, 4]]);
      else if (st === 'flare') { strands(q, [[24, 7, 14, 10, 13, 22, 5], [25, 8, 19, 14, 18, 22, 3.5], [26, 8, 25, 15, 23, 21, 3], [27, 8, 33, 12, 32, 22, 4.5], [28, 8, 37, 14, 36, 24, 4], [13, 18, 10, 28, 12, 38, 3], [36, 18, 38, 28, 36, 37, 3]]); for (const [x, y, dx, dy] of [[16, 9, -8, -5], [22, 6, -3, -7], [29, 6, 5, -6], [34, 10, 9, -3], [12, 15, -8, 1]]) q.poly([x - 3, y + 2, x + dx, y + dy, x + 3, y + 1], H[dx < 0 ? 3 : 2]); }
      else strands(q, [[22, 8, 15, 11, 15, 20, 4], [24, 8, 20, 13, 20, 19, 3.5], [26, 8, 27, 13, 26, 18, 3.5], [27, 8, 33, 12, 33, 20, 4], [13, 17, 13, 22, 14, side, 2.2], [35, 17, 35, 22, 34, side, 2.2]]);
      // sheen
      for (let a = 3.6; a < 4.7; a += 0.04) { const x = 24 + Math.cos(a) * 9, y = 16 + Math.sin(a) * 7; if (hash(x | 0, 1, 3) < 0.8) { q.over(x | 0, y | 0, H[4]); q.over(x | 0, (y | 0) + 1, H[3]); } }
    });
  }
  if (L.goggles) lay(q => { q.rect(11, 12, 26, 3, '#4a2e26'); for (const x of [18, 29]) { q.ball(x, 13, 5, 4.5, L.goggles); q.ball(x, 13, 3.3, 3, ['#2a6a8a', '#4aa0c0', '#7ad0e8', '#c0f0ff', '#ffffff']); } });
  if (L.crown) lay(q => { const K = ramp(L.crown); q.rect(15, 10, 18, 3, K[2]); for (let i = 0; i < 5; i++) q.poly([15 + i * 4, 10, 16.5 + i * 4, i === 2 ? 2 : 5, 18 + i * 4, 10], K[3]); q.rect(23, 10, 2, 2, '#e02040'); });
  if (L.hat) lay(q => { const K = ramp(L.hat); q.ell(24, 13, 22, 4, K[1]); q.ell(24, 12, 20, 3, K[2]); q.facet([13, 12, 35, 12, 30, 0, 18, 0], K); q.rect(14, 8, 20, 3, G[2]); });
  if (L.hat2) lay(q => { q.ball(24, 11, 14, 7, L.hat2); q.rect(11, 13, 26, 3, T[2]); q.curve([32, 9, 40, 2, 45, 4], 2, 1, '#ffffff'); });
  if (L.tophat) lay(q => { q.rect(11, 11, 26, 3, L.tophat); q.box(16, 0, 16, 12, ramp(L.tophat)); q.rect(16, 7, 16, 3, '#a02030'); });
  if (id === 'lyra') { p.rect(23, 41, 3, 3, '#ffd060'); p.px(24, 42, '#ff5030'); p.line(20, 37, 24, 41, '#e0b040'); p.line(28, 37, 24, 41, '#e0b040'); }
  if (id === 'cael') { p.rect(23, 42, 3, 3, '#c0c8ff'); p.px(24, 43, '#6030c0'); }
}

function toadBust(p, L) {
  const S = ramp(L.skin), B = ramp(L.belly), M = ramp(L.top), G = ramp(L.trim), K = ramp(L.cape);
  const lay = fn => p.part(fn, null, { lit: 0.55, shade: 0.75 });
  lay(q => q.curve([26, 12, 34, -2, 46, 10], 4, 2, K));
  lay(q => { q.facet([2, 48, 8, 36, 40, 36, 47, 48], K); });
  lay(q => { q.facet([10, 48, 13, 38, 35, 38, 38, 48], M); q.rect(22, 39, 4, 9, G[2]); q.ball(9, 42, 8, 6, G); q.ball(39, 42, 8, 6, G, { bias: -0.1 }); });
  lay(q => {
    q.ball(15, 15, 7, 7, S); q.ball(32, 15, 7, 7, S);
    q.ball(24, 26, 18, 12, S, { bias: 0.05 });
    for (let y = 29; y < 40; y++) for (let x = 4; x < 44; x++) if (q.get(x, y) && y > 30 + Math.abs(x - 23) * 0.05) q.px(x, y, y > 34 || x > 32 ? B[1] : B[2]);
  });
  for (const x of [15, 32]) { p.ell(x, 15, 4.6, 4.8, '#1a2a18'); p.ell(x, 15, 3.8, 4, '#f8e8a0'); p.rect(x - 2, 14, 4, 3, '#1a1410'); p.px(x - 2, 13, '#ffffff'); p.px(x - 1, 14, '#ffffff'); p.line(x - 5, x < 20 ? 10 : 12, x + 5, x < 20 ? 12 : 10, S[0], 1); p.hl(x - 4, 11 + (x < 20 ? 0 : 0), 8, S[1]); }
  for (let x = 9; x < 39; x++) { const y = 29 + Math.round(Math.sin((x - 9) / 30 * Math.PI) * 2.5); p.px(x, y, '#1a2a18'); }
  p.px(20, 23, S[0]); p.px(26, 23, S[0]);
  for (const [x, y] of [[12, 23], [35, 22], [30, 25], [17, 26]]) { p.rect(x, y, 2, 1, S[1]); }
  lay(q => { q.rect(19, 17, 10, 3, G[2]); q.hl(19, 17, 10, G[4]); q.poly([22, 17, 24, 12, 26, 17], G[3]); q.rect(23, 17, 2, 2, '#50b0ff'); });
}
function botBust(p, L) {
  const M = ramp(L.metal), D = ramp(L.trim), I = ramp('#6a6470'), R = ramp(L.sash);
  const lay = fn => p.part(fn, null, { lit: 0.55, shade: 0.8 });
  lay(q => { q.ball(24, 50, 22, 14, M); q.ball(6, 44, 8, 7, D); q.ball(42, 44, 8, 7, D); });
  lay(q => { for (let i = 0; i < 9; i++) { const a = Math.PI * (0.1 + i / 10); q.ball(24 - Math.cos(a) * 13, 36 + Math.sin(a) * 8, 2.4, 2.4, i % 2 ? '#8a4a2a' : '#6a3420'); } });
  lay(q => { q.rect(23, 3, 2, 8, I[3]); q.ball(24, 4, 3, 3, R); });
  lay(q => { q.box(8, 18, 4, 10, I); q.box(36, 18, 4, 10, I); });
  lay(q => { q.ball(24, 23, 14, 13, M, { bias: 0.08 }); q.hl(12, 28, 24, M[1]); for (let a = 3.5; a < 6; a += 0.5) q.px(24 + Math.cos(a) * 11, 23 + Math.sin(a) * 10.5, M[4]); q.vl(24, 10, 7, M[1]); });
  p.rect(13, 19, 22, 8, '#1e1828'); p.rect(14, 18, 20, 10, '#1e1828');
  for (const x of [16, 27]) { p.rect(x - 1, 19, 7, 7, alpha(L.eye, 0.25)); p.rect(x, 20, 5, 5, L.eye); p.rect(x + 1, 21, 2, 2, '#ffffff'); }
  for (let x = 19; x < 30; x += 2) p.rect(x, 30, 1, 3, D[0]);
}

export function portrait(look) {
  const p = new Pix(48, 48);
  const L = look === 'aurenne' ? { fem: 1, skin: '#f8dcc8', hair: '#f0a070', style: 'long', top: '#f4e8c8', trim: '#e0a040', eye: '#c07020', crown: '#f0c040', cape: '#fff4d8' } : LOOKS[look];
  if (!L) return null;
  backdrop(p, BG[look] ?? mix(L.top, '#202040', 0.5));
  const fig = new Pix(48, 48);
  if (L.kind === 'toad') toadBust(fig, L); else if (L.kind === 'bot') botBust(fig, L); else humanBust(fig, L, look);
  p.blit(fig, 0, 0);
  return p;
}
