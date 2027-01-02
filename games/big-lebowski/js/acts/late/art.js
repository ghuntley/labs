// Pictures drawn for inserts and side panels. Pure functions of a 2D context.
const rnd = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const HAND = '"Bradley Hand", "Segoe Print", "Comic Sans MS", "Chalkboard SE", cursive';
const SANS = 'Helvetica, Arial, sans-serif', SERIF = 'Georgia, "Times New Roman", serif';
const fill = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const txt = (c, s, x, y, font, col, align = 'left') => { c.font = font; c.fillStyle = col; c.textAlign = align; c.fillText(s, x, y); };
const circ = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const line = (c, pts, col, w = 2) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
function grain(c, w, h, n = 300, a = 0.06, seed = 7) { const r = rnd(seed); for (let i = 0; i < n; i++) fill(c, `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${a * r()})`, r() * w, r() * h, 2 + r() * 6, 1 + r() * 3); }

// A wobbly hand-drawn path.
function wob(c, pts, col, w, seed = 3, j = 2.5) {
  const r = rnd(seed); c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath();
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k <= 6; k++) { const t = k / 6, x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t + (r() - 0.5) * j, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t + (r() - 0.5) * j; i || k ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.stroke();
}

// Treehorn's doodle: a bowling pin thumbing its nose. v reveals the pencil rubbing.
export function doodle(c, w, h, v = 1) {
  fill(c, '#f3eedf', 0, 0, w, h);
  txt(c, 'J. Treehorn', w / 2, 34, `italic bold 24px ${SERIF}`, '#6a5a48', 'center'); line(c, [[w / 2 - 70, 42], [w / 2 + 70, 42]], '#6a5a48', 1);
  const r = rnd(11), rows = 46, shown = Math.floor(rows * Math.min(1, v));
  c.save(); c.beginPath();
  for (let i = 0; i < rows; i++) { const k = (i * 17) % rows, y = 52 + (i / rows) * (h - 60); if (k < shown) c.rect(70 + r() * 20, y - 2, w - 160 + r() * 20, (h - 60) / rows + 5); else r(), r(); }
  c.clip();
  fill(c, 'rgba(70,70,78,.55)', 0, 0, w, h);
  const q = rnd(5); for (let i = 0; i < 500; i++) { const x = 60 + q() * (w - 120), y = 50 + q() * (h - 55); line(c, [[x, y], [x + 26, y - 9]], `rgba(40,40,48,${0.15 + q() * 0.25})`, 2); }
  const ink = '#f3eedf', X = w / 2 - 10, Y = 70;
  const side = s => [[X, Y], [X + s * 22, Y + 8], [X + s * 30, Y + 36], [X + s * 20, Y + 72], [X + s * 24, Y + 96], [X + s * 50, Y + 140], [X + s * 52, Y + 180], [X + s * 34, Y + 222], [X, Y + 224]];
  wob(c, side(1), ink, 5, 3); wob(c, side(-1), ink, 5, 4);
  wob(c, [[X - 20, Y + 76], [X + 20, Y + 76]], ink, 4, 5); wob(c, [[X - 22, Y + 88], [X + 22, Y + 88]], ink, 4, 6);
  // crossed eyes, grin and tongue
  for (const s of [-1, 1]) { c.strokeStyle = ink; c.lineWidth = 3; c.beginPath(); c.arc(X + s * 11, Y + 32, 8, 0, 7); c.stroke(); circ(c, X + s * 7, Y + 34, 3, ink); }
  wob(c, [[X - 16, Y + 50], [X, Y + 58], [X + 16, Y + 50]], ink, 4, 8);
  c.fillStyle = ink; c.beginPath(); c.moveTo(X - 2, Y + 56); c.quadraticCurveTo(X + 8, Y + 86, X + 16, Y + 70); c.lineTo(X + 12, Y + 53); c.fill();
  // arms: one thumb to the nose, fingers waggling
  wob(c, [[X + 40, Y + 125], [X + 80, Y + 100], [X + 34, Y + 44]], ink, 4, 9);
  for (let i = 0; i < 4; i++) wob(c, [[X + 40 + i * 7, Y + 50 + i * 6], [X + 62 + i * 9, Y + 30 + i * 12]], ink, 3.5, 10 + i);
  wob(c, [[X - 40, Y + 125], [X - 78, Y + 150], [X - 52, Y + 172]], ink, 4, 20);
  wob(c, [[X - 16, Y + 224], [X - 20, Y + 238], [X - 36, Y + 238]], ink, 4, 21); wob(c, [[X + 16, Y + 224], [X + 30, Y + 236], [X + 46, Y + 230]], ink, 4, 22);
  txt(c, 'nyah!', X + 110, Y + 190, `bold 30px ${HAND}`, ink, 'center');
  c.restore();
}

export function homework(c, w, h) {
  fill(c, '#f4f1e6', 0, 0, w, h);
  for (let y = 60; y < h; y += 26) line(c, [[0, y], [w, y]], 'rgba(80,130,200,.45)', 1.5);
  line(c, [[60, 0], [60, h]], 'rgba(210,70,70,.6)', 2);
  const g = c.createRadialGradient(w - 90, h - 60, 10, w - 90, h - 60, 110); g.addColorStop(0, 'rgba(120,70,20,.35)'); g.addColorStop(0.8, 'rgba(120,70,20,.25)'); g.addColorStop(0.9, 'rgba(100,60,20,.45)'); g.addColorStop(1, 'rgba(120,70,20,0)'); fill(c, g, 0, 0, w, h);
  const ink = '#2a3a8a';
  txt(c, 'Larry Sellers', 74, 54, `26px ${HAND}`, ink); txt(c, 'History  per. 3', 74, 80, `20px ${HAND}`, ink);
  txt(c, 'The Louisiana Purchase', w / 2 + 20, 132, `bold 26px ${HAND}`, ink, 'center');
  ['It was a really big purchase.', 'They bought it from France for', 'like 15 million which is cheap', 'now but back then was alot...'].forEach((s, i) => txt(c, s, 74, 184 + i * 26, `20px ${HAND}`, ink));
  c.strokeStyle = '#d01818'; c.lineWidth = 5; c.beginPath(); c.ellipse(w - 90, 70, 58, 44, -0.2, 0.3, 6.9); c.stroke();
  txt(c, 'D−', w - 90, 90, `bold 58px ${HAND}`, '#d01818', 'center');
  grain(c, w, h);
}

export function idcard(c, w, h) {
  fill(c, '#3a2a20', 0, 0, w, h); grain(c, w, h, 500, 0.1);
  c.save(); c.translate(w / 2, h / 2); c.rotate(-0.08);
  c.fillStyle = '#f6f2e6'; c.beginPath(); c.roundRect ? c.roundRect(-170, -105, 340, 210, 16) : c.rect(-170, -105, 340, 210); c.fill();
  fill(c, '#c8202a', -170, -80, 340, 56); txt(c, 'VALUE CLUB', 0, -40, `italic 900 38px ${SANS}`, '#fff', 'center');
  txt(c, 'Sunny Acres Family Grocers', 0, 6, `bold 18px ${SANS}`, '#333', 'center');
  txt(c, 'JEFFREY LEBOWSKI', -150, 44, `bold 20px monospace`, '#222');
  const r = rnd(4); for (let x = -150; x < 60; x += 3 + r() * 5) fill(c, '#111', x, 58, 1 + r() * 3, 32);
  circ(c, 120, 66, 28, '#f0c020'); txt(c, '2×', 120, 75, `900 26px ${SANS}`, '#a01818', 'center');
  c.restore();
}

// The Autobahn sleeve. Same design as the one painted for the prop.
export function sleeve(c, w, h) {
  fill(c, '#1a1410', 0, 0, w, h);
  const S = Math.min(w, h); c.save(); c.translate((w - S) / 2, (h - S) / 2); c.beginPath(); c.rect(0, 0, S, S); c.clip(); c.scale(S / 384, S / 384);
  const W = 384, hz = W * 0.42; fill(c, '#101018', 0, 0, W, W);
  for (let i = 0; i < 8; i++) fill(c, `rgb(240,${60 + i * 20},40)`, 0, hz - 120 + i * 15, W, 8);
  const poly = (p, col) => { c.fillStyle = col; c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill(); };
  poly([[W * 0.46, hz], [W * 0.54, hz], [W * 1.1, W], [-W * 0.1, W]], '#2a2a34');
  for (const s of [-1, 1]) line(c, [[W / 2 + s * W * 0.04, hz], [W / 2 + s * W * 0.6, W]], '#f0f0f0', 5);
  for (let i = 0; i < 5; i++) { const y = hz + (W - hz) * (i / 5) ** 1.6; line(c, [[W / 2, y], [W / 2, y + 8 + i * 8]], '#f0c020', 3 + i * 2); }
  [0.24, 0.5, 0.76].forEach((fx, k) => {
    const X = W * fx, s = W / 300 * (k === 1 ? 1.15 : 1), Y = W * 0.86;
    poly([[X - 34 * s, Y - 110 * s], [X + 34 * s, Y - 110 * s], [X + 26 * s, Y + 60 * s], [X - 26 * s, Y + 60 * s]], '#d81c1c');
    poly([[X - 5 * s, Y - 108 * s], [X + 5 * s, Y - 108 * s], [X + 7 * s, Y - 40 * s], [X, Y - 30 * s], [X - 7 * s, Y - 40 * s]], '#111');
    fill(c, '#d8b8a0', X - 8 * s, Y - 122 * s, 16 * s, 14 * s);
    c.fillStyle = '#e8c8b0'; c.beginPath(); c.ellipse(X, Y - 139 * s, 18 * s, 23 * s, 0, 0, 7); c.fill();
    c.fillStyle = ['#e8d080', '#f0e0a0', '#2a2018'][k]; c.beginPath(); c.ellipse(X, Y - 148 * s, 20 * s, 20 * s, 0, Math.PI, 0); c.fill();
    fill(c, '#111', X - 14 * s, Y - 144 * s, 28 * s, 7 * s);
  });
  fill(c, '#d81c1c', 0, 0, W, W * 0.2); c.font = `italic 900 60px ${SANS}`; c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText('AUTOBAHN', W / 2, 60, W * 0.92);
  fill(c, '#101018', 0, W * 0.9, W, W * 0.1); txt(c, 'NAGELBETT · 1978', W / 2, W * 0.97, `bold 22px monospace`, '#f0c020', 'center');
  grain(c, W, W, 200, 0.08); c.restore();
}

export const RECORDS = [
  ['FIELD TAPES IV', 'Dripping Faucet (Live)', '#d8d4c8', '#3060a0', 0], ['Om for Ovens', 'The Casserole Monks', '#e08020', '#601040', 1],
  ['Songs of the Humpback', 'Ocean Breath Ensemble', '#10406a', '#80c0e0', 2], ['MUSIQUE BÉTON', 'Groupe Gris', '#888888', '#111111', 3],
  ['Zither & Anvil', 'Duo Klang', '#f0e040', '#d02020', 4], ['Breathing Exercises', 'Vol. 9', '#c0d8c0', '#406040', 1],
  ['NOISE / NOISE', 'Kollektiv Stuhl', '#111111', '#f0f0f0', 3], ['Lute Moods', 'Sir Pemberton Vane', '#6a3a20', '#e0c080', 4],
  ['Glass Harmonica Dawn', 'Ilse', '#e8c0d8', '#7040a0', 2], ['Seventeen Gongs', 'The Patient Ones', '#c8a040', '#402010', 1],
  ['Static Garden', 'Moog & Daughters', '#20a080', '#f0f080', 0], ['AUTOBAHN', 'Nagelbett', '#d81c1c', '#fff', 9],
];
export function record(i) {
  return (c, w, h) => {
    const [a, b, bg, fg, k] = RECORDS[i]; if (k === 9) return sleeve(c, w, h);
    fill(c, '#1a1410', 0, 0, w, h); const S = Math.min(w, h) - 16, x0 = (w - S) / 2, y0 = 8;
    // neighbours peeking out
    for (const d of [-1, 1]) { const n = RECORDS[i + d]; if (n) fill(c, n[2], x0 + d * (S * 0.75), y0 + 30, S, S - 60); }
    c.save(); c.beginPath(); c.rect(x0, y0, S, S); c.clip(); fill(c, bg, x0, y0, S, S);
    const X = x0 + S / 2, Y = y0 + S * 0.56, r = rnd(i + 3);
    if (k === 0) for (let j = 0; j < 7; j++) { c.fillStyle = fg; c.beginPath(); c.ellipse(X + (r() - 0.5) * 160, Y - 60 + j * 22, 8, 13, 0, 0, 7); c.fill(); }
    if (k === 1) for (let j = 6; j > 0; j--) circ(c, X, Y, j * 15, j % 2 ? fg : bg);
    if (k === 2) for (let j = 0; j < 6; j++) line(c, Array.from({ length: 30 }, (_, q) => [x0 + q * 11, Y - 50 + j * 20 + Math.sin(q * 0.6 + j) * 8]), fg, 4);
    if (k === 3) for (let j = 0; j < 16; j++) if (r() < 0.6) fill(c, fg, X - 80 + (j % 4) * 40, Y - 80 + (j >> 2) * 40, 36, 36);
    if (k === 4) { c.fillStyle = fg; c.beginPath(); c.moveTo(X, Y - 90); c.lineTo(X + 90, Y + 70); c.lineTo(X - 90, Y + 70); c.fill(); }
    c.font = `bold 26px ${SANS}`; c.fillStyle = fg; c.textAlign = 'center'; c.fillText(a, X, y0 + 40, S - 20); c.font = `16px ${SERIF}`; c.fillText(b, X, y0 + S - 14, S - 20);
    grain(c, w, h, 200, 0.08, i + 1); c.restore();
  };
}

export function bill(c, w, h) {
  fill(c, '#f2ecdc', 0, 0, w, h); c.strokeStyle = '#8a7040'; c.lineWidth = 3; c.strokeRect(12, 12, w - 24, h - 24);
  txt(c, 'Donnelly & Sons', w / 2, 56, `italic bold 32px ${SERIF}`, '#3a2a18', 'center'); txt(c, 'MORTUARY · STATEMENT OF SERVICES', w / 2, 82, `13px ${SERIF}`, '#6a5a40', 'center');
  [['Cremation, standard', 'included'], ['Paperwork', 'included'], ['Receptacle, “Humble Rest”', '$180.00'], ['(other vessels to $3,000)', '']].forEach(([a, b], i) => { txt(c, a, 44, 130 + i * 34, `${i === 3 ? 'italic ' : ''}19px ${SERIF}`, '#2a2018'); txt(c, b, w - 44, 130 + i * 34, `bold 19px ${SERIF}`, '#2a2018', 'right'); });
  c.strokeStyle = '#b01818'; c.lineWidth = 3; c.beginPath(); c.ellipse(w - 88, 192, 62, 20, 0, 0, 7); c.stroke();
  line(c, [[44, 262], [w - 44, 262]], '#3a2a18', 1.5); txt(c, 'BALANCE DUE', 44, 290, `bold 20px ${SERIF}`, '#2a2018'); txt(c, '$180.00', w - 44, 290, `bold 22px ${SERIF}`, '#2a2018', 'right');
}

export function programme(c, w, h) {
  fill(c, '#e8dcc0', 0, 0, w, h); fill(c, '#7a1a14', 0, 0, 150, h);
  for (let i = 0; i < 8; i++) { c.strokeStyle = '#e8d8b0'; c.lineWidth = 3; c.beginPath(); c.arc(60, 170, 30 + i * 12, 3.5, 5.8); c.stroke(); }
  txt(c, 'DANCE QUINTET', 310, 60, `bold 30px ${SERIF}`, '#3a1a10', 'center'); txt(c, 'Cycle: “My Recurring Lower Back”', 310, 96, `italic 19px ${SERIF}`, '#3a1a10', 'center');
  ['I.  The Lease', 'II.  Ductwork', 'III.  I Am the Wind', 'IV.  Security Deposit', 'V.  Repose'].forEach((s, i) => txt(c, s, 190, 145 + i * 28, `19px ${SERIF}`, '#2a1a10'));
  txt(c, 'Conceived & danced by Marty', 310, 298, `italic 15px ${SERIF}`, '#6a3a20', 'center');
}

// Evidence cards for the deduction in the van.
export const CLUES = {
  tears: ['The tears', '#3a6aa0'], hire: ['Hiring me', '#a06a20'], money: ['Her mother’s money', '#3a8a50'], allow: ['The allowance', '#8a3a8a'],
  ask: ['Never asked for it back', '#a03a30'], empty: ['An empty case', '#555555'], toe: ['The toe', '#2a9a50'], car: ['My car', '#6a7a50'], ferret: ['The marmot', '#8a7050'],
};
export function clueIcon(c, k, x, y, s = 1) {
  c.save(); c.translate(x, y); c.scale(s, s); const W = '#f6ecd8';
  if (k === 'tears') { c.fillStyle = W; c.beginPath(); c.moveTo(0, -30); c.quadraticCurveTo(26, 6, 14, 20); c.arc(0, 10, 17, 0.6, 2.5); c.quadraticCurveTo(-26, 6, 0, -30); c.fill(); }
  else if (k === 'hire') { circ(c, 0, -12, 12, W); c.fillStyle = W; c.beginPath(); c.arc(0, 28, 24, Math.PI, 0); c.fill(); fill(c, '#222', -11, -16, 22, 6); }
  else if (k === 'money' || k === 'allow') { txt(c, k === 'money' ? '$$$' : '¢', 0, 14, `900 ${k === 'money' ? 36 : 54}px ${SERIF}`, W, 'center'); }
  else if (k === 'ask' || k === 'empty') { c.strokeStyle = W; c.lineWidth = 5; c.strokeRect(-26, -14, 52, 36); c.strokeRect(-10, -24, 20, 10); if (k === 'ask') txt(c, '?', 0, 16, `900 30px ${SANS}`, W, 'center'); }
  else if (k === 'toe') { c.fillStyle = W; c.beginPath(); c.ellipse(0, 4, 13, 24, 0, 0, 7); c.fill(); fill(c, '#20d060', -8, -16, 16, 12); }
  else if (k === 'car') { fill(c, W, -30, -4, 60, 16); fill(c, W, -16, -18, 30, 16); circ(c, -16, 14, 8, '#222'); circ(c, 16, 14, 8, '#222'); }
  else { c.fillStyle = W; c.beginPath(); c.ellipse(-4, 6, 26, 11, 0, 0, 7); c.fill(); circ(c, 22, -2, 10, W); line(c, [[-28, 6], [-40, -6]], W, 6); }
  c.restore();
}
