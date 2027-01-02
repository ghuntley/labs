// 2D overlays painted by the HUD. These run only in the browser but hold no browser state at import.
const mono = (c, px, w = '') => { c.font = `${w} ${Math.round(px)}px ui-monospace, Menlo, Consolas, "Courier New", monospace`; };
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const GREEN = '#4dff88';
function glow(c, col = GREEN, b = 10) { c.fillStyle = c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = b; }
function scan(c, w, h, a = 0.18) { c.shadowBlur = 0; c.fillStyle = `rgba(0,0,0,${a})`; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1); }
function vignette(c, w, h, a = 0.7) { const g = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); c.shadowBlur = 0; c.fillStyle = g; c.fillRect(0, 0, w, h); }
const since = (s, g) => g.realTime - s.t0;

function rain(c, w, h, t, a = 0.5, cell = 18) {
  mono(c, cell * 0.9); c.textAlign = 'center'; c.shadowBlur = 0;
  const cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
  for (let i = 0; i < cols; i++) {
    const sp = 6 + hash(i) * 14, head = (t * sp + hash(i + 99) * 60) % (rows + 24);
    for (let k = 0; k < 16; k++) {
      const r = Math.floor(head) - k; if (r < 0 || r > rows) continue;
      c.fillStyle = k === 0 ? `rgba(210,255,220,${a})` : `rgba(60,255,120,${a * (1 - k / 16)})`;
      c.fillText(String.fromCharCode(0x30a0 + Math.floor(hash(i * 31 + r * 7 + Math.floor(t * 4 + hash(r) * 9)) * 90)), i * cell + cell / 2, r * cell);
    }
  }
}

// Vital signs. s.mode: 'beat' | 'flat' | 'weak'; s.bpm
export function ecg(c, w, h, s, g) {
  const t = since(s, g), full = s.full !== false;
  const X = full ? 0 : w * 0.62, Y = full ? 0 : h * 0.08, W = full ? w : w * 0.34, H = full ? h : h * 0.26;
  c.fillStyle = full ? '#020604' : 'rgba(2,10,6,0.75)'; c.fillRect(X, Y, W, H);
  c.strokeStyle = 'rgba(60,255,120,0.12)'; c.lineWidth = 1; c.beginPath();
  for (let x = 0; x < W; x += H / 12) { c.moveTo(X + x, Y); c.lineTo(X + x, Y + H); } for (let y = 0; y < H; y += H / 12) { c.moveTo(X, Y + y); c.lineTo(X + W, Y + y); } c.stroke();
  const flat = s.mode === 'flat', col = flat ? '#ff5a48' : GREEN, per = 60 / (s.bpm || 72), sweep = 3;
  const wave = tt => {
    if (flat || (s.from !== undefined && tt < s.from)) return (hash(Math.floor(tt * 60)) - 0.5) * 0.01;
    const u = ((tt - (s.from || 0)) % per) / per, G = (m, k, a) => a * Math.exp(-(((u - m) / k) ** 2));
    return (G(0.1, 0.025, 0.12) + G(0.2, 0.008, -0.15) + G(0.22, 0.01, 1) + G(0.245, 0.01, -0.3) + G(0.42, 0.04, 0.25)) * (s.amp ?? 1);
  };
  glow(c, col, 12); c.lineWidth = Math.max(2, H / 160); c.beginPath();
  const head = (t % sweep) / sweep, N = 300;
  for (let i = 0; i <= N; i++) {
    const u = i / N; let tt = t - (head - u) * sweep; if (u > head) tt -= sweep;
    const x = X + u * W, y = Y + H * 0.58 - wave(tt) * H * 0.32;
    if (i === 0 || (u > head && u < head + 0.03) || tt < 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.stroke();
  mono(c, H / 16, 'bold'); c.textAlign = 'left'; c.fillText('VITALS // RSI LINK 01', X + W * 0.05, Y + H * 0.14);
  c.textAlign = 'right'; mono(c, H / 7, 'bold'); c.fillText(flat ? '--' : String(Math.round(s.bpm || 72)), X + W * 0.95, Y + H * 0.24);
  mono(c, H / 18); c.fillText(flat ? (Math.floor(t * 2) % 2 ? 'NO CARDIAC SIGNAL' : '') : 'BPM', X + W * 0.95, Y + H * 0.32);
  if (full) { scan(c, w, h); vignette(c, w, h); }
}

// Operator's code screen with a caption.
export function code(c, w, h, s, g) {
  const t = since(s, g); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); rain(c, w, h, t + 3, 0.8, Math.max(14, h / 36));
  if (s.text) { c.fillStyle = 'rgba(0,0,0,0.8)'; c.fillRect(w * 0.2, h * 0.42, w * 0.6, h * 0.16); glow(c, s.color || GREEN); mono(c, h / 20, 'bold'); c.textAlign = 'center'; c.textBaseline = 'middle'; if (!s.blink || Math.floor(t * 3) % 2) c.fillText(s.text, w / 2, h / 2); }
  scan(c, w, h); vignette(c, w, h);
}

export function alert(c, w, h, s, g) {
  const t = since(s, g), on = 0.55 + 0.45 * Math.sin(t * 9);
  c.fillStyle = `rgba(120,0,0,${0.12 * on})`; c.fillRect(0, 0, w, h);
  c.globalAlpha = on; glow(c, '#ff4030', 16); c.lineWidth = 3; c.strokeRect(w * 0.25, h * 0.2, w * 0.5, h * 0.13);
  mono(c, h / 22, 'bold'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.text || 'WARNING', w / 2, h * 0.265);
}

// The closing transmission. s.phase: 'black' | 'trace' | 'digits' | 'fail' | 'tunnel'; s.pt = time the phase began.
export function transmission(c, w, h, s, g) {
  const t = since(s, g), u = g.realTime - (s.pt ?? s.t0);
  c.fillStyle = '#010402'; c.fillRect(0, 0, w, h);
  const px = Math.max(14, h / 28);
  if (s.phase === 'black') return;
  if (s.phase === 'trace') {
    glow(c); mono(c, px); c.textAlign = 'left';
    const L = ['INCOMING CARRIER  14:32:21', 'SOURCE ......... UNRESOLVED', 'TRACE ROUTE .... ENGAGED', '', 'NODE 0413  >>  NODE 2290  >>  NODE 7718', 'RELAY  555-0187-3341   HANDSHAKE OK', 'SIGNAL INTEGRITY  99.2%', '', 'ISOLATING ORIGIN'];
    let n = Math.floor(u * 45);
    L.forEach((l, i) => { c.fillText(l.slice(0, Math.max(0, n)), w * 0.1, h * 0.2 + i * px * 1.6); n -= l.length + 4; });
    for (let i = 0; i < 12; i++) { const v = Math.floor(hash(i + Math.floor(u * 8)) * 9000 + 1000); c.globalAlpha = 0.5; c.fillText(`${v} ${v * 7 % 9973} ${i % 2 ? 'ACK' : 'SYN'}`, w * 0.72, h * 0.2 + i * px * 1.3); }
    c.globalAlpha = 1;
  } else if (s.phase === 'digits') {
    glow(c, GREEN, 6); mono(c, px * 0.9); c.textAlign = 'left';
    const cols = Math.floor(w / (px * 4.2)), rows = Math.floor(h / (px * 1.3));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const lock = hash(i * 13 + j) < u * 0.25, v = Math.floor(hash(i * 7 + j * 131 + (lock ? 0 : Math.floor(u * 12))) * 99999);
      c.globalAlpha = lock ? 1 : 0.45; c.fillText(String(v).padStart(5, '0'), w * 0.04 + i * px * 4.2, (j + 1) * px * 1.3);
    }
    c.globalAlpha = 1;
  } else if (s.phase === 'fail' || s.phase === 'tunnel') {
    const z = s.phase === 'fail' ? 1 + u * 0.025 : 1.5 + (u * u) * 6;
    rain(c, w, h, t, s.phase === 'fail' ? 0.25 : 0.9, Math.max(14, h / 34));
    c.save(); c.translate(w / 2, h / 2); c.scale(z, z);
    const bw = Math.min(w * 0.7, h * 1.3), bh = bw * 0.22;
    if (s.phase === 'fail') { c.fillStyle = '#000'; c.fillRect(-bw / 2, -bh / 2, bw, bh); }
    c.globalAlpha = s.phase === 'fail' ? (u < 1.2 && Math.floor(u * 6) % 2 ? 0.3 : 1) : Math.max(0, 1 - u / 2.5);
    glow(c, GREEN, 18); c.lineWidth = 4; c.strokeRect(-bw / 2, -bh / 2, bw, bh); c.lineWidth = 1.5; c.strokeRect(-bw / 2 + 9, -bh / 2 + 9, bw - 18, bh - 18);
    mono(c, bh * 0.42, 'bold'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SYSTEM FAILURE', 0, 4, bw * 0.9);
    c.restore();
    if (s.phase === 'tunnel') {
      glow(c, GREEN, 8); c.lineWidth = 2;
      for (let i = 0; i < 60; i++) { const a = hash(i) * 6.283, d = ((hash(i + 5) + u * 0.9) % 1), r0 = d * d * w * 0.8, r1 = r0 + 20 + d * 200; c.globalAlpha = d; c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0); c.lineTo(w / 2 + Math.cos(a) * r1, h / 2 + Math.sin(a) * r1); c.stroke(); }
      c.globalAlpha = Math.max(0, (u - (s.len || 4) + 0.8) / 0.8); c.shadowBlur = 0; c.fillStyle = '#dfffe8'; c.fillRect(0, 0, w, h);
    }
  }
  c.globalAlpha = 1; scan(c, w, h, 0.22); vignette(c, w, h, 0.8);
}

export function title(c, w, h, s, g) {
  const t = since(s, g); c.globalAlpha = Math.min(1, t / 1.5) * (s.out ? Math.max(0, 1 - (g.realTime - s.out)) : 1);
  if (s.bg) { c.fillStyle = s.bg; c.fillRect(0, 0, w, h); }
  glow(c, '#bfffd4', 20); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `300 ${Math.round(Math.min(h / 9, w / 12))}px "Courier New", ui-monospace, monospace`; if ('letterSpacing' in c) c.letterSpacing = `${Math.round(h / 40)}px`;
  c.fillText(s.text, w / 2, h / 2);
  if (s.sub) { if ('letterSpacing' in c) c.letterSpacing = '2px'; mono(c, h / 34); c.globalAlpha *= Math.max(0, Math.min(1, (t - 1.5) / 1.5)); c.fillText(s.sub, w / 2, h / 2 + h / 9); }
}

// Eyelids. s.open 0..1
export function lids(c, w, h, s) {
  const k = (1 - (s.open ?? 1)) * h * 0.55; if (k <= 1) return;
  for (const d of [0, 1]) { const g = c.createLinearGradient(0, d ? h : 0, 0, d ? h - k - h * 0.15 : k + h * 0.15); g.addColorStop(0, '#000'); g.addColorStop(k / (k + h * 0.15), '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, d ? h - k - h * 0.15 : 0, w, k + h * 0.15); }
}

export const show = (g, paint, o = {}) => g.screen({ kind: 'fin', paint, ...o });

// ------------------------------------------------------------------ activity HUD
const KEY = { attack: 'Click / J', interact: 'E', jump: 'Space', counter: 'F', dodge: 'C', heavy: 'K', special: 'R', focus: 'Q', sprint: 'Shift' };
const PAD = { attack: 'X', interact: 'Y', jump: 'A', counter: 'LB', dodge: 'B', heavy: 'RB', special: 'D-pad ↑', focus: 'RT', sprint: 'L3' };
export const keyName = (g, a) => (g.input.device === 'touch' ? 'Act' : g.input.device === 'pad' ? PAD[a] || a : KEY[a] || a);

export function caption(c, w, h, text, sub) {
  const px = Math.max(16, h / 30); c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#000'; c.shadowBlur = 8;
  c.font = `600 ${Math.round(px)}px system-ui, sans-serif`; c.fillStyle = '#f2fff5'; if (text) c.fillText(text, w / 2, h * 0.17, w * 0.9);
  if (sub) { c.font = `500 ${Math.round(px * 0.75)}px system-ui, sans-serif`; c.fillStyle = '#b8e8c8'; c.fillText(sub, w / 2, h * 0.17 + px * 1.4, w * 0.9); }
  c.shadowBlur = 0;
}
export function bar(c, w, h, v, label, o = {}) {
  const bw = Math.min(460, w * 0.6), bh = Math.max(10, h / 60), x = (w - bw) / 2, y = h * (o.y ?? 0.8);
  c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 3, y - 3, bw + 6, bh + 6);
  if (o.zone) { c.fillStyle = 'rgba(80,255,140,0.35)'; c.fillRect(x + bw * o.zone[0], y, bw * (o.zone[1] - o.zone[0]), bh); c.fillStyle = '#fff'; c.fillRect(x + bw * v - 3, y - 6, 6, bh + 12); }
  else { glow(c, o.color || GREEN, 8); c.fillRect(x, y, bw * Math.max(0, Math.min(1, v)), bh); c.shadowBlur = 0; }
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1; c.strokeRect(x - 3, y - 3, bw + 6, bh + 6);
  if (label) { c.font = `600 ${Math.round(Math.max(13, h / 42))}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#fff'; c.shadowColor = '#000'; c.shadowBlur = 6; c.fillText(label, w / 2, y - 12); c.shadowBlur = 0; }
}
export function ring(c, x, y, r, v, label, col = GREEN) {
  c.lineWidth = Math.max(4, r / 7); c.strokeStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
  glow(c, col, 10); c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, v))); c.stroke();
  if (label) { c.fillStyle = '#fff'; c.shadowColor = '#000'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${Math.round(r * (label.length > 3 ? 0.36 : 0.7))}px system-ui, sans-serif`; c.fillText(label, x, y); }
  c.shadowBlur = 0;
}

// Holographic scope for the cockpit. Pass as seek({paint}).
export const scope = (c, w, h, s, X, Y, S) => {
  c.fillStyle = 'rgba(0,10,20,0.72)'; c.beginPath(); c.arc(w / 2, h / 2, S * 1.15, 0, 7); c.fill();
  c.strokeStyle = 'rgba(90,190,255,0.45)'; c.lineWidth = 1.5;
  for (let i = 1; i <= 4; i++) { c.beginPath(); c.arc(w / 2, h / 2, S * 1.15 * i / 4, 0, 7); c.stroke(); }
  c.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; c.moveTo(w / 2, h / 2); c.lineTo(w / 2 + Math.cos(a) * S * 1.15, h / 2 + Math.sin(a) * S * 1.15); } c.stroke();
  // tunnel walls
  c.strokeStyle = 'rgba(90,190,255,0.7)'; c.lineWidth = 2;
  for (const k of [-1, 1]) { c.beginPath(); for (let i = 0; i <= 20; i++) { const v = -1 + i / 10; c.lineTo(X(k * (0.55 + 0.2 * Math.sin(v * 4 + k))), Y(v)); } c.stroke(); }
  const a = s.t * 2.5; const gr = c.createConicGradient ? c.createConicGradient(a, w / 2, h / 2) : null;
  if (gr) { gr.addColorStop(0, 'rgba(90,200,255,0.35)'); gr.addColorStop(0.15, 'rgba(90,200,255,0)'); gr.addColorStop(1, 'rgba(90,200,255,0)'); c.fillStyle = gr; c.beginPath(); c.arc(w / 2, h / 2, S * 1.15, 0, 7); c.fill(); }
  c.fillStyle = '#9fe0ff'; c.beginPath(); c.moveTo(w / 2, h / 2 - 12); c.lineTo(w / 2 + 8, h / 2 + 10); c.lineTo(w / 2 - 8, h / 2 + 10); c.fill();
  for (const [i, t] of (s.blips || []).entries()) for (let j = 0; j < 9; j++) { c.fillStyle = i < s.i ? '#ff5040' : 'rgba(255,90,70,0.55)'; c.beginPath(); c.arc(X(t.x + (hash(i * 9 + j) - 0.5) * 0.22 + Math.sin(s.t * 3 + j) * 0.01), Y(t.y + (hash(i * 5 + j * 3) - 0.5) * 0.22), 3, 0, 7); c.fill(); }
};

// Relay nodes of the trace program, drawn under the seek cursor.
export const relays = (c, w, h, s, X, Y, S) => {
  c.fillStyle = 'rgba(0,6,2,0.72)'; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(77,255,136,0.12)'; c.lineWidth = 1; c.beginPath();
  for (let i = -8; i <= 8; i++) { c.moveTo(X(i / 4), 0); c.lineTo(X(i / 4), h); c.moveTo(0, Y(i / 4)); c.lineTo(w, Y(i / 4)); } c.stroke();
  const L = s.blips || [];
  glow(c, GREEN, 8); c.lineWidth = 2; c.beginPath(); c.moveTo(X(0), Y(0));
  L.forEach((t, i) => { if (i < s.i) c.lineTo(X(t.x), Y(t.y)); }); c.stroke();
  if (L[s.i]) { const p = s.i ? L[s.i - 1] : { x: 0, y: 0 }; c.setLineDash([4, 8]); c.lineDashOffset = -s.t * 40; c.beginPath(); c.moveTo(X(p.x), Y(p.y)); c.lineTo(X(L[s.i].x), Y(L[s.i].y)); c.stroke(); c.setLineDash([]); }
  mono(c, Math.max(12, h / 48)); c.textAlign = 'left'; c.textBaseline = 'middle';
  L.forEach((t, i) => { c.globalAlpha = i <= s.i ? 1 : 0.4; c.fillText(i < s.i ? `${t.name}  OVERRUN` : t.name, X(t.x) + S * 0.2, Y(t.y)); });
  c.globalAlpha = 1; c.shadowBlur = 0;
};
