// Characters and the things they carry, drawn live so they squash and emote.
import { dark, alpha, rr, circ, ell, fillC, fillE, fillR, poly, icon, sigil, glow, shadow } from './paint.js';
import { TAU, hash } from './util.js';
import { FAMILIES } from './content.js';

const OUT = '#2a1c3c';
export const HATS = ['Pillbox', 'Beret', 'Top hat', 'Crown', 'Propeller', 'Sun hat'];

function limb(g, x0, y0, x1, y1, w, c) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }

// o: {x,y,t,run (0..1),step,fx,fy,sq,col,dk,hat,mood,carry,look,alpha,flash,z}
export function drawValet(g, o) {
  const { x, y, t, col, dk } = o;
  const run = o.run ?? 0, st = o.step ?? 0, z = o.z ?? 0;
  shadow(g, x, y + 2, 24 * (1 - Math.min(0.5, z / 200)), 9, 0.38 * (o.a ?? 1));
  g.save(); g.translate(x, y - z);
  if (o.a !== undefined) g.globalAlpha *= o.a;
  const S = o.s ?? 1.38;
  const bob = Math.abs(Math.sin(st)) * 5 * run + Math.sin(t * 3) * 0.8 * (1 - run);
  const sq = o.sq ?? 0;
  g.scale(S * (1 + sq), S * (1 - sq));
  g.rotate((o.lean ?? 0));
  const fx = o.fx ?? 0, back = (o.fy ?? 0) < -0.6 && Math.abs(fx) < 0.6;
  // feet
  for (const s of [-1, 1]) {
    const ph = Math.sin(st + (s > 0 ? Math.PI : 0)) * run;
    const px = s * 8 + ph * 5 * fx, py = -3 - Math.max(0, ph) * 5 + (Math.abs(fx) < 0.5 ? ph * 2 : 0);
    fillE(g, px + fx * 2, py, 7, 5, OUT); fillE(g, px + fx * 2 - 1, py - 1.5, 3.5, 1.8, 'rgba(255,255,255,.25)');
  }
  g.translate(0, -bob - 6);
  // scarf tail
  const tail = o.tail ?? 0;
  g.fillStyle = dk; g.beginPath(); g.moveTo(-fx * 8, -12);
  g.quadraticCurveTo(-fx * 22 - 4, -14 + Math.sin(t * 14) * 3 * run, -fx * (20 + run * 14) - 6 * (1 - Math.abs(fx)), -6 - run * 8 + Math.sin(t * 16) * 4 + tail);
  g.lineTo(-fx * (16 + run * 12) - 1, -1 - run * 8); g.quadraticCurveTo(-fx * 14, -6, -fx * 6, -6); g.fill();

  const hands = (front) => {
    for (const s of [-1, 1]) {
      const sw = Math.sin(st + (s > 0 ? 0 : Math.PI)) * run;
      let hx = s * 21, hy = -13 + sw * 4;
      if (o.carry) { hx = s * 15; hy = -40; }
      else if (o.cheer) { hx = s * 22; hy = -34 + Math.sin(t * 18 + s) * 4; }
      else if (o.wave && s > 0) { hx = 25; hy = -32 + Math.sin(t * 12) * 3; }
      if (front === (s * fx > 0.3 || o.carry)) {
        limb(g, s * 14, -16, hx, hy, 5, OUT);
        fillC(g, hx, hy, 6.2, OUT); fillC(g, hx, hy, 4.8, '#ffffff');
      }
    }
  };
  hands(false);
  // body: an app icon
  rr(g, -19.5, -37.5, 39, 38, 13); g.fillStyle = OUT; g.fill();
  rr(g, -17.5, -35.5, 35, 34, 11.5); g.fillStyle = dk; g.fill();
  rr(g, -17.5, -35.5, 35, 30, 11.5); g.fillStyle = o.flash > 0 ? '#ffffff' : col; g.fill();
  g.save(); rr(g, -17.5, -35.5, 35, 30, 11.5); g.clip();
  fillE(g, -8, -31, 16, 8, 'rgba(255,255,255,.35)');
  // jacket band with buttons
  g.fillStyle = 'rgba(40,20,60,.22)'; g.fillRect(-18, -11, 36, 8);
  g.restore();
  fillC(g, -5 + fx * 3, -7.5, 1.7, '#fff3c0'); fillC(g, 5 + fx * 3, -7.5, 1.7, '#fff3c0');
  if (!back) {
    const ex = fx * 5, ey = -21 + (o.fy ?? 0) * 1.5;
    const blink = (t + (o.seed ?? 0)) % 3.7 < 0.12;
    for (const s of [-1, 1]) {
      const px = ex + s * 7;
      if (o.mood === 'happy') { g.strokeStyle = OUT; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.arc(px, ey + 1.5, 3.6, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
      else if (o.mood === 'ouch') { g.strokeStyle = OUT; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(px - 3 * s, ey - 3); g.lineTo(px + 2.5 * s, ey); g.lineTo(px - 3 * s, ey + 3); g.stroke(); }
      else if (blink) { g.fillStyle = OUT; g.fillRect(px - 3.5, ey, 7, 2); }
      else {
        const big = o.mood === 'worry' ? 1.2 : 1;
        fillE(g, px, ey, 4.6 * big, 5.8 * big, '#fff');
        fillE(g, px + fx * 1.5 + (o.lx ?? 0), ey + 0.6 + (o.ly ?? 0), 2.7, 3.6, OUT);
        fillC(g, px + fx * 1.5 - 0.8, ey - 0.8, 1, '#fff');
      }
    }
    fillE(g, ex - 12, ey + 6, 3, 2, 'rgba(255,80,90,.35)'); fillE(g, ex + 12, ey + 6, 3, 2, 'rgba(255,80,90,.35)');
    g.strokeStyle = OUT; g.fillStyle = OUT; g.lineWidth = 2; g.lineCap = 'round';
    if (o.mood === 'happy' || o.cheer) { g.beginPath(); g.arc(ex, ey + 5.5, 4, 0, Math.PI); g.fill(); }
    else if (o.mood === 'worry' || o.mood === 'ouch') { ell(g, ex, ey + 8, 2.4, 2.8); g.fill(); }
    else { g.beginPath(); g.arc(ex, ey + 5.5, 3, 0.2, Math.PI - 0.2); g.stroke(); }
  } else { sigil(g, o.sigil ?? 0, 0, -21, 6, 'rgba(255,255,255,.7)'); }
  drawHat(g, o.hat ?? 0, fx * 2, -35, col, dk, t, run);
  hands(true);
  g.restore();
}

export function drawHat(g, hat, x, y, col, dk, t = 0, run = 0) {
  g.save(); g.translate(x, y); g.rotate(-0.12);
  const red = '#d8324a', gold = '#ffd04a';
  g.lineWidth = 2; g.strokeStyle = OUT;
  const both = c => { g.fillStyle = c; g.fill(); g.stroke(); };
  switch (hat) {
    case 0:
      g.beginPath(); g.moveTo(-11, 2); g.lineTo(-10, -11); g.quadraticCurveTo(0, -15, 10, -11); g.lineTo(11, 2); g.quadraticCurveTo(0, 5, -11, 2); both(red);
      g.fillStyle = gold; g.fillRect(-10, -4, 20, 3.5); fillC(g, 0, -13, 2.2, gold); break;
    case 1:
      ell(g, 2, -4, 16, 8, 0.1); both('#3b4fc0'); limb(g, 2, -11, 4, -15, 3, OUT); break;
    case 2:
      rr(g, -9, -22, 18, 22, 2); both('#3a3350'); g.fillStyle = col; g.fillRect(-8, -8, 16, 5); rr(g, -15, -3, 30, 6, 3); both('#3a3350'); break;
    case 3:
      poly(g, [-12, 2, -14, -14, -6, -7, 0, -17, 6, -7, 14, -14, 12, 2]); g.lineJoin = 'round'; both(gold); fillC(g, 0, -4, 2.6, red); break;
    case 4:
      g.beginPath(); g.arc(0, 1, 12, Math.PI, 0); g.closePath(); both('#3aa0ff');
      g.fillStyle = gold; g.beginPath(); g.moveTo(0, -11); g.arc(0, 1, 11, -Math.PI / 2, -Math.PI / 2 + 0.9); g.fill();
      limb(g, 0, -11, 0, -16, 2.5, OUT); fillE(g, 0, -17, 13 * Math.abs(Math.cos(t * (8 + run * 20))) + 2, 2.6, red); break;
    case 5:
      ell(g, 0, -1, 21, 6); both('#f2cf7a'); g.beginPath(); g.arc(0, -3, 10, Math.PI, 0); g.closePath(); both('#f2cf7a'); g.fillStyle = '#ff6f91'; g.fillRect(-9.5, -7, 19, 4); break;
  }
  g.restore();
}

const SKIN = ['#f6d2b0', '#e8b48c', '#c98a5e', '#9a6240', '#6e4430', '#f2c4a0'];
const HAIR = ['#2e2230', '#6a3a22', '#c8742e', '#f0cf7a', '#b8b8c8', '#a8324a', '#3a4a8a'];
const COAT = ['#e86a5a', '#4a90c8', '#58b08a', '#e0a03a', '#9a6ad0', '#e87aa8', '#3aaab0', '#7a8a4a', '#f08a4a', '#5a6a9a'];
export function ownerLook(i) {
  const h = hash(i * 31 + 7);
  return { skin: SKIN[h % 6], hair: HAIR[(h >>> 4) % 7], coat: COAT[(h >>> 8) % 10], style: (h >>> 12) % 6, tall: 0.94 + ((h >>> 16) % 10) / 70, glasses: (h >>> 20) % 4 === 0 };
}

// o: {x,y,t,who,run,step,fx,mood,a,s,vip,z}
export function drawOwner(g, o) {
  const L = o.look ?? ownerLook(o.who);
  const run = o.run ?? 0, st = o.step ?? 0, t = o.t + o.who;
  g.save(); g.translate(o.x, o.y);
  if (o.a !== undefined) g.globalAlpha *= o.a;
  shadow(g, 0, 2, 17, 7, 0.35);
  const S = (o.s ?? 1.3) * L.tall;
  const hop = o.mood === 'happy' ? Math.abs(Math.sin(t * 9)) * 7 : 0;
  g.translate(0, -(o.z ?? 0) - hop);
  g.scale(S, S);
  const bob = Math.abs(Math.sin(st)) * 3 * run + Math.sin(t * 2.4) * 0.6;
  const fx = (o.fx ?? 0) * 3;
  for (const s of [-1, 1]) { const ph = Math.sin(st + (s > 0 ? 3.14 : 0)) * run; limb(g, s * 5, -10, s * 5 + ph * 3, -2 - Math.max(0, ph) * 4, 6, OUT); }
  g.translate(0, -bob);
  const coat = o.vip ? '#f0b429' : L.coat;
  // arms
  for (const s of [-1, 1]) {
    const up = o.mood === 'happy' || (o.wave && s > 0);
    const hx = s * (up ? 17 : 13), hy = up ? -36 + Math.sin(t * 12) * 3 : -14 + Math.sin(st + s) * 3 * run;
    limb(g, s * 9, -25, hx, hy, 7.5, OUT); limb(g, s * 9, -25, hx, hy, 4.5, coat); fillC(g, hx, hy, 3.6, L.skin);
  }
  g.beginPath(); g.moveTo(-12, -8); g.quadraticCurveTo(-13, -31, 0, -31); g.quadraticCurveTo(13, -31, 12, -8); g.quadraticCurveTo(0, -4, -12, -8); g.closePath();
  g.lineWidth = 3.5; g.strokeStyle = OUT; g.stroke(); g.fillStyle = coat; g.fill();
  g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(-5, -20, 3.5, 7, 0.2, 0, TAU); g.fill();
  poly(g, [fx - 4, -30, fx + 4, -30, fx, -23], '#fff8ec');
  // head
  const hy = -41;
  if (L.style === 1) { rr(g, -14, hy - 12, 28, 28, 12); g.fillStyle = OUT; g.fill(); fillR(g, -12.5, hy - 10, 25, 25, 10, L.hair); }
  if (L.style === 3) { fillC(g, 0, hy - 14, 8, OUT); fillC(g, 0, hy - 14, 6.5, L.hair); }
  fillC(g, 0, hy, 13.5, OUT); fillC(g, 0, hy, 12, L.skin);
  g.fillStyle = L.hair;
  if (L.style !== 5 && L.style !== 4) { g.beginPath(); g.arc(0, hy - 1, 13, Math.PI * 1.02, Math.PI * 1.98); g.quadraticCurveTo(4, hy - 9, -3, hy - 6); g.quadraticCurveTo(-8, hy - 5, -13, hy); g.fill(); }
  if (L.style === 2) for (let k = 0; k < 6; k++) { const a = Math.PI * (1.05 + k * 0.18); fillC(g, Math.cos(a) * 11, hy - 2 + Math.sin(a) * 11, 5.5, L.hair); }
  if (L.style === 4) { fillE(g, 0, hy - 8, 18, 5, OUT); fillE(g, 0, hy - 8, 16.5, 3.8, '#f2d48a'); g.fillStyle = OUT; g.beginPath(); g.arc(0, hy - 9, 11, Math.PI, 0); g.fill(); g.fillStyle = '#f2d48a'; g.beginPath(); g.arc(0, hy - 9, 9.5, Math.PI, 0); g.fill(); g.fillStyle = coat; g.fillRect(-9.5, hy - 12.5, 19, 3); }
  if (L.style === 5) { fillE(g, -11, hy - 2, 3.5, 6, L.hair); fillE(g, 11, hy - 2, 3.5, 6, L.hair); }
  if (o.vip) { poly(g, [-9, hy - 11, -10, hy - 22, -4, hy - 17, 0, hy - 24, 4, hy - 17, 10, hy - 22, 9, hy - 11], '#ffd04a'); }
  // face
  const ey = hy + 1;
  g.strokeStyle = OUT; g.fillStyle = OUT; g.lineWidth = 1.8; g.lineCap = 'round';
  for (const s of [-1, 1]) {
    const ex = fx + s * 4.6;
    if (o.mood === 'happy') { g.beginPath(); g.arc(ex, ey + 1, 2.3, Math.PI, 0); g.stroke(); }
    else if (t % 4 < 0.1) g.fillRect(ex - 2, ey, 4, 1.4);
    else { fillC(g, ex, ey, 1.9, OUT); }
    if (o.mood === 'angry' || o.stern) { g.strokeStyle = OUT; g.beginPath(); g.moveTo(ex - s * 3, ey - 3); g.lineTo(ex + s * 2.5, ey - 5.5); g.stroke(); }
    if (L.glasses) { g.lineWidth = 1.2; circ(g, ex, ey, 3.8); g.stroke(); g.lineWidth = 1.8; }
  }
  g.beginPath();
  if (o.mood === 'angry') g.arc(fx, ey + 9, 3.2, Math.PI * 1.15, Math.PI * 1.85);
  else if (o.mood === 'happy') { g.arc(fx, ey + 4.5, 3.8, 0, Math.PI); g.fillStyle = '#8a2a3a'; g.fill(); }
  else if (o.stern) { g.moveTo(fx - 2.5, ey + 6.5); g.lineTo(fx + 2.5, ey + 6.5); }
  else g.arc(fx, ey + 4.5, 3, 0.3, Math.PI - 0.3);
  g.stroke();
  g.restore();
}

export const FOE_COL = { snoop: '#3a2a5e', bandit: '#4a1f3e', forger: '#1f3a52', raider: '#5a1830' };
const FOE_EYE = { snoop: '#7dfcff', bandit: '#ff4f7a', forger: '#b6ff5a', raider: '#ffae3a' };

export function drawFoe(g, f, t, o = {}) {
  const kind = f.kind, body = o.flash ? '#ffffff' : FOE_COL[kind], eye = FOE_EYE[kind];
  let a = 1, s = kind === 'raider' ? 1.4 : 1.3, z = 0, rot = 0, sx = 1, sy = 1;
  if (f.mode === 'enter') { const u = Math.min(1, f.mt / 0.5); s *= u; z = Math.sin(u * Math.PI) * 20; }
  if (f.mode === 'leave') a = Math.max(0, 1 - f.mt / (kind === 'bandit' ? 1 : 0.45));
  if (f.mode === 'ko') { a = Math.max(0, 1 - f.mt / 0.6); rot = f.mt * 18; z = Math.sin(Math.min(1, f.mt / 0.6) * Math.PI) * 50; if (f.flat) { rot = 0; z = 0; sy = 0.25; sx = 1.5; } }
  if (f.mode === 'wind') { const u = Math.min(1, f.mt / 0.55); sx = 1 + u * 0.25; sy = 1 - u * 0.25; }
  if (f.mode === 'lunge') { sx = 0.85; sy = 1.15; rot = f.dx * 0.4; }
  const sp = Math.hypot(f.vx, f.vy), run = Math.min(1, sp / 200);
  const dir = Math.abs(f.vx) > 20 ? Math.sign(f.vx) : (f.dx || 1) >= 0 ? 1 : -1;
  g.save(); g.globalAlpha *= a * (o.a ?? 1); g.translate(f.x, f.y);
  shadow(g, 0, 2, 22, 8, 0.45);
  const jit = f.mode === 'wind' ? Math.sin(t * 80) * 2 : 0;
  g.translate(jit, -z - Math.abs(Math.sin(t * 14 + f.id)) * 4 * run - (kind === 'snoop' ? 6 + Math.sin(t * 4 + f.id) * 3 : 0));
  g.rotate(rot); g.scale(s * sx, s * sy);
  const shape = () => {
    g.beginPath();
    if (kind === 'snoop') { // wispy ghost with a tail
      g.moveTo(-13, -4); g.bezierCurveTo(-16, -44, 16, -44, 13, -4);
      for (let k = 0; k < 4; k++) g.lineTo(13 - (k + 0.5) * 6.5, 3 + Math.sin(t * 10 + k) * 3), g.lineTo(13 - (k + 1) * 6.5, -4);
    } else if (kind === 'forger') {
      g.moveTo(-14, 0); g.lineTo(-9, -30); g.quadraticCurveTo(0, -40, 9, -30); g.lineTo(14, 0); g.closePath();
    } else {
      const w = kind === 'raider' ? 21 : 18;
      g.moveTo(-w, -6); g.bezierCurveTo(-w - 3, -40, w + 3, -40, w, -6); g.quadraticCurveTo(0, 4, -w, -6);
      // horns
      g.moveTo(-12, -26); g.lineTo(-15, -42); g.lineTo(-4, -31); g.moveTo(12, -26); g.lineTo(15, -42); g.lineTo(4, -31);
    }
    g.closePath();
  };
  if (kind === 'bandit' || kind === 'raider') {
    for (const k of [-1, 1]) fillE(g, k * 8, -2 - Math.max(0, Math.sin(t * 16 + k * 2)) * 4 * run, 6, 4.5, '#150c22');
    if (kind === 'bandit') { fillC(g, -dir * 16, -18, 11, '#150c22'); fillC(g, -dir * 16, -18, 9.5, f.loot ? '#ffcf4a' : '#8a6a58'); }
  }
  shape(); g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = f.mode === 'wind' ? '#ff3b6b' : 'rgba(255,255,255,.85)'; g.stroke();
  g.lineWidth = 2.5; g.strokeStyle = '#150c22'; g.stroke();
  g.fillStyle = body; g.fill();
  fillE(g, -6, -25, 5, 3.5, 'rgba(255,255,255,.14)');
  const ex = dir * 3;
  if (kind === 'snoop') {
    // single big lens eye and antenna
    limb(g, 0, -33, 4, -44, 2.5, '#150c22'); fillC(g, 4, -45, 3.5, Math.sin(t * 8) > 0 ? eye : '#ff3b6b');
    fillC(g, ex, -19, 9.5, '#150c22'); fillC(g, ex, -19, 7.5, '#e8fdff'); fillC(g, ex + dir * 2, -19, 4.2, '#18a8c8'); fillC(g, ex + dir * 2.5, -19, 2.2, '#150c22');
  } else {
    const w = kind === 'forger' ? 11 : 15;
    fillR(g, ex - w, -25, w * 2, 10, 5, '#120a1c');
    for (const k of [-1, 1]) { g.fillStyle = eye; poly(g, [ex + k * 2.5, -20, ex + k * 10, -23.5, ex + k * 9, -17.5]); g.fill(); }
    if (kind !== 'forger') { g.strokeStyle = '#fff'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(ex - 6, -10); for (let k = 1; k <= 4; k++) g.lineTo(ex - 6 + k * 3, k % 2 ? -7.5 : -10); g.stroke(); }
  }
  if (kind === 'forger') {
    fillE(g, 2, -33, 14, 6, '#150c22'); fillE(g, 2, -33.5, 12.5, 4.8, '#7ac83a');
    g.strokeStyle = '#f4f0ff'; g.lineWidth = 3; g.beginPath(); g.moveTo(dir * 12, -8); g.quadraticCurveTo(dir * 24, -20, dir * 20, -34); g.stroke();
  }
  if (kind === 'raider') { // crowbar
    g.strokeStyle = '#150c22'; g.lineWidth = 7; g.lineCap = 'round'; const bar = () => { g.beginPath(); g.moveTo(dir * 16, -8); g.lineTo(dir * 27, -34); g.quadraticCurveTo(dir * 29, -42, dir * 22, -41); g.stroke(); }; bar(); g.strokeStyle = '#c8c0d8'; g.lineWidth = 3.5; bar();
  }
  g.restore();
}

// ---------- carried things ----------
export function drawCode(g, x, y, s, { col = '#ffb21e', sig = 0, sealed = false, forged = false, t = 0, showSig = true } = {}) {
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate(Math.sin(t * 5) * 0.08);
  const w = 34, h = 23;
  g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, -h / 2); g.lineTo(w / 2, -4); g.arc(w / 2, 0, 4, -Math.PI / 2, Math.PI / 2, true); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2, h / 2); g.lineTo(-w / 2, 4); g.arc(-w / 2, 0, 4, Math.PI / 2, -Math.PI / 2, true); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = OUT; g.stroke();
  g.fillStyle = forged ? '#e4f7c8' : '#fffaf0'; g.fill();
  g.fillStyle = forged ? '#7ac83a' : col; g.fillRect(-w / 2 + 5, -h / 2 + 1, 5, h - 2);
  if (showSig) sigil(g, forged ? 6 : sig, 3, 0, 6.5, forged ? '#3f7a1a' : dark(col, 0.35));
  else { g.fillStyle = '#b8a8c0'; g.fillRect(-4, -5, 14, 3); g.fillRect(-4, 2, 10, 3); }
  if (sealed) { fillC(g, 14, 9, 9.5, OUT); fillC(g, 14, 9, 8, '#39d0c0'); icon(g, 'lock', 14, 8.5, 11, '#0c3a44', '#39d0c0'); }
  g.restore();
}

export function drawToken(g, x, y, s, { t = 0, frac = 1, dead = false, scopes = [] } = {}) {
  g.save(); g.translate(x, y); g.scale(s, s);
  if (!dead) glow(g, 0, 0, 34, frac < 0.3 ? '#ff6a4a' : '#ffc93c', 0.55 + Math.sin(t * 6) * 0.1);
  const spin = Math.cos(t * 3.2), k = 0.72 + Math.abs(spin) * 0.28;
  g.save(); g.scale(k, 1);
  fillC(g, 0, 0, 15, OUT);
  fillC(g, 0, 0, 13, dead ? '#8a8494' : frac < 0.3 ? '#ff9a4a' : '#ffc93c');
  fillC(g, 0, 0, 9.5, dead ? '#a8a2b0' : '#ffe58a');
  g.restore();
  // keyhole
  g.fillStyle = dead ? '#5a5464' : '#a8650a'; circ(g, 0, -2.5, 3.6); g.fill(); poly(g, [-2, -1, 2, -1, 3.2, 6, -3.2, 6]); g.fill();
  if (frac < 1 && !dead) {
    g.lineCap = 'round'; g.lineWidth = 6; g.strokeStyle = 'rgba(42,28,60,.55)'; circ(g, 0, 0, 19.5); g.stroke();
    g.lineWidth = 3.6; g.strokeStyle = frac < 0.3 ? '#ff5a4a' : '#ffffff';
    g.beginPath(); g.arc(0, 0, 19.5, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.001, frac)); g.stroke();
  }
  g.restore();
}

export function drawKey(g, x, y, s, col = '#39d0c0', rot = -0.6) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  icon(g, 'key', 0, 0, 34, OUT); g.lineWidth = 1;
  g.save(); g.scale(1.18, 1.3); icon(g, 'key', 0, 0, 26, OUT); g.restore();
  icon(g, 'key', 0, 0, 27, col);
  g.restore();
}

export function drawRefresh(g, x, y, s, t = 0) {
  g.save(); g.translate(x, y); g.scale(s, s);
  rr(g, -12, -12, 24, 24, 8); g.lineWidth = 4; g.strokeStyle = OUT; g.stroke(); g.fillStyle = '#4aa8ff'; g.fill();
  g.rotate(t * 2); icon(g, 'refresh', 0, 0, 17, '#fff');
  g.restore();
}

// A unit of API work.
export function drawUnit(g, u, t, live, a = 1) {
  const F = FAMILIES[u.fam];
  const born = Math.min(1, a);
  const bob = Math.sin(t * 4 + u.id) * 3;
  g.save(); g.translate(u.x, u.y);
  if (u.write) {
    // an inbox pad on the floor
    const p = 1 + Math.sin(t * 6 + u.id) * 0.06;
    g.scale(born * p, born * p);
    fillE(g, 0, 2, 25, 15, alpha(F.dark, 0.35));
    g.lineWidth = 4; g.strokeStyle = live ? '#fff' : '#b0a8b8'; g.setLineDash([9, 6]); g.lineDashOffset = -t * 20;
    fillE(g, 0, 0, 22, 13, live ? F.color : '#9a92a4'); g.stroke(); g.setLineDash([]);
    g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-7, 0); g.lineTo(7, 0); g.moveTo(0, -5); g.lineTo(0, 5); g.stroke();
    g.translate(0, -26 + bob);
    fillC(g, 0, 0, 12, OUT); fillC(g, 0, 0, 10.5, live ? '#fff' : '#cfc8d6');
    icon(g, F.icon, 0, 0, 14, live ? F.color : '#8a8494', live ? F.dark : '#5a5464');
  } else {
    shadow(g, 0, 4, 15, 6, 0.3);
    if (live) glow(g, 0, -18, 34, F.color, 0.45);
    g.translate(0, -18 + bob - (1 - born) * 30); g.scale(born, born); g.rotate(Math.sin(t * 3 + u.id) * 0.12);
    rr(g, -15, -15, 30, 30, 9); g.lineWidth = 4; g.strokeStyle = OUT; g.stroke(); g.fillStyle = live ? F.color : '#9a92a4'; g.fill();
    fillR(g, -12, -12, 24, 8, 5, 'rgba(255,255,255,.3)');
    icon(g, F.icon, 0, 1, 20, '#fff', live ? F.dark : '#5a5464');
  }
  g.restore();
}
