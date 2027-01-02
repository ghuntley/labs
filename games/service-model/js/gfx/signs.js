// Signage, posters, graffiti and screens, painted into one atlas per district.
import { rng, strHash } from '../util.js';

const SERIF = 'Georgia, "Times New Roman", serif', SANS = '"Helvetica Neue", Arial, sans-serif', MONO = '"Courier New", monospace', HAND = 'Marker, "Comic Sans MS", "Segoe Print", "Bradley Hand", cursive';
export const STYLES = {
  brass: { bg: '#2a1e14', fg: '#d8b46a', font: SERIF, frame: '#b08a48', caps: 1 },
  civic: { bg: '#e6e2d6', fg: '#1e2a3a', font: SANS, frame: '#1e2a3a', caps: 1, bold: 1 },
  blue: { bg: '#1f3f6e', fg: '#f0f0f0', font: SANS, frame: '#f0f0f0', caps: 1, bold: 1 },
  green: { bg: '#1f4a34', fg: '#f0ead8', font: SANS, frame: '#f0ead8', caps: 1, bold: 1 },
  warn: { bg: '#e0b020', fg: '#151515', font: SANS, frame: '#151515', caps: 1, bold: 1, hazard: 1 },
  red: { bg: '#8e1e1a', fg: '#f4ecd8', font: SANS, frame: '#f4ecd8', caps: 1, bold: 1 },
  stencil: { bg: null, fg: '#e8e4d8', font: SANS, caps: 1, bold: 1, wear: 1 },
  stencilk: { bg: null, fg: '#1c1c1c', font: SANS, caps: 1, bold: 1, wear: 1 },
  carved: { bg: null, fg: '#3a342c', font: SERIF, caps: 1 },
  gilt: { bg: null, fg: '#d8b060', font: SERIF, caps: 1 },
  graffiti: { bg: null, fg: '#c0281c', font: HAND, spray: 1, drip: 1 },
  faded: { bg: null, fg: '#7a4a42', font: HAND, spray: 2 },
  graffiti2: { bg: null, fg: '#e8e040', font: HAND, bold: 1, spray: 1 },
  graffiti3: { bg: null, fg: '#40c0e0', font: HAND, bold: 1, spray: 1 },
  graffiti4: { bg: null, fg: '#f0f0f0', font: HAND, bold: 1, spray: 1 },
  wood: { bg: '#6a4c30', fg: '#efe4c8', font: HAND, bold: 1, grain: 1 },
  paper: { bg: '#e4dcc4', fg: '#2a2620', font: SERIF, grain: 1 },
  term: { bg: '#04140a', fg: '#58ff8a', font: MONO, screen: 1, left: 1 },
  amber: { bg: '#160c02', fg: '#ffb040', font: MONO, screen: 1 },
  screen: { bg: '#0a1a30', fg: '#a8dcff', font: SANS, screen: 1, bold: 1 },
  alarm: { bg: '#2a0404', fg: '#ff5040', font: SANS, screen: 1, bold: 1, caps: 1 },
  neon: { bg: '#08060c', fg: '#ff4fa0', font: SANS, screen: 1, bold: 1, caps: 1, neon: 1 },
  neon2: { bg: '#04080c', fg: '#40e0ff', font: SANS, screen: 1, bold: 1, caps: 1, neon: 1 },
  neon3: { bg: '#0c0804', fg: '#ffc040', font: SANS, screen: 1, bold: 1, caps: 1, neon: 1 },
  ad0: { bg: '#c83a2a', bg2: '#f0a030', fg: '#fff8e8', font: SANS, bold: 1, caps: 1, ad: 1 },
  ad1: { bg: '#1a4a8a', bg2: '#40b0c8', fg: '#ffffff', font: SANS, bold: 1, caps: 1, ad: 1 },
  ad2: { bg: '#5a2a7a', bg2: '#e0508a', fg: '#fff0f8', font: SANS, bold: 1, caps: 1, ad: 1 },
  ad3: { bg: '#2a6a3a', bg2: '#c8d060', fg: '#ffffff', font: SANS, bold: 1, caps: 1, ad: 1 },
  poster: { bg: '#d8c8a0', bg2: '#a83a2a', fg: '#2a1e18', font: SERIF, bold: 1, caps: 1, ad: 1, grain: 1 },
  poster2: { bg: '#b8c4c0', bg2: '#2a4a5a', fg: '#1a2428', font: SANS, bold: 1, caps: 1, ad: 1, grain: 1 },
  poster3: { bg: '#c8b890', bg2: '#4a5a2a', fg: '#22261a', font: SANS, bold: 1, caps: 1, ad: 1, grain: 1 },
  torn: { bg: '#d8c8a0', bg2: '#a83a2a', fg: '#2a1e18', font: SERIF, bold: 1, caps: 1, ad: 1, grain: 1, torn: 1 },
  torn2: { bg: '#b8c4c0', bg2: '#2a4a5a', fg: '#1a2428', font: SANS, bold: 1, caps: 1, ad: 1, grain: 1, torn: 1 },
  farm: { bg: '#f2e6b8', bg2: '#e07a3a', fg: '#3a5a2a', font: HAND, bold: 1, ad: 1 },
  white: { bg: '#f4f4f2', fg: '#30363c', font: SANS, caps: 1 },
  banner: { bg: '#7a1a1a', fg: '#e8c870', font: SERIF, bold: 1, caps: 1, frame: '#e8c870', grain: 1 },
  banner2: { bg: '#1e2e5a', fg: '#f0f0f0', font: SERIF, bold: 1, caps: 1, frame: '#f0f0f0', grain: 1 },
  clock: { clock: 1 },
  bland: { bg: '#e9e4d8', art: 1 },
};

function wrap(x, text, w) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) { const t = line ? line + ' ' + word : word; if (x.measureText(t).width > w && line) { out.push(line); line = word; } else line = t; }
    out.push(line);
  }
  return out;
}
function fit(x, S, text, w, h, max = h * 0.8) {
  let size = max, lines;
  for (; size > 6; size *= 0.92) {
    x.font = `${S.bold ? 'bold ' : ''}${size}px ${S.font}`; lines = wrap(x, text, w);
    if (lines.length * size * 1.15 <= h && lines.every(l => x.measureText(l).width <= w)) break;
  }
  return { size, lines };
}
function write(x, S, text, x0, y0, w, h, max) {
  if (S.caps) text = text.toUpperCase();
  const { size, lines } = fit(x, S, text, w, h, max), lh = size * 1.15;
  x.textBaseline = 'middle'; x.textAlign = S.left ? 'left' : 'center'; x.fillStyle = S.fg;
  const top = S.left ? y0 + lh / 2 : y0 + h / 2 - (lines.length - 1) * lh / 2;
  lines.forEach((l, i) => {
    const px = S.left ? x0 : x0 + w / 2, py = top + i * lh;
    if (S.spray === 1 && !S.drip) { x.lineJoin = 'round'; x.lineWidth = size * 0.16; x.strokeStyle = 'rgba(15,15,15,1)'; x.strokeText(l, px, py); }
    x.fillText(l, px, py);
    if (S.drip) { // paint running down from the strokes
      const r = rng(strHash(l)), lw = x.measureText(l).width;
      const top = Math.floor(py), rows = Math.ceil(size * 0.45), left = Math.max(0, Math.floor(px - lw / 2)), M = x.getTransform(), k = M.a;
      for (let i = 0; i < lw / size * 0.8; i++) {
        const dx = left + r() * lw, len = size * (0.1 + r() * r() * 0.4), dw = Math.max(1.5, size * 0.03);
        const P = M.transformPoint(new DOMPoint(dx, top)), col = x.getImageData(Math.round(P.x), Math.round(P.y), 1, Math.max(1, Math.round(rows * k))).data;
        let end = -1; for (let j = 0; j < col.length / 4; j++) if (col[j * 4 + 3] > 200) end = j;
        if (end < 0) continue;
        const y0 = top + end / k - 1; x.fillRect(dx, y0, dw, len); x.beginPath(); x.arc(dx + dw / 2, y0 + len, dw * 0.75, 0, 7); x.fill();
      }
    }
  });
  return size;
}

function paint(x, s, w, h) {
  const S = STYLES[s.style] || STYLES.civic, r = rng(strHash(s.text + s.style));
  const [title, sub] = s.text.split('|');
  if (S.clock) {
    const [hh, mm] = s.text.split(':').map(Number), c = w / 2;
    x.fillStyle = '#3a2616'; x.beginPath(); x.arc(c, c, c, 0, 7); x.fill(); x.fillStyle = '#efe8d6'; x.beginPath(); x.arc(c, c, c * 0.88, 0, 7); x.fill();
    x.strokeStyle = '#222';
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.lineWidth = c * 0.05; x.beginPath(); x.moveTo(c + Math.sin(a) * c * 0.7, c - Math.cos(a) * c * 0.7); x.lineTo(c + Math.sin(a) * c * 0.82, c - Math.cos(a) * c * 0.82); x.stroke(); }
    const hand = (a, l, t) => { x.lineWidth = t; x.beginPath(); x.moveTo(c, c); x.lineTo(c + Math.sin(a) * l, c - Math.cos(a) * l); x.stroke(); };
    hand(((hh % 12) + mm / 60) / 12 * 6.283, c * 0.45, c * 0.08); hand(mm / 60 * 6.283, c * 0.68, c * 0.05); return;
  }
  if (S.art) { // tasteful, inoffensive and about nothing
    const P = r.pick([['#c9b8a0', '#8a9a94', '#b98a6a', '#5e6e78'], ['#b8c0b0', '#c8a878', '#7a8a9a', '#a87868'], ['#d0b8b0', '#90a0a8', '#c0a060', '#68786a']]);
    x.fillStyle = S.bg; x.fillRect(0, 0, w, h);
    const m = Math.min(w, h) * 0.12, iw = w - 2 * m, ih = h - 2 * m, kind = r.int(0, 2);
    x.save(); x.translate(m, m); x.beginPath(); x.rect(0, 0, iw, ih); x.clip();
    x.fillStyle = '#d8d0c0'; x.fillRect(0, 0, iw, ih);
    if (kind === 0) { // rolling hills under a mild sun
      x.fillStyle = P[2]; x.beginPath(); x.arc(iw * r.range(0.3, 0.7), ih * 0.35, ih * 0.16, 0, 7); x.fill();
      for (let i = 0; i < 4; i++) { x.fillStyle = P[(i + 1) % 4]; const y = ih * (0.5 + i * 0.13); x.beginPath(); x.moveTo(0, ih); x.lineTo(0, y); x.bezierCurveTo(iw * 0.3, y - ih * r.range(0, 0.25), iw * 0.6, y + ih * 0.15, iw, y - ih * 0.05); x.lineTo(iw, ih); x.fill(); }
    } else if (kind === 1) { // overlapping discs and bars
      for (let i = 0; i < 7; i++) { x.globalAlpha = 0.75; x.fillStyle = P[i % 4]; x.beginPath(); if (i % 3) x.arc(iw * r(), ih * r(), ih * r.range(0.12, 0.35), 0, 7); else x.rect(iw * r() * 0.8, 0, iw * 0.08, ih); x.fill(); }
    } else { // a grid of arches
      const n = Math.max(2, Math.round(iw / ih * 2)), cw = iw / n, ch = ih / 2;
      for (let i = 0; i < n * 2; i++) { const cx = (i % n) * cw, cy = Math.floor(i / n) * ch; x.fillStyle = P[(i + Math.floor(i / n)) % 4]; x.fillRect(cx, cy, cw, ch); x.fillStyle = P[(i + 2) % 4]; x.beginPath(); x.arc(cx + cw / 2, cy + ch, Math.min(cw, ch) * 0.42, Math.PI, 0); x.fill(); }
    }
    x.globalAlpha = 1; x.restore(); return;
  }
  if (S.bg) {
    if (S.bg2 && !S.grain) { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, S.bg); g.addColorStop(1, S.bg2); x.fillStyle = g; } else x.fillStyle = S.bg;
    x.fillRect(0, 0, w, h);
  }
  const u = Math.min(w, h);
  if (S.grain) for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,240,220'},${r() * 0.08})`; x.fillRect(0, r() * h, w, 1 + r() * u * 0.05); }
  if (S.hazard) { x.save(); x.beginPath(); x.rect(0, 0, w, u * 0.12); x.rect(0, h - u * 0.12, w, u * 0.12); x.clip(); x.fillStyle = '#151515'; for (let i = -h; i < w + h; i += u * 0.24) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + u * 0.12, 0); x.lineTo(i + u * 0.12 + h, h); x.lineTo(i + h, h); x.fill(); } x.restore(); }
  else if (S.frame) { x.strokeStyle = S.frame; x.lineWidth = Math.max(2, u * 0.03); x.strokeRect(u * 0.06, u * 0.06, w - u * 0.12, h - u * 0.12); }
  if (S.screen) { x.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < h; i += 4) x.fillRect(0, i, w, 1); x.strokeStyle = S.fg; x.globalAlpha = 0.5; x.lineWidth = 2; x.strokeRect(4, 4, w - 8, h - 8); x.globalAlpha = 1; }
  if (S.neon) { x.shadowColor = S.fg; x.shadowBlur = u * 0.12; x.strokeStyle = S.fg; x.lineWidth = u * 0.04; x.strokeRect(u * 0.08, u * 0.08, w - u * 0.16, h - u * 0.16); }
  if (S.ad) {
    const wide = w > h * 1.3;
    // an emblem: sun, gear or figure
    const cx = wide ? h * 0.5 : w / 2, cy = wide ? h / 2 : h * 0.3, R = wide ? h * 0.34 : w * 0.28, kind = r.int(0, 2);
    x.fillStyle = S.grain ? S.bg2 : 'rgba(255,255,255,.85)';
    x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
    x.fillStyle = S.bg;
    if (kind === 0) { for (let i = 0; i < 12; i++) { x.save(); x.translate(cx, cy); x.rotate(i / 12 * 6.283); x.fillRect(-R * 0.06, R * 0.45, R * 0.12, R * 0.6); x.restore(); } }
    else if (kind === 1) { x.fillRect(cx - R * 0.5, cy - R * 0.4, R, R * 0.75); x.fillStyle = S.grain ? S.bg2 : '#fff'; x.beginPath(); x.arc(cx - R * 0.22, cy - R * 0.1, R * 0.12, 0, 7); x.arc(cx + R * 0.22, cy - R * 0.1, R * 0.12, 0, 7); x.fill(); x.fillRect(cx - R * 0.25, cy + R * 0.15, R * 0.5, R * 0.08); }
    else { x.beginPath(); x.arc(cx, cy - R * 0.3, R * 0.25, 0, 7); x.fill(); x.beginPath(); x.ellipse(cx, cy + R * 0.5, R * 0.5, R * 0.45, 0, Math.PI, 0); x.fill(); }
    const [bx, by, bw, bh] = wide ? [h, h * 0.1, w - h * 1.1, h * 0.8] : [w * 0.08, h * 0.55, w * 0.84, h * 0.4];
    write(x, S, title, bx, by, bw, sub ? bh * 0.62 : bh);
    if (sub) write(x, { ...S, bold: 0, caps: 0 }, sub, bx, by + bh * 0.66, bw, bh * 0.34);
    if (S.grain) {
      for (let i = 0; i < 14; i++) { const px = r() * w, py = r() * h, R = u * (0.1 + r() * 0.3), g = x.createRadialGradient(px, py, 0, px, py, R); g.addColorStop(0, `rgba(60,45,30,${r() * 0.25})`); g.addColorStop(1, 'rgba(60,45,30,0)'); x.fillStyle = g; x.fillRect(px - R, py - R, R * 2, R * 2); }
    }
    if (S.torn) { // sun-bleached, creased where it was folded, nibbled at the edges
      x.fillStyle = 'rgba(200,190,170,0.18)'; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(40,30,20,0.18)'; x.fillRect(w / 2, 0, 2, h); x.fillRect(0, h / 2, w, 2);
      x.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 9; i++) { const e = r.int(0, 3), t = r(), px = e < 2 ? e * w : t * w, py = e < 2 ? t * h : (e - 2) * h, R = u * (0.03 + r() * 0.07); x.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, q = R * (0.5 + r()); x.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q); } x.fill(); }
      x.globalCompositeOperation = 'source-over';
    }
    return;
  }
  const pad = S.bg ? u * 0.16 : u * 0.04;
  x.save();
  // tilt and slant graffiti only as far as the margins allow
  const tilt = S.spray ? (r() - 0.5) * Math.min(0.1, 0.24 * h / w) : 0, drop = Math.abs(tilt) * w, lean = S.spray ? h * 0.12 : 0;
  if (S.spray) { x.translate(w / 2, h / 2); x.rotate(tilt); x.transform(1, 0, -0.15, 1, 0, 0); x.translate(-w / 2, -h / 2); }
  const iw = w - pad * 2 - lean - (S.spray ? u * 0.08 : 0), ih = h - pad * 2 - drop - (S.spray ? u * 0.08 : 0), ix = (w - iw) / 2, iy = (h - ih) / 2;
  if (sub) { write(x, S, title, ix, iy, iw, ih * 0.62); write(x, { ...S, bold: 0 }, sub, ix, iy + ih * 0.66, iw, ih * 0.34); }
  else write(x, S, title, ix, iy, iw, ih);
  x.restore(); x.shadowBlur = 0;
  if (S.wear || S.spray) { x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < (S.spray === 2 ? 900 : 220); i++) { x.fillRect(r() * w, r() * h, 1 + r() * u * 0.04, 1 + r() * u * 0.02); } x.globalCompositeOperation = 'source-over'; }
}

// Lay out and paint every sign; returns a canvas and rewrites placeholder UVs.
export function paintSigns(signs, scale = 1) {
  const uniq = new Map();
  for (const s of signs) { const k = s.style + '|' + s.text + '|' + (s.w / s.h).toFixed(2); s.k = k; if (!uniq.has(k)) uniq.set(k, s); }
  const W = 2048; let dens = 160, rects, H;
  for (;;) {
    rects = new Map(); let x = 0, y = 0, row = 0;
    const list = [...uniq.values()].map(s => { let ph = Math.min(384, Math.max(64, s.h * dens)), pw = ph * s.w / s.h; if (pw > 1024) { ph *= 1024 / pw; pw = 1024; } return { s, pw: Math.ceil(pw), ph: Math.ceil(ph) }; }).sort((a, b) => b.ph - a.ph);
    for (const q of list) { if (x + q.pw + 8 > W) { x = 0; y += row; row = 0; } rects.set(q.s.k, [x + 4, y + 4, q.pw, q.ph]); x += q.pw + 8; row = Math.max(row, q.ph + 8); }
    H = Math.max(64, Math.ceil((y + row) / 64) * 64);
    if (H <= 4096) break; dens *= 0.8;
  }
  const c = document.createElement('canvas'); c.width = Math.round(W * scale); c.height = Math.round(H * scale);
  const x = c.getContext('2d'); x.scale(scale, scale);
  for (const s of uniq.values()) {
    const [px, py, pw, ph] = rects.get(s.k), S = STYLES[s.style] || STYLES.civic;
    if (S.bg) { x.fillStyle = S.bg; x.fillRect(px - 3, py - 3, pw + 6, ph + 6); }
    x.save(); x.translate(px, py); x.beginPath(); x.rect(0, 0, pw, ph); x.clip(); paint(x, s, pw, ph); x.restore();
  }
  for (const s of signs) {
    const [px, py, pw, ph] = rects.get(s.k), uv = s.m.uv;
    for (let i = 0; i < 4; i++) { const o = (s.i + i) * 2; uv[o] = (px + uv[o] * pw) / W; uv[o + 1] = (py + uv[o + 1] * ph) / H; }
  }
  return c;
}
