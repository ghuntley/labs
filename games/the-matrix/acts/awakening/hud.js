// 2D painters for act 1 overlays and activities. Words keep to the edge docks of core/layout.js; only
// icons, rings and bars without words sit over the middle of the picture.
import { layout, measure, say, wrapText, project, viewFov, glyphs, thumbH } from '../../core/layout.js';

const G = '#4dffa0', DIM = '#1d6b45', INK = '#e8fff0', AMBER = '#ffc860', RED = '#ff7a60';
const MONO = '"MX Mono", ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace', BODY = '"MX Body", system-ui, "Segoe UI", sans-serif', COND = '"MX Cond", "Arial Narrow", system-ui, sans-serif', SERIF = 'Georgia, "Times New Roman", serif';
const mono = (c, px, w = '') => { c.font = `${w} ${Math.round(px)}px ${MONO}`; };
const sans = (c, px, w = 600) => { c.font = `${w} ${Math.round(px)}px ${BODY}`; };
const serif = (c, px, w = 400) => { c.font = `${w} ${Math.round(px)}px ${SERIF}`; };
const hsh = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const unit = (w, h) => Math.min(w / (h > w ? 12 : 16), h / 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function glow(c, col = G, b = 10) { c.fillStyle = col; c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = b; }
function flat(c) { c.shadowBlur = 0; }
function scan(c, w, h, a = 0.22) {
  flat(c); c.fillStyle = `rgba(0,0,0,${a})`; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
  const v = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.85)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
}
function vignette(c, w, h, rgb, a) {
  const m = Math.max(w, h), v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, m * 0.75); v.addColorStop(0, `rgba(${rgb},0)`); v.addColorStop(1, `rgba(${rgb},${a})`); c.fillStyle = v; c.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------- wording per device
const KEYS = { keys: { interact: 'E', crouch: 'Z', jump: 'Space', attack: 'J', dodge: 'C', move: 'WASD' }, pad: { interact: 'Y', crouch: 'D-pad', jump: 'A', attack: 'X', dodge: 'B', move: 'left stick' }, touch: { interact: 'Use', crouch: 'Duck', jump: 'Jump', attack: 'Hit', dodge: 'Dodge', move: 'the stick' } };
let DEV = 'keys', INP = null, DIRECT = false;
export const device = (g, s) => { INP = g?.input || null; DEV = KEYS[INP?.device] ? INP.device : 'keys'; DIRECT = DEV === 'touch' && !!s?.finger; };
// Touch players act on the screen itself, so instructions name the gesture.
const GESTURE = [[/\bHold \{interact\}/g, 'Hold'], [/\bhold \{interact\}/g, 'hold'], [/\bPress \{interact\}/g, 'Tap'], [/\bpress \{interact\}/g, 'tap'], [/\btap \{interact\}/g, 'tap'], [/\bTap \{interact\}/g, 'Tap'],
  [/\bAlternate left and right, or tap\b/g, 'Tap quickly'], [/\bSelect with \{interact\}/g, 'Tap what you want to inspect'], [/\bLeft and right:/g, 'Drag sideways:'], [/\bMove up and down\b/g, 'Drag up and down'], [/\bPush (up|down|left|right)\b/g, 'Swipe $1'], [/\bPull (up|down|left|right)\b/g, 'Swipe $1'],
  [/\bPress any key\b/g, 'Tap anywhere'], [/\bMove to sign\b/g, 'Draw to sign'], [/\bLook (around|where|for|toward|over)\b/g, 'Drag to look $1']];
// The control actually bound on this device, when the shell provides it.
export const fmt = t => {
  if (!t) return '';
  if (DIRECT) for (const [re, to] of GESTURE) t = t.replace(re, to);
  return t.replace(/\{(\w+)\}/g, (m, a) => (INP?.namer && INP.label(a)) || KEYS[DEV][a] || INP?.label?.(a) || a);
};

// ---------------------------------------------------------------- edge layout
// One layout per frame, shared by a screen painter and the activity drawn over it.
let frameL = null, frameKey = '';
const box = (x, y, w, h) => ({ x, y, w, h, cx: x + w / 2, cy: y + h / 2, r: x + w, b: y + h });
// Direct touch hides the corner controls, so in portrait the strip kept for them becomes the bottom dock.
// The shell's subtitles stay above it.
function under(L) {
  if (!L.tall || !L.thumbs) return L;
  const y = L.h - L.safe.b - thumbH(L.h) + L.gap, b = L.h - L.safe.b - Math.max(L.pad, Math.min(36, L.h * 0.04)), D = L.bottom = box(L.bottom.x, y, L.bottom.w, b - y), base = L.claim;
  let by = b; L.under = true;
  L.claim = (dock = 'bottom', size = L.px * 2, width) => {
    if (dock !== 'bottom' || by - size < D.y - 1) return base(dock === 'bottom' ? 'top' : dock, size, width);
    const cw = Math.min(width || D.w, D.w), r = box(D.cx - cw / 2, by - size, cw, size); by -= size + L.gap; r.dock = 'bottom'; return r;
  };
  return L;
}
function lay(w, h, g, over = false) {
  const key = `${w}x${h}:${g?.realTime}:${g?.input?.device}`;
  if (!(over && frameL && frameKey === key)) { frameL = layout(w, h, g); frameL.used = { top: 0, bottom: 0 }; frameKey = over ? '' : key; }
  else frameKey = '';
  if (over && DIRECT) under(frameL);
  return frameL;
}
const room = (L, d) => L[d].h - L.used[d];
function claim(L, d, size, width) { const r = L.claim(d, size, width); L.used[r.dock] = (L.used[r.dock] || 0) + size + L.gap; return r; }
const other = d => (d === 'top' ? 'bottom' : 'top');
// Text in a dock. Shrinks a little before it would spill out of both docks.
function text(c, L, d, t, o = {}) {
  t = fmt(t); if (!t) return null;
  let size = Math.round(o.size || L.px); const opt = { font: BODY, weight: 600, plate: 'rgba(0,6,3,0.66)', color: INK, ...o };
  const fit = dock => { opt.max = Math.min(o.max || 620, L[dock].w); opt.size = size; return measure(c, t, opt); };
  let m = fit(d);
  if (m.h > room(L, d)) { const d2 = other(d), m2 = fit(d2); if (m2.h <= room(L, d2) || room(L, d2) > room(L, d)) { d = d2; m = m2; } else m = fit(d); }
  while (m.h > room(L, d) && size > 12) { size -= 1; m = fit(d); }
  const r = claim(L, d, m.h, m.w); flat(c);
  return say(c, t, r.cx, r.cy, opt);
}
const callout = (c, L, d, t, color = G, o = {}) => text(c, L, d, t, { font: COND, size: L.px * 1.25, color, ...o });
// A slot for a wordless widget. It prefers the bottom dock and may lean into the picture when both are full.
function slot(L, size, width = 360, d = 'bottom') {
  if (room(L, d) < size && room(L, other(d)) >= size) d = other(d);
  else if (room(L, d) < size) { const D = L[d], cw = Math.min(width, D.w), y = d === 'bottom' ? D.b - L.used[d] - size : D.y + L.used[d]; L.used[d] += size + L.gap; return { x: D.cx - cw / 2, y, w: cw, h: size, cx: D.cx, cy: y + size / 2, r: D.cx + cw / 2, b: y + size, dock: d }; }
  return claim(L, d, size, width);
}
// Widget with its instruction. On cramped screens the instruction moves to the other edge.
function gauge(c, L, s, size, width, label = s.label, o) {
  const r = slot(L, size, width);
  text(c, L, r.dock, label, o);
  return r;
}
const noted = s => !!s.note && s.t - s.noteT < 4;
function note(c, L, s, d = 'top') {
  if (!noted(s)) return false;
  const a = s.t - s.noteT; c.globalAlpha = Math.min(1, a * 4, (4 - a) * 2); text(c, L, d, s.note, { color: '#f4ecd8', weight: 500 }); c.globalAlpha = 1; return true;
}
// Timing feedback takes the instruction's place for a moment.
const fbOn = s => !!s.fb && s.t - s.fbT < 0.7;
function feedback(c, L, s, d, label) {
  if (!fbOn(s)) return text(c, L, d, label);
  c.globalAlpha = Math.min(1, (0.7 - (s.t - s.fbT)) * 5);
  callout(c, L, d, s.fb, /MISS|OFF/.test(s.fb) ? RED : s.fb === 'PERFECT' ? '#fff' : G); c.globalAlpha = 1;
}
function bar(c, x, y, w, h, v, col = G) {
  flat(c); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 2, y - 2, w + 4, h + 4); c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x, y, w, h);
  glow(c, col, 8); c.fillRect(x, y, w * clamp(v, 0, 1), h); flat(c);
}
function pips(c, x, y, n, on, col = G) { for (let i = 0; i < n; i++) { c.fillStyle = i < on ? col : 'rgba(255,255,255,0.28)'; c.beginPath(); c.arc(x + (i - (n - 1) / 2) * 16, y, 4.5, 0, 7); c.fill(); } }
function arrow(c, x, y, d, k) { c.beginPath(); c.moveTo(x + d * k, y); c.lineTo(x - d * k * 0.6, y - k); c.lineTo(x - d * k * 0.6, y + k); c.fill(); }
// Key cap, or a touch ring when the whole screen is the button.
function keycap(c, x, y, px, col = G) {
  c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2;
  if (DIRECT) { c.beginPath(); c.arc(x, y, px * 0.75, 0, 7); c.stroke(); c.beginPath(); c.arc(x, y, px * 0.3, 0, 7); c.fill(); return; }
  const k = fmt('{interact}'); mono(c, Math.max(12, px * 0.8), 700); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(k, x, y + 1);
}
// The free area for a large instrument panel: beside the subject in landscape, above the thumbs in portrait.
function stage(L) {
  const { w, h, pad, safe } = L, top = safe.t + pad + (L.tall ? 64 : L.short ? 8 : 70), floor = L.thumbs && L.tall ? h - safe.b - thumbH(h) + 40 : h - safe.b - pad;
  return { top, floor, mid: (top + floor) / 2, w, h };
}
function rain(c, w, h, t, alpha = 1) {
  const px = Math.max(12, Math.round(Math.max(h, w * 0.56) / 34)), cols = Math.ceil(w / px); mono(c, px); c.textAlign = 'center'; c.textBaseline = 'top';
  const gl = '0123456789Z:.=*+-<>|¦ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍ';
  glyphs(c, () => {
    for (let i = 0; i < cols; i++) {
      const sp = 6 + hsh(i) * 14, len = 8 + hsh(i + 9) * 22, rows = h / px + len, head = (t * sp + hsh(i + 3) * 80) % (rows + 10);
      for (let k = 0; k < len; k++) { const r = Math.floor(head) - k; if (r < 0 || r * px > h) continue; c.globalAlpha = alpha * (1 - k / len); c.fillStyle = k === 0 ? '#eafff2' : G; c.fillText(gl[Math.floor(hsh(i * 31 + r * 7 + Math.floor(t * 4 + i)) * gl.length)], i * px + px / 2, r * px); }
    }
  });
  c.globalAlpha = 1;
}

// Opaque full-frame displays that replace the 3D view.
export const DIEGETIC = new Set(['rain', 'title', 'term', 'zero', 'card', 'search']);

// Full-screen overlays for g.screen({kind, paint}).
export const SCREENS = {
  rain(c, w, h, s, g) { const t = g.realTime - s.t0; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); rain(c, w, h, t + 3, s.alpha ?? 1); scan(c, w, h); },
  title(c, w, h, s, g) {
    const t = g.realTime - s.t0, u = unit(w, h); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); rain(c, w, h, t + 5, Math.max(0.08, 0.6 - t));
    const txt = s.text || 'THE MATRIX', rows = h > w ? txt.split(' ') : [txt], n = Math.max(...rows.map(r => r.length));
    const sp = Math.min(u * (h > w ? 1.5 : 1.15), w * 0.92 / n); serif(c, sp); c.textAlign = 'center'; c.textBaseline = 'middle';
    let i = 0;
    rows.forEach((row, r) => [...row].forEach((ch, j) => { i++; const off = t > 2.2 && hsh(i) < (t - 2.2) * 0.7; if (off) return; glow(c, '#c9ffd9', 18); c.globalAlpha = Math.min(1, t * 1.5); c.fillText(ch, w / 2 + (j - (row.length - 1) / 2) * sp, h / 2 + (r - (rows.length - 1) / 2) * sp * 1.5); }));
    c.globalAlpha = 1; scan(c, w, h);
  },
  // Phosphor terminal. {lines, cps, big, zoom}
  term(c, w, h, s, g) {
    const t = g.realTime - s.t0, u = unit(w, h); c.fillStyle = '#010603'; c.fillRect(0, 0, w, h);
    c.save(); const z = 1 + Math.min(0.12, (s.zoom || 0) * t); c.translate(w / 2, h / 2); c.scale(z, z); c.translate(-w / 2, -h / 2);
    const px = Math.max(15, u * (s.big ? 0.62 : 0.36) * (h > w ? 1.3 : 1)); mono(c, px); glow(c, G, 14); c.textBaseline = 'top'; c.textAlign = 'left';
    let n = s.cps === 0 ? 1e9 : Math.floor(Math.max(0, t - (s.delay || 0)) * (s.cps || 22)); const x = Math.max(20, w * (s.x ?? (h > w ? 0.1 : 0.14))); let y = h * (s.y ?? 0.3), cx = x, cy = y;
    const max = w - x * 2 - px;
    for (const l of s.lines || []) {
      const rows = c.measureText(l).width > max ? wrapText(c, l, max) : [l];
      for (const row of rows) { if (n < 0) break; const part = row.slice(0, n); c.fillText(part, x, y); cx = x + c.measureText(part).width; cy = y; n -= row.length + 1; y += px * 1.6; }
      n -= 7; if (n < 0) break;
    }
    if ((t * 1.8) % 1 < 0.55) c.fillRect(cx + 2, cy, px * 0.6, px);
    c.restore(); scan(c, w, h);
  },
  // The resolved number, pushed in until one zero fills the screen and opens.
  zero(c, w, h, s, g) {
    const t = g.realTime - s.t0, d = s.dur || 2.4, u = Math.min(1, t / d), e = u * u * u;
    const txt = s.text || '690', size = Math.min(h, w * 0.8) * 0.3 * Math.pow(40, e);
    c.fillStyle = '#010805'; c.fillRect(0, 0, w, h);
    const adv = size * 0.62; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < txt.length; i++) {
      const x = w / 2 + (i - (txt.length - 1)) * adv + (1 - Math.min(1, u * 2.5)) * adv; if (x < -size) continue;
      if (i === txt.length - 1) {
        const rx = size * 0.2, ry = size * 0.34, lw = size * 0.09;
        glow(c, '#7dffc0', 30); c.lineWidth = lw; c.beginPath(); c.ellipse(x, h / 2, rx, ry, 0, 0, 7); c.stroke();
        flat(c); c.globalCompositeOperation = 'destination-out'; c.globalAlpha = Math.min(1, u * 3); c.beginPath(); c.ellipse(x, h / 2, Math.max(1, rx - lw / 2), Math.max(1, ry - lw / 2), 0, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      } else { mono(c, Math.min(size, 4000), 700); glow(c, '#7dffc0', 30); c.fillText(txt[i], x, h / 2); }
    }
    flat(c); c.globalCompositeOperation = 'source-atop'; scan(c, w, h, 0.3); c.globalCompositeOperation = 'source-over';
  },
  // Ending or chapter card.
  card(c, w, h, s, g) {
    const t = g.realTime - s.t0, u = unit(w, h), k = h > w ? 1.3 : 1; c.fillStyle = s.bg || '#000'; c.globalAlpha = Math.min(1, t * 2); c.fillRect(0, 0, w, h);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const big = u * 0.7 * k, small = Math.max(15, u * 0.3 * k); serif(c, big); const head = wrapText(c, s.text || '', w * 0.86); sans(c, small, 400); const sub = s.sub ? wrapText(c, s.sub, w * 0.86) : [];
    let y = h * 0.45 - (head.length - 1) * big * 0.6;
    glow(c, s.color || '#d8ffe6', 12); serif(c, big); for (const l of head) { c.fillText(l, w / 2, y); y += big * 1.2; }
    flat(c); sans(c, small, 400); c.fillStyle = '#a9c9b5'; y += small * 0.4; for (const l of sub) { c.fillText(l, w / 2, y); y += small * 1.4; }
  },
  // Newspaper clippings in a search window.
  search(c, w, h, s, g) {
    const t = g.realTime - s.t0, tall = h > w, u = tall ? Math.min(w / 8.5, h / 16) : unit(w, h); c.fillStyle = '#02100c'; c.fillRect(0, 0, w, h);
    const heads = ['GLOBAL HUNT FOR HACKER CONTINUES', 'AIRPORT SIEGE: ONE SUSPECT', 'WHO IS MORPHEUS?', 'POLICE BAFFLED BY VANISHING MAN', 'REWARD POSTED FOR NET FUGITIVE'];
    for (let i = 0; i < 5; i++) {
      if (t < i * 0.45) break; const bw = u * 7, bh = u * 4.2;
      const x = tall ? (w - bw) * (i % 2 ? 0.85 : 0.15) : Math.min(w - bw - 10, w * (0.08 + 0.13 * i)), y = tall ? h * 0.1 + i * (h * 0.72 - bh) / 4 : h * (0.1 + 0.09 * ((i * 2) % 5));
      c.fillStyle = '#0c3a30'; c.fillRect(x, y, bw, bh); c.fillStyle = '#5fe0c0'; c.fillRect(x, y, bw, u * 0.3);
      c.fillStyle = '#8ff5d8'; c.fillRect(x + u * 0.15, y + u * 0.45, bw - u * 0.3, bh - u * 0.6);
      c.fillStyle = '#062018'; serif(c, u * 0.42, 700); c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText(heads[i], x + u * 0.3, y + u * 0.6, bw - u * 0.6);
      c.fillStyle = '#0b2a22'; c.fillRect(x + bw - u * 2.3, y + u * 1.3, u * 1.9, u * 2.4); c.fillStyle = '#3a8a74'; c.beginPath(); c.arc(x + bw - u * 1.35, y + u * 2.2, u * 0.5, 0, 7); c.fill(); c.fillRect(x + bw - u * 2.1, y + u * 2.8, u * 1.5, u * 0.75);
      c.fillStyle = 'rgba(6,32,24,0.55)'; for (let r = 0; r < 16; r++) c.fillRect(x + u * 0.3, y + u * 1.35 + r * u * 0.15, u * (3.6 + hsh(r + i) * 0.5), u * 0.06);
    }
    mono(c, Math.max(14, u * 0.4)); glow(c); c.textAlign = 'left'; c.fillText('searching' + '.'.repeat(1 + ((t * 3) | 0) % 3), w * 0.08, h * 0.9); scan(c, w, h);
  },
  // A page from Smith's dossier, held at the edge of the frame so the room stays in view.
  dossier(c, w, h, s, g) {
    const t = g.realTime - s.t0, L = lay(w, h, g), lines = s.lines || [];
    c.globalAlpha = Math.min(1, t * 4);
    const side = L.left && L.left.h > 200 && L.left.w > 220;
    const photo = (px, py, pw, ph, i) => {
      c.fillStyle = '#f4f4ee'; c.fillRect(px - 3, py - 3, pw + 6, ph + 6); c.fillStyle = '#39443c'; c.fillRect(px, py, pw, ph);
      const hx = px + pw * (0.42 + i * 0.16), r = ph * 0.18; c.fillStyle = '#7d8a80'; c.beginPath(); c.arc(hx, py + ph * 0.4, r, 0, 7); c.fill(); c.fillRect(hx - r * 1.4, py + ph * 0.62, r * 2.8, ph * 0.38);
      c.strokeStyle = '#b22'; c.lineWidth = 2.5; c.beginPath(); c.arc(hx, py + ph * 0.4, r * 1.55, 0, 7); c.stroke();
    };
    const stamp = (x, y, px) => { mono(c, px, 700); const sw = c.measureText(s.stamp || 'RESTRICTED').width + px; c.strokeStyle = c.fillStyle = 'rgba(160,30,30,0.85)'; c.lineWidth = 2; c.strokeRect(x - sw / 2, y - px * 0.8, sw, px * 1.6); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.stamp || 'RESTRICTED', x, y + 1); c.textAlign = 'left'; c.textBaseline = 'top'; };
    let px = Math.max(13, Math.round(L.px * 0.85)), cols, bw, bh, x, y, pad, lh, rows;
    const size = () => { pad = Math.round(px * 0.8); lh = Math.round(px * 1.45); rows = Math.ceil(lines.length / cols); bh = pad * 2 + lh * (rows + 1.3) + (side ? px * 8 : 0); };
    if (side) { cols = 1; bw = Math.min(L.left.w - 8, 340); size(); while (bh > L.left.h && px > 12) { px--; size(); } x = L.left.x + 6; y = L.left.y + Math.max(0, (L.left.h - bh) / 2); }
    else {
      const d = room(L, 'top') >= room(L, 'bottom') ? 'top' : 'bottom', D = L[d];
      cols = D.w > 520 ? 2 : 1; bw = Math.min(D.w, cols > 1 ? 640 : 420); size(); while (bh > D.h && px > 12) { px--; size(); }
      if (bh > D.h && cols === 1) { cols = 2; size(); }
      const r = claim(L, d, bh, bw); x = r.x; y = r.y;
    }
    c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 18; c.fillStyle = '#173d26'; c.fillRect(x - 6, y - 6, bw + 12, bh + 12); flat(c); c.fillStyle = '#dfe6d6'; c.fillRect(x, y, bw, bh);
    c.fillStyle = '#1a1f1a'; c.textAlign = 'left'; c.textBaseline = 'top'; mono(c, px + 1, 700);
    const sw = side ? 0 : px * 7; c.fillText(s.title || '', x + pad, y + pad, bw - pad * 2 - sw);
    if (!side) stamp(x + bw - pad - sw / 2 + 4, y + pad + px * 0.5, Math.max(12, px - 2));
    c.fillStyle = '#1a1f1a'; c.fillRect(x + pad, y + pad + lh * 1.05, bw - pad * 2, 1.5); mono(c, px);
    const cw = (bw - pad * 2) / cols;
    lines.forEach((l, i) => c.fillText(l, x + pad + Math.floor(i / rows) * cw, y + pad + lh * (1.4 + i % rows), cw - 6));
    if (side) { const pw = (bw - pad * 3) / 2, ph = px * 4.4, py = y + bh - pad - ph - px * 2.4; photo(x + pad, py, pw, ph, 0); photo(x + pad * 2 + pw, py, pw, ph, 1); stamp(x + bw / 2, y + bh - pad - px * 0.8, px + 2); }
    c.globalAlpha = 1;
  },
};

// ---------------------------------------------------------------- activity painters
// Where the larger instruments sit, shared with the touch handling in play.js.
export function huntBox(w, h, g) {
  const L = layout(w, h, g);
  // Upright: a wide housing low on the screen, gauge beside the scope, so the action stays in view above it.
  if (L.tall) {
    const R = Math.min((w - L.safe.l - L.safe.r - 2 * L.pad) / 3.5, (thumbH(h) - 2 * L.pad) / 2.3), hw = R * 3.5, hh = R * 2.3, hx = (w - hw) / 2;
    const hy = h - L.safe.b - L.pad - hh - (L.thumbs ? 0 : L.px * 6);
    return { x: hx + R * 1.15, y: hy + R * 1.15, R, k: R / 2.6, wide: true, hx, hy, hw, hh };
  }
  // The housing spans 2.3 R wide and 2.95 R tall, with the scope centre 1.15 R below its top.
  const top = L.safe.t + L.pad + (L.short ? 44 : 76), right = w - L.safe.r - L.pad - (L.thumbs && L.short ? 100 : 0), availW = right - (L.bottom.r - (L.short ? 60 : 0));
  const R = Math.min((h - L.safe.b - L.pad - top) / 2.95, Math.max(availW, w * 0.24) / 2.3, 190);
  const x = right - R * 1.15, y = top + R * 1.15 + Math.max(0, (h - L.pad - top - R * 2.95) / 2) * (L.short ? 0 : 0.6);
  return { x, y, R, k: R / 2.6, hx: x - R * 1.15, hy: y - R * 1.15, hw: R * 2.3, hh: R * 2.95 };
}
export function signBox(w, h, g) {
  const L = layout(w, h, g), S = stage(L), bw = Math.min(w * (L.tall ? 0.8 : 0.42), 480), bh = Math.min(bw / 2, h * 0.36);
  return { x: w / 2 - bw / 2, y: S.mid - bh / 2 - (L.tall ? 0 : h * 0.06), w: bw, h: bh };
}
// The extreme close-up on Morpheus's glasses. Proportions of the pair in units of half the distance between
// lens centres, and where the pair sits on a screen of this aspect: `fill` is the share of the width it spans,
// `cy` its centre down the screen and `dx` how far each lens centre lies from the middle, as a share of the width.
export const LENS = { rx: 0.8, ry: 0.62 };
export function lensFrame(asp) {
  const half = 1 + LENS.rx, ratio = LENS.ry / half;
  const fill = Math.min(0.94, (asp < 1 ? 0.5 : 0.6) / (ratio * asp));
  return { fill, cy: asp < 1 ? 0.42 : 0.44, dx: fill / 2 / half };
}
export function pillBox(w, h, g) {
  const L = layout(w, h, g), k = clamp(Math.min(w, h) / 9, 40, 80);
  // Upright, the cards sit low and leave his face clear.
  if (L.tall) return { dx: Math.min(w * 0.24, 150), y: Math.max(L.clear.b - k * 0.7, h - L.safe.b - Math.max(40, h * 0.06) - k * 0.75 - L.px * 2.6), k, bw: Math.min(w * 0.42, 240) };
  // Otherwise a low card under each lens, below the middle of the picture.
  const bh = Math.max(52, L.px * 3.4), bw = Math.min(Math.max(200, L.px * 12), w * 0.4), r = bh * 0.4;
  const dx = Math.min(Math.max(lensFrame(w / h).dx * w, bw / 2 + 8), w / 2 - bw / 2 - L.safe.l - L.pad);
  return { dx, y: Math.max(L.clear.b + bh / 2, h - L.safe.b - L.pad - bh / 2), k: r / 0.55, bw, bh, row: true };
}
export function traceBox(w, h, s) {
  const tall = h > w, u = unit(w, h), cw = tall ? Math.min(w / 7.5, 90) : Math.min(u * 0.95, w / (s.n + 1.5)), ch = cw * 0.92, z = 1 + (s.zoom ?? s.locked / s.n) * 0.35;
  const top = tall ? h * 0.2 : h * 0.22, y0 = top + ch * z * 1.1, bh = Math.min(h * (tall ? 0.55 : 0.8) - y0, ch * z * 9);
  return { cw, ch, z, top, y0, bh, pan: tall ? 1 : 0.5 };
}

export const DRAW = {
  // A wall of falling digits that thins as the number resolves. The live column holds the tuning band.
  trace(c, w, h, s, g) {
    const prog = s.locked / s.n; c.fillStyle = '#010805'; c.fillRect(0, 0, w, h);
    const { cw, ch, z, top, y0, bh, pan } = traceBox(w, h, s), ax = s.camX ?? s.locked;
    const X = i => w / 2 + (i - (s.n - 1) / 2 - (ax - (s.n - 1) / 2) * (pan === 1 ? 0.85 : pan * (z - 1) / 0.35)) * cw * z;
    const rows = Math.ceil((h - top) / (ch * z)) + 1, tick = Math.floor(s.t * 16);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    mono(c, ch * 0.78 * z);
    const digit = (i, r, sp = 1) => String(Math.floor(hsh(i * 17.3 + r * 3.1 + Math.floor(tick * sp + hsh(i + r) * 9) * 0.37) * 10));
    // Filler columns on both sides fall away first.
    const extra = Math.ceil(w / cw / 2);
    for (let i = -extra; i < s.n + extra; i++) {
      const x = X(i); if (x < -cw || x > w + cw) continue;
      const side = i < 0 || i >= s.n, act = i === s.locked;
      if (side && hsh(i * 5.1) < prog * 2.2 - 0.1) continue;
      if (!side && i < s.locked) continue;
      const fall = (s.t * (5 + hsh(i) * 6)) ;
      for (let r = 0; r < rows; r++) {
        const y = top + r * ch * z, wave = 0.55 + 0.45 * Math.sin((r - fall) * 0.45 + i);
        let a = side ? 0.6 * wave : 0.85 * wave;
        if (!side && !act && r > rows * (1.3 - prog)) a *= 0.25;
        if (act) a = 0.3;
        c.globalAlpha = a; c.fillStyle = G; c.fillText(digit(i, r, act ? 2 : 1), x, y);
      }
    }
    c.globalAlpha = 1;
    // Resolved digits.
    mono(c, ch * 0.95 * z, 700); glow(c, '#c8ffe0', 16);
    for (let i = 0; i < s.locked; i++) { const pop = i >= s.locked - (s.step || 1) ? Math.max(0, 1 - (s.t - (s.lockT || 0)) * 3) : 0; c.save(); c.translate(X(i), top); c.scale(1 + pop * 0.5, 1 + pop * 0.5); c.fillText(s.digits[i], 0, 0); c.restore(); }
    flat(c);
    if (s.locked < s.n) {
      const x = X(s.locked), Y = v => y0 + bh * (1 - v), bw = cw * z * 0.95;
      c.fillStyle = 'rgba(0,10,5,0.85)'; c.fillRect(x - bw / 2, y0 - 6, bw, bh + 12);
      const gr = c.createLinearGradient(0, Y(s.band + s.width), 0, Y(s.band - s.width)); gr.addColorStop(0, 'rgba(60,255,150,0.15)'); gr.addColorStop(0.5, `rgba(90,255,170,${0.45 + s.lock * 0.4})`); gr.addColorStop(1, 'rgba(60,255,150,0.15)');
      c.fillStyle = gr; c.fillRect(x - bw / 2, Y(s.band + s.width), bw, Y(s.band - s.width) - Y(s.band + s.width));
      mono(c, ch * 0.7 * z, 700);
      const n = Math.floor(bh / (ch * z * 0.8));
      for (let r = 0; r <= n; r++) { const v = r / n, inb = Math.abs(v - s.band) < s.width; c.globalAlpha = inb ? 1 : 0.25; if (inb) glow(c, '#d8ffe8', 10); else { flat(c); c.fillStyle = G; } c.fillText(inb && s.lock > 0.6 ? s.digits[s.locked] : digit(s.locked, r, 2), x, Y(v)); }
      c.globalAlpha = 1;
      glow(c, s.inside ? '#ffffff' : '#ffd27a', 14); const cy = Y(s.cur), k = cw * 0.22;
      for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x + d * bw / 2, cy); c.lineTo(x + d * (bw / 2 + k * 1.4), cy - k); c.lineTo(x + d * (bw / 2 + k * 1.4), cy + k); c.fill(); }
      c.fillRect(x - bw / 2, cy - 1.5, bw, 3);
      // The digit being resolved fills from below.
      glow(c, '#eafff2', 18); mono(c, ch * 0.95 * z, 700); c.fillText(s.inside ? s.digits[s.locked] : digit(s.locked, 99, 3), x, top);
      c.fillRect(x - bw / 2, top + ch * z * 0.55, bw * s.lock, 4);
      flat(c);
    }
    scan(c, w, h, 0.3); text(c, lay(w, h, g, true), 'top', s.label);
  },
  keys(c, w, h, s, g) {
    const u = unit(w, h); c.fillStyle = '#010603'; c.fillRect(0, 0, w, h);
    const fs = h > w ? Math.max(20, w / 15) : Math.min(u * 0.7, (w * 0.9) / (s.msg.length * 0.62)); mono(c, fs); glow(c, G, 16); c.textAlign = 'left'; c.textBaseline = 'middle';
    const rows = wrapText(c, s.msg, w * 0.88), x = w / 2 - Math.max(...rows.map(r => c.measureText(r).width)) / 2; let left = s.n, y = h * 0.42 - (rows.length - 1) * fs * 0.7, cx = x, cy = y;
    for (const r of rows) { if (left < 0) break; const part = r.slice(0, left); c.fillText(part, x, y); cx = x + c.measureText(part).width; cy = y; left -= r.length + 1; y += fs * 1.4; }
    if ((s.t * 1.8) % 1 < 0.55) c.fillRect(cx + 4, cy - fs * 0.54, fs * 0.57, fs * 1.08);
    // A row of keys lighting as they are struck.
    const k = Math.min(u * 0.6, w / 14), ky = h * (h > w ? 0.56 : 0.62);
    for (let i = 0; i < 12; i++) { const on = s.hitK === i && s.t - s.hitT < 0.15; flat(c); c.strokeStyle = on ? '#fff' : DIM; c.fillStyle = on ? G : 'rgba(30,100,70,0.15)'; const kx = w / 2 + (i - 6) * k; c.fillRect(kx, ky, k * 0.83, k * 0.83); c.strokeRect(kx, ky, k * 0.83, k * 0.83); }
    scan(c, w, h); text(c, lay(w, h, g, true), 'bottom', s.label);
  },
  // Progress meter with a label, kept low and out of the picture.
  meter(c, w, h, s, g) { const L = lay(w, h, g, true), r = gauge(c, L, s, 12, 380); bar(c, r.x, r.y + 3, r.w, 6, s.v, s.color || G); },
  breathe(c, w, h, s, g) {
    const L = lay(w, h, g, true), R = L.short ? 20 : 28;
    vignette(c, w, h, '0,0,0', 0.7 - s.p * 0.5);
    const r = gauge(c, L, s, R * 2 + 6, 300, s.inhale ? `Breathe in · ${fmt(s.label)}` : 'Breathe out · Let go', { color: s.good ? G : INK }), x = r.cx, y = r.cy;
    c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(x, y, R, 0, 7); c.stroke();
    glow(c, s.good ? G : '#e8e0c8', 12); c.lineWidth = 4; c.beginPath(); c.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + 6.283 * s.p); c.stroke();
    c.globalAlpha = 0.4; c.beginPath(); c.arc(x, y, R * (0.3 + s.ring * 0.55), 0, 7); c.fill(); c.globalAlpha = 1; flat(c);
  },
  tap(c, w, h, s, g) {
    const L = lay(w, h, g, true), px = L.px, k = DIRECT ? '' : fmt('{interact}');
    c.globalAlpha = Math.min(1, s.t * 4); flat(c);
    mono(c, px * 0.85, 700); const kw = DIRECT ? px * 1.6 : Math.max(px * 1.7, c.measureText(k).width + px * 0.8);
    const o = { size: px, font: BODY, plate: false, max: Math.min(L.bottom.w, 560) - kw - px * 2 }, m = measure(c, fmt(s.label), o);
    const bw = kw + m.w + px * 2, bh = Math.max(DIRECT ? 44 : 0, m.h + px), r = claim(L, 'bottom', bh, bw);
    c.fillStyle = 'rgba(0,6,3,0.66)'; c.fillRect(r.x, r.y, r.w, r.h);
    const kx = r.x + px * 0.6; if (!DIRECT) { c.strokeStyle = G; c.lineWidth = 2; c.strokeRect(kx, r.cy - px * 0.8, kw, px * 1.6); }
    keycap(c, kx + kw / 2, r.cy, px); say(c, fmt(s.label), kx + kw + px * 0.7, r.cy, { ...o, align: 'left', color: INK });
    c.globalAlpha = 1;
  },
  swipe(c, w, h, s, g) {
    const L = lay(w, h, g, true), vert = !!s.dy, len = vert ? (L.short ? 24 : 36) : 100;
    const r = gauge(c, L, s, vert ? len * 2 + 16 : 34, 240), a = Math.atan2(-s.dy, s.dx);
    c.save(); c.translate(r.cx, r.cy); c.rotate(a);
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(-len - 2, -6, len * 2 + 4, 12); c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(-len, -4, len * 2, 8); glow(c, s.color || G, 10); c.fillRect(-len, -4, len * 2 * s.v, 8);
    const hx = -len + len * 2 * s.v + (s.v < 0.02 ? ((s.t * 1.2) % 1) * len : 0); c.lineWidth = 4; c.beginPath(); c.moveTo(hx - 10, -13); c.lineTo(hx + 4, 0); c.lineTo(hx - 10, 13); c.stroke();
    c.restore();
  },
  chase(c, w, h, s, g) {
    const L = lay(w, h, g, true), u = Math.min(w, h) / 9;
    if (s.danger > 0) vignette(c, w, h, '150,10,10', 0.55 * s.danger);
    if (s.gap !== undefined) {
      const col = s.gap < 0.35 ? '#ff6a50' : G, o = { size: Math.max(13, L.px * 0.85), font: COND, plate: false, max: 200 }, lab = (s.gapLabel || 'Lead').toUpperCase(), m = measure(c, lab, o);
      const r = slot(L, Math.max(22, m.h + 4), 340, 'top'); c.fillStyle = 'rgba(0,6,3,0.6)'; c.fillRect(r.x, r.y, r.w, r.h);
      say(c, lab, r.x + 10, r.cy, { ...o, align: 'left', color: INK }); const bx = r.x + m.w + 22; bar(c, bx, r.cy - 4, r.r - bx - 10, 8, s.gap, col);
    }
    if (s.prompt) callout(c, L, 'bottom', s.prompt, s.perfect ? '#ffffff' : G, { size: L.px * (s.perfect ? 1.5 : 1.25) });
    if (s.aim > 0) { c.strokeStyle = `rgba(255,80,60,${0.4 + s.aim * 0.6})`; c.lineWidth = 4; c.beginPath(); c.arc(w / 2, h * 0.55, u * (1.4 - s.aim), 0, 7); c.stroke(); }
  },
  stealth(c, w, h, s, g) {
    const L = lay(w, h, g, true), r = slot(L, 36, 190, 'top'), x = r.x + 26, y = r.cy, k = 34;
    const col = s.det > 0.6 ? '#ff5a48' : s.det > 0.05 ? AMBER : '#bfe8d8';
    // Eye that opens with suspicion.
    const o = 0.08 + s.det * 0.5; c.fillStyle = 'rgba(0,6,3,0.62)'; c.fillRect(r.x, r.y, r.w, r.h);
    c.strokeStyle = col; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x - k * 0.5, y); c.quadraticCurveTo(x, y - k * o * 1.6, x + k * 0.5, y); c.quadraticCurveTo(x, y + k * o * 1.6, x - k * 0.5, y); c.stroke();
    if (s.det > 0.05) { c.fillStyle = col; c.beginPath(); c.arc(x, y, k * 0.12 * (0.5 + s.det), 0, 7); c.fill(); }
    say(c, s.det > 0.6 ? 'SPOTTED' : s.det > 0.05 ? 'SUSPICIOUS' : s.hidden ? 'HIDDEN' : s.crouch ? 'UNSEEN' : 'EXPOSED', r.x + 54, y, { size: Math.max(14, L.px * 0.95), font: COND, plate: false, align: 'left', color: col, max: 130 });
    if (s.dir !== undefined && s.det > 0.05) { const R = Math.min(w, h) * 0.3; c.save(); c.translate(w / 2, h / 2); c.rotate(s.dir); c.fillStyle = col; c.beginPath(); c.moveTo(0, -R); c.lineTo(-16, -R + 22); c.lineTo(16, -R + 22); c.fill(); c.restore(); }
    if (s.go) callout(c, L, 'bottom', s.go, s.go === 'GO' ? G : AMBER, { size: L.px * 1.5 });
    text(c, L, 'bottom', s.label);
  },
  ledge(c, w, h, s, g) {
    const L = lay(w, h, g, true), R = L.short ? 44 : 70, r = slot(L, R * 0.75 + 22, R * 2.4), x = r.cx, y = r.y + R + 6;
    c.save(); c.beginPath(); c.rect(r.x - 10, r.y - 10, r.w + 20, R * 0.75 + 14); c.clip();
    c.lineWidth = R * 0.1; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.beginPath(); c.arc(x, y, R, -Math.PI * 0.85, -Math.PI * 0.15); c.stroke();
    c.strokeStyle = 'rgba(77,255,160,0.7)'; c.beginPath(); c.arc(x, y, R, -Math.PI * 0.62, -Math.PI * 0.38); c.stroke();
    c.strokeStyle = 'rgba(255,90,70,0.85)'; for (const k of [-1, 1]) { c.beginPath(); c.arc(x, y, R, -Math.PI / 2 + k * Math.PI * 0.27, -Math.PI / 2 + k * Math.PI * 0.35, k < 0); c.stroke(); }
    const a = -Math.PI / 2 + s.sway * Math.PI * 0.35; c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * R * 1.08, y + Math.sin(a) * R * 1.08); c.stroke();
    c.restore();
    if (s.warn) { glow(c, '#ffe0a0', 10); for (let i = 0; i < 2; i++) arrow(c, x + s.warn * (R * 1.25 + i * 16), r.y + R * 0.35, s.warn, 9); flat(c); }
    bar(c, r.x, r.b - 8, r.w, 6, s.grip, '#9fd8ff');
    if (s.warn) callout(c, L, 'top', s.warn < 0 ? '◀ Gust from the right' : 'Gust from the left ▶', '#ffe0a0');
    else text(c, L, 'top', DIRECT || DEV !== 'touch' ? s.label : s.touchLabel || s.label);
  },
  // The extractor's instruments: an ultrasound scope in a worn metal housing, with an analogue gauge.
  hunt(c, w, h, s, g) {
    const L = lay(w, h, g, true), { x, y, R, k: u, wide, hx, hy, hw, hh } = huntBox(w, h, g);
    text(c, L, 'top', s.label);
    const rr = Math.max(10, R * 0.12);
    const box = (bx, by, bw, bh, r) => { c.beginPath(); c.moveTo(bx + r, by); c.arcTo(bx + bw, by, bx + bw, by + bh, r); c.arcTo(bx + bw, by + bh, bx, by + bh, r); c.arcTo(bx, by + bh, bx, by, r); c.arcTo(bx, by, bx + bw, by, r); c.closePath(); };
    const body = c.createLinearGradient(hx, hy, hx + hw, hy + hh); body.addColorStop(0, 'rgba(58,64,66,0.94)'); body.addColorStop(0.5, 'rgba(26,30,32,0.94)'); body.addColorStop(1, 'rgba(14,16,18,0.94)');
    c.fillStyle = body; box(hx, hy, hw, hh, rr); c.fill(); c.strokeStyle = 'rgba(190,205,210,0.45)'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#8a9294'; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { c.beginPath(); c.arc(hx + (i ? hw - rr : rr), hy + (j ? hh - rr : rr), Math.max(2.5, R * 0.025), 0, 7); c.fill(); }
    c.fillStyle = '#05080a'; c.beginPath(); c.arc(x, y, R * 1.06, 0, 7); c.fill();
    c.save(); c.beginPath(); c.arc(x, y, R, 0, 7); c.clip();
    const bg = c.createRadialGradient(x, y - R * 0.3, 0, x, y, R * 1.1); bg.addColorStop(0, s.slip > 0 ? '#3a1830' : '#0d3a5c'); bg.addColorStop(1, '#020a14'); c.fillStyle = bg; c.fillRect(x - R, y - R, R * 2, R * 2);
    // Tissue bands and speckle.
    c.lineWidth = R * 0.08; for (let i = 0; i < 5; i++) { c.strokeStyle = `rgba(110,190,255,${0.05 + i * 0.012})`; c.beginPath(); c.arc(x + Math.sin(i * 2) * R * 0.2, y + R * (1.6 + i * 0.05), R * (1.0 + i * 0.33), 3.6, 5.8); c.stroke(); }
    const fr = Math.floor(s.t * 14);
    for (let i = 0; i < 220; i++) { const a = hsh(i + fr * 0.37) * 6.28, r = Math.sqrt(hsh(i * 1.3 + fr)) * R; c.fillStyle = `rgba(140,205,255,${0.04 + 0.14 * hsh(i + fr)})`; c.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r, 2 + (i % 3), 2); }
    c.strokeStyle = 'rgba(120,190,255,0.16)'; c.lineWidth = 1; for (let i = 1; i < 4; i++) { c.beginPath(); c.arc(x, y, R * i / 4, 0, 7); c.stroke(); }
    c.beginPath(); c.moveTo(x - R, y); c.lineTo(x + R, y); c.moveTo(x, y - R); c.lineTo(x, y + R); c.stroke();
    const P = (px, py) => [x + px * R, y - py * R];
    // The bug: a segmented body with thrashing legs.
    const [bx, by] = P(s.bx, s.by), col = s.slip > 0 ? '#ffb0a0' : s.on ? '#eaffff' : '#bfe6ff', sz = Math.max(u, 34);
    c.save(); c.translate(bx, by); c.rotate(-s.ba); glow(c, col, 10); c.lineWidth = Math.max(1.5, sz * 0.03); c.lineCap = 'round';
    const seg = i => [-i * sz * 0.075, Math.sin(s.t * 13 - i * 0.8) * sz * 0.012 * i];
    c.beginPath(); for (let i = 1; i < 7; i++) for (const d of [-1, 1]) { const [sx, sy] = seg(i), w2 = Math.sin(s.t * 20 + i * 1.7 + d) * sz * 0.06; c.moveTo(sx, sy); c.lineTo(sx + w2, sy + d * sz * 0.16); c.lineTo(sx - sz * 0.06 + w2, sy + d * sz * 0.26); }
    for (const d of [-1, 1]) { c.moveTo(0, 0); c.quadraticCurveTo(sz * 0.2, d * sz * 0.05, sz * 0.3, d * sz * (0.16 + Math.sin(s.t * 9) * 0.05)); } c.stroke();
    for (let i = 8; i >= 0; i--) { const [sx, sy] = seg(i); c.beginPath(); c.ellipse(sx, sy, sz * 0.05, sz * (0.1 - i * 0.009), 0, 0, 7); c.fill(); }
    c.beginPath(); c.arc(sz * 0.04, 0, sz * 0.11, 0, 7); c.fill(); c.restore();
    if (!s.phase) {
      const [cx, cy] = P(s.cx, s.cy), r = s.r * R; glow(c, s.on ? G : '#ffd27a', 10); c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
      c.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(cx + dx * r * 0.7, cy + dy * r * 0.7); c.lineTo(cx + dx * r * 1.35, cy + dy * r * 1.35); } c.stroke();
      if (s.pull) { c.globalAlpha = 0.5; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, r * (1.6 - ((s.t * 3) % 1) * 0.6), 0, 7); c.stroke(); c.globalAlpha = 1; }
    }
    c.restore(); flat(c);
    c.strokeStyle = '#7c8688'; c.lineWidth = Math.max(3, R * 0.04); c.beginPath(); c.arc(x, y, R * 1.03, 0, 7); c.stroke();
    // Charge ring around the scope.
    if (!s.phase) { glow(c, '#7cc4ff', 10); c.lineWidth = Math.max(4, R * 0.05); c.beginPath(); c.arc(x, y, R * 1.03, -Math.PI / 2, -Math.PI / 2 + 6.283 * s.p); c.stroke(); flat(c); }
    // Gauge: small while hunting, filling the scope once charged.
    const dial = (gx, gy, gr) => {
      c.fillStyle = '#111'; c.beginPath(); c.arc(gx, gy, gr * 1.08, Math.PI, 0); c.lineTo(gx + gr * 1.08, gy + gr * 0.12); c.lineTo(gx - gr * 1.08, gy + gr * 0.12); c.fill();
      c.fillStyle = '#e2dcc4'; c.beginPath(); c.arc(gx, gy, gr, Math.PI, 0); c.fill();
      c.strokeStyle = '#c22'; c.lineWidth = Math.max(5, gr * 0.14); c.beginPath(); c.arc(gx, gy, gr * 0.88, Math.PI * (1.5 - s.win), Math.PI * (1.5 + s.win)); c.stroke();
      c.strokeStyle = '#333'; c.lineWidth = 1.5; c.beginPath(); for (let i = 0; i <= 20; i++) { const a = Math.PI * (1 + i / 20), r0 = i % 2 ? 0.74 : 0.66; c.moveTo(gx + Math.cos(a) * gr * r0, gy + Math.sin(a) * gr * r0); c.lineTo(gx + Math.cos(a) * gr * 0.8, gy + Math.sin(a) * gr * 0.8); } c.stroke();
      const na = Math.PI * (1 + s.needle); c.strokeStyle = '#111'; c.lineWidth = Math.max(3, gr * 0.05); c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + Math.cos(na) * gr * 0.92, gy + Math.sin(na) * gr * 0.92); c.stroke();
      c.fillStyle = '#222'; c.beginPath(); c.arc(gx, gy, Math.max(4, gr * 0.09), 0, 7); c.fill();
    };
    if (s.phase) { c.fillStyle = 'rgba(0,0,0,0.6)'; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); dial(x, y + R * 0.4, R * 0.85); }
    else if (wide) dial(x + R * 1.72, y - R * 0.1, R * 0.48);
    else dial(x - R * 0.55, y + R * 1.66, u * 0.72);
    // Segmented charge lamps, in two columns beside the scope on a wide housing.
    if (wide) {
      for (let i = 0; i < 10; i++) { const on = s.p * 10 > i + 0.01; if (on) glow(c, s.phase || i > 7 ? '#ff6a50' : '#7cc4ff', 8); else { flat(c); c.fillStyle = 'rgba(255,255,255,0.1)'; } c.fillRect(x + R * 1.24 + (i % 2) * R * 0.5, y + R * (0.78 - Math.floor(i / 2) * 0.17), R * 0.46, R * 0.13); }
      flat(c); return;
    }
    const lx = s.phase ? x - R * 0.9 : x - R * 0.1, lw = s.phase ? R * 1.8 : R * 1.05, n = 10;
    for (let i = 0; i < n; i++) { const on = s.p * n > i + 0.01; if (on) glow(c, s.phase || i > 7 ? '#ff6a50' : '#7cc4ff', 8); else { flat(c); c.fillStyle = 'rgba(255,255,255,0.1)'; } c.fillRect(lx + i * lw / n, y + R * 1.3, lw / n - 3, Math.max(8, u * 0.3)); }
    flat(c);
  },
  // Oscilloscope docked low, so the room stays in view above it.
  lock(c, w, h, s, g) {
    const L = lay(w, h, g, true), bh = L.short ? 54 : L.tall ? 100 : 96, r = gauge(c, L, s, bh + 22, 520), x = r.x, y = r.y, bw = r.w;
    c.fillStyle = 'rgba(0,12,6,0.82)'; c.fillRect(x, y, bw, bh); c.strokeStyle = 'rgba(29,107,69,0.6)'; c.lineWidth = 1;
    c.beginPath(); for (let i = 1; i < 10; i++) { c.moveTo(x + bw * i / 10, y); c.lineTo(x + bw * i / 10, y + bh); } for (let i = 1; i < 4; i++) { c.moveTo(x, y + bh * i / 4); c.lineTo(x + bw, y + bh * i / 4); } c.stroke();
    c.strokeStyle = s.on ? G : DIM; c.lineWidth = 1.5; c.strokeRect(x, y, bw, bh);
    const wave = (f, ph, col, amp, dash) => { glow(c, col, 10); c.lineWidth = 2.5; c.setLineDash(dash); c.beginPath(); for (let i = 0; i <= 120; i++) { const k = i / 120, v = Math.sin(k * f * 6.28 + ph) * amp; c.lineTo(x + k * bw, y + bh / 2 - v * bh * 0.4); } c.stroke(); c.setLineDash([]); };
    wave(2 + s.target * 5, s.t * 3, 'rgba(255,255,255,0.6)', 0.8, [8, 6]); wave(2 + s.cur * 5, s.t * 3, s.on ? G : AMBER, 0.8, []);
    // Which way to tune.
    if (!s.on) { const d = s.target > s.cur ? 1 : -1; glow(c, AMBER, 6); arrow(c, d > 0 ? x + bw - 16 : x + 16, y + bh / 2, d, 9); }
    flat(c);
    // One segment per stage.
    const seg = (bw - (s.stages - 1) * 8) / s.stages;
    for (let i = 0; i < s.stages; i++) bar(c, x + i * (seg + 8), y + bh + 10, seg, 7, i < s.stage ? 1 : i === s.stage ? s.p : 0);
  },
  pills(c, w, h, s, g) {
    const L = lay(w, h, g, true), B = pillBox(w, h, g), k = B.k;
    if (s.wait) return;
    for (const [d, col, name, what] of [[-1, '#4a8bff', 'BLUE', 'Wake at home'], [1, '#ff4a4a', 'RED', 'See the truth']]) {
      const on = s.sel === d, x = w / 2 + d * B.dx, y = B.y;
      const bx = x - B.bw / 2, by = B.row ? y - B.bh / 2 : y - k * 0.75, bh = B.row ? B.bh : k * 1.5 + L.px * 2.6, ix = B.row ? bx + bh / 2 + 4 : x;
      c.globalAlpha = on ? 1 : 0.75;
      c.fillStyle = 'rgba(0,4,8,0.66)'; c.fillRect(bx, by, B.bw, bh);
      if (on) { c.strokeStyle = col; c.lineWidth = 2; c.strokeRect(bx, by, B.bw, bh); }
      glow(c, col, on ? 24 : 6); c.beginPath(); c.ellipse(ix, y, k * 0.36, k * 0.16, -0.4, 0, 7); c.fill();
      if (on) { c.strokeStyle = '#fff'; c.lineWidth = B.row ? 3 : 4; c.beginPath(); c.arc(ix, y, k * 0.55, -Math.PI / 2, -Math.PI / 2 + 6.283 * Math.max(0.02, s.p)); c.stroke(); }
      flat(c);
      const tx = B.row ? x + bh / 2 : x, tw = B.row ? B.bw - bh - 8 : B.bw;
      say(c, name, tx, B.row ? y - L.px * 0.65 : y + k * 0.75 + L.px * 0.3, { size: L.px * 1.15, font: COND, plate: false, color: '#fff', max: tw });
      say(c, what, tx, B.row ? y + L.px * 0.7 : y + k * 0.75 + L.px * 1.6, { size: Math.max(13, L.px * 0.85), font: BODY, weight: 500, plate: false, color: '#d8e4f0', max: tw });
    }
    c.globalAlpha = 1; text(c, L, 'top', s.label);
  },
  look(c, w, h, s, g) {
    const L = lay(w, h, g, true), u = clamp(Math.min(w, h) / 9, 50, 90); c.strokeStyle = s.on ? G : 'rgba(255,255,255,0.7)'; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, h / 2, u * (s.on ? 0.3 : 0.18), 0, 7); c.stroke();
    if (s.on) { c.fillStyle = G; c.beginPath(); c.arc(w / 2, h / 2, u * 0.3 * s.p, 0, 7); c.globalAlpha = 0.5; c.fill(); c.globalAlpha = 1; }
    if (s.hint) { const x = w / 2 + s.hint * Math.min(u * 1.2, w * 0.3); c.globalAlpha = 0.5 + 0.4 * Math.sin(s.t * 5); glow(c, G, 8); arrow(c, x + s.hint * 8, h / 2, s.hint, 14); flat(c); c.globalAlpha = 1; }
    text(c, L, 'bottom', s.on ? s.on : s.label, s.on ? { color: G } : {});
  },
  sign(c, w, h, s, g) {
    const L = lay(w, h, g, true), { x, y, w: bw, h: bh } = signBox(w, h, g), u = bw / 6;
    c.fillStyle = '#23262a'; c.fillRect(x - u * 0.3, y - u * 0.45, bw + u * 0.6, bh + u * 1.0); c.fillStyle = '#a9b8a0'; c.fillRect(x, y, bw, bh);
    // Signature line and cross, drawn as strokes.
    const ly = y + bh - u * 0.5; c.strokeStyle = '#222'; c.lineWidth = 2; c.setLineDash([8, 5]); c.beginPath(); c.moveTo(x + u * 0.7, ly); c.lineTo(x + bw - u * 0.3, ly); c.stroke(); c.setLineDash([]);
    c.beginPath(); c.moveTo(x + u * 0.3, ly - 12); c.lineTo(x + u * 0.3 + 12, ly); c.moveTo(x + u * 0.3 + 12, ly - 12); c.lineTo(x + u * 0.3, ly); c.stroke();
    c.strokeStyle = '#1b2430'; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); let pen = false;
    for (const [px, py, lift] of s.pts) { c[pen && !lift ? 'lineTo' : 'moveTo'](x + bw / 2 + px * bw / 2, y + bh / 2 - py * bh / 2); pen = true; }
    c.stroke();
    c.fillStyle = '#c33'; c.beginPath(); c.arc(x + bw / 2 + s.cx * bw / 2, y + bh / 2 - s.cy * bh / 2, 5, 0, 7); c.fill();
    text(c, L, 'bottom', s.label);
  },
  attend(c, w, h, s, g) {
    const L = lay(w, h, g, true), u = clamp(Math.min(w, h) / 9, 50, 90);
    for (const m of s.marks || []) {
      let [x, y, z] = project(g, m, w, h); const off = z < 0 || x < 30 || x > w - 30;
      if (off) { if (z < 0) x = x < w / 2 ? w : 0; const d = x < w / 2 ? -1 : 1; x = d < 0 ? 26 + L.safe.l : w - 26 - L.safe.r; c.globalAlpha = 0.55; c.fillStyle = INK; arrow(c, x, h / 2, d, 10); continue; }
      c.globalAlpha = 0.4 + 0.25 * Math.sin(s.t * 3 + x); c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, DIRECT ? 18 : u * 0.16, 0, 7); c.stroke();
    }
    c.globalAlpha = 1;
    c.fillStyle = s.on ? G : 'rgba(255,255,255,0.55)'; c.beginPath(); c.arc(w / 2, h / 2, s.on ? 4 : 2.5, 0, 7); c.fill();
    if (s.on) { c.strokeStyle = G; c.lineWidth = 3; c.beginPath(); c.arc(w / 2, h / 2, u * 0.28, -1.57, -1.57 + 6.283 * s.p); c.stroke(); }
    if (note(c, L, s)) return;
    if (s.on) text(c, L, 'top', s.on, { color: G });
    else if (s.t < 5) { c.globalAlpha = Math.min(1, 5 - s.t); text(c, L, 'top', DIRECT && s.label ? `${s.label}. Drag to look, tap to inspect` : s.label); c.globalAlpha = 1; }
  },
  focus(c, w, h, s, g) {
    const L = lay(w, h, g, true);
    // `ring` maps the offset onto a smaller picture inside the frame, such as a mirror: [tangent of the angle its half size subtends, mirror sign].
    const [half, sx] = s.ring ? [s.ring[0] * h / 2 / Math.tan(viewFov(g.cam.fov, w / h) * Math.PI / 360), s.ring[1] || 1] : [h / 2, 1], t = Math.tan((s.ring ? s.fov : viewFov(s.fov, w / h)) * Math.PI / 360), lim = s.ring ? half * 0.8 : 1e9;
    const x = clamp(w / 2 + clamp(sx * Math.tan(s.ox) / t * half, -lim, lim), 20, w - 20), y = clamp(h / 2 + clamp(Math.tan(s.oy) / t * half, -lim, lim), 20, h - 20), r = Math.max(24, Math.tan(s.r) / t * half);
    if (!s.on) vignette(c, w, h, '0,0,0', 0.6);
    c.strokeStyle = s.on ? 'rgba(77,255,160,0.5)' : 'rgba(255,200,100,0.8)'; c.lineWidth = 2; c.setLineDash([6, 8]); c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.setLineDash([]);
    glow(c, s.on ? G : AMBER, 8); c.lineWidth = 4; c.beginPath(); c.arc(x, y, r, -1.57, -1.57 + 6.283 * s.p); c.stroke();
    c.beginPath(); c.arc(w / 2, h / 2, 5, 0, 7); c.fill(); flat(c);
    text(c, L, 'top', DIRECT && s.label ? `${s.label}. Drag the ring to the centre` : s.label);
  },
  timing(c, w, h, s, g) {
    const L = lay(w, h, g, true), col = s.color || G, r = slot(L, s.n > 1 ? 44 : 28, 400), x = r.x, y = r.y + 12, bw = r.w;
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 4, y - 8, bw + 8, 20); c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(x, y, bw, 4);
    c.globalAlpha = 0.55; c.fillStyle = col; c.fillRect(x + bw * (s.c - s.w), y - 5, bw * s.w * 2, 14); c.globalAlpha = 1; c.fillRect(x + bw * (s.c - s.w * 0.4), y - 5, bw * s.w * 0.8, 14);
    glow(c, '#fff', 8); c.fillRect(x + bw * s.v - 2, y - 10, 4, 24); flat(c);
    if (s.n > 1) pips(c, r.cx, y + 25, s.n, s.hits, col);
    feedback(c, L, s, r.dock, s.label);
  },
  struggle(c, w, h, s, g) {
    const L = lay(w, h, g, true), col = s.color || (s.futile ? RED : G), r = gauge(c, L, s, 50, 240), sh = (s.dir || 0) * s.k * 8, y = r.y + 17;
    for (const d of [-1, 1]) { const on = s.want === d; c.globalAlpha = on ? 1 : 0.3; glow(c, col, on ? 12 : 0); arrow(c, r.cx + d * 62 + sh, y, d, 14); }
    c.globalAlpha = 1; flat(c); c.fillStyle = 'rgba(0,6,3,0.6)'; c.fillRect(r.cx - 36 + sh, y - 16, 72, 32); keycap(c, r.cx + sh, y, Math.max(16, L.px), '#fff');
    bar(c, r.x, r.b - 7, r.w, 5, s.voice ?? (s.futile ? 1 - (s.clock || 0) : s.v), col);
  },
  rhythm(c, w, h, s, g) {
    const L = lay(w, h, g, true), R = L.short ? 15 : 20, col = s.color || G, ph = (s.b || 0) % 1, r = slot(L, R * 2 + 26, 260), x = r.cx, y = r.y + R + 6;
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
    glow(c, col, 10); c.lineWidth = 3; c.beginPath(); c.arc(x, y, R, 0, 7); c.stroke();
    // Chevrons close in from both sides on each beat.
    c.globalAlpha = 0.3 + ph * 0.7; for (const d of [-1, 1]) arrow(c, x + d * (R + 14 + (1 - ph) * 90), y, -d, 10); c.globalAlpha = 1;
    if (s.t - s.fbT < 0.2 && s.streak) { c.globalAlpha = 0.6; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); c.globalAlpha = 1; }
    flat(c); if (DIRECT) { c.fillStyle = col; c.beginPath(); c.arc(x, y, R * 0.35, 0, 7); c.fill(); } else keycap(c, x, y, 16, '#fff');
    bar(c, r.x + 20, r.b - 6, r.w - 40, 4, s.hits / s.n, col);
    feedback(c, L, s, r.dock, s.label);
  },
  spots(c, w, h, s, g) {
    s.aspect = w / h; s.view = [w, h]; s.back?.(c, w, h, s, g); flat(c); c.globalAlpha = 1;
    const L = lay(w, h, g, true), P = (x, y) => [w / 2 + x * w / 2, h / 2 - y * h / 2];
    for (const t of s.list) {
      let xy = t.xy; if (t.at) { const [px, py, z] = project(g, t.wp || t.at, w, h); if (z <= 0) continue; const m = 36; xy = [clamp(px, m, w - m) / w * 2 - 1, 1 - clamp(py, m, h - m) / h * 2]; }
      if (!xy) continue; const [x, y] = P(...xy), r = clamp((t.r || 0.16) * h / 2, 24, 70), on = s.cur === t;
      if (t.done) { c.strokeStyle = 'rgba(77,255,160,0.6)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x - 7, y); c.lineTo(x - 2, y + 6); c.lineTo(x + 8, y - 6); c.stroke(); continue; }
      c.strokeStyle = on ? G : `rgba(232,255,240,${(DIRECT ? 0.6 : 0.4) + 0.2 * Math.sin(s.t * 3 + x)})`; c.lineWidth = on ? 3 : 2;
      if (s.style === 'box') { const k = r * 0.4, q = Math.min(r, 44); c.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(x + a * q, y + b * (q - k * 0.8)); c.lineTo(x + a * q, y + b * q); c.lineTo(x + a * (q - k * 0.8), y + b * q); } c.stroke(); }
      else { c.beginPath(); c.arc(x, y, on ? r * 0.7 : DIRECT ? 20 : 14, 0, 7); c.stroke(); }
    }
    if (!DIRECT) { const [x, y] = P(s.cx, s.cy); glow(c, s.cur ? G : '#fff', 8); c.lineWidth = 2; c.beginPath(); c.arc(x, y, 9, 0, 7); c.stroke(); c.beginPath(); c.arc(x, y, 2.5, 0, 7); c.fill(); flat(c); }
    if (s.cur && !s.end) text(c, L, 'bottom', s.cur.label, { color: G });
    if (!note(c, L, s)) text(c, L, 'top', s.label ? s.label + (s.need > 1 ? `  (${s.found}/${s.need})` : '') : '');
  },
};
