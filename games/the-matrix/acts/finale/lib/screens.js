// 2D overlays painted by the HUD. These run only in the browser but hold no browser state at import.
// Words keep to the edge docks of core/layout.js; only opaque full-frame displays write in the middle.
import { layout, measure, say, glyphs, wrapText } from '../../../core/layout.js';
export const MONO = '"MX Mono", ui-monospace, Menlo, Consolas, "Courier New", monospace';
const mono = (c, px, w = '') => { c.font = `${w} ${Math.round(px)}px ${MONO}`; };
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const GREEN = '#4dff88';
function glow(c, col = GREEN, b = 10) { c.fillStyle = c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = b; }
function scan(c, w, h, a = 0.18) { c.shadowBlur = 0; c.fillStyle = `rgba(0,0,0,${a})`; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1); }
function vignette(c, w, h, a = 0.7) { const g = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); c.shadowBlur = 0; c.fillStyle = g; c.fillRect(0, 0, w, h); }
const since = (s, g) => g.realTime - s.t0;

const rain = (c, ...a) => glyphs(c, () => rainGlyphs(c, ...a));
const digitField = (c, ...a) => glyphs(c, () => digitGlyphs(c, ...a));
function rainGlyphs(c, w, h, t, a = 0.5, cell = 18) {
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
// An inset monitor takes `box` or a slot at the edge.
export function ecg(c, w, h, s, g, box) {
  const t = since(s, g), full = s.full !== false;
  let X = 0, Y = 0, W = w, H = h, L = null;
  if (!full) {
    const D = box ? null : hud(c, w, h, g), b = box || D.panel();
    L = b; X = b.x; Y = b.y; W = b.w; H = b.h;
  }
  const U = Math.min(W, H * 1.6);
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
  const head = (t % sweep) / sweep, N = 300, mid = full ? 0.58 : H < 100 ? 0.62 : 0.66, amp = full ? 0.32 : H < 100 ? 0.4 : 0.36;
  const x0 = full || H >= 100 ? 0 : flat ? 84 : 44, span = full || H >= 100 ? W : W - x0 - 52;
  for (let i = 0; i <= N; i++) {
    const u = i / N; let tt = t - (head - u) * sweep; if (u > head) tt -= sweep;
    const x = X + x0 + u * span, y = Y + H * mid - wave(tt) * H * amp;
    if (i === 0 || (u > head && u < head + 0.03) || (tt < 0 && s.from !== undefined)) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.stroke();
  const bpm = flat ? '--' : String(Math.round(s.bpm || 72)); c.textBaseline = 'alphabetic';
  if (full) {
    const big = Math.max(28, U / 10), small = Math.max(13, U / 40), top = Math.max(Y + H * 0.12, 64);
    mono(c, small, 'bold'); c.textAlign = 'left'; c.fillText('VITALS // RSI LINK 01', X + W * 0.05, top + small, W * 0.55);
    c.textAlign = 'right'; mono(c, big, 'bold'); c.fillText(bpm, X + W * 0.95, top + big);
    mono(c, small); c.fillText(flat ? (Math.floor(t * 2) % 2 ? 'NO CARDIAC SIGNAL' : '') : 'BPM', X + W * 0.95, top + big + small * 1.5);
  } else {
    const small = Math.max(12, Math.round(L.px * 0.75)), big = Math.round(L.px * 1.3), strip = H < 100;
    c.textBaseline = 'middle';
    c.textAlign = 'right'; mono(c, big, 'bold'); c.fillText(bpm, X + W - 8, strip ? Y + H / 2 : Y + big * 0.5 + 6);
    c.textAlign = 'left'; mono(c, small, 'bold'); c.fillText(flat ? 'NO SIGNAL' : 'BPM', X + 8, strip ? Y + H / 2 : Y + big * 0.5 + 6, strip ? 72 : W - 70);
    c.shadowBlur = 0; c.strokeStyle = flat ? 'rgba(255,90,72,0.5)' : 'rgba(77,255,136,0.45)'; c.lineWidth = 1; c.strokeRect(X + 0.5, Y + 0.5, W - 1, H - 1);
  }
  if (full) { scan(c, w, h); vignette(c, w, h); }
}

// Operator's code screen with a caption.
export function code(c, w, h, s, g) {
  const t = since(s, g); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); rain(c, w, h, t + 3, 0.8, Math.max(14, Math.min(w, h) / 36));
  if (s.text) { const px = Math.min(h / 20, (w * 0.8) / (s.text.length * 0.62)), bw = Math.min(w * 0.92, Math.max(w * 0.6, px * s.text.length * 0.75)); c.fillStyle = 'rgba(0,0,0,0.8)'; c.fillRect((w - bw) / 2, h / 2 - px * 1.6, bw, px * 3.2); glow(c, s.color || GREEN); mono(c, px, 'bold'); c.textAlign = 'center'; c.textBaseline = 'middle'; if (!s.blink || Math.floor(t * 3) % 2) c.fillText(s.text, w / 2, h / 2); }
  scan(c, w, h); vignette(c, w, h);
}

export function alert(c, w, h, s, g) {
  const t = since(s, g), on = 0.55 + 0.45 * Math.sin(t * 9);
  c.fillStyle = `rgba(120,0,0,${0.12 * on})`; c.fillRect(0, 0, w, h);
  const D = hud(c, w, h, g), L = D.L, text = s.text || 'WARNING', o = { size: Math.round(L.px * 1.25), weight: 700, font: MONO, max: D.width('top') - 24, color: '#ff7a6a', plate: false };
  const m = measure(c, text, o), r = D.take('top', m.h + 16, m.w + 32);
  c.fillStyle = 'rgba(40,0,0,0.85)'; c.fillRect(r.x, r.y, r.w, r.h);
  c.globalAlpha = on; glow(c, '#ff4030', 16); c.lineWidth = 2.5; c.strokeRect(r.x, r.y, r.w, r.h);
  c.globalAlpha = 0.75 + 0.25 * on; c.shadowBlur = 0; say(c, text, r.cx, r.cy, o); c.globalAlpha = 1;
}

// Spaced columns of single digits. `lit` 0..1 reveals them.
function digitGlyphs(c, w, h, t, lit = 1, a = 1, zoom = 1) {
  const px = Math.max(13, Math.min(h, w) / 26) * zoom, cw = px * 1.05, rh = px * 1.25;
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
  const px = Math.max(14, Math.min(h / 26, w / 30));
  if (s.phase === 'black') {
    glow(c, '#3fe08a'); if (Math.floor(u * 2) % 2 === 0) c.fillRect(w * 0.06, h * 0.08, px * 0.7, px);
    // the ring tone as a waveform
    const on = (u % 2.6) < 1.6 ? 1 : 0.15; c.lineWidth = 2; c.globalAlpha = 0.7; c.beginPath();
    for (let i = 0; i <= 200; i++) { const v = i / 200, e = Math.sin(v * Math.PI) * on; c.lineTo(w * (0.25 + v * 0.5), h * (h > w ? 0.42 : 0.55) + Math.sin(v * 60 + u * 30) * Math.sin(v * 9 - u * 4) * h * 0.05 * e); }
    c.stroke(); c.globalAlpha = 1; return;
  }
  if (s.phase === 'trace') {
    rain(c, w, h, t, 0.12, Math.max(16, h / 30));
    // the caller's voice on the line
    const talk = g.line ? 1 : 0.12; glow(c, '#3fe08a', 6); c.lineWidth = 2; c.globalAlpha = 0.75; c.beginPath();
    for (let i = 0; i <= 240; i++) { const v = i / 240, e = Math.sin(v * Math.PI) * talk * (0.5 + 0.5 * Math.sin(v * 11 - u * 7)); c.lineTo(w * (0.1 + v * 0.8), h * 0.7 + (Math.sin(v * 90 + u * 40) * 0.6 + Math.sin(v * 37 - u * 23) * 0.4) * h * 0.07 * e); }
    c.stroke(); c.globalAlpha = 1;
    glow(c, '#3fe08a'); mono(c, px, 'bold'); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const L = ['Call trans opt: received. 2-19-98 13:24:18 REC:Log>', 'Trace program: running', 'Carrier anomalous // origin unresolved', 'Routing through exchange 0413 ...', 'Routing through exchange 2290 ...', 'Handshake refused. Signal strength rising'].flatMap(l => wrapText(c, l, w * 0.84));
    const top = h * 0.2, lh = Math.min(px * 1.6, (h * 0.42) / L.length);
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
    const bw = Math.min(w * (h > w ? 0.5 : 0.36), h * 0.7), bh = bw * 0.13, zMax = Math.min(3.1, (w * 0.94) / bw), zf = Math.min(zMax, 1 + Math.min(u, 30) * 0.07);
    const z = fail ? zf : zMax * Math.exp((u / len) ** 1.5 * 4.5);
    if (fail || u < len * 0.5) digitField(c, w, h, t * 0.15, 1, fail ? 0.8 : 0.8 * (1 - u / (len * 0.5)), Math.min(z, 6));
    if (!fail) {
      // code tunnel
      const k = Math.min(1, u / len * 1.6); glow(c, '#3fe08a', 8); c.lineWidth = 2;
      for (let i = 0; i < 90; i++) { const a = hash(i) * 6.283, d = ((hash(i + 5) + u * 1.1) % 1), r0 = d * d * Math.max(w, h) * 0.8, r1 = r0 + 10 + d * 220; c.globalAlpha = d * k; c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0); c.lineTo(w / 2 + Math.cos(a) * r1, h / 2 + Math.sin(a) * r1); c.stroke(); }
    }
    let by = h / 2, bz = z;
    if (fail && !g.cine) {
      // while the player chooses a reply the readout waits at the top edge
      const D = hud(c, w, h, g); bz = Math.min(z, (Math.min(D.width('top'), 520)) / bw, Math.max(30, D.L.top.h) / bh);
      by = D.take('top', bh * bz, bw * bz).cy;
    }
    c.save(); c.translate(w / 2, by); c.scale(bz, bz);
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
  const k = s.k || 0, z = 1 / (0.12 + (1 - k) * 1.6), R = Math.min(w, h) * 0.16 * z;
  c.globalAlpha = Math.min(1, (1 - k) * 2.5); c.fillStyle = '#0b0d0c'; c.beginPath(); c.rect(0, 0, w, h);
  for (let i = 0; i < 7; i++) { const a = i * 1.0472, d = i ? R * 2.8 : 0, x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d; c.moveTo(x + R, y); c.arc(x, y, R, 0, 7, true); }
  c.fill('evenodd');
}

export function title(c, w, h, s, g) {
  const t = since(s, g); c.globalAlpha = Math.min(1, t / 1.5) * (s.out ? Math.max(0, 1 - (g.realTime - s.out)) : 1);
  if (s.bg) { c.fillStyle = s.bg; c.fillRect(0, 0, w, h); }
  glow(c, '#bfffd4', 20); c.textAlign = 'center'; c.textBaseline = 'middle';
  const px = Math.round(Math.min(h / 9, w / 13));
  c.font = `300 ${px}px "Courier New", ui-monospace, monospace`;
  // spaced by hand: not every browser has ctx.letterSpacing
  const step = Math.min(c.measureText('M').width + px * 0.2, (w * 0.9) / s.text.length);
  [...s.text].forEach((ch, i) => c.fillText(ch, w / 2 + (i - (s.text.length - 1) / 2) * step, h / 2));
  if (s.sub) { mono(c, Math.max(14, Math.min(h / 34, w / 26))); c.globalAlpha *= Math.max(0, Math.min(1, (t - 1.5) / 1.5)); c.fillText(s.sub, w / 2, h / 2 + px * 1.1, w * 0.9); }
}

// Opaque displays that replace the 3D view may carry their own text anywhere.
const OPAQUE = new Set([code, transmission]);
export const show = (g, paint, o = {}) => g.screen({ kind: 'fin', paint, diegetic: OPAQUE.has(paint) || (paint === title && !!o.bg) || (paint === ecg && o.full !== false), ...o });

// ------------------------------------------------------------------ activity HUD
// Name of the control bound to an action on the player's device.
// Touch button names, for previews where the input layer has not supplied its own.
const TOUCH = { move: 'left stick', jump: 'Jump', attack: 'Act', heavy: 'Heavy', dodge: 'Dodge', counter: 'Parry', interact: 'Use', focus: 'Focus', special: 'Power', sprint: 'Run' };
export const keyName = (g, a) => {
  const I = g.input, l = (I.device === 'touch' && !I.namer && (g.ui?.labels?.[a] || TOUCH[a])) || I.label?.(a) || a;
  return l === 'LMB' || l === 'Mouse0' ? 'Click' : l === 'left stick' ? 'the left stick' : l === 'ShiftLeft' ? 'Shift' : l;
};
// "Press E", or just "Click" for the mouse button.
export const pressName = (g, a, verb = 'Press') => { const k = keyName(g, a); return k === 'Click' ? (verb[0] < 'a' ? 'Click' : 'click') : `${verb} ${k}`; };

// One frame of mechanic HUD. Everything is claimed from the edge docks.
export function hud(c, w, h, g) {
  const L = layout(w, h, g), px = L.px, small = Math.max(13, Math.round(px * 0.85));
  const room = { top: L.top.h, bottom: L.bottom.h, left: L.left?.h || 0, right: L.right?.h || 0 };
  const take = (dock, size, width) => { const r = L.claim(dock, size, width); room[r.dock] -= size + L.gap; return r; };
  // The skip button sits in the top right corner during cutscenes.
  if (g.cine && L.tall && L.top.y < 60) take('top', Math.max(0, 60 - L.top.y - L.gap));
  // Text measured for one dock must also fit the other, in case it spills over.
  const width = () => Math.min(L.top.w, L.bottom.w, 560);
  const fits = size => room.bottom >= size || room.top >= size;
  const H = {
    L, px, small, touch: L.touch, take, width, fits, room,
    // Title and instruction on one plate.
    caption(text, sub, o = {}) {
      if (!text && !sub) return null;
      const max = width() - px * 1.6, A = { size: Math.round(px * 1.1), max, plate: false, color: o.color || '#f2fff5' }, B = { size: small, max, plate: false, weight: 500, color: o.subColor || '#b8e8c8' };
      const a = text ? measure(c, text, A) : { w: 0, h: 0 }, b = sub ? measure(c, sub, B) : { w: 0, h: 0 }, pad = Math.round(px * 0.4);
      const r = take(o.dock || 'top', a.h + b.h + pad * 2, Math.max(a.w, b.w) + px * 1.6);
      r.draw = () => {
        c.fillStyle = 'rgba(0,8,4,0.62)'; c.fillRect(r.x, r.y, r.w, r.h);
        c.fillStyle = o.edge || 'rgba(77,255,136,0.7)'; c.fillRect(r.x, r.b - 2, r.w, 2);
        if (text) say(c, text, r.cx, r.y + pad + a.h / 2, A);
        if (sub) say(c, sub, r.cx, r.y + pad + a.h + b.h / 2, B);
      };
      if (!o.dry) r.draw();
      return r;
    },
    // A line of text in a dock. Skipped when `optional` and neither dock has room.
    note(text, o = {}) {
      if (!text) return null;
      const opt = { size: small, max: width(), ...o }, m = measure(c, text, opt);
      if (o.optional && !fits(m.h)) return null;
      const r = take(o.dock || 'bottom', m.h, m.w); say(c, text, r.cx, r.cy, opt); return r;
    },
    bar(v, label, o = {}) {
      const bh = Math.max(10, Math.round(px * 0.6)), bw = Math.min(o.width || 420, width() - 12);
      const opt = { size: small, max: bw, plate: false, color: '#fff' }, m = label ? measure(c, label, opt) : { h: 0 };
      const r = take(o.dock || 'bottom', m.h + bh + 14, bw + 12), x = r.x + 6, y = r.b - bh - 6;
      if (label) say(c, label, r.cx, r.y + m.h / 2, opt);
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 3, y - 3, bw + 6, bh + 6);
      if (o.zone) { c.fillStyle = o.inside ? 'rgba(80,255,140,0.65)' : 'rgba(80,255,140,0.35)'; c.fillRect(x + bw * o.zone[0], y, bw * (o.zone[1] - o.zone[0]), bh); c.fillStyle = '#fff'; c.fillRect(x + bw * v - 3, y - 6, 6, bh + 12); }
      else { glow(c, o.color || GREEN, 8); c.fillRect(x, y, bw * Math.max(0, Math.min(1, v)), bh); c.shadowBlur = 0; }
      c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1; c.strokeRect(x - 3, y - 3, bw + 6, bh + 6);
      return r;
    },
    // Slot for a round gauge: {x, y, r}. `reach` is how far past r it draws. With no room left it
    // sits just inside the lower edge of the clear zone, where only shapes may go.
    gauge(reach = 1.2, scale = 1) {
      const r = Math.round(Math.max(22, Math.min(40, px * 1.9)) * scale), size = Math.ceil(r * 2 * reach);
      if (fits(size)) { const b = take('bottom', size, size); return { x: b.cx, y: b.cy, r, docked: true }; }
      return { x: w / 2, y: L.clear.b - r * reach - 4, r, docked: false };
    },
    // Label inside a gauge: the key on desktop. On touch the button itself carries the name.
    key(G, a) { return G.docked && !L.touch ? keyName(g, a) : null; },
    // Box for an inset monitor: a side column when there is one, otherwise a strip at an edge.
    panel(dock = 'top') {
      let r;
      if (H.side) { const bw = Math.min(L.right.w, 340); r = take('right', Math.min(room.right, Math.max(110, bw * 0.6)), bw); }
      else r = take(dock, Math.max(44, Math.min(60, Math.max(room.top, room.bottom))), 420);
      r.px = px; return r;
    },
    side: !!(L.right && room.right >= 110 && L.right.w >= 150),
    // A gauge and a monitor strip sharing one row at the bottom.
    pair() {
      const size = Math.max(56, Math.min(84, Math.round(px * 4))), r = take('bottom', size, Math.min(width(), 480)), G = { x: r.x + size / 2, y: r.cy, r: size * 0.36, docked: true };
      return { G, box: { x: r.x + size + L.gap, y: r.y + 4, w: r.w - size - L.gap, h: size - 8, px } };
    },
    // Row of progress pips.
    pips(n, k, col = GREEN) {
      const step = Math.min(22, (width() - 12) / n), r = take('bottom', 16, step * n + 8);
      for (let i = 0; i < n; i++) { c.fillStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.arc(r.cx + (i - (n - 1) / 2) * step, r.cy, 8, 0, 7); c.fill(); c.fillStyle = i < k ? col : 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(r.cx + (i - (n - 1) / 2) * step, r.cy, 6, 0, 7); c.fill(); }
      return r;
    },
  };
  return H;
}
export function ring(c, x, y, r, v, label, col = GREEN) {
  c.lineWidth = Math.max(4, r / 7); c.fillStyle = 'rgba(0,8,4,0.35)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
  glow(c, col, 10); c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, v))); c.stroke();
  if (label) {
    let fs = Math.round(r * (label.length > 2 ? 0.5 : 0.75)); c.font = `700 ${fs}px system-ui, sans-serif`;
    const tw = c.measureText(label).width; if (tw > r * 1.6) fs = Math.max(12, Math.floor(fs * r * 1.6 / tw));
    c.fillStyle = '#fff'; c.shadowColor = '#000'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${Math.max(12, fs)}px system-ui, sans-serif`; c.fillText(label, x, y);
  }
  c.shadowBlur = 0;
}

// Holographic scope for the cockpit. Pass as seek({paint}).
export const scope = (c, w, h, s, X, Y, S) => {
  const cx = X(0), cy = Y(0);
  c.fillStyle = 'rgba(0,10,20,0.72)'; c.beginPath(); c.arc(cx, cy, S * 1.15, 0, 7); c.fill();
  c.strokeStyle = 'rgba(90,190,255,0.45)'; c.lineWidth = 1.5;
  for (let i = 1; i <= 4; i++) { c.beginPath(); c.arc(cx, cy, S * 1.15 * i / 4, 0, 7); c.stroke(); }
  c.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * S * 1.15, cy + Math.sin(a) * S * 1.15); } c.stroke();
  // tunnel walls
  c.strokeStyle = 'rgba(90,190,255,0.7)'; c.lineWidth = 2;
  for (const k of [-1, 1]) { c.beginPath(); for (let i = 0; i <= 20; i++) { const v = -1 + i / 10; c.lineTo(X(k * (0.55 + 0.2 * Math.sin(v * 4 + k))), Y(v)); } c.stroke(); }
  const a = s.t * 2.5; const gr = c.createConicGradient ? c.createConicGradient(a, cx, cy) : null;
  if (gr) { gr.addColorStop(0, 'rgba(90,200,255,0.35)'); gr.addColorStop(0.15, 'rgba(90,200,255,0)'); gr.addColorStop(1, 'rgba(90,200,255,0)'); c.fillStyle = gr; c.beginPath(); c.arc(cx, cy, S * 1.15, 0, 7); c.fill(); }
  c.fillStyle = '#9fe0ff'; c.beginPath(); c.moveTo(cx, cy - 12); c.lineTo(cx + 8, cy + 10); c.lineTo(cx - 8, cy + 10); c.fill();
  for (const [i, t] of (s.blips || []).entries()) for (let j = 0; j < 9; j++) { c.fillStyle = i < s.i ? '#ff5040' : 'rgba(255,90,70,0.55)'; c.beginPath(); c.arc(X(t.x + (hash(i * 9 + j) - 0.5) * 0.22 + Math.sin(s.t * 3 + j) * 0.01), Y(t.y + (hash(i * 5 + j * 3) - 0.5) * 0.22), 3, 0, 7); c.fill(); }
};

// Relay nodes of the trace program, drawn under the seek cursor.
export const relays = (c, w, h, s, X, Y, S) => {
  c.fillStyle = 'rgba(0,6,2,0.72)'; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(77,255,136,0.12)'; c.lineWidth = 1; c.beginPath();
  for (let i = -12; i <= 12; i++) { c.moveTo(X(i / 4), 0); c.lineTo(X(i / 4), h); c.moveTo(0, Y(i / 4)); c.lineTo(w, Y(i / 4)); } c.stroke();
  const L = s.blips || [];
  glow(c, GREEN, 8); c.lineWidth = 2; c.beginPath(); c.moveTo(X(0), Y(0));
  L.forEach((t, i) => { if (i < s.i) c.lineTo(X(t.x), Y(t.y)); }); c.stroke();
  if (L[s.i]) { const p = s.i ? L[s.i - 1] : { x: 0, y: 0 }; c.setLineDash([4, 8]); c.lineDashOffset = -s.t * 40; c.beginPath(); c.moveTo(X(p.x), Y(p.y)); c.lineTo(X(L[s.i].x), Y(L[s.i].y)); c.stroke(); c.setLineDash([]); }
  c.shadowBlur = 0;
};
