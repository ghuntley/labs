// Things to read, painted with the 2D canvas. Only called in the browser.
const HAND = '"Bradley Hand","Segoe Print","Comic Sans MS",cursive', TYPE = '"Courier New",Courier,monospace', SANS = 'Impact,"Arial Narrow",Arial,sans-serif';
const rnd = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
function paper(x, w, h, c = '#f1ead2', seed = 3) {
  x.fillStyle = c; x.fillRect(0, 0, w, h); const r = rnd(seed);
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(120,90,40,${r() * 0.05})`; x.beginPath(); x.arc(r() * w, r() * h, r() * 30, 0, 7); x.fill(); }
  const g = x.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(90,60,20,.25)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
}
const text = (x, s, X, Y, font, c = '#222', al = 'left') => { x.font = font; x.fillStyle = c; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(s, X, Y); };

export function standings(x, w, h) {
  paper(x, w, h);
  text(x, 'TUESDAY MIXED LEAGUE', w / 2, 30, `bold 28px ${SANS}`, '#1c2a5a', 'center'); text(x, 'STANDINGS', w / 2, 60, `bold 16px ${TYPE}`, '#b02a20', 'center');
  [['Gutter Snipes', '31-9'], ['Los Amigos', '29-11'], ['Pin Pals', '24-16'], ['Split Happens', '20-20'], ['The Roll Models', '17-23'], ['Alley Cats', '12-28'], ['Team Sobchak', '4-36']].forEach(([a, b], i) => {
    text(x, `${i + 1}. ${a}`, 60, 92 + i * 32, `bold 20px ${TYPE}`); text(x, b, w - 60, 92 + i * 32, `bold 20px ${TYPE}`, '#222', 'right');
  });
  x.strokeStyle = '#c8281e'; x.lineWidth = 3; x.beginPath(); x.ellipse(w / 2, 284, w / 2 - 40, 18, 0.01, 0, 6.6); x.stroke();
}

export function tab(x, w, h) {
  paper(x, w, h, '#f6f1e0', 9);
  text(x, 'STARLITE LANES · BAR TAB', w / 2, 30, `bold 22px ${TYPE}`, '#7a1c14', 'center');
  text(x, 'Name: The Dude', 40, 70, `22px ${HAND}`, '#1a2a7a');
  for (let i = 0; i < 14; i++) {
    const X = 50 + (i % 7) * 56, Y = 110 + Math.floor(i / 7) * 60; x.strokeStyle = '#1a2a7a'; x.lineWidth = 3;
    for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(X + k * 9, Y); x.lineTo(X + k * 9 + 2, Y + 36); x.stroke(); }
    x.beginPath(); x.moveTo(X - 6, Y + 30); x.lineTo(X + 36, Y + 6); x.stroke();
  }
  text(x, 'Carried over from 1987', 40, 250, `20px ${HAND}`, '#1a2a7a'); text(x, 'PAY SOMETHING', w - 40, 285, `bold 24px ${HAND}`, '#c8281e', 'right');
}

export function bracket(x, w, h, v, d = {}) {
  const day = d.day || '';
  paper(x, w, h, '#f4efe0', 5);
  text(x, 'LEAGUE TOURNAMENT', w / 2, 28, `bold 28px ${SANS}`, '#1c2a5a', 'center');
  const names = ['Sobchak / Lebowski / K.', 'Smokey’s Cavaliers', 'Quintana / O’Brien', 'Gutter Snipes'];
  x.strokeStyle = '#333'; x.lineWidth = 2;
  names.forEach((n, i) => { const Y = 90 + i * 60; x.beginPath(); x.moveTo(20, Y + 12); x.lineTo(230, Y + 12); x.stroke(); text(x, n, 26, Y, `bold 16px ${TYPE}`, i === 1 ? '#999' : '#222'); if (i === 1) { x.beginPath(); x.moveTo(24, Y); x.lineTo(200, Y); x.stroke(); } });
  for (const Y of [102, 222]) { x.beginPath(); x.moveTo(230, Y); x.lineTo(250, Y); x.lineTo(250, Y + 60); x.lineTo(230, Y + 60); x.moveTo(250, Y + 30); x.lineTo(460, Y + 30); x.stroke(); }
  text(x, 'Team Sobchak', 258, 118, `bold 20px ${HAND}`, '#1a2a7a'); text(x, 'Quintana / O’Brien', 258, 238, `bold 20px ${HAND}`, '#7a2a9a');
  x.beginPath(); x.moveTo(460, 132); x.lineTo(460, 252); x.stroke();
  text(x, 'SEMIFINAL', 355, 180, `bold 16px ${TYPE}`, '#b02a20', 'center');
  if (day) text(x, day, 355, 204, `bold 24px ${HAND}`, '#c8281e', 'center');
}

// The score sheet in dispute. v: 0..1 pencil position from 8 (left) to 0 (right).
export function sheet(x, w, h, v = 0.5, mark) {
  paper(x, w, h, '#efe9c4', 11);
  x.strokeStyle = '#5a6ea0'; x.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(150 + i * 80, 50); x.lineTo(150 + i * 80, 290); x.stroke(); }
  for (let j = 0; j <= 4; j++) { x.beginPath(); x.moveTo(10, 50 + j * 60); x.lineTo(470, 50 + j * 60); x.stroke(); }
  ['7', '8', '9', '10'].forEach((n, i) => text(x, n, 190 + i * 80, 30, `bold 20px ${TYPE}`, '#5a6ea0', 'center'));
  const rows = [['Donny', 'X', 'X', 'X'], ['Walter', '9/', 'X', '8-'], ['Dude', '7/', 'X', '9-'], ['Smokey', 'X', '8/', '']];
  rows.forEach((r, j) => { text(x, r[0], 20, 80 + j * 60, `bold 24px ${HAND}`, '#333'); r.slice(1).forEach((m, i) => text(x, m, 190 + i * 80, 80 + j * 60, `bold 28px ${HAND}`, '#333', 'center')); });
  x.fillStyle = 'rgba(232,169,44,.3)'; x.fillRect(310, 230, 80, 60);
  if (mark !== undefined) { text(x, String(mark), 350, 260, `bold 40px ${HAND}`, '#c8281e', 'center'); return; }
  const k = Math.max(0, Math.min(1, v));
  text(x, '8', 328, 260, `bold 34px ${HAND}`, `rgba(40,110,110,${1 - k * 0.8})`, 'center'); text(x, '0', 372, 260, `bold 34px ${HAND}`, `rgba(200,60,30,${0.2 + k * 0.8})`, 'center');
  pencil(x, 328 + k * 44, 272);
}
function pencil(x, X, Y) {
  x.save(); x.translate(X, Y); x.rotate(-0.9);
  x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(14, 10, 200, 14);
  x.fillStyle = '#e0a820'; x.fillRect(24, -7, 200, 14); x.fillStyle = '#c89018'; x.fillRect(24, 2, 200, 5);
  x.fillStyle = '#d8b088'; x.beginPath(); x.moveTo(0, 0); x.lineTo(24, -7); x.lineTo(24, 7); x.fill();
  x.fillStyle = '#222'; x.beginPath(); x.moveTo(0, 0); x.lineTo(8, -2.5); x.lineTo(8, 2.5); x.fill(); x.restore();
}
// A big zero drawn stroke by stroke.
export function zero(x, w, h, v) {
  sheet(x, w, h, 1, '');
  const cx = 350, cy = 260, n = Math.floor(v * 60);
  x.strokeStyle = '#222'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath();
  let px = cx, py = cy - 22;
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / 60 * Math.PI * 2.3; px = cx + Math.cos(a) * 16; py = cy + Math.sin(a) * 22; i ? x.lineTo(px, py) : x.moveTo(px, py); }
  x.stroke(); pencil(x, px, py);
}
export function strikeMark(x, w, h, v) {
  paper(x, w, h, '#efe9c4', 4);
  x.strokeStyle = '#5a6ea0'; x.lineWidth = 3; x.strokeRect(140, 70, 200, 200);
  text(x, 'DONNY', 240, 40, `bold 30px ${HAND}`, '#333', 'center');
  const a = Math.min(1, v * 2), b = Math.max(0, v * 2 - 1);
  x.strokeStyle = '#222'; x.lineWidth = 12; x.lineCap = 'round';
  let px = 180 + 120 * a, py = 110 + 120 * a;
  x.beginPath(); x.moveTo(180, 110); x.lineTo(px, py); x.stroke();
  if (b > 0) { px = 300 - 120 * b; py = 110 + 120 * b; x.beginPath(); x.moveTo(300, 110); x.lineTo(px, py); x.stroke(); }
  pencil(x, px, py);
}

export function beeper(x, w, h) {
  x.fillStyle = '#1c1c1e'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#9aa878'; x.fillRect(50, 60, w - 100, 130);
  text(x, '555-0199', w / 2, 112, `bold 64px ${TYPE}`, '#1e2414', 'center'); text(x, 'LEBOWSKI RESIDENCE', w / 2, 165, `bold 20px ${TYPE}`, '#1e2414', 'center');
  ['#555', '#a02020', '#555'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(150 + i * 90, 250, 22, 0, 7); x.fill(); });
}

// The police report fills in as the Dude answers. v: number of fields filled.
export function report(x, w, h, v = 9, d = {}) {
  paper(x, w, h, '#f3f1e8', 21);
  text(x, 'STOLEN VEHICLE REPORT', w / 2, 26, `bold 24px ${TYPE}`, '#1a1a40', 'center');
  const rows = [['MAKE', 'Ford Gran Torino'], ['COLOR', 'Green-ish / rust'], ['CONTENTS', 'Tape deck, cassettes'], ['', d.contents || 'Briefcase (papers)'], ['OCCUPATION', 'None'], ['OTHER', 'Rug (separate)'], ['RUG STATUS', 'Recovered-ish']];
  rows.forEach(([a, b], i) => {
    const Y = 66 + i * 36; text(x, a, 24, Y, `bold 15px ${TYPE}`, '#444');
    x.strokeStyle = '#999'; x.lineWidth = 1; x.beginPath(); x.moveTo(150, Y + 13); x.lineTo(w - 24, Y + 13); x.stroke();
    if (i < v) text(x, b, 158, Y, `21px ${HAND}`, i === 6 ? '#b02a20' : '#1a2a7a');
  });
}

export function wallet(x, w, h, v = 0) {
  x.fillStyle = '#3e2a1c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#a08060'; x.setLineDash([6, 5]); x.lineWidth = 2; x.strokeRect(12, 12, w - 24, h - 24); x.setLineDash([]);
  const n = Math.round(v * 7);
  for (let i = 0; i < Math.min(4, n); i++) { x.save(); x.translate(150 + i * 14, 150 + i * 12); x.rotate(-0.2 + i * 0.12); x.fillStyle = '#b9c4a4'; x.fillRect(-110, -48, 220, 96); x.strokeStyle = '#4a6a44'; x.lineWidth = 4; x.strokeRect(-100, -38, 200, 76); text(x, '$1', 0, 0, `bold 40px ${TYPE}`, '#3a5a34', 'center'); x.restore(); }
  [[0.25, 30, '#c8c8c8'], [0.25, 30, '#c8c8c8'], [0.3, 26, '#b8b8b8']].forEach(([c, r, col], i) => { if (n > 4 + i) { x.fillStyle = col; x.beginPath(); x.arc(370 + (i % 2) * 40, 100 + i * 60, r, 0, 7); x.fill(); text(x, `${c * 100}¢`, 370 + (i % 2) * 40, 100 + i * 60, `bold 16px ${TYPE}`, '#444', 'center'); } });
  const tot = [0, 1, 2, 3, 4, 4.25, 4.5, 4.8][n];
  text(x, `$${tot.toFixed(2)}`, w - 30, h - 36, `bold 30px ${TYPE}`, '#f0d890', 'right');
}

export function banned(x, w, h) {
  paper(x, w, h, '#f2e6c8', 8);
  text(x, 'NOTICE TO ALL LEAGUES', w / 2, 34, `bold 28px ${SANS}`, '#b02a20', 'center');
  x.fillStyle = '#6a3a9a'; x.fillRect(40, 70, 120, 150); x.fillStyle = '#c89878'; x.beginPath(); x.arc(100, 130, 36, 0, 7); x.fill(); x.fillStyle = '#1a1210'; x.fillRect(64, 92, 72, 22); x.fillRect(86, 146, 28, 6);
  ['J. QUINTANA', 'Sandbagger.', 'Hustler.', 'Banned valley-wide.', 'Do not accept side bets.'].forEach((s, i) => text(x, s, 180, 90 + i * 32, `${i ? '' : 'bold '}20px ${TYPE}`));
  text(x, 'Must announce himself to every team.', w / 2, 270, `bold 18px ${TYPE}`, '#b02a20', 'center');
}

export function sarsa(x, w, h) {
  x.fillStyle = '#4a2410'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8d8b0'; x.fillRect(60, 40, w - 120, h - 80);
  x.strokeStyle = '#8a2a20'; x.lineWidth = 5; x.strokeRect(72, 52, w - 144, h - 104);
  text(x, 'Prairie Rose', w / 2, 120, `italic bold 48px Georgia,serif`, '#8a2a20', 'center'); text(x, 'SARSAPARILLA', w / 2, 180, `bold 30px ${SANS}`, '#3a2410', 'center'); text(x, 'Old-fashioned · Since 1904', w / 2, 225, `18px Georgia,serif`, '#3a2410', 'center');
}

export function oil(x, w, h) {
  const r = rnd(17);
  for (let i = 0; i < 26; i++) {
    const a = r() * 7, d = r() * w * 0.22, X = w / 2 + Math.cos(a) * d, Y = h / 2 + Math.sin(a) * d * 1.3, R = w * (0.08 + r() * 0.16);
    const g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, 'rgba(8,6,6,.75)'); g.addColorStop(0.6, 'rgba(12,10,10,.5)'); g.addColorStop(1, 'rgba(12,10,10,0)');
    x.fillStyle = g; x.fillRect(X - R, Y - R, R * 2, R * 2);
  }
  for (let i = 0; i < 7; i++) { x.strokeStyle = `hsla(${i * 50},70%,55%,.12)`; x.lineWidth = 3; x.beginPath(); x.ellipse(w * 0.52, h * 0.48, w * (0.05 + i * 0.02), h * (0.04 + i * 0.017), 0.4, 0, 7); x.stroke(); }
  for (let i = 0; i < 30; i++) { x.fillStyle = 'rgba(8,6,6,.7)'; x.beginPath(); x.arc(w * (0.2 + r() * 0.6), h * (0.15 + r() * 0.7), 1 + r() * 3, 0, 7); x.fill(); }
}
// Painted lines of an empty bay, open toward the top.
export function bay(x, w, h) {
  const r = rnd(5); x.fillStyle = 'rgba(215,210,195,.85)';
  for (const X of [2, w - 12]) for (let y = 0; y < h; y += 8) { x.globalAlpha = 0.55 + r() * 0.45; x.fillRect(X, y, 10, 8); }
  x.globalAlpha = 1;
}
export function tow(x, w, h) {
  x.fillStyle = '#f2f0e8'; x.fillRect(0, 0, w, h); x.fillStyle = '#c0201a'; x.fillRect(0, 0, w, h * 0.3);
  text(x, 'TOW AWAY', w / 2, h * 0.15, `bold ${w * 0.17}px ${SANS}`, '#fff', 'center');
  ['LOADING ZONE', 'ONLY', '15 MINUTES', 'VIOLATORS TOWED', 'AT OWNER’S EXPENSE'].forEach((s, i) => text(x, s, w / 2, h * (0.4 + i * 0.12), `bold ${w * (i < 3 ? 0.1 : 0.075)}px Arial,sans-serif`, i < 3 ? '#c0201a' : '#222', 'center'));
}
export function schedule(x, w, h, v, d = {}) {
  paper(x, w, h, '#fbf6e6', 13);
  text(x, 'TOURNAMENT SCHEDULE', w / 2, 34, `bold 30px ${SANS}`, '#1c2a5a', 'center');
  text(x, 'SEMIFINAL ROUND', w / 2, 74, `bold 18px ${TYPE}`, '#444', 'center');
  text(x, 'Sobchak / Lebowski / K.', w / 2, 120, `bold 22px ${TYPE}`, '#222', 'center'); text(x, 'versus', w / 2, 150, `italic 18px Georgia,serif`, '#444', 'center');
  text(x, 'Quintana / O’Brien', w / 2, 180, `bold 22px ${TYPE}`, '#222', 'center');
  text(x, 'SATURDAY 8 PM', w / 2, 245, `bold 44px ${SANS}`, '#c0201a', 'center');
  if (d.moved) {
    x.strokeStyle = '#1a2a7a'; x.lineWidth = 6; x.beginPath(); x.moveTo(90, 255); x.lineTo(w - 90, 235); x.moveTo(100, 232); x.lineTo(w - 100, 258); x.stroke();
    x.save(); x.translate(w / 2, 292); x.rotate(-0.04); text(x, 'WEDNESDAY!!', 0, 0, `bold 38px ${HAND}`, '#1a2a7a', 'center'); x.restore();
  } else text(x, 'No changes without written approval.', w / 2, 295, `14px ${TYPE}`, '#666', 'center');
}
