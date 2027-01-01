// Jointed cartoon puppets. Origin between the feet, facing +x, about 300 units tall.
import { TAU, blob, poly, ell, line, taper, lin, rad, mix, lit, dim, css, col, glow, shade } from './paint.js';

const INK = '#1e1226';
const S = Math.sin, C = Math.cos;

function part(g, pts, fill, { k = 1, ink = 3.2, sh = null, sharp = false } = {}) {
  const path = () => (sharp ? poly(g, pts) : blob(g, pts, null, true, k));
  path();
  g.fillStyle = typeof fill === 'object' && !Array.isArray(fill) ? fill : col(fill);
  g.fill();
  if (sh) { g.save(); path(); g.clip(); sh(); g.restore(); path(); }
  if (ink) { g.strokeStyle = INK; g.lineWidth = ink; g.lineJoin = 'round'; g.stroke(); }
}
function oval(g, x, y, rx, ry, fill, ink = 3, rot = 0) {
  ell(g, x, y, rx, ry, fill, rot);
  if (ink) { g.strokeStyle = INK; g.lineWidth = ink; g.stroke(); }
}
// Outlined limb through joints.
function limb(g, pts, w, fill, w2 = w) {
  const seg = (extra, c) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = w + (w2 - w) * (i / (pts.length - 1)) + extra, b = w + (w2 - w) * ((i + 1) / (pts.length - 1)) + extra;
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      taper(g, x0, y0, (x0 + x1) / 2, (y0 + y1) / 2, x1, y1, a, b, c, 1);
      ell(g, x0, y0, a / 2, a / 2, c); ell(g, x1, y1, b / 2, b / 2, c);
    }
  };
  seg(6.4, INK); seg(0, fill);
}
function ik(x0, y0, x1, y1, a, b, bend = 1) {
  let dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 0.01;
  const m = Math.min(d, a + b - 0.5);
  const ux = dx / d, uy = dy / d;
  const along = (a * a - b * b + m * m) / (2 * m), h = Math.sqrt(Math.max(0, a * a - along * along));
  return [[x0, y0], [x0 + ux * along - uy * h * bend, y0 + uy * along + ux * h * bend], [x0 + ux * m, y0 + uy * m]];
}

export const LOOKS = {
  ned: { h: 1, wide: 0.82, leg: 1.08, skin: '#f2c29a', hair: '#b5562a', hairdo: 'mop', top: '#f4ead2', vest: '#1f8a8a', legs: '#5a4a6e', boots: '#6a3e2a', scarf: '#e0443a', nose: 'long', belt: '#4a2c20', eye: 1.1 },
  tully: { h: 0.86, wide: 1.4, leg: 0.78, skin: '#e0a07c', hair: '#eeeae4', hairdo: 'bald', beard: 'bushy', top: '#e8b830', coat: '#e0a820', legs: '#3e4a66', boots: '#2e2a30', hat: 'souwester', hatC: '#e8b830', nose: 'bulb', belly: 1 },
  mags: { h: 1.02, wide: 1.5, leg: 0.85, skin: '#c98458', hair: '#7a2e22', hairdo: 'bun', top: '#f0dcc0', vest: '#a8324a', skirt: '#5c6a3a', apron: '#f6eedc', legs: '#5c6a3a', boots: '#4a2c20', nose: 'round', belly: 0.8, fem: 1, rolled: 1 },
  lorenzo: { h: 1.04, wide: 0.95, leg: 1.05, skin: '#eab48c', hair: '#2a1a24', hairdo: 'curl', stache: 'curl', top: '#f8f0e0', coat: '#7a3aa0', trim: '#f0c040', legs: '#e8c050', boots: '#3a2434', hat: 'cavalier', hatC: '#5a2a80', plume: '#ff5a7a', nose: 'sharp', cape: '#c8324a' },
  saffron: { h: 1.06, wide: 0.9, leg: 1, skin: '#b87a58', hair: '#d8d0e8', hairdo: 'wild', top: '#3a2a6a', skirt: '#4a2e78', shawl: '#e8862a', trim: '#f0c040', legs: '#4a2e78', boots: '#2a1a30', nose: 'hook', fem: 1, specs: 1, shawlOn: 1 },
  isolde: { h: 1.05, wide: 0.86, leg: 1.1, skin: '#f0c0a0', hair: '#1e1a2e', hairdo: 'tail', top: '#faf2e6', coat: '#c02a3a', trim: '#f4d070', legs: '#2e2a44', boots: '#2a1c28', hat: 'tricorn', hatC: '#2a2238', plume: '#ffffff', nose: 'sharp', fem: 1, sash: '#f0c040' },
  gloam: { h: 1.16, wide: 1.3, leg: 1.05, skin: '#a8f0e0', hair: '#e8fffa', hairdo: 'wig', beard: 'fork', top: '#c8fff0', coat: '#2a7a8a', trim: '#c8ffe8', legs: '#3a8a90', boots: '#1a4a5a', hat: 'bicorne', hatC: '#1e5a6e', nose: 'hook', ghost: 1, eye: 1 },
};

const COATS = ['#3a7ad8', '#e07a2a', '#4aa85a', '#d84a8a', '#8a5ad8', '#20a8b8', '#c8a020', '#d84a3a'];
const SKINS = ['#f2c29a', '#c98458', '#8a5a3e', '#f0d0b0', '#a86a48', '#e0a888'];
const HAIRS = ['#2a1a24', '#6a3a1e', '#d8a040', '#a83a2a', '#3a3040', '#e8e0d0'];
export const coatColor = i => COATS[i % COATS.length];
const peerLooks = [];
export function peerLook(i) {
  i = ((i % 8) + 8) % 8;
  return (peerLooks[i] ||= {
    h: 0.94 + (i % 3) * 0.04, wide: 0.9 + (i % 4) * 0.1, leg: 1, skin: SKINS[i % 6], hair: HAIRS[(i * 5) % 6],
    hairdo: ['tail', 'mop', 'curl', 'long'][i % 4], top: '#f4ead8', vest: i % 2 ? COATS[i] : null, coat: i % 2 ? null : COATS[i],
    stripes: i % 3 === 0 ? COATS[i] : null, trim: '#f0d080', legs: ['#4a4060', '#6a5040', '#34485a'][i % 3], boots: '#3a2a28',
    hat: ['bandana', 'tricorn', 'bandana', 'cavalier'][i % 4], hatC: i % 2 ? '#3a2c40' : dim(COATS[i], 0.25), plume: '#fff0d0',
    nose: ['round', 'long', 'sharp', 'bulb'][i % 4], beard: i === 2 || i === 5 ? 'short' : null, patch: i === 6, fem: i % 2, sash: '#f0e0c0',
  });
}

// ---------- heads ----------
function hairBack(g, L, t, sway) {
  const c = L.hair, d = dim(c, 0.3);
  if (L.hairdo === 'tail') {
    part(g, [[-22, -18], [-44, -14], [-58 - sway, 14], [-56 - sway * 1.6, 52], [-44 - sway, 30], [-30, 6]], c, { sh: () => ell(g, -56, 30, 10, 30, d) });
    oval(g, -32, -12, 6, 8, L.trim || '#c33');
  } else if (L.hairdo === 'wild') {
    const pts = [];
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, R = (i % 2 ? 50 : 64) + S(t * 1.5 + i) * 1.5; pts.push([-14 + C(a) * R, -8 + S(a) * R * 0.95]); }
    part(g, pts, c, { sh: () => { ell(g, -30, 20, 50, 40, css(d, 0.7)); for (let i = 0; i < 6; i++) line(g, [[-50 + i * 12, -50], [-60 + i * 13, -10], [-52 + i * 12, 30]], css('#8a78b0', 0.6), 3, true); } });
  } else if (L.hairdo === 'curl' || L.hairdo === 'long') {
    part(g, [[-30, -24], [10, -30], [0, 10], [-14, 44], [-34 - sway, 50], [-46 - sway, 30], [-42, 0]], c, { sh: () => ell(g, -36, 30, 16, 26, d) });
    if (L.hairdo === 'curl') for (let i = 0; i < 3; i++) oval(g, -40 + i * 11 - sway, 44 + (i % 2) * 6, 9, 9, c);
  } else if (L.hairdo === 'bun') {
    oval(g, -30, -34, 20, 19, c); line(g, [[-40, -40], [-30, -46], [-20, -38]], css(lit(c, 0.4), 0.7), 3, true);
  } else if (L.hairdo === 'wig') {
    for (let i = 0; i < 4; i++) oval(g, -30 + (i % 2) * 4, -6 + i * 15, 15, 10, i % 2 ? c : dim(c, 0.12, '#3a8a90'));
    part(g, [[-34, 40], [-44 - sway, 70], [-26, 62]], c);
  }
}
function hairFront(g, L) {
  const c = L.hair, hi = css(lit(c, 0.45), 0.8);
  switch (L.hairdo) {
    case 'mop':
      part(g, [[-34, 14], [-40, -14], [-30, -38], [-6, -50], [22, -44], [40, -28], [30, -22], [36, -12], [18, -22], [12, -12], [2, -24], [-10, -14], [-14, 6], [-22, 0]], c,
        { k: 0.7, sh: () => { ell(g, -30, 0, 16, 30, dim(c, 0.3)); line(g, [[-14, -38], [6, -42], [22, -34]], hi, 4, true); } });
      taper(g, 0, -44, 6, -62, 24, -60, 12, 2, INK); taper(g, 0, -42, 6, -60, 22, -59, 7, 1, c);
      break;
    case 'bald':
      part(g, [[-34, -12], [-42, 4], [-34, 22], [-18, 18], [-14, -6]], c); break;
    case 'bun': case 'tail': case 'long': case 'curl':
      part(g, [[-34, 16], [-38, -16], [-22, -40], [6, -45], [30, -32], [34, -14], [20, -26], [4, -24], [-10, -12], [-16, 8], [-24, 4]], c,
        { sh: () => { ell(g, -32, 6, 14, 26, dim(c, 0.3)); line(g, [[-16, -32], [4, -37], [20, -31]], hi, 4, true); } });
      break;
    case 'wild':
      part(g, [[-36, 10], [-40, -24], [-16, -48], [18, -46], [38, -24], [30, -12], [18, -26], [4, -18], [-8, -24], [-14, -4], [-24, 14]], c,
        { sh: () => line(g, [[-20, -36], [4, -40], [24, -32]], hi, 4, true) });
      // a jaunty scarf band with a feather quill
      part(g, [[-38, -18], [-10, -40], [30, -34], [34, -24], [-6, -28], [-34, -6]], L.shawl);
      taper(g, -20, -34, -40, -80, -70, -92, 14, 2, '#2ab8a8'); line(g, [[-20, -34], [-44, -72], [-70, -92]], INK, 2, true);
      break;
    case 'wig':
      part(g, [[-36, 6], [-38, -22], [-16, -42], [16, -40], [32, -24], [10, -28], [-12, -18], [-20, 8]], c); break;
  }
}

function hat(g, L, kind, t, sway) {
  const c = L.hatC || '#333', d = dim(c, 0.35), hi = lit(c, 0.25), trim = L.trim || '#f0c040';
  const plume = (x, y, len, cc) => {
    const w = S(t * 3) * 3 - sway;
    taper(g, x, y, x - len * 0.3, y - len * 0.9, x - len + w, y - len * 0.35, 24, 6, INK, 10);
    taper(g, x, y, x - len * 0.3, y - len * 0.9, x - len + w, y - len * 0.35, 18, 2, cc, 10);
    const q = u => { const v = 1 - u; return [v * v * x + 2 * v * u * (x - len * 0.3) + u * u * (x - len + w), v * v * y + 2 * v * u * (y - len * 0.9) + u * u * (y - len * 0.35)]; };
    for (let i = 2; i < 9; i++) { const [a, b] = q(i / 10); line(g, [[a, b], [a - 9, b + 9 - i * 0.6]], css(dim(cc, 0.35), 0.7), 2); }
    taper(g, x, y, x - len * 0.3, y - len * 0.9, x - len + w, y - len * 0.35, 3, 1, css(dim(cc, 0.4), 0.8), 10);
  };
  switch (kind) {
    case 'souwester':
      part(g, [[-58, -6], [-30, -30], [36, -32], [54, -20], [20, -18], [-30, -8]], d);
      part(g, [[-32, -22], [-26, -52], [0, -62], [26, -52], [32, -26]], c, { sh: () => { ell(g, -28, -30, 18, 30, d); line(g, [[4, -54], [18, -46]], css(hi, 0.9), 4); } });
      break;
    case 'cavalier':
      plume(6, -48, 86, L.plume);
      part(g, [[-30, -30], [-24, -66], [4, -72], [26, -62], [30, -30]], c, { sh: () => { ell(g, -26, -44, 14, 30, d); g.fillStyle = col(trim); g.fillRect(-40, -44, 80, 9); } });
      part(g, [[-66, -30], [-30, -40], [30, -38], [62, -52], [56, -30], [20, -22], [-40, -22]], c, { sh: () => ell(g, 0, -20, 70, 10, d) });
      line(g, [[-60, -29], [-20, -25], [30, -26], [58, -44]], trim, 3, true);
      break;
    case 'tricorn':
      if (L.plume) plume(-6, -52, 54, L.plume);
      part(g, [[-28, -34], [-18, -64], [14, -64], [28, -36]], d);
      part(g, [[-56, -58], [-24, -48], [0, -62], [26, -48], [58, -56], [40, -30], [0, -24], [-40, -30]], c, { k: 0.6, sh: () => ell(g, -30, -30, 40, 16, d) });
      line(g, [[-52, -54], [-24, -45], [0, -58], [26, -45], [54, -53]], trim, 3.5);
      oval(g, 2, -40, 6, 6, trim, 2);
      break;
    case 'bicorne':
      part(g, [[-84, -30], [-50, -70], [0, -104], [50, -70], [86, -30], [40, -36], [0, -28], [-40, -36]], c, { k: 0.8, sh: () => ell(g, -50, -40, 60, 40, d) });
      line(g, [[-80, -33], [-48, -68], [0, -100], [48, -68], [82, -33]], trim, 4, true);
      oval(g, 4, -62, 13, 12, '#eafff8', 2.5); g.fillStyle = '#eafff8';
      part(g, [[-3, -54], [11, -54], [10, -45], [-2, -45]], '#eafff8', { ink: 2, sharp: true });
      ell(g, -1, -62, 3.5, 4, INK); ell(g, 9, -62, 3.5, 4, INK);
      break;
    case 'bandana': {
      const cc = L.vest || L.coat || '#c33';
      part(g, [[-32, -18], [-56, -14 + sway * 0.3], [-60 - sway, 6], [-44, -4], [-50 - sway, 16], [-32, -8]], dim(cc, 0.2));
      part(g, [[-37, -10], [-30, -38], [0, -50], [28, -38], [35, -18], [0, -24]], cc, { sh: () => { for (let i = 0; i < 7; i++) ell(g, -26 + i * 10, -30 - (i % 2) * 9, 2.6, 2.6, 'rgba(255,255,255,0.75)'); ell(g, -30, -14, 16, 20, css(INK, 0.25)); } });
      break;
    }
  }
}

function head(g, L, p) {
  const { t, talk, mood, blink, look = 0 } = p;
  const skin = L.skin, sd = L.ghost ? '#5ab8b8' : mix(skin, '#a04a48', 0.35);
  hairBack(g, L, t, p.sway);
  const jaw = L.fem ? 0.86 : L.wide > 1.2 ? 1.15 : 1;
  const face = L.ghost
    ? [[-30, -10], [-22, -36], [4, -42], [28, -30], [32, -6], [30, 18], [24, 44], [6, 50], [-14, 36], [-28, 16]]
    : [[-30, -8], [-22, -34], [4, -41], [27, -28], [31, -6], [30 * jaw + 2, 14], [20 * jaw + 2, 32 + (L.nose === 'long' ? 5 : 0)], [4, 37 + (L.nose === 'long' ? 5 : 0)], [-14, 28], [-27, 14]];
  part(g, face, skin, { sh: () => { ell(g, -30, 12, 20, 44, sd); ell(g, 6, 44, 30, 10, css(sd, 0.6)); if (!L.ghost) ell(g, 20, 12, 8, 5, 'rgba(240,90,80,0.28)'); } });
  oval(g, -15, 4, 7, 10, skin); line(g, [[-16, 0], [-13, 4], [-16, 8]], sd, 2.5, true);
  if (L.fem && !L.ghost && L.hairdo !== 'mop') oval(g, -15, 17, 3.5, 4.5, '#f4c840', 1.8);

  // beard under the mouth
  const open = talk ? Math.max(0, S(t * 17) * 0.6 + S(t * 7.3) * 0.5) * 9 + 1.5 : 0;
  if (L.beard === 'bushy') {
    part(g, [[-24, -4], [-12, 8], [4, 14], [30, 10], [40, 22], [36, 44], [24, 62 + open * 0.5], [12, 58 + open * 0.5], [0, 68 + open * 0.5], [-14, 54], [-28, 40], [-30, 16]], L.hair,
      { sh: () => { ell(g, -22, 40, 22, 36, '#b8b4c8'); for (let i = 0; i < 5; i++) line(g, [[-14 + i * 10, 30], [-12 + i * 10, 50]], 'rgba(140,130,160,0.6)', 2.5); } });
  } else if (L.beard === 'short') {
    part(g, [[-22, 2], [-8, 16], [28, 16], [30, 26], [18, 42], [2, 44], [-16, 30]], L.hair);
  } else if (L.beard === 'fork') {
    const w = S(t * 4) * 4;
    part(g, [[-26, -6], [-10, 14], [8, 18], [32, 12], [38, 34], [44 + w, 92 + open], [22, 58], [14 + w, 108 + open], [-2, 62], [-18 + w, 84], [-24, 36]], L.hair,
      { k: 0.8, sh: () => { ell(g, -20, 50, 18, 50, '#8ad8d0'); for (let i = 0; i < 4; i++) line(g, [[-10 + i * 11, 34], [-8 + i * 12 + w, 70]], 'rgba(60,150,160,0.6)', 2.5); } });
  }

  // eyes
  const ey = -6, es = L.eye || 1;
  const eyes = [[6, 1], [23, 0.72]];
  for (const [ex, sc] of eyes) {
    if (L.patch && ex === 6) continue;
    const rx = 7.5 * sc * es, ry = 10 * es;
    if (L.ghost) {
      ell(g, ex, ey, rx * 1.35, ry * 1.05, '#0e3a48');
      glow(g, ex + 1, ey, 20, '#eaff70', 0.8);
      ell(g, ex + 1.5, ey + (mood === 'hurt' ? 2 : 0), 3.6 * sc + 0.6, mood === 'hurt' ? 2 : 5, '#f4ff90');
      continue;
    }
    if (blink || mood === 'laugh') {
      line(g, mood === 'laugh' ? [[ex - rx, ey + 2], [ex, ey - 5], [ex + rx, ey + 2]] : [[ex - rx, ey + 1], [ex, ey + 4], [ex + rx, ey + 1]], INK, 3, true);
      continue;
    }
    const wide = mood === 'shock' ? 1.25 : 1;
    oval(g, ex, ey, rx * wide, ry * wide, '#fffaf0', 2.4);
    const pr = mood === 'shock' ? 2.6 : 4.2;
    ell(g, ex + 2.6 * sc, ey + 1 + look * 3, pr * (0.6 + sc * 0.4), pr * 1.25, INK);
    ell(g, ex + 3.6 * sc, ey - 1.5 + look * 3, 1.4, 1.4, '#fff');
    if (mood === 'smug' || mood === 'angry') {
      g.save(); ell(g, ex, ey, rx + 1, ry + 1); g.clip(); g.fillStyle = col(sd); g.fillRect(ex - 12, ey - 14, 24, mood === 'smug' ? 11 : 9); g.restore();
      line(g, [[ex - rx, ey - (mood === 'smug' ? 3 : 5)], [ex + rx, ey - (mood === 'smug' ? 3 : 5)]], INK, 2.6);
    }
    if (L.fem) line(g, [[ex + (ex < 10 ? -rx : rx), ey - 5], [ex + (ex < 10 ? -rx - 4 : rx + 4), ey - 9]], INK, 2.4);
  }
  if (L.patch) { line(g, [[-28, -22], [30, -14]], INK, 2.5); oval(g, 6, ey, 10, 10, INK, 1); }
  if (L.specs) for (const [ex, sc] of eyes) { ell(g, ex + 1, ey, 11.5 * sc + 1, 12, 'rgba(200,240,255,0.18)'); g.strokeStyle = '#f0c040'; g.lineWidth = 3; g.stroke(); }

  // brows carry most of the acting
  const bc = L.ghost ? '#0e3a48' : L.hairdo === 'bald' || L.hairdo === 'wild' ? col(dim(L.hair, 0.25)) : col(dim(L.hair, 0.4));
  const lift = (talk ? S(t * 5) * 1.5 : 0) + (mood === 'shock' ? -7 : mood === 'laugh' ? -4 : 0);
  const tilt = mood === 'angry' ? 7 : mood === 'hurt' || mood === 'sad' ? -6 : L.ghost ? 6 : mood === 'smug' ? 3 : 0;
  const by = ey - 15 + lift - (L.specs ? 3 : 0), bw = L.fem ? 3.6 : 5.5;
  line(g, [[-3, by - tilt * 0.4 + 1], [6, by - 3], [14, by + tilt]], L.beard === 'bushy' ? '#8a84a0' : bc, bw + (L.beard === 'bushy' ? 3 : 0), true);
  line(g, [[19, by + tilt - (mood === 'smug' ? 5 : 0)], [25, by - 2 - (mood === 'smug' ? 5 : 0)], [30, by - tilt * 0.3]], L.beard === 'bushy' ? '#8a84a0' : bc, bw, true);

  // mouth
  const mx = 15, my = L.beard ? 25 : 22;
  if (open > 2 || mood === 'laugh' || mood === 'shock') {
    const o = mood === 'laugh' ? 11 : mood === 'shock' && !talk ? 9 : open;
    const w = mood === 'shock' ? 5 : mood === 'laugh' ? 11 : 8.5;
    g.beginPath(); g.moveTo(mx - w, my - 2); g.quadraticCurveTo(mx, my - 5, mx + w, my - 3); g.quadraticCurveTo(mx + w * 0.8, my + o + 3, mx, my + o + 3); g.quadraticCurveTo(mx - w * 0.8, my + o + 2, mx - w, my - 2);
    g.fillStyle = L.ghost ? '#0e3a48' : '#5a1424'; g.fill();
    g.save(); g.clip(); ell(g, mx, my + o + 3, w * 0.7, 4.5, L.ghost ? '#3aa' : '#e8606a'); g.fillStyle = '#fff'; g.fillRect(mx - w, my - 6, w * 2, 5.5); g.restore();
    g.strokeStyle = INK; g.lineWidth = 2.4; g.stroke();
  } else if (mood === 'hurt' || mood === 'sad') line(g, [[mx - 8, my + 4], [mx, my - 1], [mx + 7, my + 4]], INK, 3, true);
  else if (mood === 'angry' || (L.ghost && mood !== 'grin')) line(g, [[mx - 9, my + 3], [mx, my], [mx + 9, my + 2]], INK, 3.2, true);
  else if (mood === 'grin') part(g, [[mx - 11, my - 3], [mx + 10, my - 4], [mx + 6, my + 5], [mx - 5, my + 5]], '#fffaf0', { ink: 2.4 });
  else if (mood === 'smug') line(g, [[mx - 8, my + 1], [mx + 2, my + 2], [mx + 10, my - 5]], INK, 3, true);
  else line(g, [[mx - 8, my - 1], [mx, my + 3.5], [mx + 8, my - 2]], INK, 3, true);

  // nose
  const nc = L.ghost ? skin : mix(skin, '#e8806a', 0.22);
  const noses = {
    long: [[14, -8], [30, 0], [42, 8], [36, 14], [18, 13]],
    bulb: null, round: null,
    sharp: [[17, -8], [28, 2], [38, 10], [20, 13]],
    hook: [[17, -10], [34, -2], [40, 14], [32, 11], [20, 14]],
  };
  if (noses[L.nose]) {
    const n = noses[L.nose];
    blob(g, n, nc, true, 0.8);
    blob(g, n, null, false, 0.8); g.strokeStyle = INK; g.lineWidth = 2.8; g.lineCap = 'round'; g.stroke();
  } else {
    const R = L.nose === 'bulb' ? 12 : 8;
    oval(g, 24 + R * 0.4, 8, R * 1.1, R, L.nose === 'bulb' ? mix(skin, '#e0504a', 0.4) : nc, 2.8);
    ell(g, 22 + R * 0.4, 4, R * 0.35, R * 0.25, 'rgba(255,255,255,0.5)');
  }
  if (L.stache === 'curl' || L.beard === 'fork' || L.beard === 'bushy') {
    const mc = L.beard === 'fork' ? L.hair : L.beard ? '#f8f6f2' : L.hair, big = L.beard ? 1.35 : 1;
    for (const s of [-1, 1]) {
      g.save(); g.translate(22, 16); g.scale(s * big * (s > 0 ? 0.8 : 1), big);
      part(g, L.stache ? [[0, -3], [12, 0], [22, -2], [27, -12], [28, 0], [16, 7], [2, 4]] : [[0, -5], [14, -3], [26, 8], [14, 9], [2, 5]], mc, { ink: 2.4 });
      g.restore();
    }
  }
  hairFront(g, L);
  const hk = p.hat === undefined ? L.hat : p.hat;
  if (hk) hat(g, p.hatLook ? { ...L, ...p.hatLook } : L, hk, t, p.sway);
}

function cutlass(g, x, y, ang, ghost) {
  g.save(); g.translate(x, y); g.rotate(ang);
  if (ghost) glow(g, 70, 0, 90, '#60ffd8', 0.35, 0.4);
  g.beginPath(); g.moveTo(8, -5); g.quadraticCurveTo(80, -8, 128, -26); g.quadraticCurveTo(100, 12, 8, 6); g.closePath();
  g.fillStyle = lin(g, 0, -14, 0, 10, ghost ? ['#f0fffa', '#80f0d8', '#30a0a0'] : ['#ffffff', '#c8d4e8', '#7a86a8']); g.fill();
  g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  line(g, [[16, 0], [70, -1], [108, -14]], 'rgba(255,255,255,0.9)', 2, true);
  line(g, [[-12, 0], [8, 0]], INK, 10); line(g, [[-12, 0], [8, 0]], '#6a3a2a', 5);
  g.beginPath(); g.ellipse(0, 6, 15, 11, 0, 0, Math.PI); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.strokeStyle = '#f0c040'; g.lineWidth = 3.5; g.stroke();
  oval(g, 9, 0, 5, 13, '#f0c040', 2.5);
  g.restore();
}

// pose: idle walk talk reach cheer guard thrust parry hurt laugh think hold
export function headTop(L) { return (118 * L.leg + 96 + 40 * 1.12 + (L.hat === 'bicorne' ? 125 : L.hat === 'cavalier' ? 105 : L.hat ? 85 : 62)) ; }

export function drawPerson(g, L, st) {
  const t = st.t || 0, pose = st.pose || 'idle', k = st.k || 0;
  const walking = pose === 'walk' || st.walkAmt > 0.01;
  const wa = st.walkAmt ?? (pose === 'walk' ? 1 : 0), ph = st.phase || 0;
  const duel = ['guard', 'thrust', 'parry', 'recoil', 'yield'].includes(pose);
  const breathe = S(t * 2.2) * 1.6;
  const legLen = 118 * L.leg, wide = 34 * L.wide, torso = 96 * (L.belly ? 1.02 : 1);
  const sway = (st.sway || 0) + wa * 6;

  let lean = wa * 0.06, drop = 0, shift = 0, headTilt = S(t * 1.3) * 0.025;
  let fF = [13, 0], fB = [-13, 0];
  if (walking) {
    const stride = 34 * wa;
    const foot = q => [S(q) * stride + 2, -Math.max(0, C(q)) * 16 * wa];
    fF = foot(ph); fB = foot(ph + Math.PI);
    drop = (Math.abs(S(ph)) * 7 - 2) * wa + 4 * wa;
  }
  let hF = [14 + 6, 0], hB = [-8, 0]; // filled below relative to shoulder
  const hipY = -legLen + drop + (duel ? 16 : 0) + (pose === 'yield' ? 34 : 0);
  if (duel) { fF = [46, 0]; fB = [-40, 0]; lean = 0.06; }
  if (pose === 'thrust') { fF = [78 + k * 20, 0]; fB = [-52, 0]; lean = 0.2 + k * 0.12; shift = 26 * k + 8; }
  if (pose === 'parry') { lean = -0.04; fF = [40, 0]; }
  if (pose === 'recoil') { lean = -0.24; shift = -18; fF = [40, -14]; fB = [-34, 0]; headTilt = -0.2; }
  if (pose === 'yield') { fF = [40, 0]; fB = [-50, 0]; lean = 0.25; headTilt = 0.25; }
  if (pose === 'laugh') { lean = -0.1 + S(t * 22) * 0.02; headTilt = -0.22; }
  if (pose === 'cheer') { headTilt = -0.12; }
  if (pose === 'reach') lean = 0.12;
  const bob = pose === 'cheer' ? -Math.abs(S(t * 9)) * 12 : 0;
  const float = L.ghost ? -16 + S(t * 1.8) * 6 : 0;
  // Ease between poses so limbs travel instead of snapping.
  const B = st.blend, ease = B && B.v ? 1 - Math.exp(-(duel ? 26 : 16) * Math.min(0.1, Math.max(0, t - B.t))) : 1;
  const mixv = (i, v) => { if (!B) return v; if (ease === 1) return (B.n[i] = v); return (B.n[i] = B.v[i] + (v - B.v[i]) * ease); };
  if (B) { B.n ||= []; B.t = t; }
  lean = mixv(0, lean); shift = mixv(1, shift); headTilt = mixv(2, headTilt);
  const hipX = 0, hy = mixv(3, hipY + (pose === 'thrust' ? 10 : 0));
  if (!walking) { fF = [mixv(4, fF[0]), mixv(5, fF[1])]; fB = [mixv(6, fB[0]), mixv(7, fB[1])]; }
  else if (B) { B.n[4] = fF[0]; B.n[5] = fF[1]; B.n[6] = fB[0]; B.n[7] = fB[1]; }

  g.save();
  if (!L.ghost) shade(g, 0, 2, 62 * L.wide + 14, 13, 0.55);
  else { shade(g, 0, 2, 80, 14, 0.3, '#40ffd0'); }
  g.translate(shift, bob + float);

  const shX = hipX + S(lean) * torso, shY = hy - C(lean) * torso + breathe;
  const arm = 50 * (L.leg > 1 ? 1.04 : 0.96);
  const sF = [shX - wide * 0.12, shY + 16], sB = [shX - wide * 0.3, shY + 14];
  const swing = S(ph) * 30 * wa;
  hF = [sF[0] + 8 - swing + (L.belly ? 14 : 2), sF[1] + arm * 1.93 - Math.abs(swing) * 0.2];
  hB = [sB[0] - 6 + swing, sB[1] + arm * 1.86];
  let swordAng = null, bendF = 1;
  const talkG = st.talk ? S(t * 3.1) : 0;
  if (st.talk && (pose === 'idle' || pose === 'talk')) { hF = [sF[0] + 52 + talkG * 8, sF[1] + 44 + S(t * 4.3) * 12]; headTilt += S(t * 6) * 0.03; }
  if (pose === 'reach' || pose === 'give') { hF = [sF[0] + 88, sF[1] + (st.reachY ?? 18)]; }
  if (pose === 'hold') { hF = [sF[0] + 50, sF[1] + 50]; }
  if (pose === 'cheer') { hF = [sF[0] + 44, sF[1] - 84]; hB = [sB[0] - 44, sB[1] - 80]; }
  if (pose === 'aloft') { hF = [sF[0] + 78, sF[1] - 52 + S(t * 5) * 3]; hB = [sB[0] - 40, sB[1] + 70]; headTilt = -0.1; }
  if (pose === 'think') { hF = [sF[0] + 34, sF[1] - 8]; headTilt = 0.08; }
  if (pose === 'laugh') { hF = [sF[0] + wide + 6, sF[1] + 66]; hB = [sB[0] + 10, sB[1] + 70]; }
  if (pose === 'shrug') { hF = [sF[0] + 60, sF[1] + 30]; hB = [sB[0] - 50, sB[1] + 34]; }
  if (pose === 'point') { hF = [sF[0] + 96, sF[1] - 16]; }
  if (pose === 'hips' || (L.hips && pose === 'idle' && !st.talk)) { hF = [sF[0] + wide * 0.7, sF[1] + 70]; }
  if (duel) {
    const jit = S(t * 5) * 4;
    hB = [sB[0] - 62, sB[1] + 4 + jit];
    hF = [sF[0] + 62, sF[1] + 30 + jit]; swordAng = -0.62 + S(t * 5) * 0.05;
    if (pose === 'thrust') { hF = [sF[0] + 98, sF[1] + 8]; swordAng = -0.08; hB = [sB[0] - 70, sB[1] + 6]; }
    if (pose === 'parry') { hF = [sF[0] + 52, sF[1] + 6]; swordAng = -1.45; }
    if (pose === 'recoil') { hF = [sF[0] + 40, sF[1] - 30]; swordAng = -2.1; hB = [sB[0] - 60, sB[1] + 10]; }
    if (pose === 'yield') { hF = [sF[0] + 50, sF[1] + 80]; swordAng = 0.5; hB = [sB[0] + 30, sB[1] - 50]; }
  }

  if (B) {
    hF = [sF[0] + mixv(8, hF[0] - sF[0]), sF[1] + mixv(9, hF[1] - sF[1])]; hB = [sB[0] + mixv(10, hB[0] - sB[0]), sB[1] + mixv(11, hB[1] - sB[1])];
    if (swordAng !== null) swordAng = B.armed ? mixv(12, swordAng) : (B.n[12] = swordAng); else B.n[12] = -0.6;
    B.armed = swordAng !== null; B.v = B.n.slice();
  }
  const sleeve = L.coat || L.top, sleeveD = dim(sleeve, 0.28);
  const skinD = mix(L.skin, '#a04a48', 0.3);
  const drawArm = (s, h, back) => {
    const j = ik(s[0], s[1], h[0], h[1], arm, arm, bendF);
    const c = back ? sleeveD : sleeve, w = 19 * Math.min(1.3, 0.6 + L.wide * 0.45);
    if (L.rolled) { limb(g, j, w * 0.85, back ? skinD : L.skin); limb(g, [j[0], [(j[0][0] + j[1][0]) / 2, (j[0][1] + j[1][1]) / 2 + 6]], w * 1.1, c); }
    else {
      limb(g, j, w, c, w * 0.82);
      if (L.coat) { const [ex, ey] = j[1], [hx, hy2] = j[2]; limb(g, [[ex + (hx - ex) * 0.68, ey + (hy2 - ey) * 0.68], [ex + (hx - ex) * 0.86, ey + (hy2 - ey) * 0.86]], w * 1.12, back ? dim(L.trim || lit(c, 0.3), 0.3) : (L.trim || lit(c, 0.3))); }
    }
    return j[2];
  };
  const hand = (h, back) => oval(g, h[0], h[1], 10.5, 10.5, back ? (L.ghost ? '#5ab8b8' : skinD) : L.skin, 3);

  // back arm, cape, back leg
  if (L.cape) {
    const w = S(t * 2.5) * 5 - sway * 2 - (pose === 'thrust' ? 30 : 0);
    part(g, [[shX - 10, shY], [shX + 14, shY + 6], [shX - 10, hy + 60], [-50 + w, hy + 84], [-84 + w, hy + 66]], L.cape, { sh: () => ell(g, -60 + w, hy + 30, 26, 90, dim(L.cape, 0.4), 0.3) });
  }
  hand(drawArm(sB, hB, true), true);

  const seg = (legLen - 12) / 2 + 0.6;
  const drawLeg = (f, back) => {
    const hx = hipX + (back ? -9 : 9) * L.wide;
    const j = ik(hx, hy, f[0], f[1] - 12, seg, seg, -1);
    const c = back ? dim(L.legs, 0.3) : L.legs, b = back ? dim(L.boots, 0.3) : L.boots;
    const w = 25 * Math.min(1.3, 0.55 + L.wide * 0.5);
    limb(g, j, w, c, w * 0.8);
    const [kx, ky] = j[1], [ax, ay] = j[2];
    limb(g, [[kx + (ax - kx) * 0.3, ky + (ay - ky) * 0.3], [ax, ay]], w * 1.02, b, w * 0.95);
    part(g, [[ax - 13, ay - 6], [ax + 10, ay - 6], [ax + 30, ay + 4], [ax + 31, ay + 13], [ax - 14, ay + 13]], b, { k: 0.6 });
    limb(g, [[kx + (ax - kx) * 0.28 - 1, ky + (ay - ky) * 0.28], [kx + (ax - kx) * 0.4, ky + (ay - ky) * 0.4]], w * 1.25, lit(b, 0.15));
  };
  if (L.ghost) { /* all coat, no knees */ }
  else if (!L.skirt) { drawLeg(fB, true); drawLeg(fF, false); }
  else for (const [f, b] of [[fB, 1], [fF, 0]]) part(g, [[f[0] - 12, f[1] - 14], [f[0] + 12, f[1] - 14], [f[0] + 28, f[1] - 4], [f[0] + 28, f[1] + 1], [f[0] - 12, f[1] + 1]], b ? dim(L.boots, 0.3) : L.boots, { k: 0.6 });

  // torso in a leaned frame
  g.save(); g.translate(hipX, hy); g.rotate(lean);
  const T = torso, w = wide, bel = (L.belly || 0) * 22;
  if (L.skirt) {
    const sw = S(ph) * 6 * wa, len = legLen - 12;
    part(g, [[-w, -14], [w + bel * 0.6, -14], [w + 22 + sw, len * 0.6], [w + 30 + sw, len], [0, len + 6], [-w - 30 + sw, len], [-w - 20, len * 0.6]], L.skirt, { k: 0.7,
      sh: () => { g.fillStyle = css(dim(L.skirt, 0.4), 0.8); g.fillRect(-w - 50, -20, 50, len + 40); for (let i = -1; i < 3; i++) line(g, [[i * 18, 10], [i * 26 + sw, len]], css(dim(L.skirt, 0.4), 0.5), 3);
        if (L.trim) { g.fillStyle = col(L.trim); g.fillRect(-120, len - 16, 240, 7); for (let i = -4; i < 5; i++) ell(g, i * 18, len - 26, 3.5, 3.5, L.trim); } } });
    if (L.apron) part(g, [[-4, -8], [w + bel * 0.7, -8], [w + 24, len * 0.78], [w * 0.4, len * 0.84], [-8, len * 0.78]], L.apron, { k: 0.5, sh: () => { ell(g, w * 0.6, len * 0.45, 9, 6, 'rgba(180,120,80,0.35)'); line(g, [[4, len * 0.3], [w, len * 0.3]], 'rgba(150,120,110,0.6)', 2.5); } });
  }
  if (L.coat && !L.belly) {
    const fl = -sway * 1.5 - wa * 10 + S(t * 3) * 2 - (pose === 'thrust' ? 24 : 0), len = L.ghost ? 128 - drop - (duel ? 16 : 0) : 74;
    const tail = L.ghost
      ? [[-w, -20], [w, -20], [w + 8, 60], [w - 4, len], [8, len - 26], [-6, len + 22], [-24, len - 14], [-w - 22 + fl, len + 8], [-w - 14 + fl, 50]]
      : [[-w, -20], [w * 0.6, -20], [w * 0.5, len * 0.8], [-w * 0.4 + fl, len], [-w - 18 + fl, len - 6]];
    part(g, tail, dim(L.coat, 0.15), { k: L.ghost ? 0.4 : 0.6, sh: () => { g.fillStyle = css(dim(L.coat, 0.5), 0.7); g.fillRect(-150, -30, 150 - w * 0.4, 200); if (L.trim) line(g, tail.slice(2), L.trim, 5); } });
  }
  const body = L.fem && !L.belly
    ? [[-w * 0.95, 8], [-w * 0.72, -T * 0.35], [-w, -T * 0.8], [-w * 0.6, -T - 2], [w * 0.6, -T - 2], [w * 1.08, -T * 0.72], [w * 0.74, -T * 0.35], [w, 8]]
    : [[-w, 8], [-w * 1.05 - bel * 0.2, -T * 0.4], [-w, -T * 0.85], [-w * 0.55, -T - 3], [w * 0.55, -T - 3], [w * 1.02, -T * 0.82], [w * 1.08 + bel, -T * 0.38], [w + bel * 0.4, 8]];
  const main = L.coat || L.top;
  part(g, body, main, { k: 0.8, sh: () => {
    if (L.stripes) for (let i = 0; i < 6; i++) { g.fillStyle = col(L.stripes); g.fillRect(-80, -T + 12 + i * 16, 180, 8); }
    if (L.coat) {
      poly(g, [[w * 0.05, -T - 5], [w * 0.75, -T - 5], [w * 0.55 + bel, 12], [w * 0.2 + bel * 0.5, 12]], L.top);
      line(g, [[w * 0.05, -T], [w * 0.2 + bel * 0.5, 10]], L.trim || dim(L.coat, 0.4), 5);
      line(g, [[w * 0.75, -T], [w * 0.55 + bel, 10]], L.trim || dim(L.coat, 0.4), 5);
      for (let i = 0; i < 4; i++) ell(g, -w * 0.12 + i * 1.5 + bel * i * 0.12, -T * 0.75 + i * 17, 3.6, 3.6, L.trim || '#5a3a20');
    }
    if (L.vest) {
      poly(g, [[-90, -T - 10], [w * 0.1, -T - 10], [w * 0.5, -T * 0.5], [w * 0.45 + bel, 20], [-90, 20]], L.vest);
      poly(g, [[w * 0.7, -T - 10], [120, -T - 10], [120, 20], [w * 0.72 + bel, 20], [w * 0.78 + bel * 0.5, -T * 0.5]], dim(L.vest, 0.15));
      line(g, [[w * 0.1, -T], [w * 0.5, -T * 0.5], [w * 0.45 + bel, 10]], dim(L.vest, 0.45), 3);
      for (let i = 0; i < 3; i++) ell(g, w * 0.28 + bel * 0.6, -T * 0.42 + i * 13, 3, 3, '#f0c860');
    }
    g.fillStyle = lin(g, -w, 0, w + bel, 0, [[0, css(INK, 0.38)], [0.45, css(INK, 0)], [1, css('#fff0d0', 0.12)]]);
    g.fillRect(-100, -T - 10, 240, T + 30);
    if (!L.skirt || L.apron) {
      if (L.belt || L.coat || L.sash) {
        g.fillStyle = col(L.sash || L.belt || '#3a2420'); g.fillRect(-90, -16, 220, 13);
        if (!L.sash) { g.strokeStyle = '#f0c040'; g.lineWidth = 3.5; g.strokeRect(w * 0.25 + bel * 0.5, -18, 15, 16); }
      }
    }
  } });
  if (L.sash) part(g, [[-w * 0.7, -8], [-w - 16 - sway, 34], [-w - 4 - sway, 38], [-w * 0.4, -4]], L.sash, { ink: 2.5 });
  if (L.shawlOn) {
    part(g, [[-w - 8, -T + 16], [-w * 0.5, -T - 8], [w * 0.6, -T - 8], [w + 12, -T + 18], [w * 0.5, -T * 0.28], [-w - 6, -T * 0.5]], L.shawl, { k: 0.7, sh: () => {
      for (let i = 0; i < 6; i++) ell(g, -w + i * 13, -T + 22 + (i % 2) * 14, 4, 4, '#ffe080'); ell(g, -w, -T + 40, 18, 40, 'rgba(120,40,20,0.35)'); } });
    for (let i = 0; i < 6; i++) { const u = i / 5, x = -w - 4 + u * (w * 1.5), y = -T * 0.5 + u * T * 0.22; line(g, [[x, y], [x - 1, y + 12]], '#f0c040', 3); }
    for (let i = 0; i < 7; i++) oval(g, -8 + i * 6, -T + 4 + S(i / 6 * Math.PI) * 16, 4, 4, i % 2 ? '#40d0c0' : '#f0f0ff', 1.5);
  }
  if (L.ghost || L === LOOKS.isolde || L === LOOKS.lorenzo) { // epaulette & cravat
    part(g, [[w * 0.2, -T], [w * 0.75, -T], [w * 0.7, -T + 22], [w * 0.5, -T + 34], [w * 0.3, -T + 20]], '#fffaf0', { ink: 2.4 });
  }
  // neck
  limb(g, [[2, -T + 2], [4, -T - 16]], 17, L.ghost ? '#5ab8b8' : skinD);
  if (L.scarf) {
    const fl = S(t * 6) * 3 * (0.4 + wa) - sway;
    part(g, [[-8, -T - 6], [-34 - sway, -T + 2 + fl], [-40 - sway * 1.5, -T + 14 + fl], [-6, -T + 4]], dim(L.scarf, 0.15), { ink: 2.5 });
    part(g, [[-14, -T - 12], [20, -T - 12], [18, -T + 2], [8, -T + 16], [-2, -T + 2]], L.scarf, { ink: 2.6 });
  }
  g.restore();

  // head
  const hs = L.ghost ? 1.08 : 1.12;
  g.save(); g.translate(shX + 6, shY - 40 * hs + (st.talk ? S(t * 8.5) * 1.2 : 0)); g.rotate(headTilt + lean * 0.4); g.scale(hs, hs);
  const blink = ((t + (L.wide * 7.1)) % 3.7) < 0.13;
  head(g, L, { t, talk: st.talk, mood: st.mood || (pose === 'laugh' ? 'laugh' : pose === 'recoil' || pose === 'yield' ? 'hurt' : pose === 'thrust' ? 'angry' : ''), blink, sway, hat: st.hat, hatLook: st.hatLook, look: st.look });
  g.restore();

  const hp = drawArm(sF, hF, false);
  if (L.ghost || L === LOOKS.isolde) oval(g, sF[0], sF[1] - 4, 17, 9, L.trim, 2.6);
  if (swordAng !== null && !st.noSword) cutlass(g, hp[0], hp[1], swordAng, L.ghost);
  if (st.prop) st.prop(g, hp[0], hp[1]);
  hand(hp, false);
  g.restore();
  return { hand: hp, top: shY - 110 };
}

// ---------- creatures ----------
export function drawMonkey(g, st) {
  const t = st.t || 0, fur = st.fur || '#7a4a2e', fd = dim(fur, 0.35), face = '#f0cfa0', coat = st.coat === undefined ? '#2f5fb0' : st.coat;
  const laugh = st.pose === 'laugh', cheer = st.pose === 'cheer';
  const bounce = laugh ? Math.abs(S(t * 20)) * 7 : cheer ? Math.abs(S(t * 10)) * 22 : S(t * 2.4) * 1.5;
  shade(g, 0, 2, 46, 10, 0.5);
  g.save(); g.translate(0, -bounce);
  const tw = S(t * 2) * 10;
  const tail = [[-20, -24], [-62, -20], [-84, -60], [-70 + tw, -104], [-46 + tw, -100], [-50 + tw, -82]];
  line(g, tail, INK, 17, true); line(g, tail, fur, 11, true);
  // legs
  for (const s of [-1, 1]) { limb(g, [[s * 12, -30], [s * 26 + 6, -22], [s * 18 + 8, -6]], 17, s < 0 ? fd : fur); oval(g, s * 18 + 14, -5, 14, 7, s < 0 ? dim(face, 0.25) : face); }
  const armTo = (s) => laugh ? [s * 20 + 14, -44 + S(t * 20) * 4] : cheer ? [s * 44, -118] : st.pose === 'reach' && s > 0 ? [66, -70] : st.talk && s > 0 ? [52, -78 + S(t * 6) * 10] : [s * 30 + 6, -30];
  limb(g, ik(-14, -70, ...armTo(-1), 26, 26, 1), 14, coat ? dim(coat, 0.3) : fd); oval(g, ...armTo(-1), 8, 8, dim(face, 0.2), 2.5);
  part(g, [[-24, -26], [-26, -60], [-12, -84], [14, -84], [28, -60], [26, -26], [0, -18]], fur, { sh: () => ell(g, 8, -48, 15, 24, face) });
  if (coat) {
    part(g, [[-27, -28], [-28, -62], [-12, -86], [6, -84], [4, -50], [8, -24]], coat, { k: 0.7 });
    part(g, [[16, -84], [30, -62], [29, -28], [20, -26], [20, -56]], dim(coat, 0.15), { k: 0.7 });
    line(g, [[6, -82], [4, -50], [8, -26]], '#f0c040', 3.5, true);
    for (let i = 0; i < 3; i++) ell(g, -3, -66 + i * 14, 3, 3, '#f0c040');
  }
  g.save(); g.translate(6, -108); g.rotate(laugh ? -0.3 + S(t * 20) * 0.06 : S(t * 1.7) * 0.06 + (st.tilt || 0));
  for (const s of [-1, 1]) { oval(g, s * 33 - 4, 0, 13, 14, fur); ell(g, s * 33 - 4, 0, 7, 8, face); }
  oval(g, 0, -4, 34, 32, fur);
  part(g, [[-14, -30], [-4, -46], [4, -36], [14, -44], [14, -28]], fur, { ink: 2.6 });
  ell(g, 0, -6, 30, 27, fur);
  blob(g, [[-16, -8], [-8, -24], [8, -16], [22, -24], [30, -6], [30, 14], [10, 28], [-12, 18]], face);
  g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke();
  const blink = (t % 3.1) < 0.12;
  for (const ex of [0, 19]) {
    if (laugh || blink) line(g, [[ex - 6, -6], [ex, -12], [ex + 6, -6]], INK, 3, true);
    else { oval(g, ex, -8, 7, 8.5, '#fff', 2.2); ell(g, ex + 2, -7, 3.8, 4.8, INK); ell(g, ex + 3, -9, 1.3, 1.3, '#fff'); }
    if (st.mood === 'smug' || (coat && !laugh && !st.mood)) line(g, [[ex - 7, -21 + (ex ? 3 : 0)], [ex + 7, -21 + (ex ? 0 : -1)]], fd, 3.5);
  }
  if (coat) { ell(g, 19, -8, 11, 11); g.strokeStyle = '#f0c040'; g.lineWidth = 3; g.stroke(); line(g, [[29, -4], [34, 14], [26, 30]], '#f0c040', 1.8, true); }
  ell(g, 9, 3, 2, 2.4, INK); ell(g, 15, 3, 2, 2.4, INK);
  const o = laugh ? 12 : st.talk ? 3 + Math.abs(S(t * 16)) * 8 : 0;
  if (o) { part(g, [[-4, 9], [24, 9], [18, 12 + o], [4, 12 + o]], '#6a1424', { ink: 2.5, sh: () => { ell(g, 10, 13 + o, 8, 5, '#f07a80'); g.fillStyle = '#fff'; g.fillRect(-5, 6, 30, 6); } }); }
  else line(g, [[-2, 11], [10, 16], [22, 10]], INK, 3, true);
  if (st.bigHat) { g.save(); g.translate(0, -2); g.rotate(-0.12); g.scale(0.95, 0.95); hat(g, st.bigHat, 'tricorn', t, 0); g.restore(); }
  else if (st.hat !== false && coat) { part(g, [[-16, -30], [-12, -54], [14, -54], [18, -30]], '#c8323a', { k: 0.4 }); line(g, [[-15, -34], [17, -34]], '#f0c040', 4); line(g, [[2, -54], [-14, -50], [-20, -36]], '#f0c040', 3, true); }
  g.restore();
  const hnd = ik(16, -70, ...armTo(1), 26, 26, 1);
  limb(g, hnd, 14, coat || fur); oval(g, ...hnd[2], 8.5, 8.5, face, 2.5);
  g.restore();
}

export function drawGull(g, st) {
  const t = st.t || 0, flap = st.pose === 'flap' || st.talk;
  const peck = st.pose === 'peck' ? Math.abs(S(t * 10)) * 0.6 : 0;
  g.save();
  line(g, [[-4, -22], [-6, 0], [4, 0]], '#f0a030', 4); line(g, [[6, -22], [8, 0], [18, 0]], '#f0a030', 4);
  g.rotate(peck * 0.5);
  part(g, [[-30, -44], [-62, -40], [-58, -30], [-26, -28]], '#4a4a5a');
  part(g, [[-40, -38], [-10, -58], [18, -60], [28, -42], [14, -22], [-14, -22]], '#fbf8f2', { sh: () => ell(g, -6, -20, 40, 12, '#c8c8dc') });
  const fl = flap ? S(t * 26) * 0.9 - 0.6 : 0;
  g.save(); g.translate(8, -48); g.rotate(fl);
  part(g, [[6, -4], [-20, -8], [-56, 6], [-30, 14], [0, 12]], '#9aa4b8', { sh: () => ell(g, -52, 8, 16, 10, '#3a3a4a') });
  g.restore();
  g.save(); g.translate(18, -62 + (st.talk ? S(t * 20) * 2 : 0)); g.rotate(S(t * 0.9) * 0.12);
  limb(g, [[-4, 14], [2, 0]], 22, '#fbf8f2');
  oval(g, 4, -6, 16, 15, '#fbf8f2'); ell(g, -2, 8, 10, 10, '#fbf8f2');
  const o = st.talk || st.pose === 'flap' ? Math.abs(S(t * 18)) * 8 : 0;
  part(g, [[16, -10], [42, -5], [16, -2]], '#f8c030', { ink: 2.4, k: 0.5 });
  part(g, [[16, -2], [38, -3 + o], [16, 3 + o * 0.4]], '#f0a020', { ink: 2.4, k: 0.5 });
  ell(g, 32, -3, 3, 2.5, '#e04030');
  ell(g, 9, -9, 3.6, 3.6, INK); line(g, [[2, -17], [15, -12]], INK, 3);
  // tiny tiara: she is a Duchess
  part(g, [[-6, -19], [-6, -30], [0, -24], [4, -33], [8, -24], [14, -30], [13, -19]], '#ffd84a', { ink: 2, sharp: true });
  g.restore(); g.restore();
}

export function drawParrot(g, st) {
  const t = st.t || 0, c = st.ghost ? '#7af0d0' : '#e8402e', c2 = st.ghost ? '#c8fff0' : '#f8c030', c3 = st.ghost ? '#3ab0b0' : '#2a78d8';
  if (st.ghost) glow(g, 0, -40, 80, '#50ffd0', 0.35);
  g.save(); g.translate(0, S(t * 2) * 2);
  taper(g, -8, -24, -20, 10, -26 + S(t * 3) * 3, 44, 16, 4, INK); taper(g, -8, -24, -20, 10, -26 + S(t * 3) * 3, 44, 11, 1, c3);
  taper(g, -2, -24, -8, 10, -10, 36, 12, 2, c2);
  part(g, [[-16, -20], [-18, -52], [0, -70], [18, -56], [16, -28], [0, -12]], c);
  g.save(); g.translate(-4, -52); g.rotate(st.talk ? -0.5 + S(t * 30) * 0.5 : 0.1);
  part(g, [[8, 0], [-14, 4], [-22, 44], [-4, 30], [10, 14]], c3, { sh: () => ell(g, 0, 6, 14, 10, c2) });
  g.restore();
  oval(g, 4, -72, 18, 17, c);
  ell(g, 10, -72, 9, 10, '#fff'); ell(g, 12, -73, 3.8, 4.4, INK);
  const o = st.talk ? Math.abs(S(t * 18)) * 7 : 0;
  part(g, [[16, -68], [28, -66 + o], [16, -60 + o * 0.5]], '#4a4050', { ink: 2.2 });
  part(g, [[15, -82], [34, -78], [32, -60], [26, -68], [16, -68]], '#f0dcb0', { ink: 2.5 });
  line(g, [[-4, -12], [-4, 0]], '#555', 4); line(g, [[6, -14], [6, 0]], '#555', 4);
  g.restore();
}
