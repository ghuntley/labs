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
    if (i === 0 || (u > head && u < head + 0.03) || (tt < 0 && s.from !== undefined)) c.moveTo(x, y); else c.lineTo(x, y);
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
  c.globalAlpha = on; c.fillStyle = 'rgba(20,0,0,0.6)'; c.fillRect(w * 0.3, h * 0.14, w * 0.4, h * 0.09); glow(c, '#ff4030', 16); c.lineWidth = 2; c.strokeRect(w * 0.3, h * 0.14, w * 0.4, h * 0.09);
  mono(c, h / 26, 'bold'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.text || 'WARNING', w / 2, h * 0.185, w * 0.38);
}

// Spaced columns of single digits. `lit` 0..1 reveals them.
function digitField(c, w, h, t, lit = 1, a = 1, zoom = 1) {
  const px = Math.max(13, h / 26) * zoom, cw = px * 1.05, rh = px * 1.25;
  mono(c, px, 'bold'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#3fe08a'; c.shadowBlur = 0;
  const cols = Math.ceil(w / cw / 2) + 1, rows = Math.ceil(h / rh / 2) + 1;
  for (let i = -cols; i <= cols; i++) {
    if (hash(i * 3.1 + 50) > lit) continue;
    const grp = Math.floor((i + 400) / 5), sp = hash(grp) * 10, scroll = Math.floor(t * sp);
    for (let j = -rows; j <= rows; j++) {
      const k = j + scroll, v = Math.floor(hash(i * 91.7 + k * 13.3) * 10), b = 0.35 + 0.65 * hash(i * 7.7 + k * 3.1 + Math.floor(t * 3 + hash(i) * 5) * 0.37);
      c.globalAlpha = a * b; c.fillText(DIG[v], w / 2 + i * cw, h / 2 + j * rh);
    }
  }
  c.globalAlpha = 1;
}
const DIG = '0123456789'.split('');

// The closing transmission. s.phase: 'black' | 'trace' | 'digits' | 'fail' | 'tunnel'; s.pt = time the phase began.
export function transmission(c, w, h, s, g) {
  const t = since(s, g), u = g.realTime - (s.pt ?? s.t0);
  c.fillStyle = '#010503'; c.fillRect(0, 0, w, h);
  const px = Math.max(15, h / 26);
  if (s.phase === 'black') {
    glow(c, '#3fe08a'); if (Math.floor(u * 2) % 2 === 0) c.fillRect(w * 0.06, h * 0.08, px * 0.7, px);
    // the ring tone as a waveform
    const on = (u % 2.6) < 1.6 ? 1 : 0.15; c.lineWidth = 2; c.globalAlpha = 0.7; c.beginPath();
    for (let i = 0; i <= 200; i++) { const v = i / 200, e = Math.sin(v * Math.PI) * on; c.lineTo(w * (0.25 + v * 0.5), h * 0.62 + Math.sin(v * 60 + u * 30) * Math.sin(v * 9 - u * 4) * h * 0.05 * e); }
    c.stroke(); c.globalAlpha = 1; return;
  }
  if (s.phase === 'trace') {
    rain(c, w, h, t, 0.12, Math.max(16, h / 30));
    // the caller's voice on the line
    const talk = g.line ? 1 : 0.12; glow(c, '#3fe08a', 6); c.lineWidth = 2; c.globalAlpha = 0.75; c.beginPath();
    for (let i = 0; i <= 240; i++) { const v = i / 240, e = Math.sin(v * Math.PI) * talk * (0.5 + 0.5 * Math.sin(v * 11 - u * 7)); c.lineTo(w * (0.1 + v * 0.8), h * 0.7 + (Math.sin(v * 90 + u * 40) * 0.6 + Math.sin(v * 37 - u * 23) * 0.4) * h * 0.07 * e); }
    c.stroke(); c.globalAlpha = 1;
    glow(c, '#3fe08a'); mono(c, px, 'bold'); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const L = ['Call trans opt: received. 2-19-98 13:24:18 REC:Log>', 'Trace program: running', 'Carrier anomalous // origin unresolved', 'Routing through exchange 0413 ...', 'Routing through exchange 2290 ...', 'Handshake refused. Signal strength rising'];
    const top = h * 0.2, lh = Math.min(px * 1.6, h * 0.065);
    let n = Math.floor(u * 60) + 20, cx = w * 0.06, cy = top;
    L.forEach((l, i) => {
      const y = top + i * lh, str = l.slice(0, Math.max(0, n)); c.fillText(str, w * 0.06, y, w * 0.88);
      if (n >= 0) { cx = w * 0.06 + Math.min(w * 0.88, c.measureText(str).width); cy = y; } n -= l.length + 12;
    });
    if (Math.floor(u * 2.5) % 2) c.fillRect(cx + 4, cy - px * 0.8, px * 0.65, px);
  } else if (s.phase === 'digits') {
    digitField(c, w, h, t, Math.min(1, u / 2.5));
  } else if (s.phase === 'fail' || s.phase === 'tunnel') {
    const fail = s.phase === 'fail', len = s.len || 4;
    // a slow push over the whole speech, then a rush through the letters
    const z = fail ? 1 + Math.min(u, 30) * 0.07 : 3.1 * Math.exp((u / len) ** 1.5 * 4.5);
    const bw = Math.min(w * 0.36, h * 0.7), bh = bw * 0.13;
    if (fail || u < len * 0.5) digitField(c, w, h, t * 0.15, 1, fail ? 0.8 : 0.8 * (1 - u / (len * 0.5)), Math.min(z, 6));
    if (!fail) {
      // code tunnel
      const k = Math.min(1, u / len * 1.6); glow(c, '#3fe08a', 8); c.lineWidth = 2;
      for (let i = 0; i < 90; i++) { const a = hash(i) * 6.283, d = ((hash(i + 5) + u * 1.1) % 1), r0 = d * d * w * 0.8, r1 = r0 + 10 + d * 220; c.globalAlpha = d * k; c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0); c.lineTo(w / 2 + Math.cos(a) * r1, h / 2 + Math.sin(a) * r1); c.stroke(); }
    }
    c.save(); c.translate(w / 2, h / 2); c.scale(z, z);
    c.globalAlpha = fail ? (u < 1 && Math.floor(u * 6) % 2 ? 0.25 : 1) : Math.max(0, 1 - (u / len - 0.45) * 4);
    if (c.globalAlpha > 0) {
      if (fail) { c.fillStyle = '#010503'; c.fillRect(-bw / 2, -bh / 2, bw, bh); }
      glow(c, '#5cffb0', 12); c.lineWidth = bh * 0.06; c.strokeRect(-bw / 2, -bh / 2, bw, bh);
      c.font = `bold ${bh * 0.62}px "Courier New", ui-monospace, monospace`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const txt = 'SYSTEM FAILURE', step = bw * 0.9 / txt.length;
      for (let i = 0; i < txt.length; i++) c.fillText(txt[i], (i - (txt.length - 1) / 2) * step, bh * 0.05);
    }
    c.restore();
    if (!fail) { c.globalAlpha = Math.max(0, (u - len + 0.7) / 0.7); c.shadowBlur = 0; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }
  }
  c.globalAlpha = 1; scan(c, w, h, 0.22); vignette(c, w, h, 0.8);
}

// Looking out through the holes of a telephone earpiece. s.k 0..1 pulls away.
export function earpiece(c, w, h, s) {
  const k = s.k || 0, z = 1 / (0.12 + (1 - k) * 1.6), R = h * 0.16 * z;
  c.globalAlpha = Math.min(1, (1 - k) * 2.5); c.fillStyle = '#0b0d0c'; c.beginPath(); c.rect(0, 0, w, h);
  for (let i = 0; i < 7; i++) { const a = i * 1.0472, d = i ? R * 2.8 : 0, x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d; c.moveTo(x + R, y); c.arc(x, y, R, 0, 7, true); }
  c.fill('evenodd');
}

export function title(c, w, h, s, g) {
  const t = since(s, g); c.globalAlpha = Math.min(1, t / 1.5) * (s.out ? Math.max(0, 1 - (g.realTime - s.out)) : 1);
  if (s.bg) { c.fillStyle = s.bg; c.fillRect(0, 0, w, h); }
  glow(c, '#bfffd4', 20); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `300 ${Math.round(Math.min(h / 9, w / 12))}px "Courier New", ui-monospace, monospace`; if ('letterSpacing' in c) c.letterSpacing = `${Math.round(h / 40)}px`;
  c.fillText(s.text, w / 2, h / 2);
  if (s.sub) { if ('letterSpacing' in c) c.letterSpacing = '2px'; mono(c, h / 34); c.globalAlpha *= Math.max(0, Math.min(1, (t - 1.5) / 1.5)); c.fillText(s.sub, w / 2, h / 2 + h / 9); }
}

export const show = (g, paint, o = {}) => g.screen({ kind: 'fin', paint, ...o });

// ------------------------------------------------------------------ activity HUD
// Name of the control bound to an action on the player's device.
export const keyName = (g, a) => { const l = g.input.label?.(a) || a; return l === 'LMB' || l === 'Mouse0' ? 'Click' : l; };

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
