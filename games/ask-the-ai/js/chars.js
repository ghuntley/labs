// Frank the evasive chatbot, his outfits, and the press corps.
import { INK, TAU, rr, circ, ell, poly, fs, line, limb, star, heart, text, glow, mix, rgba, DISPLAY, KCOL, lerp } from './paint.js';

// One shell per model version.
export const SHELLS = [
  { shell: '#fff1d6', shade: '#f0c99a', trim: '#ff7a45', face: '#7ff5d8', screen: '#1f2a44', chair: '#e8505b', chairD: '#a82c48', outfit: 'bow' },
  { shell: '#e9dcc0', shade: '#c4ab84', trim: '#3f8f6b', face: '#ffe08a', screen: '#2a2230', chair: '#8c3b4a', chairD: '#5a2036', outfit: 'tweed' },
  { shell: '#f4f7fb', shade: '#b9c6d8', trim: '#ffcc1a', face: '#8fd3ff', screen: '#1b2436', chair: '#4a6fa5', chairD: '#2c4670', outfit: 'hardhat' },
  { shell: '#3b3355', shade: '#251f3a', trim: '#ff3df0', face: '#5ff7ff', screen: '#120c22', chair: '#7b3cff', chairD: '#4a1fa8', outfit: 'shades' },
  { shell: '#fdfdff', shade: '#c9cdea', trim: '#f5c542', face: '#fff3b0', screen: '#141433', chair: '#2f3a8f', chairD: '#1b1f5c', outfit: 'crown' },
  { shell: '#d9f5c9', shade: '#9fcf8f', trim: '#5b3a8c', face: '#ff9d7a', screen: '#241a2e', chair: '#555', chairD: '#333', outfit: 'twin' },
];

// Hand targets [x, y] relative to the body centre, per pose. Left then right.
export const POSES = {
  idle: [[-78, 18], [78, 18]],
  wave: [[-78, 18], [112, -92]],
  waffle: [[-128, -24], [128, -24]],
  tangent: [[-70, 10], [150, -70]],
  denial: [[-132, -50], [132, -50]],
  refusal: [[-100, -40], [112, 0]],
  hurt: [[-120, -70], [120, -80]],
  smug: [[-62, 22], [96, -60]],
  whisper: [[-70, 20], [96, -84]],
  cheer: [[-110, -120], [110, -120]],
  panic: [[-92, -120], [92, -120]],
  slump: [[-64, 44], [64, 44]],
  think: [[-70, 20], [30, -62]],
  shrug: [[-128, -40], [128, -40]],
  talk: [[-84, 6], [100, -30]],
  pinned: [[-120, 30], [120, 30]],
};

// ---------------------------------------------------------------- chair
export function drawChair(c, S, back = true) {
  if (back) {
    // The hot seat: a tall tufted armchair.
    c.beginPath(); c.moveTo(-120, -60); c.lineTo(-128, -250); c.bezierCurveTo(-128, -350, 128, -350, 128, -250); c.lineTo(120, -60); c.closePath();
    fs(c, S.chair, 6);
    c.beginPath(); c.moveTo(-92, -80); c.lineTo(-98, -245); c.bezierCurveTo(-98, -318, 98, -318, 98, -245); c.lineTo(92, -80); c.closePath();
    fs(c, S.chairD, 0);
    c.fillStyle = rgba('#ffffff', 0.13);
    for (let j = 0; j < 4; j++) for (let i = -2; i <= 2; i++) { const x = i * 38 + (j % 2) * 19; if (Math.abs(x) < 85) { circ(c, x, -270 + j * 44, 5); c.fill(); } }
    c.beginPath(); c.moveTo(-112, -240); c.bezierCurveTo(-110, -300, -60, -318, -20, -320); c.lineWidth = 7; c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineCap = 'round'; c.stroke();
    for (const s of [-1, 1]) { rr(c, s * 100 - 10, -40, 20, 40, 5); fs(c, '#e0a53a', 5); }
    rr(c, -130, -110, 260, 78, 22); fs(c, S.chairD, 6);
    rr(c, -112, -122, 224, 44, 20); fs(c, S.chair, 6);
  } else {
    for (const s of [-1, 1]) {
      c.save(); c.scale(s, 1);
      rr(c, 104, -160, 52, 124, 22); fs(c, S.chair, 6);
      rr(c, 98, -172, 64, 40, 20); fs(c, mix(S.chair, '#ffffff', 0.15), 6);
      line(c, [114, -160, 140, -160], 5, 'rgba(255,255,255,.35)');
      c.restore();
    }
  }
}

// ---------------------------------------------------------------- face
function face(c, o, S) {
  const e = o.expr ?? 'happy', t = o.t ?? 0, col = o.faceCol ?? S.face;
  const [lx, ly] = o.look ?? [0, 0];
  const talk = o.talk ?? 0;
  c.save(); c.translate(lx * 9, ly * 6);
  c.strokeStyle = col; c.fillStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
  c.shadowColor = col; c.shadowBlur = o.lite ? 0 : 10;
  const ex = 34, ey = -10;
  const blink = o.blink ? 0.12 : 1;
  const eye = (s, fn) => { c.save(); c.translate(s * ex, ey); fn(s); c.restore(); };
  const pill = (w, h, dy = 0) => { rr(c, -w / 2, -h * blink / 2 + dy, w, Math.max(3, h * blink), Math.min(w, h) / 2.2); c.fill(); };
  const arc = (r, up = 1, w = 7) => { c.lineWidth = w; c.beginPath(); c.arc(0, up * 6, r, up > 0 ? Math.PI * 1.1 : Math.PI * 0.1, up > 0 ? Math.PI * 1.9 : Math.PI * 0.9); c.stroke(); };
  const mouthOpen = (w, h, y = 26) => { rr(c, -w / 2, y - h / 2, w, h, Math.min(h / 2, 12)); c.fill(); };
  const smile = (w = 22, y = 20, d = 14) => { c.lineWidth = 7; c.beginPath(); c.moveTo(-w, y); c.quadraticCurveTo(0, y + d * 1.6, w, y); c.stroke(); };
  const chatter = (w = 34, y = 27) => {
    const h = 6 + talk * 20 * (0.55 + 0.45 * Math.sin(t * 31) * Math.sin(t * 13 + 1));
    mouthOpen(w + Math.sin(t * 23) * 5, Math.max(6, h), y);
  };
  const both = fn => { eye(-1, fn); eye(1, fn); };
  switch (e) {
    case 'happy': both(() => arc(14)); if (talk > 0) chatter(); else smile(); break;
    case 'grin': both(() => arc(15, 1, 8)); c.beginPath(); c.moveTo(-28, 16); c.lineTo(28, 16); c.quadraticCurveTo(26, 46 + talk * 6, 0, 46 + talk * 6); c.quadraticCurveTo(-26, 46 + talk * 6, -28, 16); c.fill(); break;
    case 'waffle':
      both(s => { pill(20, 28 + s * 6 * Math.sin(t * 5)); c.lineWidth = 6; c.beginPath(); c.moveTo(-12, -26 - s * 5); c.lineTo(12, -26 + s * 5 - 4); c.stroke(); });
      c.lineWidth = 6; c.beginPath(); for (let i = 0; i <= 12; i++) c.lineTo(-27 + i * 4.5, 28 + Math.sin(i * 1.3 + t * 14) * (4 + talk * 5)); c.stroke(); break;
    case 'shifty':
      both(s => { c.save(); c.beginPath(); c.rect(-16, -6, 32, 24); c.clip(); pill(24, 30); c.restore(); c.fillRect(-15, -9, 30, 6); });
      if (talk > 0) { c.save(); c.translate(10, 0); chatter(26); c.restore(); } else { c.lineWidth = 7; c.beginPath(); c.moveTo(-14, 28); c.quadraticCurveTo(10, 34, 24, 20); c.stroke(); } break;
    case 'innocent':
      both(s => { ell(c, 0, 0, 15, 18); c.fill(); c.save(); c.shadowBlur = 0; c.fillStyle = S.screen; circ(c, 5, -7, 5.5); c.fill(); circ(c, -5, 7, 2.5); c.fill(); c.restore(); c.lineWidth = 5; c.beginPath(); c.moveTo(-11 * s, -27); c.lineTo(10 * s, -33); c.stroke(); });
      circ(c, 8, 29, 7 + talk * 5 + Math.sin(t * 9) * 1.5); c.lineWidth = 6; c.stroke(); break;
    case 'stern':
      both(s => { poly(c, [-14 * s, -14, 14 * s, -2, 14 * s, 12, -14 * s, 12]); c.fill(); c.lineWidth = 5; c.stroke(); });
      if (talk > 0) mouthOpen(36, 6 + talk * 10 * (0.6 + 0.4 * Math.sin(t * 30))); else { rr(c, -22, 24, 44, 8, 4); c.fill(); } break;
    case 'hurt':
      both(s => { c.lineWidth = 8; poly(c, [-11 * s, -12, 10 * s, 0, -11 * s, 12], false); c.stroke(); });
      c.beginPath(); c.ellipse(0, 30, 18, 13, 0, 0, TAU); c.fill(); break;
    case 'dizzy':
      both(s => { c.lineWidth = 5; c.beginPath(); for (let i = 0; i < 40; i++) { const a = i * 0.36 * s + t * 10, r = i * 0.42; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.stroke(); });
      c.lineWidth = 6; c.beginPath(); for (let i = 0; i <= 10; i++) c.lineTo(-22 + i * 4.4, 30 + (i % 2 ? 5 : -4)); c.stroke(); break;
    case 'smug':
      both(s => { c.beginPath(); c.moveTo(-15, -4); c.lineTo(15, -4 + (s > 0 ? -4 : 2)); c.quadraticCurveTo(14, 14, 0, 14); c.quadraticCurveTo(-14, 14, -15, -4); c.fill(); if (s > 0) { c.lineWidth = 6; c.beginPath(); c.moveTo(-12, -20); c.quadraticCurveTo(2, -32, 15, -22); c.stroke(); } });
      c.lineWidth = 7; c.beginPath(); c.moveTo(-20, 28); c.quadraticCurveTo(8, 36 + talk * 8, 26, 18); c.stroke(); break;
    case 'shock':
      both(() => { c.lineWidth = 6; circ(c, 0, -2, 16); c.stroke(); circ(c, 0, -2, 5); c.fill(); });
      ell(c, 0, 31, 11, 13 + talk * 3); c.fill(); break;
    case 'sly':
      both(s => { pill(24, 12, 2); });
      if (talk > 0) { c.save(); c.translate(14, 4); chatter(18); c.restore(); } else { rr(c, 4, 26, 20, 6, 3); c.fill(); } break;
    case 'love': both(() => { const k = 1 + Math.sin(t * 12) * 0.12; heart(c, 0, 0, 17 * k); c.fill(); }); smile(20, 22, 12); break;
    case 'flat': both(() => { rr(c, -14, -3, 28, 7, 3); c.fill(); }); rr(c, -16, 26, 32, 6, 3); c.fill(); if (talk > 0) mouthOpen(24, 4 + talk * 8, 29); break;
    case 'sad':
      both(s => { pill(18, 22, 4); c.lineWidth = 6; c.beginPath(); c.moveTo(-13 * s, -16); c.lineTo(12 * s, -26); c.stroke(); });
      c.lineWidth = 7; c.beginPath(); c.moveTo(-18, 36); c.quadraticCurveTo(0, 20 - talk * 6, 18, 36); c.stroke(); break;
    case 'panic':
      both(s => { circ(c, Math.sin(t * 50 + s) * 2, 0, s > 0 ? 15 : 11); c.fill(); });
      c.beginPath(); c.moveTo(-26, 34); for (let i = 0; i <= 6; i++) c.lineTo(-26 + i * 8.66, i % 2 ? 20 : 26); c.lineTo(26, 38); c.lineTo(-26, 38); c.fill(); break;
    case 'cool': both(() => pill(22, 10)); if (talk > 0) chatter(30); else { c.lineWidth = 7; c.beginPath(); c.moveTo(-18, 24); c.quadraticCurveTo(6, 36, 24, 20); c.stroke(); } break;
    default: both(() => pill(20, 30)); if (talk > 0) chatter(); else smile(16, 24, 8);
  }
  c.restore();
}

function hand(c, x, y, S, kind = 'mitt', ang = 0, s = 1) {
  c.save(); c.translate(x, y); c.rotate(ang); c.scale(s, 1);
  const col = S.mitt ?? '#ffffff';
  if (kind === 'point') { rr(c, 4, -8, 34, 15, 7.5); fs(c, col, 5); }
  if (kind === 'open') for (let i = -1; i <= 1; i++) { c.save(); c.rotate(i * 0.5 - Math.PI / 2); rr(c, 6, -6.5, 26, 13, 6.5); fs(c, col, 5); c.restore(); }
  circ(c, 0, 0, 18); fs(c, col, 5);
  if (kind !== 'open') { ell(c, -4, -15, 8, 10, -0.4); fs(c, col, 5); circ(c, 0, 0, 15.5); c.fillStyle = col; c.fill(); }
  c.beginPath(); c.arc(2, 3, 11, 0.2, 1.6); c.lineWidth = 4; c.strokeStyle = 'rgba(29,21,48,.18)'; c.stroke();
  c.restore();
}

// ---------------------------------------------------------------- props in hand
export function waffleProp(c, x, y, r, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot);
  circ(c, 0, 0, r); fs(c, '#f2b04a', 5);
  c.save(); circ(c, 0, 0, r - 5); c.clip();
  c.fillStyle = '#c97a22';
  const g = r / 2.6;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { rr(c, i * g - g * 0.36, j * g - g * 0.36, g * 0.72, g * 0.72, 3); c.fill(); }
  c.restore();
  rr(c, -r * 0.25, -r * 0.3, r * 0.45, r * 0.4, 4); fs(c, '#fff3a0', 3.5);
  c.restore();
}
export function stopProp(c, x, y, r) {
  c.save(); c.translate(x, y);
  line(c, [0, 0, 0, r * 1.9], 12); line(c, [0, 0, 0, r * 1.9], 5, '#c9cede');
  c.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * TAU / 8; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); fs(c, '#f0384f', 5);
  c.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * TAU / 8; c.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8); } c.closePath(); fs(c, null, 3, '#fff');
  text(c, 'NOPE', 0, 2, r * 0.62, { face: DISPLAY, fill: '#fff', max: r * 1.35 });
  c.restore();
}
export function signProp(c, x, y, r, t) {
  c.save(); c.translate(x, y); c.rotate(Math.sin(t * 8) * 0.08);
  poly(c, [-r, -r * 0.5, r * 0.5, -r * 0.5, r * 1.15, 0, r * 0.5, r * 0.5, -r, r * 0.5]); fs(c, KCOL[1], 5);
  text(c, 'LOOK!', -r * 0.12, 2, r * 0.5, { face: DISPLAY, fill: INK, max: r * 1.4 });
  c.restore();
}

// ---------------------------------------------------------------- Frank
// Origin on the floor between his feet. About 330 tall.
export function drawFrank(c, o = {}) {
  const S = SHELLS[o.shell ?? 0] ?? SHELLS[0];
  const t = o.t ?? 0, pose = o.pose ?? 'idle';
  const sq = o.squash ?? 0;
  c.save();
  c.translate(o.x ?? 0, o.y ?? 0);
  c.scale(o.s ?? 1, o.s ?? 1);
  if (o.chair !== false && o.roll) c.translate(o.roll, 0);
  if (o.chair !== false) {
    ell(c, 0, 0, 175, 22); c.fillStyle = 'rgba(20,8,30,.3)'; c.fill();
    drawChair(c, S, true);
  }
  c.save();
  c.translate(o.dx ?? 0, -(o.lift ?? 0) + (o.chair !== false ? -92 : -40));
  c.rotate(o.lean ?? 0);
  const br = Math.sin(t * 3) * 0.012;
  c.scale(1 + sq + br, 1 - sq - br);
  if (o.alpha !== undefined) c.globalAlpha *= o.alpha;

  const P = POSES[pose] ?? POSES.idle;
  const by = -62; // body centre
  const hands = [0, 1].map(i => {
    let [hx, hy] = o.hands ? o.hands[i] : P[i];
    const s = i ? 1 : -1;
    if (pose === 'waffle') hy += Math.sin(t * 6 + i * Math.PI) * 22;
    if (pose === 'wave' && i) hx += Math.sin(t * 14) * 16;
    if (pose === 'cheer' || pose === 'panic') { hy += Math.sin(t * (pose === 'panic' ? 30 : 12) + i * 2) * 12; }
    if (pose === 'talk' && i) { hy += Math.sin(t * 7) * 12; hx += Math.cos(t * 5) * 8; }
    if (pose === 'hurt') { hx += s * Math.sin(t * 40) * 5; }
    return [hx, by + hy + Math.sin(t * 3 + i) * 3];
  });

  // legs
  const dangle = o.chair !== false;
  for (const s of [-1, 1]) {
    const kick = pose === 'hurt' || pose === 'panic' ? Math.sin(t * 30 + s) * 14 : Math.sin(t * 2.4 + s * 1.5) * 4;
    const fx = s * 30 + kick, fy = dangle ? 34 : 30;
    limb(c, s * 24, -20, s * 30, 10, fx, fy, 15, S.shade, 5);
    ell(c, fx + s * 8, fy + 6, 24, 14); fs(c, S.trim, 5);
  }

  // cape for Ultra
  if (S.outfit === 'crown') {
    c.beginPath(); c.moveTo(-50, -110); c.quadraticCurveTo(-120, -40, -110 + Math.sin(t * 3) * 8, 30); c.quadraticCurveTo(0, 50, 110 + Math.sin(t * 3 + 1) * 8, 30); c.quadraticCurveTo(120, -40, 50, -110); c.closePath(); fs(c, '#c8284a', 6);
  }

  const behind = pose === 'think';
  const arm = i => {
    const s = i ? 1 : -1, [hx, hy] = hands[i];
    const sx = s * 46, sy = by - 22;
    limb(c, sx, sy, (sx + hx) / 2 + s * 22, (sy + hy) / 2 + 26, hx, hy, 13, S.shade, 5);
  };
  const mitt = i => {
    const s = i ? 1 : -1, [hx, hy] = hands[i];
    let kind = 'mitt', ang = 0;
    if (pose === 'tangent' && i) { kind = 'point'; ang = -0.45; }
    if ((['denial', 'cheer', 'panic', 'hurt', 'shrug', 'wave', 'refusal'].includes(pose)) || (pose === 'waffle')) kind = 'open';
    if (pose === 'shrug' || pose === 'waffle') ang = s * 0.9;
    hand(c, hx, hy, S, kind, ang, kind === 'point' ? 1 : s);
  };
  if (!behind) { arm(0); arm(1); }

  // body
  c.beginPath(); c.moveTo(-50, by - 44); c.quadraticCurveTo(0, by - 58, 50, by - 44); c.quadraticCurveTo(66, by + 10, 44, by + 46); c.quadraticCurveTo(0, by + 60, -44, by + 46); c.quadraticCurveTo(-66, by + 10, -50, by - 44); c.closePath();
  fs(c, S.shell, 6);
  c.save(); c.clip();
  c.fillStyle = S.shade; c.beginPath(); c.ellipse(40, by + 20, 40, 70, 0, 0, TAU); c.fill();
  outfitBody(c, S, by, t, o);
  c.restore();
  c.beginPath(); c.moveTo(-50, by - 44); c.quadraticCurveTo(0, by - 58, 50, by - 44); c.quadraticCurveTo(66, by + 10, 44, by + 46); c.quadraticCurveTo(0, by + 60, -44, by + 46); c.quadraticCurveTo(-66, by + 10, -50, by - 44); c.closePath();
  fs(c, null, 6);
  if (S.outfit === 'bow' || S.outfit === 'twin') bowtie(c, 0, by - 34, S.outfit === 'twin' ? '#5b3a8c' : '#e8404f');
  if (S.outfit === 'tweed') { // scarf
    rr(c, -50, by - 52, 100, 24, 12); fs(c, '#d9483b', 5);
    c.save(); c.translate(22, by - 36); c.rotate(Math.sin(t * 4) * 0.08 - (o.ant ?? 0) * 0.5 + 0.15);
    rr(c, -11, 0, 24, 58, 6); fs(c, '#d9483b', 5); line(c, [-8, 40, 10, 40], 5, '#ffcf5a'); line(c, [-8, 26, 10, 26], 5, '#ffcf5a'); c.restore();
  }
  if (S.outfit === 'shades') { c.beginPath(); c.moveTo(-30, by - 44); c.quadraticCurveTo(0, by + 6, 30, by - 44); fs(c, null, 10); fs(c, null, 5, '#ffd23f'); circ(c, 0, by - 14, 12); fs(c, '#ffd23f', 4); text(c, 'F', 0, by - 13, 14, { face: DISPLAY }); }

  // head
  c.save();
  c.translate(0, by - 50);
  c.rotate((o.tilt ?? 0) + (pose === 'waffle' ? Math.sin(t * 6) * 0.07 : 0));
  c.translate(0, -72);
  head(c, S, o, t, pose);
  c.restore();

  if (behind) { arm(0); arm(1); }
  // held props
  const prop = o.prop;
  if (prop === 0) { waffleProp(c, hands[0][0] - 6, hands[0][1] - 34, 30, t); waffleProp(c, hands[1][0] + 6, hands[1][1] - 34, 30, -t); }
  if (prop === 1) signProp(c, hands[1][0] + 44, hands[1][1] - 58, 50, t);
  mitt(0); mitt(1);
  if (prop === 3) { stopProp(c, hands[1][0] + 14, hands[1][1] - 78 + Math.sin(t * 10) * 3, 48); hand(c, hands[1][0] + 8, hands[1][1], S, 'mitt'); }
  c.restore();

  if (o.chair !== false) drawChair(c, S, false);
  c.restore();
}

function bowtie(c, x, y, col) {
  poly(c, [x, y, x - 30, y - 16, x - 30, y + 16]); fs(c, col, 5);
  poly(c, [x, y, x + 30, y - 16, x + 30, y + 16]); fs(c, col, 5);
  circ(c, x, y, 8); fs(c, mix(col, '#000000', 0.2), 4);
}

function outfitBody(c, S, by, t, o) {
  const chest = o.stress ?? 0;
  switch (S.outfit) {
    case 'tweed':
      c.fillStyle = '#9a6b43'; c.fillRect(-70, by - 60, 140, 130);
      c.fillStyle = 'rgba(60,30,10,.18)'; for (let i = -70; i < 70; i += 12) for (let j = -60; j < 70; j += 12) c.fillRect(i + (j % 24 ? 6 : 0), by + j, 5, 5);
      poly(c, [-20, by - 50, 20, by - 50, 0, by + 10]); fs(c, '#fff6e3', 4);
      circ(c, 0, by + 24, 5); fs(c, INK, 0); circ(c, 0, by + 42, 5); fs(c, INK, 0);
      return;
    case 'hardhat':
      c.fillStyle = '#ff8a1e'; c.fillRect(-70, by - 60, 140, 130);
      c.fillStyle = '#e9f24a'; c.fillRect(-70, by + 8, 140, 14); c.fillRect(-34, by - 60, 13, 130); c.fillRect(21, by - 60, 13, 130);
      c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(-70, by + 13, 140, 4);
      return;
    case 'shades':
      c.fillStyle = '#ff3df0'; c.fillRect(-70, by - 60, 140, 130);
      c.fillStyle = '#7b3cff'; poly(c, [-70, by + 60, 70, by - 30, 70, by + 70, -70, by + 70]); c.fill();
      return;
    case 'crown':
      poly(c, [-60, by - 50, 60, by - 50, 0, by + 20]); fs(c, '#f5c542', 4);
      break;
  }
  // chest meter shows stress
  rr(c, -26, by - 12, 52, 36, 10); fs(c, S.screen, 4.5);
  for (let i = 0; i < 4; i++) {
    const on = i < 1 + Math.round(chest * 3) || (Math.sin(t * 8 + i * 2) > 0.6);
    c.fillStyle = on ? (chest > 0.6 ? '#ff5c5c' : S.face) : 'rgba(255,255,255,.15)';
    rr(c, -19 + i * 10, by + 16 - 8 - i * 5, 7, 8 + i * 5, 2); c.fill();
  }
}

function head(c, S, o, t, pose) {
  const ant = o.ant ?? 0;
  // antenna
  if (S.outfit === 'bow' || S.outfit === 'shades') {
    const ax = ant * 40 + Math.sin(t * 3) * 3;
    c.beginPath(); c.moveTo(0, -66); c.quadraticCurveTo(ax * 0.2, -96, ax, -112); fs(c, null, 13); fs(c, null, 5, S.shade);
    const bulb = o.bulb ?? S.trim;
    if (o.bulb && !o.lite) glow(c, ax, -116, 46, o.bulb, 0.7);
    circ(c, ax, -116, 13); fs(c, bulb, 5);
    circ(c, ax - 4, -120, 4); c.fillStyle = 'rgba(255,255,255,.8)'; c.fill();
  }
  if (S.outfit === 'crown') {
    c.save(); c.rotate(t * 0.8);
    if (!o.lite) glow(c, 0, 0, 190, '#ffe27a', 0.45);
    c.restore();
    ell(c, 0, -8, 150, 118); c.setLineDash([26, 18]); c.lineDashOffset = -t * 40; fs(c, null, 6, 'rgba(255,220,110,.75)'); c.setLineDash([]);
  }
  // ears
  for (const s of [-1, 1]) {
    rr(c, s * 104 - 16, -30, 32, 60, 12); fs(c, S.trim, 6);
    if (S.outfit === 'shades') { rr(c, s * 112 - 18, -40, 36, 80, 16); fs(c, '#2de2e6', 6); }
  }
  if (S.outfit === 'shades') { c.beginPath(); c.moveTo(-116, -30); c.bezierCurveTo(-120, -125, 120, -125, 116, -30); fs(c, null, 18); fs(c, null, 9, '#2de2e6'); }
  // skull
  const skull = () => { c.beginPath(); rr(c, -104, -76, 208, 152, 58); };
  skull(); fs(c, S.shell, 0);
  c.save(); skull(); c.clip();
  c.fillStyle = S.shade; c.beginPath(); c.ellipse(30, 70, 150, 50, -0.08, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(118, 0, 40, 110, 0, 0, TAU); c.fill();
  c.restore();
  skull(); fs(c, null, 6.5);
  c.beginPath(); c.moveTo(-84, -40); c.quadraticCurveTo(-76, -62, -48, -64); fs(c, null, 7, 'rgba(255,255,255,.75)');
  // screen
  rr(c, -82, -54, 164, 112, 38); fs(c, S.screen, 5.5);
  c.save(); rr(c, -80, -52, 160, 108, 36); c.clip();
  if (o.stress > 0.5 || o.hot) { c.fillStyle = rgba('#ff3b3b', o.hot ? 0.35 : (o.stress - 0.5) * 0.5); c.fillRect(-82, -54, 164, 112); }
  face(c, o, S);
  if (o.glitch > 0) {
    for (let i = 0; i < 5; i++) { const y = -50 + ((i * 37 + Math.floor(t * 20) * 13) % 100); c.fillStyle = i % 2 ? 'rgba(255,60,200,.55)' : 'rgba(60,240,255,.55)'; c.fillRect(-82 + ((i * 53 + t * 900) % 60) - 30, y, 120, 7); }
  }
  c.fillStyle = 'rgba(255,255,255,.07)'; poly(c, [-80, -52, -10, -52, -60, 56, -80, 56]); c.fill();
  if (S.outfit === 'bow' || o.blush || o.expr === 'love') { c.fillStyle = 'rgba(255,110,150,.5)'; ell(c, -58, 20, 12, 7); c.fill(); ell(c, 58, 20, 12, 7); c.fill(); }
  c.restore();

  // headwear
  switch (S.outfit) {
    case 'tweed':
      for (const s of [-1, 1]) { circ(c, s * 34, -8, 25); fs(c, 'rgba(255,255,255,.08)', 9); fs(c, null, 4.5, '#e8b04a'); }
      line(c, [-10, -10, 10, -10], 5, '#e8b04a');
      c.save(); c.translate(-8, -74); c.rotate(-0.12);
      c.beginPath(); c.moveTo(-92, 8); c.bezierCurveTo(-90, -50, 70, -56, 96, 4); c.closePath(); fs(c, '#7d5a3c', 6);
      c.beginPath(); c.moveTo(20, 4); c.quadraticCurveTo(90, -6, 128, 14); c.quadraticCurveTo(80, 20, 20, 12); fs(c, '#5e4129', 5);
      circ(c, 0, -38, 7); fs(c, '#5e4129', 4); c.restore();
      break;
    case 'hardhat':
      c.beginPath(); c.moveTo(-96, -56); c.bezierCurveTo(-96, -150, 96, -150, 96, -56); c.closePath(); fs(c, '#ffcc1a', 6);
      rr(c, -16, -128, 32, 72, 10); fs(c, '#ffe066', 5);
      rr(c, -118, -66, 236, 22, 11); fs(c, '#ffcc1a', 6);
      circ(c, 0, -92, 15); fs(c, o.bulb ?? '#fff', 4.5);
      if (o.bulb && !o.lite) glow(c, 0, -92, 50, o.bulb, 0.8);
      break;
    case 'shades':
      if (!['hurt', 'dizzy', 'shock', 'panic', 'sad', 'love'].includes(o.expr)) {
        c.save(); c.translate(0, -12 + (o.expr === 'sly' || o.expr === 'innocent' ? 16 : 0));
        for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 8, -16); c.lineTo(s * 66, -18); c.lineTo(s * 60, 10); c.quadraticCurveTo(s * 36, 24, s * 14, 10); c.closePath(); fs(c, '#ff3df0', 5); line(c, [s * 24, -8, s * 32, 4], 5, 'rgba(255,255,255,.8)'); }
        line(c, [-10, -12, 10, -12], 6); c.restore();
      } else { c.save(); c.translate(0, -70); c.rotate(0.2); for (const s of [-1, 1]) { rr(c, s * 30 - 24, -10, 48, 22, 8); fs(c, '#ff3df0', 5); } c.restore(); }
      break;
    case 'crown': {
      const fl = Math.sin(t * 3) * 5;
      c.save(); c.translate(0, -92 + fl);
      poly(c, [-58, 14, -66, -34, -30, -10, 0, -50, 30, -10, 66, -34, 58, 14]); fs(c, '#f5c542', 6);
      circ(c, 0, -6, 10); fs(c, o.bulb ?? '#ff4d6d', 4);
      for (const s of [-1, 1]) { circ(c, s * 36, 2, 5); fs(c, '#6be0ff', 3); }
      c.restore(); break;
    }
    case 'twin':
      c.beginPath(); c.moveTo(0, 22); c.bezierCurveTo(-20, 6, -40, 34, -62, 16); c.bezierCurveTo(-50, 46, -14, 40, 0, 30); c.bezierCurveTo(14, 40, 50, 46, 62, 16); c.bezierCurveTo(40, 34, 20, 6, 0, 22); fs(c, '#3a2418', 4);
      rr(c, -60, -150, 120, 84, 8); fs(c, '#2b2238', 6); rr(c, -60, -96, 120, 18, 0); fs(c, '#8e5bd6', 4); rr(c, -92, -76, 184, 18, 9); fs(c, '#2b2238', 6);
      break;
  }
  if (o.prop === 2) { // halo
    const y = (S.outfit === 'crown' || S.outfit === 'hardhat' ? -168 : -150) + Math.sin(t * 4) * 5;
    if (!o.lite) glow(c, 0, y, 80, '#fff2a0', 0.5);
    ell(c, 0, y, 58, 14); fs(c, null, 15); fs(c, null, 8, '#ffe14d');
  }
  // sweat
  const sweat = o.sweat ?? 0;
  if (sweat > 0) for (let i = 0; i < Math.ceil(sweat * 3); i++) {
    const ph = (t * 1.6 + i * 0.37) % 1, s = i % 2 ? 1 : -1;
    drop(c, s * (100 + ph * 40 + i * 6), -60 + i * 14 + ph * ph * 70 - Math.sin(ph * 3) * 20, 9 * (1 - ph * 0.5));
  }
  if (o.expr === 'dizzy') for (let i = 0; i < 3; i++) { const a = t * 6 + i * TAU / 3; star(c, Math.cos(a) * 80, -100 + Math.sin(a) * 16, 15, 5, 0.5, t * 4); fs(c, '#ffd23f', 4); }
}
export function drop(c, x, y, r) {
  c.beginPath(); c.arc(x, y, r, -0.15 * Math.PI, 1.15 * Math.PI); c.lineTo(x, y - r * 2); c.closePath();
  fs(c, '#8fdcff', Math.max(2, r * 0.35));
}

// ---------------------------------------------------------------- reporters
export const LOOKS = [
  { name: 'Rookie', skin: '#f2b48c', hair: '#5a3320', coat: '#2f7de1', coat2: '#1f56a8', style: 'bob', hat: 'fedora', hatCol: '#c9a36a', need: '' },
  { name: 'Scoop', skin: '#a8693f', hair: '#1f1418', coat: '#e8a21e', coat2: '#b06f10', style: 'puff', hat: 'none', need: 'Pin Frank 2.0' },
  { name: 'Night Desk', skin: '#ffd9b8', hair: '#d9532b', coat: '#3c8c5a', coat2: '#276640', style: 'quiff', hat: 'visor', hatCol: '#39c27a', need: 'Pin Frank 3.0' },
  { name: 'Podcaster', skin: '#d99a6c', hair: '#2b2b6e', coat: '#8e44d9', coat2: '#6228a3', style: 'bun', hat: 'phones', hatCol: '#ff3df0', need: 'Pin Frank 4.0' },
  { name: 'Gumshoe', skin: '#8a5232', hair: '#e8e0d0', coat: '#b8925a', coat2: '#86683a', style: 'bald', hat: 'fedora', hatCol: '#5b4636', need: 'Finish the season' },
  { name: 'Superfan', skin: '#f5c6a0', hair: '#ffcf3a', coat: '#e8434f', coat2: '#a82438', style: 'long', hat: 'crown', hatCol: '#f5c542', need: 'Find 3 endings' },
  { name: 'Veteran', skin: '#c68a5e', hair: '#8c8c9c', coat: '#34405e', coat2: '#222a40', style: 'quiff', hat: 'tophat', hatCol: '#222a40', need: 'Collect 10 clippings' },
  { name: 'Tin Foil', skin: '#f0b090', hair: '#3aa86a', coat: '#16a3a3', coat2: '#0d7070', style: 'bob', hat: 'foil', hatCol: '#d5dbe6', need: 'Land 200 Gotchas' },
];
export const CREW = ['#ffd23f', '#4de1ff', '#7dff6a', '#ff8ad8'];

// Bust of a reporter, origin at the desk line. Faces right; about 230 tall.
export function drawHost(c, o = {}) {
  const L = LOOKS[o.look ?? 0] ?? LOOKS[0];
  const t = o.t ?? 0, pose = o.pose ?? 'idle', k = o.k ?? 0;
  const coat = o.coat ?? L.coat, coat2 = o.coat ? mix(o.coat, '#000000', 0.3) : L.coat2;
  c.save(); c.translate(o.x ?? 0, o.y ?? 0); c.scale((o.s ?? 1) * (o.flip ? -1 : 1), o.s ?? 1);
  const bob = Math.sin(t * 2.6) * 2.5;
  const lunge = pose === 'attack' ? 16 * k : pose === 'recoil' ? -14 * k : 0;
  c.translate(lunge, 0);
  c.rotate(pose === 'attack' ? 0.08 * k : pose === 'recoil' ? -0.1 * k : 0);

  // back arm
  const sh = [34, -92 + bob];
  let hd = [78, -30], ctrl = [70, -60];
  if (pose === 'attack') { hd = [lerp(70, 150, k), lerp(-60, -150, k)]; ctrl = [100, -80]; }
  else if (pose === 'cheer') { hd = [80, -210 + Math.sin(t * 14) * 10]; ctrl = [100, -140]; }
  else if (pose === 'recoil') { hd = [70, -150]; ctrl = [90, -90]; }
  else if (pose === 'shrug') { hd = [100, -110]; ctrl = [80, -50]; }
  else if (pose === 'think') { hd = [40, -120]; ctrl = [80, -60]; }
  limb(c, sh[0] - 10, sh[1], ctrl[0], ctrl[1], hd[0], hd[1], 24, coat2, 5);

  // back hair
  c.save(); c.translate(6, -160 + bob); c.rotate(pose === 'attack' ? -0.05 * k : Math.sin(t * 1.3) * 0.02);
  hairBack(c, L);
  c.restore();

  // torso
  c.beginPath(); c.moveTo(-62, 10); c.bezierCurveTo(-66, -80, -44, -112, 0, -112 + bob); c.bezierCurveTo(44, -112, 66, -80, 62, 10); c.closePath(); fs(c, coat, 6);
  poly(c, [-20, -110 + bob, 22, -110 + bob, 4, -50]); fs(c, '#fffaf0', 4.5);
  poly(c, [-2, -100 + bob, 10, -100 + bob, 14, -66, 4, -54, -6, -66]); fs(c, o.tie ?? '#e8404f', 4);
  line(c, [-22, -106 + bob, -8, -70, 2, -48], 4.5); line(c, [24, -106 + bob, 14, -70, 4, -48], 4.5);
  rr(c, -46, -66, 24, 16, 3); fs(c, '#fff', 3.5); // press card
  line(c, [-41, -59, -28, -59], 3, '#e8404f');

  // head
  c.save(); c.translate(6, -160 + bob); c.rotate(pose === 'attack' ? -0.05 * k : pose === 'recoil' ? -0.12 * k : Math.sin(t * 1.3) * 0.02);
  rr(c, -18, 30, 30, 30, 8); fs(c, mix(L.skin, '#a0522d', 0.25), 5);
  circ(c, -44, 6, 13); fs(c, L.skin, 5);
  c.beginPath(); c.moveTo(-48, -10); c.bezierCurveTo(-50, -78, 52, -78, 52, -12); c.bezierCurveTo(56, 30, 40, 56, 8, 56); c.bezierCurveTo(-26, 56, -46, 34, -48, -10); fs(c, L.skin, 6);
  hostFace(c, o, L, t);
  hairFront(c, L);
  hat(c, L, t);
  c.restore();

  // front hand + mic
  const front = pose === 'cheer' ? [-74, -200 + Math.cos(t * 14) * 10] : pose === 'shrug' ? [-96, -100] : pose === 'recoil' ? [-40, -130] : [40, -34];
  if (pose !== 'cheer') {
    // microphone in the reaching hand
    if (pose === 'attack' || pose === 'idle' || pose === 'talk') mic(c, hd[0], hd[1], pose === 'attack' ? lerp(-0.3, 1.0, k) : 0.25);
  }
  circ(c, hd[0], hd[1], 15); fs(c, L.skin, 5);
  limb(c, -40, -88 + bob, pose === 'cheer' || pose === 'shrug' ? -90 : -50, pose === 'cheer' ? -120 : -20, front[0], front[1], 25, coat, 5);
  circ(c, front[0], front[1], 15); fs(c, L.skin, 5);
  c.restore();
}
function mic(c, x, y, a) {
  c.save(); c.translate(x, y); c.rotate(a);
  rr(c, -7, -40, 14, 62, 6); fs(c, '#3a3550', 4.5);
  rr(c, -15, -40, 30, 20, 4); fs(c, '#ffd23f', 4.5);
  circ(c, 0, -54, 17); fs(c, '#c8cede', 5);
  c.fillStyle = 'rgba(29,21,48,.35)'; for (let i = 0; i < 5; i++) { circ(c, -7 + (i % 3) * 7, -60 + Math.floor(i / 3) * 10 + (i > 2 ? 0 : 0), 2.2); c.fill(); }
  c.restore();
}
function hostFace(c, o, L, t) {
  const e = o.expr ?? 'idle', talk = o.talk ?? 0;
  const blink = (t % 3.7) < 0.12;
  const ex = [-6, 28];
  c.fillStyle = 'rgba(255,90,90,.25)'; ell(c, -18, 20, 10, 6); c.fill(); ell(c, 42, 20, 7, 6); c.fill();
  for (let i = 0; i < 2; i++) {
    const x = ex[i], y = -2;
    if (e === 'happy') { c.beginPath(); c.arc(x, y + 4, 9, Math.PI * 1.1, Math.PI * 1.9); fs(c, null, 5); }
    else if (blink && e === 'idle') line(c, [x - 7, y, x + 7, y], 4.5);
    else {
      ell(c, x, y, 10, e === 'shock' ? 14 : 12); fs(c, '#fff', 4);
      circ(c, x + 3.5, y + 1, e === 'shock' ? 3.5 : 5.5); c.fillStyle = INK; c.fill();
      circ(c, x + 5, y - 1.5, 1.8); c.fillStyle = '#fff'; c.fill();
    }
    const s = i ? 1 : -1;
    let a = 0, dy = -20;
    if (e === 'fierce') { a = 0.45; dy = -16; } else if (e === 'shock' || e === 'happy') dy = -25; else if (e === 'sad') { a = -0.4; } else if (e === 'sly') { a = i ? -0.2 : 0.3; dy = i ? -24 : -17; }
    c.save(); c.translate(x, y + dy); c.rotate(-s * a); line(c, [-10, 0, 10, 0], 6, L.style === 'bald' ? '#6b6b7b' : mix(L.hair, '#1d1530', 0.4)); c.restore();
  }
  c.beginPath(); c.moveTo(14, 4); c.quadraticCurveTo(24, 16, 13, 18); fs(c, null, 4.5);
  const mx = 14, my = 33;
  if (talk > 0 || e === 'fierce' && o.k > 0.3) {
    const h = 6 + Math.max(talk * (0.5 + 0.5 * Math.sin(t * 28)), e === 'fierce' ? 0.7 : 0) * 13;
    c.beginPath(); c.ellipse(mx, my, 13, h, 0, 0, TAU); fs(c, '#7a1f35', 4.5);
    c.save(); c.clip(); c.fillStyle = '#fff'; c.fillRect(mx - 14, my - h, 28, 5); c.fillStyle = '#ff7a8a'; circ(c, mx + 2, my + h, 8); c.fill(); c.restore();
  } else if (e === 'happy') { c.beginPath(); c.moveTo(mx - 15, my - 5); c.lineTo(mx + 15, my - 5); c.quadraticCurveTo(mx, my + 22, mx - 15, my - 5); fs(c, '#fff', 4.5); }
  else if (e === 'shock') { ell(c, mx, my + 2, 7, 9); fs(c, '#7a1f35', 4); }
  else if (e === 'sad') { c.beginPath(); c.moveTo(mx - 11, my + 5); c.quadraticCurveTo(mx, my - 6, mx + 11, my + 5); fs(c, null, 5); }
  else { c.beginPath(); c.moveTo(mx - 12, my - 1); c.quadraticCurveTo(mx + 2, my + 9, mx + 14, my - 5); fs(c, null, 5); }
}
function hairBack(c, L) {
  const h = L.hair;
  if (L.style === 'bob') { c.beginPath(); c.moveTo(-62, 40); c.bezierCurveTo(-80, -100, 76, -104, 66, 10); c.lineTo(60, 36); c.closePath(); fs(c, h, 6); }
  if (L.style === 'long') { c.beginPath(); c.moveTo(-64, 100); c.bezierCurveTo(-84, -110, 80, -110, 68, 20); c.lineTo(70, 96); c.closePath(); fs(c, h, 6); }
  if (L.style === 'puff') { for (const [x, y, r] of [[-50, -30, 36], [-30, -66, 38], [14, -72, 36], [-58, 8, 28], [44, -52, 28]]) { circ(c, x, y, r + 3); c.fillStyle = INK; c.fill(); } for (const [x, y, r] of [[-50, -30, 36], [-30, -66, 38], [14, -72, 36], [-58, 8, 28], [44, -52, 28]]) { circ(c, x, y, r - 2); c.fillStyle = h; c.fill(); } }
  if (L.style === 'bun') { circ(c, -34, -70, 28); fs(c, h, 6); }
}
function hairFront(c, L) {
  const h = L.hair;
  c.beginPath();
  switch (L.style) {
    case 'bald': c.moveTo(-50, 10); c.quadraticCurveTo(-62, -24, -40, -30); c.quadraticCurveTo(-30, -10, -36, 8); c.closePath(); fs(c, h, 5);
      c.beginPath(); c.moveTo(-4, 30); c.quadraticCurveTo(14, 16, 34, 28); c.quadraticCurveTo(14, 30, -4, 34); fs(c, h, 4); return;
    case 'quiff': c.moveTo(-52, 6); c.bezierCurveTo(-66, -60, -30, -84, 10, -84); c.bezierCurveTo(40, -100, 76, -76, 62, -44); c.quadraticCurveTo(50, -30, 30, -38); c.quadraticCurveTo(0, -44, -22, -30); c.quadraticCurveTo(-30, -6, -36, 4); c.closePath(); break;
    case 'puff': c.moveTo(-52, 0); c.bezierCurveTo(-60, -80, 50, -86, 56, -24); c.quadraticCurveTo(30, -50, 6, -40); c.quadraticCurveTo(-24, -40, -36, 0); c.closePath(); break;
    default: c.moveTo(-56, 30); c.bezierCurveTo(-70, -90, 60, -96, 60, -18); c.quadraticCurveTo(30, -30, 14, -50); c.quadraticCurveTo(0, -26, -30, -22); c.quadraticCurveTo(-34, 10, -40, 34); c.closePath();
  }
  fs(c, h, 6);
  c.beginPath(); c.moveTo(-24, -56); c.quadraticCurveTo(-6, -68, 14, -64); fs(c, null, 5, 'rgba(255,255,255,.25)');
}
function hat(c, L, t) {
  const col = L.hatCol;
  switch (L.hat) {
    case 'fedora':
      c.save(); c.translate(2, -50); c.rotate(-0.1);
      c.beginPath(); c.moveTo(-50, 0); c.lineTo(-40, -52); c.quadraticCurveTo(-20, -62, 0, -50); c.quadraticCurveTo(20, -62, 40, -52); c.lineTo(50, 0); c.closePath(); fs(c, col, 6);
      poly(c, [-48, -8, 48, -8, 46, -24, -45, -24]); fs(c, '#3a2a30', 4);
      c.save(); c.translate(22, -30); c.rotate(0.2); rr(c, -14, -16, 30, 24, 2); fs(c, '#fff', 3.5); text(c, 'PRESS', 1, -3, 8, { weight: 800 }); c.restore();
      ell(c, 0, 2, 78, 13); fs(c, col, 6); c.restore(); break;
    case 'visor':
      c.beginPath(); c.moveTo(-52, -36); c.quadraticCurveTo(0, -60, 54, -38); fs(c, null, 16); fs(c, null, 8, '#fff');
      c.beginPath(); c.moveTo(-30, -46); c.quadraticCurveTo(40, -64, 92, -30); c.quadraticCurveTo(40, -30, -30, -36); c.closePath(); fs(c, 'rgba(57,194,122,.85)', 5); break;
    case 'phones':
      c.beginPath(); c.moveTo(-50, 0); c.bezierCurveTo(-64, -100, 50, -104, 50, -40); fs(c, null, 15); fs(c, null, 7, '#333');
      rr(c, -64, -16, 30, 46, 13); fs(c, col, 5); break;
    case 'crown':
      poly(c, [-36, -52, -42, -98, -18, -76, 2, -108, 20, -76, 44, -98, 38, -52]); fs(c, col, 5.5); circ(c, 2, -66, 7); fs(c, '#e8434f', 3.5); break;
    case 'tophat':
      c.save(); c.rotate(-0.08); rr(c, -38, -130, 78, 80, 6); fs(c, col, 6); c.fillStyle = '#e8434f'; c.fillRect(-35, -76, 72, 14); rr(c, -62, -60, 126, 16, 8); fs(c, col, 6); c.restore(); break;
    case 'foil':
      poly(c, [-58, -40, -30, -84, -8, -96, 6, -140, 18, -96, 40, -80, 60, -40, 30, -48, 0, -40, -30, -48]); fs(c, col, 5.5);
      line(c, [6, -132, 0, -50], 3, '#8d96a8'); line(c, [-8, -94, -28, -52], 3, '#8d96a8'); line(c, [18, -94, 30, -52], 3, '#8d96a8'); break;
  }
}
