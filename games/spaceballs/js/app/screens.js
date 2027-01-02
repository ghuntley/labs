// Inset monitors any scene may show with g.screen({ kind }).
const FONT = '"Arial Black", Impact, system-ui, sans-serif', MONO = 'ui-monospace, Menlo, Consolas, monospace';
const hash = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

function bg(c, w, h, col = '#04080c') { c.fillStyle = col; c.fillRect(0, 0, w, h); }
function lines(c, w, h, a = 0.18) { c.fillStyle = `rgba(0,0,0,${a})`; for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 2); }
function label(c, t, x, y, s = 20, col = '#7fe0ff', al = 'center', f = MONO) { c.font = `700 ${s}px ${f}`; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(t, x, y); }
function noise(c, w, h, t, n = 500, a = 0.5) { const k = Math.floor(t * 24); for (let i = 0; i < n; i++) { const v = hash(i + k * 7.3) * 255 | 0; c.fillStyle = `rgba(${v},${v},${v},${a})`; c.fillRect(hash(i * 3.1 + k) * w, hash(i * 5.7 + k) * h, 6, 3); } }
function globe(c, x, y, r, t, air = 1) {
  const g = c.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, '#8fd0ff'); g.addColorStop(0.6, '#2a6ab8'); g.addColorStop(1, '#0a1a40');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  c.save(); c.clip(); c.fillStyle = 'rgba(90,170,90,.75)';
  for (let i = 0; i < 9; i++) { const u = ((hash(i) + t * 0.03) % 1.4) - 0.2; c.beginPath(); c.ellipse(x - r + u * r * 2, y + (hash(i + 9) - 0.5) * r * 1.5, r * (0.15 + hash(i + 3) * 0.25), r * 0.12, hash(i) * 3, 0, 7); c.fill(); }
  c.restore();
  if (air > 0) { c.strokeStyle = `rgba(120,220,255,${0.7 * air})`; c.lineWidth = 3; c.setLineDash([8, 6]); c.lineDashOffset = -t * 20; c.beginPath(); c.arc(x, y, r * 1.14, 0, 7); c.stroke(); c.setLineDash([]); }
}
function shipIcon(c, x, y, s, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x - s, y); c.lineTo(x - s * 0.5, y - s * 0.18); c.lineTo(x + s, y - s * 0.22); c.lineTo(x + s, y + s * 0.22); c.lineTo(x - s * 0.5, y + s * 0.18); c.fill(); }
function frame(c, w, h, col) { c.strokeStyle = col; c.lineWidth = 3; c.strokeRect(8, 8, w - 16, h - 16); }

export const screens = {
  radar(c, w, h, S, g) {
    const t = g.time; bg(c, w, h);
    if (S.mode === 'planet') { globe(c, w / 2, h / 2 + 8, h * 0.3, t); label(c, 'MISTER RADAR', w / 2, 30, 22); label(c, 'DRUIDIA · AIR: PLENTY', w / 2, h - 26, 16, '#8f8'); frame(c, w, h, '#2a6a8a'); }
    else if (S.mode === 'chase') {
      c.strokeStyle = '#ff8a20'; c.lineWidth = 6; c.setLineDash([14, 10]); c.beginPath(); c.ellipse(w / 2, h / 2, w * 0.45, h * 0.42, 0, 0, 7); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#ff6a10'; c.beginPath(); c.moveTo(w * 0.2, h * 0.25); c.arc(w * 0.2, h * 0.25, 150, (t * 2) % 6.28, (t * 2) % 6.28 + 0.4); c.globalAlpha = 0.35; c.fill(); c.globalAlpha = 1;
      const k = (t * 0.05) % 1; shipIcon(c, w * (0.75 - k * 0.2), h * 0.55, 60, '#bfe8ff'); c.fillStyle = '#fff'; c.fillRect(w * 0.25, h * 0.53, 16, 8);
      label(c, 'HERS', w * 0.27, h * 0.66, 16, '#fff'); label(c, 'OURS', w * (0.75 - k * 0.2), h * 0.7, 16, '#bfe8ff');
    } else {
      c.strokeStyle = '#40c0ff'; c.lineWidth = 2; c.beginPath(); for (let x = 20; x < w - 20; x += 6) c.lineTo(x, h / 2 + Math.sin(x * 0.05 + t * 9) * 30 * hash(Math.floor(t * 8) + x)); c.stroke();
      noise(c, w, h, t, 700, 0.45); label(c, 'NO SIGNAL', w / 2, 40, 24, '#ff6050');
    }
    if (S.jam) {
      S.k = Math.min(1, (S.k || 0) + 0.012); c.fillStyle = 'rgba(150,10,40,.92)'; c.fillRect(0, 0, w, 30 + S.k * 40);
      for (let i = 0; i < 16; i++) { const x = (i + 0.5) * w / 16, l = 40 + S.k * (60 + hash(i) * 200); c.fillRect(x - 12, 0, 24, l); c.beginPath(); c.arc(x, l, 14, 0, 7); c.fill(); }
      c.fillStyle = 'rgba(255,150,170,.35)'; for (let i = 0; i < 16; i++) c.fillRect((i + 0.5) * w / 16 - 6, 10, 4, 30 + S.k * 60 * hash(i));
    }
    lines(c, w, h);
  },
  scope(c, w, h, S, g) {
    bg(c, w, h, '#061006'); const x = w / 2 + Math.sin(g.time * 2.3) * 20, y = h / 2 + Math.cos(g.time * 1.7) * 12;
    c.strokeStyle = '#6f8'; c.lineWidth = 2; for (const r of [40, 80, 120]) { c.beginPath(); c.arc(w / 2, h / 2, r, 0, 7); c.stroke(); }
    c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
    c.fillStyle = '#cfd'; c.beginPath(); c.ellipse(x, y, 34, 22, 0.3, 0, 7); c.fill(); c.fillRect(x - 4, y, 8, 40);
    label(c, 'PAYLOAD: RASPBERRY', w / 2, h - 22, 18, '#ff6080'); lines(c, w, h);
  },
  crack(c, w, h) {
    bg(c, w, h, '#101014'); c.strokeStyle = 'rgba(220,240,255,.8)'; c.lineWidth = 2;
    for (let i = 0; i < 14; i++) { let a = i / 14 * 6.28, x = w / 2, y = h / 2; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 6; j++) { a += (hash(i * 9 + j) - 0.5) * 0.6; x += Math.cos(a) * 45; y += Math.sin(a) * 45; c.lineTo(x, y); } c.stroke(); }
    for (const r of [30, 70, 120]) { c.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * 6.28, q = r * (0.8 + hash(i + r) * 0.4); c.lineTo(w / 2 + Math.cos(a) * q, h / 2 + Math.sin(a) * q); } c.stroke(); }
    label(c, 'CAMERA 2: OUT OF ORDER', w / 2, h - 24, 18, '#ffc93c');
  },
  speed(c, w, h, S, g) {
    bg(c, w, h, '#0a0a0a');
    [['LIGHT SPEED', '#30d060'], ['RIDICULOUS SPEED', '#ffa020'], ['LUDICROUS SPEED', '#ff3020']].forEach(([t, col], i) => {
      const on = S.level > i, y = 30 + i * 85, blink = i === 2 && on && Math.sin(g.time * 20) > 0;
      c.fillStyle = on ? col : '#222'; c.globalAlpha = blink ? 0.6 : 1; c.fillRect(30, y, w - 60, 70); c.globalAlpha = 1; label(c, t, w / 2, y + 36, 30, on ? '#fff' : '#555', 'center', FONT);
    });
  },
  plaid(c, w, h, S, g) {
    bg(c, w, h, '#200'); const o = (g.time * 400) % 80, cols = ['#c01818', '#187a30', '#d8b020', '#183080'];
    for (let i = -1; i < 8; i++) { c.globalAlpha = 0.7; c.fillStyle = cols[(i + 4) % 4]; c.fillRect(i * 80 - o, 0, 44, h); c.fillRect(0, i * 80 - o, w, 44); }
    c.globalAlpha = 1; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, h / 2 - 30, w, 60); label(c, 'PLAID', w / 2, h / 2, 44, '#fff', 'center', FONT);
  },
  fuel(c, w, h, S, g) {
    bg(c, w, h, '#1a120c'); const x = w / 2, y = h * 0.72, r = 150;
    c.strokeStyle = '#e8dcc0'; c.lineWidth = 6; c.beginPath(); c.arc(x, y, r, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    label(c, 'E', x - 130, y - 10, 36, '#ff4030'); label(c, 'F', x + 130, y - 10, 36, '#e8dcc0'); label(c, 'FUEL', x, y + 40, 24, '#e8dcc0');
    const a = Math.PI * 1.12 + Math.sin(g.time * 30) * 0.02; c.strokeStyle = '#ff4030'; c.lineWidth = 6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * (r - 10), y + Math.sin(a) * (r - 10)); c.stroke();
    c.fillStyle = '#e8dcc0'; c.beginPath(); c.arc(x, y, 12, 0, 7); c.fill();
  },
  // A videotape being wound: S.v 0..1, S.dir, S.caption.
  tape(c, w, h, S, g) {
    const t = g.time, v = S.v || 0; bg(c, w, h, '#0c1030');
    const cols = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
    if (v < 0.08) cols.forEach((k, i) => { c.fillStyle = k; c.fillRect(i * w / 7, 0, w / 7 + 1, h); });
    else {
      const sky = ['#05060c', '#3a6ab0', '#20242c', '#c8a070', '#101830', '#402060'][Math.floor(v * 12) % 6]; bg(c, w, h, sky);
      for (let i = 0; i < 40; i++) { c.fillStyle = '#fff'; c.fillRect(hash(i + Math.floor(v * 20)) * w, hash(i * 3) * h * 0.6, 2, 2); }
      shipIcon(c, ((v * 3000) % (w + 200)) - 100, h * 0.4, 70, '#9098a0');
      for (let i = 0; i < 3; i++) { const x = w * (0.3 + i * 0.2) + Math.sin(v * 200 + i) * 20; c.fillStyle = ['#111', '#888', '#c8a878'][i]; c.fillRect(x - 18, h * 0.6, 36, 90); c.beginPath(); c.arc(x, h * 0.6 - 10, i ? 16 : 28, 0, 7); c.fill(); }
    }
    if (Math.abs(S.dir || 0) > 0.1) { noise(c, w, h, t, 300, 0.5); c.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 3; i++) c.fillRect(0, ((t * 300 + i * 100) % h), w, 14); }
    label(c, S.dir > 0.1 ? '▶▶ FF' : S.dir < -0.1 ? '◀◀ REW' : '❚❚ PAUSE', 20, 28, 24, '#fff', 'left');
    const s = Math.floor(v * 5700); label(c, `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`, w - 20, h - 26, 22, '#fff', 'right');
    if (S.caption) label(c, S.caption, 20, h - 26, 18, '#ffc93c', 'left');
    lines(c, w, h, 0.3);
  },
  // A readout: S.title, S.rows [[k, v]], S.v bar, S.color.
  readout(c, w, h, S, g) {
    const col = S.color || '#7fe0ff'; bg(c, w, h); frame(c, w, h, col);
    label(c, S.title || '', w / 2, 44, 26, col, 'center', FONT);
    (S.rows || []).forEach((r, i) => { const y = 100 + i * 40; if (Array.isArray(r)) { label(c, r[0], 36, y, 20, '#9ab', 'left'); label(c, String(r[1]), w - 36, y, 22, '#fff', 'right'); } else label(c, r, w / 2, y, 22, '#fff'); });
    if (S.v !== undefined) { c.strokeStyle = col; c.lineWidth = 2; c.strokeRect(36, h - 60, w - 72, 26); c.fillStyle = col; c.fillRect(40, h - 56, (w - 80) * Math.max(0, Math.min(1, S.v)), 18); }
    if (S.blink && Math.sin(g.time * 8) > 0) { c.fillStyle = 'rgba(255,0,0,.15)'; c.fillRect(0, 0, w, h); }
    lines(c, w, h);
  },
  // A big single message, like a sign.
  card(c, w, h, S, g) {
    bg(c, w, h, S.bg || '#111'); frame(c, w, h, S.fg || '#ffc93c');
    const L = [].concat(S.lines || S.msg || ''); L.forEach((l, i) => { let s = i ? 24 : 40; c.font = `700 ${s}px ${FONT}`; const m = c.measureText(l).width; if (m > w - 50) s *= (w - 50) / m; label(c, l, w / 2, h / 2 + (i - (L.length - 1) / 2) * 52, s, S.fg || '#ffc93c', 'center', FONT); });
    if (S.blink && Math.sin(g.time * 8) > 0) { c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(0, 0, w, h); }
  },
  // An x-ray sweep across Mega Maid's skull.
  xray(c, w, h, S, g) {
    bg(c, w, h, '#020c14'); const v = S.v ?? 0.5; c.strokeStyle = '#3ac'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(w / 2, h / 2, 150, 130, 0, 0, 7); c.stroke();
    for (let i = 0; i < 6; i++) { c.strokeRect(w / 2 - 110, 60 + i * 32, 220, 26); }
    c.fillStyle = 'rgba(80,200,255,.25)'; c.fillRect(w / 2 - 110, 60 + v * 160, 220, 26);
    const near = Math.abs(v - (S.at ?? 0.7)) < 0.08; if (near || S.found) { c.fillStyle = Math.sin(g.time * 12) > 0 ? '#f33' : '#a00'; c.beginPath(); c.arc(w / 2, 73 + (S.at ?? 0.7) * 160, 11, 0, 7); c.fill(); }
    label(c, S.caption || 'SCANNING', w / 2, h - 16, 18, near ? '#f66' : '#7fe0ff'); lines(c, w, h);
  },
  // The embarrassing childhood photo.
  photo(c, w, h) {
    bg(c, w, h, '#e8dcc0'); c.fillStyle = '#8aa0b8'; c.fillRect(110, 20, 260, 230);
    c.fillStyle = '#3a2418'; c.beginPath(); c.arc(240, 120, 80, 0, 7); c.fill(); c.fillRect(160, 120, 160, 110);
    c.fillStyle = '#f0c8a8'; c.beginPath(); c.ellipse(240, 135, 52, 64, 0, 0, 7); c.fill();
    c.fillStyle = '#222'; c.fillRect(212, 118, 12, 8); c.fillRect(256, 118, 12, 8); c.fillRect(225, 178, 30, 4);
    c.fillStyle = '#e0a888'; c.strokeStyle = '#a06848'; c.lineWidth = 3; c.beginPath(); c.ellipse(244, 148, 24, 26, 0, 0, 7); c.fill(); c.stroke();
    label(c, 'BEFORE', w / 2, 275, 26, '#802020', 'center', FONT);
  },
  shield(c, w, h, S, g) { bg(c, w, h); globe(c, w / 2, h / 2, 90, g.time, S.air ?? 1); label(c, S.caption || 'AIR SHIELD', w / 2, 26, 20, S.color || '#7fe0ff'); if (S.code !== undefined) label(c, S.code, w / 2, h - 24, 28, '#ffc93c'); lines(c, w, h); },
  news(c, w, h, S, g) {
    bg(c, w, h, '#10204a'); c.fillStyle = '#c01818'; c.fillRect(0, h - 80, w, 44); label(c, S.msg || 'BREAKING NEWS', w / 2, h - 58, 24, '#fff', 'center', FONT);
    c.fillStyle = '#fff'; c.fillRect(0, h - 36, w, 36); label(c, S.ticker || 'Local mob boss eaten · Weather: breathable · More at eleven', w - ((g.time * 80) % (w + 700)), h - 18, 18, '#111', 'left');
    c.fillStyle = '#e8a040'; c.beginPath(); c.arc(w / 2, 110, 70, 0, 7); c.fill(); c.fillStyle = '#b02010'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(w / 2 + Math.cos(i * 2.4) * 40 * hash(i + 1) * 1.4, 110 + Math.sin(i * 2.4) * 50 * hash(i + 2), 11, 0, 7); c.fill(); }
    lines(c, w, h);
  },
};
