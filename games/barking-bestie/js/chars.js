// Rigged characters. Each is drawn facing right with its feet on y = 0.
import { TAU, ell, circ, rr, poly, blob, ink, line, curve, tube, lin, rad, lite, dark, mix, rgba, glow, INK } from './art.js';
import { BREEDS, SETS } from './content.js';

const shade = (x, col, y0, y1) => lin(x, 0, y0, 0, y1, lite(col, 0.22), col, dark(col, 0.28));

// A tapered leg. Near legs leave the top open so they grow out of the body.
function legShape(x, ax, ay, kx, ky, fx, fy, w0, w1, w2, fill, near) {
  const L = [ax - w0, ay, kx - w1, ky, fx - w2, fy], R = [fx + w2, fy, kx + w1, ky, ax + w0, ay];
  x.beginPath(); x.moveTo(L[0], L[1]); x.quadraticCurveTo(L[2], L[3], L[4], L[5]); x.lineTo(R[0], R[1]); x.quadraticCurveTo(R[2], R[3], R[4], R[5]);
  if (near) x.quadraticCurveTo(ax, ay - w0 * 0.9, L[0], L[1]); else x.closePath();
  x.fillStyle = fill; x.fill();
  x.beginPath(); x.moveTo(L[0], L[1]); x.quadraticCurveTo(L[2], L[3], L[4], L[5]); x.lineTo(R[0], R[1]); x.quadraticCurveTo(R[2], R[3], R[4], R[5]);
  ink(x, null, 3);
}
function paw(x, fx, fy, col, w = 13) { x.beginPath(); x.moveTo(fx - w * 0.75, fy + 7); x.quadraticCurveTo(fx - w, fy - 8, fx + 2, fy - 8); x.quadraticCurveTo(fx + w + 4, fy - 7, fx + w + 3, fy + 4); x.quadraticCurveTo(fx + w + 2, fy + 8, fx + w - 3, fy + 8); x.closePath(); ink(x, col, 3); line(x, [fx + w * 0.55, fy + 1, fx + w * 0.6, fy + 7], rgba(INK, 0.6), 2); }

// ------------------------------------------------------------------ headwear
export function hat(x, kind, c1, c2, s = 1) {
  x.save(); x.scale(s, s);
  const band = (col, y = 0) => { rr(x, -34, y - 8, 70, 13, 5); ink(x, col, 3); };
  switch (kind) {
    case 'headband': case 'bandana': {
      const col = c1;
      x.beginPath(); x.moveTo(-36, -4); x.quadraticCurveTo(0, -16, 38, -6); x.lineTo(38, 8); x.quadraticCurveTo(0, -2, -36, 10); x.closePath(); ink(x, shade(x, col, -12, 10));
      if (kind === 'headband') line(x, [-30, 2, 0, -3, 32, 1], c2, 3); else for (let i = -24; i < 30; i += 14) { circ(x, i, 0, 2.2); ink(x, lite(col, 0.6), 0); }
      poly(x, [-34, 0, -62, -8, -56, 6]); ink(x, dark(col, 0.15), 2.5); poly(x, [-34, 4, -58, 16, -48, 22]); ink(x, dark(col, 0.25), 2.5);
      break;
    }
    case 'fedora':
      ell(x, 2, 2, 54, 11); ink(x, dark(c1, 0.12));
      x.beginPath(); x.moveTo(-30, 2); x.quadraticCurveTo(-30, -36, -12, -36); x.quadraticCurveTo(0, -28, 12, -36); x.quadraticCurveTo(30, -36, 32, 2); x.closePath(); ink(x, shade(x, c1, -36, 4));
      x.beginPath(); x.moveTo(-30, -10); x.lineTo(31, -10); x.lineTo(32, 0); x.lineTo(-30, 0); x.closePath(); ink(x, c2, 2.5); break;
    case 'bucket': case 'pith':
      if (kind === 'pith') { ell(x, 4, 4, 52, 12); ink(x, dark(c2, 0.15)); x.beginPath(); x.ellipse(0, 2, 36, 38, 0, Math.PI, 0); x.closePath(); ink(x, shade(x, c2, -36, 2)); band(c1, -2); circ(x, 0, -37, 5); ink(x, c1, 2.5); }
      else { poly(x, [-50, 10, -30, -6, 30, -6, 52, 10]); ink(x, dark(c1, 0.15)); x.beginPath(); x.moveTo(-32, 0); x.lineTo(-24, -30); x.quadraticCurveTo(0, -36, 24, -30); x.lineTo(32, 0); x.closePath(); ink(x, shade(x, c1, -34, 0)); line(x, [-28, -8, 28, -8], c2, 5); }
      break;
    case 'hood':
      x.beginPath(); x.moveTo(-40, 62); x.quadraticCurveTo(-62, 10, -58, -22); x.quadraticCurveTo(-10, -40, 30, -14); x.quadraticCurveTo(44, -4, 44, 8); x.quadraticCurveTo(6, -6, -12, 16); x.quadraticCurveTo(-22, 40, -8, 62); x.closePath(); ink(x, shade(x, c1, -34, 60));
      curve(x, [42, 6, 4, -4, -14, 18, -16, 50], c2 || dark(c1, 0.4), 4); break;
    case 'ears':
      for (const d of [-18, 16]) { circ(x, d, -12, 14); ink(x, c1); circ(x, d, -11, 7); ink(x, '#ffe0c0', 0); }
      band(c1, 2); for (let i = -24; i < 30; i += 12) line(x, [i, -4, i + 4, 6], c2, 4); break;
    case 'nemes':
      poly(x, [-40, -6, -52, 70, -22, 74, -14, 10]); ink(x, c1);
      for (let i = 0; i < 5; i++) line(x, [-42 - i * 1.5, 14 + i * 12, -18, 18 + i * 12], c2, 5);
      x.beginPath(); x.moveTo(-44, 14); x.quadraticCurveTo(-40, -34, 4, -30); x.quadraticCurveTo(40, -26, 42, 6); x.closePath(); ink(x, shade(x, c1, -30, 10));
      for (let i = -2; i < 3; i++) line(x, [i * 14, -26, i * 17, 4], c2, 4); band(c1, 6); circ(x, 30, -2, 6); ink(x, '#e33', 2); break;
    case 'crown': case 'tiara': {
      const h = kind === 'tiara' ? 0.7 : 1, g = kind === 'tiara' ? '#e8e8f8' : '#f2c440';
      poly(x, [-26, 4, -30, -30 * h, -14, -14 * h, 0, -38 * h, 14, -14 * h, 30, -30 * h, 26, 4]); ink(x, shade(x, g, -36, 4));
      circ(x, 0, -8, 5); ink(x, kind === 'tiara' ? '#ff5aa0' : '#e0244a', 2); break;
    }
    case 'miner':
      x.beginPath(); x.ellipse(0, 4, 38, 34, 0, Math.PI, 0); x.closePath(); ink(x, shade(x, '#e8b030', -30, 4)); rr(x, -44, 0, 96, 9, 4); ink(x, '#c88a20');
      circ(x, 26, -14, 10); ink(x, '#fff6c0'); glow(x, 30, -14, 40, '#ffd070', 0.7); break;
    case 'tophat':
      rr(x, -24, -52, 48, 54, 4); ink(x, shade(x, c1, -52, 2)); x.fillStyle = c2; x.fillRect(-23, -14, 46, 10); ell(x, 0, 2, 42, 8); ink(x, dark(c1, 0.2)); break;
    case 'halo':
      glow(x, 0, -34, 60, '#ffd860', 0.6); ell(x, 0, -34, 32, 9); x.lineWidth = 9; x.strokeStyle = '#a8741a'; x.stroke(); x.lineWidth = 5; x.strokeStyle = '#fff0a0'; x.stroke(); break;
    case 'beret': ell(x, -4, -6, 40, 16, -0.15); ink(x, shade(x, '#b02a3a', -20, 8)); line(x, [-4, -20, -2, -28], INK, 4); break;
    case 'tricorn': poly(x, [-50, 0, -20, -34, 20, -34, 52, 0, 0, -8]); ink(x, '#2a2430'); line(x, [-46, -1, 0, -9, 48, -1], '#e8c050', 3); circ(x, 0, -20, 5); ink(x, '#fff', 0); break;
    case 'witch': poly(x, [-26, 0, -6, -50, -22, -70, 10, -48, 26, 0]); ink(x, shade(x, '#3a2a50', -60, 0)); line(x, [-22, -8, 22, -8], '#9a5ad0', 7); ell(x, 0, 2, 54, 10); ink(x, '#2e2242'); break;
    case 'grad': rr(x, -24, -14, 48, 18, 3); ink(x, '#24202c'); poly(x, [-46, -18, 0, -32, 46, -18, 0, -6]); ink(x, '#34303e'); line(x, [0, -18, 34, -12, 36, 10], '#f0c040', 3); break;
    case 'cowboy':
      x.beginPath(); x.moveTo(-58, -12); x.quadraticCurveTo(0, 22, 58, -12); x.quadraticCurveTo(0, 4, -58, -12); ink(x, '#8a5a30', 4);
      x.beginPath(); x.moveTo(-26, 0); x.quadraticCurveTo(-28, -40, -8, -34); x.lineTo(0, -28); x.lineTo(8, -34); x.quadraticCurveTo(28, -40, 26, 0); x.closePath(); ink(x, shade(x, '#a8703c', -36, 0)); line(x, [-25, -6, 25, -6], '#3a2010', 6); break;
    case 'mohawk': for (let i = 0; i < 5; i++) { poly(x, [-26 + i * 11, 6, -26 + i * 12, -34 + Math.abs(i - 2) * 7, -12 + i * 11, 6]); ink(x, '#ff3a8a', 2.5); } break;
    case 'phones': curve(x, [-30, 30, -30, -20, 10, -24, 30, 0], '#222', 8); rr(x, -40, 18, 20, 30, 8); ink(x, '#ff3aa0'); break;
  }
  x.restore();
}

// ------------------------------------------------------------------ dog
// p: { t, run, lunge, bark, hurt, squash, look, cheer, ko, sit, wag, blink }
export function drawDog(x, breed, set, p = {}) {
  const B = BREEDS[breed] ?? BREEDS[0], S = set >= 0 ? SETS[set] : null;
  const t = p.t || 0, run = p.run || 0, bark = p.bark || 0, hurt = p.hurt || 0, cheer = p.cheer || 0;
  const fur = B.fur, dk = B.dark, lt = B.light;
  const legH = B.short || B.long ? 34 : 52, len = B.long ? 78 : B.short ? 62 : 60, bodyY = -legH - 26;
  const breathe = Math.sin(t * 3) * 1.6, bob = run ? Math.abs(Math.sin(t * 14)) * -8 * run : cheer ? -Math.abs(Math.sin(t * 9)) * 22 * cheer : 0;
  const jacket = S ? S.col : '#d9c49a', trim = S ? S.col2 : '#8a6a40';
  const far = dark(fur, 0.25);

  x.save();
  // shadow
  ell(x, 0, 2, len + 26, 11); x.fillStyle = 'rgba(20,8,20,0.35)'; x.fill();
  x.translate(0, bob);
  const sq = p.squash || 0; x.scale(1 + sq, 1 - sq);
  if (p.lean) x.rotate(p.lean);
  if (p.ko) { x.translate(0, -10); x.rotate(-0.12); x.scale(1, 0.8); }

  const leg = (lx, ph, col, front) => {
    const sw = run ? Math.sin(t * 14 + ph) * 22 * run : 0, lift = run ? Math.max(0, Math.cos(t * 14 + ph)) * 12 * run : 0;
    const up = cheer && front ? -30 * cheer : 0, fx = lx + sw + (front ? 3 : -6) + (cheer && front ? 22 * cheer : 0) + (p.reach && front ? p.reach * 26 : 0), fy = -8 - lift + up - (p.reach && front ? p.reach * 24 : 0) - bob * (run ? 0.3 : 0);
    const near = col !== far, ay = bodyY + (front ? 14 : 8), my = (ay + fy) / 2 + 4;
    const fill = near ? lin(x, 0, ay, 0, fy, front ? dark(col, 0.3) : dark(col, 0.08), col, dark(col, 0.12)) : col;
    legShape(x, lx, ay, front ? lx + (fx - lx) * 0.4 : lx + (fx - lx) * 0.4 - 12, my, fx, fy, front ? 14 : 21, front ? 9 : 9, 8, fill, near);
    if (near && B.spots) { circ(x, lx + (fx - lx) * 0.5, my, 3.5); ink(x, dk, 0); }
    paw(x, fx + 1, fy, S ? (near ? S.col2 : dark(S.col2, 0.2)) : (B.mask || B.short ? (near ? lt : dark(lt, 0.2)) : col), 12);
  };
  // tail
  const wag = Math.sin(t * (p.wag ? 22 : 9)) * (p.wag ? 0.5 : 0.28);
  x.save(); x.translate(-len + 8, bodyY - 12); x.rotate(wag - 0.2 + (hurt ? 0.8 : 0));
  if (B.curl || B.snub) { curve(x, [0, 0, -22, -14, -14, -36, 6, -30, 2, -16], INK, 20); curve(x, [0, 0, -22, -14, -14, -36, 6, -30, 2, -16], fur, 14); }
  else if (B.short) { circ(x, -4, -2, 13); ink(x, lt); }
  else { const fl = B.ear === 'flop' && !B.spots || B.mask; tube(x, [4, 4, -18, -6, -36, -24, -44, -46], fl ? 22 : 13, fl ? 8 : 6); ink(x, B.saddle ? dk : fur); if (fl) { tube(x, [-30, -18, -40, -34, -44, -46], 12, 6); ink(x, lt, 0); } }
  x.restore();

  leg(-len + 32, 0, far, false); leg(len - 10, Math.PI, far, true);
  // weapon slung across the back
  if (S && !p.noWeapon) { x.save(); x.translate(14, bodyY - 14); x.rotate(-0.95 + Math.sin(t * 3) * 0.03); x.scale(0.85, 0.85); weapon(x, set); x.restore(); }

  leg(len - 26, 0, fur, true);
  // body
  const by = bodyY + breathe * 0.5;
  const body = () => blob(x, [-len - 6, by - 6, -len + 10, by - 30, 0, by - 30, len - 14, by - 38, len + 14, by - 14, len + 8, by + 22, len - 20, by + 32, -len + 24, by + 26, -len - 4, by + 16]);
  body(); ink(x, shade(x, fur, by - 36, by + 30));
  x.save(); body(); x.clip();
  ell(x, len - 6, by + 18, 34, 26); x.fillStyle = lt; x.fill();
  if (B.saddle || B.id === 'husky') { ell(x, -14, by - 26, len, 26); x.fillStyle = dk; x.fill(); }
  if (B.spots) { x.fillStyle = dk; for (const [a, b, r] of [[-44, -10, 7], [-30, 12, 5], [-50, 12, 4], [40, 14, 5], [-20, -18, 4]]) { circ(x, a, by + b, r); x.fill(); } }
  // jacket
  x.beginPath(); x.moveTo(-len + 22, by - 50); x.lineTo(len + 30, by - 50); x.lineTo(len + 30, by + 6); x.quadraticCurveTo(len - 10, by + 34, -len + 26, by + 22); x.quadraticCurveTo(-len + 14, by - 6, -len + 22, by - 50); x.closePath();
  ink(x, shade(x, jacket, by - 36, by + 28), 3);
  if (S?.hat === 'ears') { x.strokeStyle = trim; x.lineWidth = 6; for (let i = -30; i < 60; i += 18) { x.beginPath(); x.moveTo(i, by - 40); x.lineTo(i + 8, by - 8); x.stroke(); } }
  if (S?.hat === 'tophat' || S?.hat === 'crown') { x.fillStyle = rgba(trim, 0.7); for (let i = 0; i < 14; i++) { circ(x, -30 + ((i * 37) % 90), by - 28 + ((i * 23) % 48), 2); x.fill(); } }
  if (S?.hat === 'miner') line(x, [-40, by - 4, 70, by - 4], trim, 5);
  line(x, [-len + 20, by + 14, len, by + 20], dark(jacket, 0.3), 3);
  rr(x, -8, by - 12, 22, 18, 3); ink(x, dark(jacket, 0.12), 2); line(x, [-8, by - 6, 14, by - 6], dark(jacket, 0.35), 2);
  poly(x, [len - 16, by - 44, len + 20, by - 30, len + 6, by + 4, len - 8, by - 14]); ink(x, S ? trim : lite(jacket, 0.3), 2.5); // lapel
  x.restore();
  body(); ink(x, null, 3);

  leg(-len + 16, Math.PI, fur, false);
  // haunch
  x.beginPath(); x.moveTo(-len + 37, bodyY + 9); x.quadraticCurveTo(-len + 38, bodyY - 12, -len + 20, bodyY - 16); ink(x, null, 2.5, rgba(INK, 0.75));

  // head
  const hx = len - 2 + (p.reach || 0) * 10 - hurt * 8, hy = by - 52 + breathe + (p.lookY || 0);
  // neck + collar
  blob(x, [hx - 34, by - 10, hx - 26, hy, hx + 18, hy + 6, hx + 16, by + 6]); ink(x, fur, 3);
  x.save(); x.translate(hx - 8, by - 22); x.rotate(0.5);
  rr(x, -28, -7, 56, 14, 6); ink(x, S ? trim : '#c8322e', 3);
  if (S?.hat === 'fedora' || !S) { poly(x, [10, 4, 30, 4, 26, 30]); ink(x, S ? trim : '#e8e0d0', 2.5); }
  circ(x, 22, 12, 6.5); ink(x, '#f2c440', 2.5);
  x.restore();

  x.save(); x.translate(hx, hy); x.rotate((p.tilt || 0) - bark * 0.22 - cheer * 0.25 + hurt * -0.15 + (p.howl || 0) * -0.6);
  dogHead(x, B, S, p, t);
  x.restore();

  x.restore();
}

function dogHead(x, B, S, p, t) {
  const fur = B.fur, dk = B.dark, lt = B.light, bark = Math.max(p.bark || 0, p.howl || 0, (p.cheer || 0) * 0.6);
  const sn = B.snub ? 16 : B.long ? 46 : 38, earCol = B.spots || B.snub || B.id === 'dachs' ? dk : B.saddle ? dk : dark(fur, 0.12);
  const flap = Math.sin(t * 3) * 0.04 + (p.earFlap || 0) + (p.run ? Math.sin(t * 14) * 0.2 : 0);
  const ear = (ex, ey, back) => {
    x.save(); x.translate(ex, ey); x.rotate(flap * (back ? 1.3 : 1) + (back ? 0.25 : 0));
    const c = back ? dark(earCol, 0.2) : earCol;
    if (B.ear === 'point' || B.ear === 'big') {
      const h = B.ear === 'big' ? 50 : 42, w = B.ear === 'big' ? 20 : 16;
      x.rotate(back ? 0.1 : -0.35);
      x.beginPath(); x.moveTo(-w, 8); x.quadraticCurveTo(-w + 2, -h, 0, -h); x.quadraticCurveTo(w - 2, -h + 6, w, 8); x.closePath(); ink(x, c);
      x.beginPath(); x.moveTo(-w + 8, 4); x.quadraticCurveTo(-4, -h + 12, 1, -h + 12); x.quadraticCurveTo(w - 8, -h + 16, w - 8, 4); x.closePath(); ink(x, '#e8a0a0', 0);
    } else {
      const L = B.ear === 'long' ? 62 : B.snub ? 30 : 48;
      x.rotate(0.15 + (p.run ? 0.6 : 0) + bark * 0.3);
      blob(x, [-12, -8, 12, -8, 16, L * 0.5, 6, L, -12, L * 0.9, -18, L * 0.4]); ink(x, shade(x, c, -8, L));
    }
    x.restore();
  };
  const pointy = B.ear === 'point' || B.ear === 'big';
  if (pointy) ear(14, -26, true); else ear(-4, -30, true);
  // lower jaw & mouth
  const open = bark * 0.5;
  if (open > 0.03) { x.beginPath(); x.moveTo(8, 14); x.lineTo(20 + sn, 12); x.lineTo(14 + sn * Math.cos(open), 18 + sn * Math.sin(open) + 6); x.closePath(); ink(x, '#5a1424', 2.5); }
  x.save(); x.translate(10, 18); x.rotate(open);
  blob(x, [-6, -4, sn + 8, -4, sn + 6, 8, 10, 14, -8, 10]); ink(x, B.snub ? dk : dark(lt, 0.08));
  if (open > 0.1) { blob(x, [sn * 0.3, -2, sn * 0.8, -2, sn * 0.85, 12 + (p.tongue ? 8 : 0), sn * 0.55, 16 + (p.tongue ? 8 : 0)]); ink(x, '#f07a8a', 2); }
  if (open > 0.1) { poly(x, [sn - 4, -3, sn, -12, sn + 4, -3]); ink(x, '#fff', 1.5); }
  x.restore();
  // skull + muzzle
  const head = () => { x.beginPath(); x.moveTo(-36, 6); x.bezierCurveTo(-40, -30, -14, -42, 6, -38); x.bezierCurveTo(24, -36, 30, -22, 32, -12); x.quadraticCurveTo(30 + sn * 0.6, -12, 28 + sn, -6); x.quadraticCurveTo(34 + sn, 6, 26 + sn, 14); x.quadraticCurveTo(30, 20, 14, 22); x.quadraticCurveTo(-6, 36, -24, 26); x.quadraticCurveTo(-34, 20, -36, 6); x.closePath(); };
  head(); ink(x, shade(x, fur, -40, 30));
  x.save(); head(); x.clip();
  x.fillStyle = B.snub ? dk : lt;
  if (B.mask) { blob(x, [-30, 30, -24, 0, 0, -6, 14, -22, 30, -8, 90, -10, 90, 40]); x.fill(); circ(x, 12, -24, 5); x.fill(); }
  else { ell(x, 34 + sn * 0.4, 12, sn * 0.75 + 12, 18); x.fill(); }
  if (B.short) { poly(x, [4, -44, 14, -44, 34, -8, 20, -6]); x.fill(); }
  if (B.saddle) { x.fillStyle = rgba(dk, 0.75); ell(x, 40 + sn * 0.5, 0, sn * 0.6, 16); x.fill(); }
  if (B.spots) { x.fillStyle = dk; circ(x, -14, -18, 6); x.fill(); circ(x, -22, 8, 4); x.fill(); circ(x, 40, 0, 3); x.fill(); }
  x.fillStyle = 'rgba(255,120,120,0.25)'; ell(x, 6, 12, 10, 6); x.fill();
  x.restore();
  head(); ink(x, null, 3);
  // nose
  ell(x, 28 + sn, -3, 9, 7.5); ink(x, '#241820', 2); ell(x, 26 + sn, -6, 3.5, 2); ink(x, 'rgba(255,255,255,0.7)', 0);
  if (open <= 0.03) { curve(x, [26 + sn, 6, 24 + sn, 14, 14 + sn * 0.4, 17, 16, 12], INK, 2.5); if (!p.noTongue && !p.fierce) { const tl = p.tongue ? 7 : 0; blob(x, [24, 15, 37, 16, 36, 28 + tl + Math.sin(t * 8) * 1.5, 27, 28 + tl]); ink(x, '#f07a8a', 2); } }
  else { poly(x, [18 + sn, 14, 22 + sn, 24, 25 + sn, 13]); ink(x, '#fff', 1.5); }
  // eye
  const ex = 13, ey = -10, blink = (t % 3.7) < 0.12;
  if (p.ko) { line(x, [ex - 6, ey - 6, ex + 6, ey + 6], INK, 3); line(x, [ex + 6, ey - 6, ex - 6, ey + 6], INK, 3); }
  else if (p.cheer || p.happy) curve(x, [ex - 7, ey + 2, ex, ey - 8, ex + 7, ey + 2], INK, 3.5);
  else if (p.hurt > 0.3) line(x, [ex - 6, ey - 6, ex + 5, ey, ex - 6, ey + 6], INK, 3.5);
  else if (blink) line(x, [ex - 7, ey, ex + 7, ey], INK, 3);
  else {
    ell(x, ex, ey, 8.5, 10); ink(x, '#fff', 2.5);
    circ(x, ex + 2.5, ey + 1, 6); ink(x, B.id === 'husky' ? '#3a8ad8' : '#4a2a18', 0); circ(x, ex + 3, ey + 1, 3.4); ink(x, '#120a10', 0); circ(x, ex + 5, ey - 2, 2.2); ink(x, '#fff', 0);
  }
  if (!p.ko && !p.cheer && !p.happy) line(x, [ex - 9, ey - 15 + (p.fierce || bark ? -2 : 2), ex + 9, ey - 12 + (p.fierce || bark ? 4 : -1)], B.mask && B.id === 'husky' ? dk : dark(fur, 0.55), 4);
  if (p.shades) { { rr(x, ex - 12, ey - 8, 24, 14, 5); ink(x, '#15101c', 2); line(x, [ex - 6, ey - 4, ex - 1, ey - 4], '#f8c', 2); } }
  // the famous feathered fringe
  if (!S || S.hat === 'headband' || S.hat === 'halo' || S.hat === 'bandana') {
    const hc = S?.hat === 'halo' ? '#fff0c0' : '#f0c060';
    // A feathered, wind-swept 1982 quiff.
    const fl = Math.sin(t * 4) * 1.5 - (p.run ? 5 : 0);
    x.beginPath(); x.moveTo(30, -30);
    x.quadraticCurveTo(40, -52, 14, -58); x.quadraticCurveTo(-8, -66, -30 + fl, -56); x.lineTo(-22 + fl, -50);
    x.quadraticCurveTo(-40, -50, -52 + fl, -38); x.lineTo(-38 + fl, -36); x.quadraticCurveTo(-48, -28, -50 + fl, -16);
    x.quadraticCurveTo(-36, -26, -24, -28); x.quadraticCurveTo(0, -40, 30, -30); x.closePath();
    ink(x, lin(x, 0, -64, 0, -20, lite(hc, 0.4), hc, dark(hc, 0.25)), 2.6);
    curve(x, [22, -44, 4, -54, -20, -50], dark(hc, 0.3), 2); curve(x, [10, -40, -14, -44, -36, -37], dark(hc, 0.3), 2);
  }
  if (pointy) ear(-14, -28, false); else ear(-20, -22, false);
  x.save(); x.translate(-2, S && !['headband', 'bandana', 'halo'].includes(S.hat) ? -30 : -27); x.rotate(0.08);
  if (S) hat(x, S.hat, S.hat === 'halo' ? '#ffd860' : S.col, S.col2, 0.95); else hat(x, 'headband', p.band || '#f0642a', '#ffd0a0', 0.95);
  x.restore();
}

export function weapon(x, set) {
  const S = SETS[set], c = S.col, d = S.col2;
  const stick = (col, L = 80, w = 8) => { line(x, [0, 20, 0, -L], INK, w + 6); line(x, [0, 20, 0, -L], col, w); };
  switch (S.hat) {
    case 'bandana': x.beginPath(); x.ellipse(0, -30, 11, 52, 0, 0, TAU); ink(x, '#d8a050'); for (let i = 0; i < 4; i++) line(x, [-5, -64 + i * 20, 5, -56 + i * 20], '#8a5a20', 3); break;
    case 'fedora': stick('#8a5a30', 70, 10); rr(x, -8, -50, 16, 10, 2); ink(x, '#6a4020', 2); break;
    case 'headband': poly(x, [-12, 20, -12, -70, 4, -84, 12, -70, 12, 20]); ink(x, c); x.fillStyle = '#fff'; x.fillRect(-6, -64, 12, 60); for (let i = 0; i < 8; i++) { x.fillStyle = INK; x.fillRect(-6, -62 + i * 8, 7, 3); } break;
    case 'bucket': stick('#a87a48', 60, 7); ell(x, 0, -76, 13, 26); ink(x, '#c89a60'); break;
    case 'pith': stick('#5a3a20', 20, 9); curve(x, [0, -20, 10, -60, 40, -70, 50, -40, 30, -30], '#3a2414', 4); break;
    case 'hood': curve(x, [0, 20, -4, -30, 4, -70, -6, -90], INK, 14); curve(x, [0, 20, -4, -30, 4, -70, -6, -90], '#b8a890', 8); circ(x, -4, -92, 9); ink(x, '#bff', 2); glow(x, -4, -92, 30, '#88eeff', 0.8); break;
    case 'ears': x.beginPath(); x.moveTo(-10, 10); x.quadraticCurveTo(-16, -50, 14, -84); x.quadraticCurveTo(8, -40, 12, 10); x.closePath(); ink(x, lin(x, -10, 0, 12, -80, '#c88a20', '#fff0a0')); break;
    case 'nemes': stick('#e0b850', 76, 7); circ(x, 0, -88, 14); ink(x, '#ffcf40'); circ(x, 0, -88, 7); ink(x, d, 0); glow(x, 0, -88, 36, '#ffc040', 0.7); break;
    case 'crown': stick('#d8b050', 60, 7); curve(x, [-22, -76, -20, -58, 20, -58, 22, -76], '#d8b050', 5); for (const i of [-22, 0, 22]) { line(x, [i, i ? -76 : -62, i, (i ? -76 : -62) - 12], '#fff4e0', 6); glow(x, i, (i ? -92 : -80), 18, '#ff8030', 1); circ(x, i, i ? -92 : -80, 4); ink(x, '#ffe080', 0); } break;
    case 'miner': stick('#6a4a30', 60, 8); x.beginPath(); x.moveTo(-18, -58); x.lineTo(18, -58); x.lineTo(16, -84); x.lineTo(0, -100); x.lineTo(-16, -84); x.closePath(); ink(x, '#4a4048'); line(x, [0, -64, 0, -90], d, 3); glow(x, 0, -78, 30, '#ff6020', 0.6); break;
    case 'tophat': stick('#1a1a24', 76, 7); circ(x, 0, -82, 11); ink(x, '#f0f0ff'); rr(x, -9, -96, 18, 18, 4); ink(x, '#fff'); circ(x, 0, -87, 3); ink(x, '#d22', 0); break;
    default: glow(x, 0, -40, 70, '#ffb040', 0.6); curve(x, [0, 24, 3, -30, -2, -96], INK, 15); curve(x, [0, 24, 3, -30, -2, -96], '#c88a48', 9); line(x, [1, -50, 18, -70], INK, 11); line(x, [1, -50, 18, -70], '#c88a48', 6); ell(x, 22, -76, 9, 5, -0.6); ink(x, '#7ad05a', 2);
  }
}

// ------------------------------------------------------------------ cats & demons
export function drawCat(x, L, p = {}) {
  const t = p.t || 0;
  if (L.thing) return drawThing(x, L, p);
  const fur = L.fur, dk = L.dark, lt = L.light || '#f3e6d0', eye = L.eyes || '#ffd23f';
  const fat = L.fat ? 1.3 : 1, wind = p.wind || 0, atk = p.atk || 0, hurt = p.hurt || 0;
  const ghost = L.pat === 'ghost';
  x.save();
  ell(x, 0, 2, 70 * fat, 12); x.fillStyle = 'rgba(20,8,20,0.38)'; x.fill();
  const sc = (L.small ? 0.72 : 1) * (L.big ? 1.12 : 1);
  x.scale(sc, sc);
  if (ghost) { x.globalAlpha *= 0.82; x.translate(0, -10 - Math.sin(t * 2) * 6); }
  const sq = (p.squash || 0) + wind * 0.08; x.scale(1 + sq, 1 - sq);
  x.rotate(-wind * 0.12 + atk * 0.12 - hurt * 0.1);
  const br = Math.sin(t * 2.6) * 2;
  const far = dark(fur, 0.3);

  // wings
  if (L.wings) for (const k of [1, 0]) {
    x.save(); x.translate(-6 - k * 14, -96); x.rotate(-0.3 + Math.sin(t * 5 + k) * 0.18 - wind * 0.4 + k * 0.35); x.scale(k ? 0.85 : 1, k ? 0.85 : 1);
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(-30, -80, -100, -84); x.quadraticCurveTo(-84, -56, -96, -36); x.quadraticCurveTo(-72, -40, -70, -14); x.quadraticCurveTo(-50, -26, -40, 0); x.quadraticCurveTo(-24, -10, 0, 10); x.closePath();
    ink(x, lin(x, 0, 0, -90, -80, dark(dk, 0.2), k ? dark(dk, 0.4) : mix(dk, '#a02040', 0.5)));
    line(x, [0, 0, -40, -56, -98, -82], INK, 3); line(x, [-40, -56, -94, -38], INK, 2); line(x, [-40, -56, -70, -16], INK, 2);
    x.restore();
  }
  if (L.prop === 'cape') { blob(x, [10, -120, -50, -110, -96, -10 + Math.sin(t * 3) * 5, -40, 0, 30, -6]); ink(x, lin(x, 0, -120, 0, 0, '#8a1030', '#2a0818')); }
  // tail
  const sw = Math.sin(t * 3.2) * 14;
  const tp = [-40 * fat, -40, -78 * fat, -44, -100 * fat, -80 + sw * 0.3, -96 * fat + sw, -122, -78 * fat + sw, -140];
  tube(x, tp, 18, 9); ink(x, L.pat === 'point' ? dk : fur);
  if (L.pat === 'tabby' || L.pat === 'tiger') for (let i = 1; i < 4; i++) line(x, [tp[i * 2] - 6, tp[i * 2 + 1] - 4, tp[i * 2] + 6, tp[i * 2 + 1] + 4], dk, 5);
  if (L.horns >= 2 || L.big) { const ex = tp[8], ey = tp[9]; poly(x, [ex - 12, ey + 6, ex + 16, ey - 16, ex + 10, ey + 14, ex + 2, ey + 6]); ink(x, '#d8283c', 2.5); }

  const legC = (lx, col, lift = 0, reach = 0) => {
    const near = col !== far, k = L.fat ? 1.25 : 1, hind = lx < 0, fx = lx + reach - (hind ? 4 : 0), fy = -9 - lift, ay = hind ? -52 : -54;
    const fill = L.pat === 'point' ? lin(x, 0, ay, 0, fy, col, dk) : near ? lin(x, 0, ay, 0, fy, dark(col, 0.14), col) : col;
    legShape(x, lx, ay, lx + reach * 0.5 - (hind ? 10 : 0), (ay + fy) / 2 + 2, fx, fy, (hind ? 21 : 14) * k, 10 * k, 8.5 * k, fill, near);
    if (near && (L.pat === 'tabby' || L.pat === 'tiger')) for (let i = 0; i < 2; i++) { const u = 0.4 + i * 0.25, sx = lx + (fx - lx) * u, sy = ay + (fy - ay) * u; line(x, [sx - 8 * k, sy, sx + 3, sy + 3], dk, 4); }
    paw(x, fx + 1, fy + 1, L.pat === 'point' ? dk : L.pat === 'tux' ? lt : col, 12 * k);
    if (L.prop === 'warmers') { rr(x, fx - 12, fy - 27, 24, 20, 5); ink(x, '#5af0e0', 2.5); }
  };
  const reach = atk * 34 + wind * 22, lift = atk * 26 + wind * 30;
  legC(-20, far); legC(22, far, lift * 0.4, reach * 0.5);

  // body: arched back
  const arch = 10 + wind * 16;
  const body = () => blob(x, [-58 * fat, -50, -50 * fat, -92 - arch * 0.5, -10, -108 - arch + br, 34, -104 - arch * 0.4, 58 * fat, -76, 52 * fat, -40, 10, -30 + (L.fat ? 12 : 0), -40 * fat, -32]);
  if (L.pat === 'fuzz') { x.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU, r = (i % 2 ? 62 : 52) * 1.05; x.lineTo(Math.cos(a) * r * 1.1, -66 + Math.sin(a) * r * 0.85); } x.closePath(); ink(x, rad(x, -10, -86, 5, 80, lite(fur, 0.3), fur, dark(fur, 0.3))); }
  else {
    body(); ink(x, shade(x, fur, -120, -30));
    x.save(); body(); x.clip(); pattern(x, L, 0, -70, 70, 50); x.fillStyle = L.pat === 'tux' ? lt : rgba(lt, 0.55); ell(x, 40, -44, 26, 30); x.fill(); x.restore();
    body(); ink(x, null, 3);
  }
  if (L.prop === 'apron') { blob(x, [20, -96, 56, -84, 58, -36, 24, -34]); ink(x, '#f4ece0', 2.5); }
  if (L.prop === 'trench') { blob(x, [-62, -50, -50, -100, 0, -116, 50, -100, 62, -30, -60, -24]); ink(x, shade(x, '#b89a68', -116, -24)); line(x, [-56, -62, 58, -62], '#6a5030', 7); for (let i = 0; i < 2; i++) { circ(x, 30, -84 + i * 34, 3.5); ink(x, INK, 0); } circ(x, -20, -30, 9); ink(x, '#222', 2); circ(x, -22, -31, 2.5); ink(x, '#ff0', 0); circ(x, -16, -31, 2.5); ink(x, '#ff0', 0); }
  legC(-36 * fat, fur); legC(36, fur, lift, reach);
  if (L.pat !== 'fuzz' && L.prop !== 'trench') { const hw = -36 * fat + 21 * (L.fat ? 1.25 : 1); x.beginPath(); x.moveTo(hw, -51); x.quadraticCurveTo(hw + 2, -74, hw - 18, -80); ink(x, null, 2.5, rgba(INK, 0.7)); }
  if (lift > 8) for (let i = -1; i <= 1; i++) line(x, [38 + reach + 14, -10 - lift + i * 6, 38 + reach + 24, -12 - lift + i * 8], '#fff', 3);

  // head
  x.save(); x.translate(44 * (L.fat ? 1.15 : 1) + atk * 8, -112 + br + wind * 8 + (L.small ? 6 : 0)); x.rotate(-wind * 0.1 + atk * 0.1 + Math.sin(t * 1.7) * 0.03); if (L.small) x.scale(1.25, 1.25);
  if (L.prop === 'tie') { poly(x, [-6, 30, 6, 30, 10, 66, 0, 76, -10, 66]); ink(x, '#c02a3a', 2.5); }
  catHead(x, L, p, t, eye);
  if (L.prop === 'bowtie') { poly(x, [0, 36, -18, 26, -18, 46]); ink(x, '#d02a40', 2.5); poly(x, [0, 36, 18, 26, 18, 46]); ink(x, '#d02a40', 2.5); circ(x, 0, 36, 5); ink(x, '#a01a30', 2); }
  x.restore();

  if (L.prop === 'basket') { poly(x, [-70, -50, 76, -50, 60, 4, -56, 4]); ink(x, shade(x, '#c8964a', -50, 4)); for (let i = 0; i < 3; i++) line(x, [-64 + i * 4, -36 + i * 14, 70 - i * 4, -36 + i * 14], '#8a5a24', 3); for (let i = -50; i < 70; i += 20) line(x, [i, -48, i * 0.85, 2], '#8a5a24', 2); }
  if (L.prop === 'orb' || (L.role === 'caster' && !L.prop)) { const oy = -150 + Math.sin(t * 3) * 8; glow(x, 110, oy, 46 + wind * 30, eye, 0.9); circ(x, 110, oy, 11 + wind * 5); ink(x, lite(eye, 0.5), 2.5, dark(eye, 0.3)); }
  x.restore();
}

function pattern(x, L, cx, cy, w, h) {
  const dk = L.dark;
  x.fillStyle = dk; x.strokeStyle = dk; x.lineCap = 'round';
  switch (L.pat) {
    case 'tabby': case 'tiger':
      const tw = L.pat === 'tiger' ? w * 0.1 : w * 0.07;
      for (let i = -3; i <= 3; i++) { const sx = cx + i * w * 0.3, d = (L.pat === 'tiger' ? h * 0.45 : -h * 0.05) + ((i + 4) % 2) * h * 0.25; x.beginPath(); x.moveTo(sx - tw, cy - h * 1.3); x.lineTo(sx + tw, cy - h * 1.3); x.quadraticCurveTo(sx + tw * 1.6, cy - h * 0.4, sx + tw * 0.2, cy + d); x.quadraticCurveTo(sx - tw * 0.2, cy - h * 0.4, sx - tw, cy - h * 1.3); x.fill(); }
      break;
    case 'spots': for (let i = 0; i < 12; i++) { circ(x, cx + Math.sin(i * 12.9) * w, cy + Math.cos(i * 7.3) * h * 0.8, w * 0.09); x.fill(); } break;
    case 'calico': ell(x, cx - w * 0.5, cy - h * 0.5, w * 0.5, h * 0.6); x.fill(); x.fillStyle = '#3a3034'; ell(x, cx + w * 0.4, cy - h * 0.7, w * 0.4, h * 0.5); x.fill(); break;
    case 'wrap': x.strokeStyle = rgba(dk, 0.7); x.lineWidth = 3; for (let i = -6; i < 7; i++) { x.beginPath(); x.moveTo(cx - w * 1.3, cy + i * h * 0.25); x.lineTo(cx + w * 1.3, cy + i * h * 0.25 + (i % 2 ? 14 : -8)); x.stroke(); } break;
    case 'lava': x.strokeStyle = '#ff7a20'; x.lineWidth = 3.5; for (let i = 0; i < 5; i++) { const a = cx - w + i * w * 0.5; x.beginPath(); x.moveTo(a, cy - h); x.lineTo(a + 10, cy - h * 0.3); x.lineTo(a - 4, cy + h * 0.1); x.lineTo(a + 8, cy + h * 0.7); x.stroke(); } x.strokeStyle = '#ffd060'; x.lineWidth = 1.5; x.stroke(); break;
    case 'ghost': x.fillStyle = rgba(dk, 0.3); ell(x, cx, cy + h * 0.6, w * 1.2, h * 0.6); x.fill(); break;
  }
}

function catHead(x, L, p, t, eye) {
  const fur = L.fur, dk = L.dark, lt = L.light || '#f3e6d0', wind = p.wind || 0, hiss = Math.max(wind, p.atk || 0, p.hiss || 0);
  // horns behind
  const horn = (d, s, col = '#f0e2c8') => { x.save(); x.scale(d * s, s); x.beginPath(); x.moveTo(8, -26); x.quadraticCurveTo(40, -40, 34, -78); x.quadraticCurveTo(54, -44, 26, -16); x.closePath(); ink(x, lin(x, 10, -20, 40, -76, dark(col, 0.3), col, L.horns > 2 ? '#ff4a3a' : col), 3); x.restore(); };
  if (L.horns >= 2) { const s = L.horns > 2 ? 1.35 : 1; horn(1, s, L.horns > 2 ? '#3a2a30' : '#e8d8b8'); horn(-1, s, L.horns > 2 ? '#3a2a30' : '#e8d8b8'); }
  // ears
  for (const d of [-1, 1]) {
    x.save(); x.scale(d, 1); x.rotate(hiss * 0.25 + (p.hurt || 0) * 0.3);
    x.beginPath(); x.moveTo(8, -28); x.lineTo(34, L.tufts ? -62 : -56); x.lineTo(42, -10); x.closePath(); ink(x, L.pat === 'point' ? dk : fur);
    x.beginPath(); x.moveTo(18, -28); x.lineTo(32, -46); x.lineTo(35, -18); x.closePath(); ink(x, '#e88a9a', 0);
    if (L.tufts) line(x, [34, -60, 36, -74], INK, 3);
    x.restore();
  }
  const head = () => blob(x, [-44, 4, -38, -24, -14, -36, 14, -36, 38, -24, 44, 4, 50, 14, 34, 28, 0, 36, -34, 28, -50, 14]);
  head(); ink(x, shade(x, fur, -36, 36));
  x.save(); head(); x.clip();
  if (L.pat === 'point') { x.fillStyle = rad(x, 6, 10, 4, 34, dk, rgba(dk, 0)); x.fillRect(-50, -40, 100, 80); }
  else if (L.pat === 'tabby' || L.pat === 'tiger') { x.strokeStyle = L.queen ? '#ffd860' : dk; x.lineWidth = L.pat === 'tiger' ? 6 : 4.5; x.lineCap = 'round'; for (const i of [-1, 0, 1]) { x.beginPath(); x.moveTo(i * 11, -38); x.lineTo(i * 8, -22); x.stroke(); } for (const d of [-1, 1]) for (let i = 0; i < 2; i++) { x.beginPath(); x.moveTo(d * 50, 2 + i * 11); x.lineTo(d * 32, 6 + i * 9); x.stroke(); } }
  else if (L.pat !== 'tux' && L.pat !== 'fuzz') pattern(x, L, 0, 0, 44, 34);
  if (L.pat !== 'point') { x.fillStyle = L.pat === 'lava' ? rgba(lt, 0.25) : rgba(lt, L.pat === 'tux' ? 1 : 0.7); ell(x, 6, 20, 22, 15); x.fill(); if (L.pat === 'tux') { poly(x, [6, -20, -8, 20, 20, 20]); x.fill(); } }
  x.restore();
  head(); ink(x, null, 3);
  if (L.queen) { x.strokeStyle = '#ffd860'; x.lineWidth = 3; for (const d of [-1, 1]) { x.beginPath(); x.moveTo(d * 14 + 4, 8); x.lineTo(d * 34 + 4, 0); x.lineTo(d * 28 + 4, 14); x.lineTo(d * 40 + 4, 12); x.stroke(); } }
  if (L.horns === 1) for (const d of [-1, 1]) { poly(x, [d * 8, -32, d * 16, -52, d * 20, -30]); ink(x, '#f0e2c8', 2.5); }
  if (L.prop === 'mask') { poly(x, [-36, -22, 40, -22, 34, 14, 4, 30, -28, 14]); ink(x, '#c8862a', 3); line(x, [-30, -12, 34, -12], '#2a8a6a', 4); }
  // eyes (three-quarter: shifted toward facing)
  const o = 6;
  for (const d of [-1, 1]) {
    const ex = o + d * 16, ey = -4, sc = d < 0 ? 1 : 0.88;
    if (p.ko || p.hurt > 0.4) { line(x, [ex - 7, ey - 6, ex + 7, ey + 6], INK, 3.5); if (p.ko) line(x, [ex + 7, ey - 6, ex - 7, ey + 6], INK, 3.5); else line(x, [ex - 7, ey + 6, ex + 7, ey + 6], INK, 3); continue; }
    glow(x, ex, ey, 20 + wind * 16, eye, 0.45 + wind * 0.5);
    x.beginPath(); x.moveTo(ex + d * 12 * sc, ey - 9); x.quadraticCurveTo(ex, ey - 12, ex - d * 10 * sc, ey + 1); x.quadraticCurveTo(ex, ey + 10, ex + d * 12 * sc, ey - 9); x.closePath();
    ink(x, wind > 0.2 ? lite(eye, 0.3) : eye, 2.8);
    ell(x, ex, ey - 2, 2.4, 6.5); ink(x, '#150808', 0);
  }
  if (L.prop === 'shades') { for (const d of [-1, 1]) { rr(x, o + d * 16 - 13, -13, 26, 16, 5); ink(x, '#120c18', 2.5); line(x, [o + d * 16 - 7, -9, o + d * 16 - 2, -9], '#ff7ac8', 2.5); } line(x, [o - 4, -8, o + 4, -8], INK, 3); }
  if (L.prop === 'visor') { rr(x, o - 34, -14, 66, 16, 7); ink(x, lin(x, o - 34, 0, o + 32, 0, '#ff3ab0', '#3ae8ff'), 3); glow(x, o, -6, 40, '#ff60d0', 0.5); }
  if (L.prop === 'goggles') for (const d of [-1, 1]) { circ(x, o + d * 16, -5, 13); ink(x, 'rgba(160,240,255,0.35)', 4, '#6a4a2a'); }
  if (L.prop === 'monocle') { circ(x, o + 16, -4, 13); ink(x, 'rgba(200,240,255,0.25)', 3, '#f0c040'); curve(x, [o + 28, 0, o + 34, 20, o + 26, 40], '#f0c040', 1.5); }
  if (L.prop === 'patch') { circ(x, o - 16, -4, 11); ink(x, '#15101a', 2); line(x, [o - 40, -16, o + 30, -30], '#15101a', 3); }
  // muzzle
  poly(x, [o - 5, 8, o + 5, 8, o, 14]); ink(x, '#f08a9a', 2);
  if (hiss > 0.15) {
    x.beginPath(); x.moveTo(o - 13, 18); x.quadraticCurveTo(o, 12, o + 13, 18); x.quadraticCurveTo(o + 8, 24 + hiss * 14, o, 24 + hiss * 14); x.quadraticCurveTo(o - 8, 24 + hiss * 14, o - 13, 18); ink(x, '#6a0c20', 2.5);
    for (const d of [-1, 1]) { poly(x, [o + d * 10, 17, o + d * 6, 27, o + d * 3, 16]); ink(x, '#fff', 1); }
  } else { curve(x, [o - 10, 19, o - 5, 23, o, 15, o + 5, 23, o + 10, 19], INK, 2.3); poly(x, [o + 4, 21, o + 7, 28, o + 9, 20]); ink(x, '#fff', 1.2); }
  x.strokeStyle = 'rgba(255,255,255,0.75)'; x.lineWidth = 1.6;
  for (const d of [-1, 1]) for (let i = 0; i < 2; i++) { x.beginPath(); x.moveTo(o + d * 22, 14 + i * 5); x.lineTo(o + d * 54, 8 + i * 12); x.stroke(); }
  const H = { tophat: ['#2a2030', '#c02a4a'], crown: ['#f2c440', ''], tiara: ['', ''], beret: 1, tricorn: 1, witch: 1, grad: 1, cowboy: 1, mohawk: 1, phones: 1, nemes: ['#e0b850', '#2a4a9a'], bucket: ['#7a8a5a', '#c8b080'], pith: ['#8a6a40', '#e0d0a0'], hood: ['#4a3a5a', ''], halo: 1 };
  if (H[L.prop]) { x.save(); x.translate(0, L.prop === 'phones' ? -22 : -30); const h = H[L.prop]; hat(x, L.prop, h[0] || '#888888', h[1] || '#ffffff', L.prop === 'hood' ? 1.15 : 0.95); x.restore(); }
}

// Non-cat absurdities.
function drawThing(x, L, p) {
  const t = p.t || 0, wind = p.wind || 0, eye = L.eyes || '#ff4a3a';
  x.save(); ell(x, 0, 2, 50, 10); x.fillStyle = 'rgba(20,8,20,0.35)'; x.fill();
  const sq = p.squash || 0; x.scale(1 + sq, 1 - sq); x.rotate(-wind * 0.15 + (p.atk || 0) * 0.2);
  const face = (cx, cy, s = 1) => { for (const d of [-1, 1]) { glow(x, cx + d * 14 * s, cy, 22 * s, eye, 0.7); poly(x, [cx + d * 24 * s, cy - 10 * s, cx + d * 4 * s, cy - 2 * s, cx + d * 8 * s, cy + 8 * s, cx + d * 22 * s, cy + 4 * s]); ink(x, eye, 2.5); } x.beginPath(); x.moveTo(cx - 16 * s, cy + 22 * s); for (let i = 0; i <= 6; i++) x.lineTo(cx - 16 * s + i * 5.33 * s, cy + (i % 2 ? 30 : 22) * s + (i % 2 ? wind * 8 : 0)); x.lineTo(cx, cy + 36 * s + wind * 10); x.closePath(); ink(x, '#3a0814', 2.5); };
  if (L.thing === 'cucumber') {
    x.translate(0, -Math.abs(Math.sin(t * 4)) * 10); x.rotate(0.15);
    blob(x, [-30, -10, -36, -90, -24, -160, 6, -176, 32, -150, 34, -80, 28, -10, 0, 4]); ink(x, lin(x, -36, 0, 36, 0, '#2e6a24', '#6ab04a', '#3a7a2a'));
    x.fillStyle = '#a8d880'; for (let i = 0; i < 12; i++) { circ(x, Math.sin(i * 5.1) * 22, -20 - i * 12, 3); x.fill(); }
    for (const d of [-1, 1]) { poly(x, [d * 14, -164, d * 34, -200, d * 28, -156]); ink(x, '#e8d8b8'); }
    face(4, -110);
  } else if (L.thing === 'orb') {
    const y = -110 + Math.sin(t * 3) * 12; glow(x, 0, y, 130, '#ff2020', 0.8); circ(x, 0, y, 44 + wind * 8); ink(x, rad(x, -10, y - 10, 4, 50, '#ffffff', '#ff5040', '#c01010'), 3, '#600');
    face(4, y - 8, 1.1);
  } else {
    const y = -100 + Math.sin(t * 2.5) * 10, col = mix(L.fur, '#8040ff', 0.4);
    glow(x, 0, y, 120, col, 0.7);
    x.beginPath(); x.arc(0, y, 52, Math.PI, 0);
    for (let i = 0; i <= 6; i++) x.lineTo(52 - i * 17.3, y + 60 + (i % 2 ? -18 : 8) + Math.sin(t * 6 + i) * 6);
    x.closePath(); ink(x, lin(x, 0, y - 50, 0, y + 70, lite(col, 0.4), col, dark(col, 0.4)));
    for (const d of [-1, 1]) { poly(x, [d * 20, y - 44, d * 44, y - 84, d * 44, y - 26]); ink(x, col); }
    face(4, y - 6, 1.2);
  }
  x.restore();
}
