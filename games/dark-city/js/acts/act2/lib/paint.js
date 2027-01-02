// Brushwork for signs, papers and pictures drawn on canvas.
export const FONT = { deco: 'Deco, Georgia, serif', geo: 'Geo, "Century Gothic", Futura, sans-serif', type: 'Type, "Courier New", monospace', serif: 'Georgia, "Times New Roman", serif', hand: '"Bradley Hand", "Segoe Print", "Comic Sans MS", cursive', sans: '"Arial Narrow", Arial, sans-serif' };

let fonts;
export function loadFonts() {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  return (fonts ||= Promise.race([Promise.all(['20px Deco', '600 20px Geo', '20px Geo', '20px Type'].map(f => document.fonts.load(f).catch(() => 0))), new Promise(r => setTimeout(r, 1500))]));
}

export const fill = (x, c, a = 0, b = 0, w = 1e4, h = 1e4) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
export const lin = (x, x0, y0, x1, y1, ...cs) => { const g = x.createLinearGradient(x0, y0, x1, y1); cs.forEach((c, i) => g.addColorStop(i / (cs.length - 1), c)); return g; };
export const rad = (x, cx, cy, r0, r1, ...cs) => { const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1); cs.forEach((c, i) => g.addColorStop(i / (cs.length - 1), c)); return g; };
export const disc = (x, cx, cy, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.fill(); };
export const ring = (x, cx, cy, r, c, w = 2) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.stroke(); };

// Centred text fitted to a width.
export function text(x, s, cx, cy, size, o = {}) {
  const f = FONT[o.font || 'geo'] || o.font, wt = o.weight ?? (o.font === 'deco' || o.font === 'type' ? '' : 'bold'), st = o.italic ? 'italic ' : '';
  x.font = `${st}${wt} ${size}px ${f}`;
  if (o.max) { const w = x.measureText(s).width + (o.track || 0) * s.length; if (w > o.max) { size *= o.max / w; x.font = `${st}${wt} ${size}px ${f}`; } }
  x.textAlign = o.align || 'center'; x.textBaseline = o.base || 'middle';
  if (o.track && 'letterSpacing' in x) x.letterSpacing = o.track + 'px';
  if (o.shadow) { x.fillStyle = o.shadow; x.fillText(s, cx + size * 0.05, cy + size * 0.06); }
  if (o.stroke) { x.strokeStyle = o.stroke; x.lineWidth = o.sw || size * 0.08; x.lineJoin = 'round'; x.strokeText(s, cx, cy); }
  if (o.glow) { x.shadowColor = o.glow; x.shadowBlur = size * 0.35; }
  x.fillStyle = o.color || '#eee'; x.fillText(s, cx, cy);
  if (o.glow) { x.fillText(s, cx, cy); x.shadowBlur = 0; x.fillStyle = 'rgba(255,255,255,.6)'; x.font = `${st}${wt} ${size}px ${f}`; x.globalAlpha = 0.5; x.fillText(s, cx, cy); x.globalAlpha = 1; }
  if ('letterSpacing' in x) x.letterSpacing = '0px';
  return size;
}

export function blotches(x, w, h, r, n = 40, c = '60,40,20', a = 0.08, s = 0.25) {
  for (let i = 0; i < n; i++) { const px = r() * w, py = r() * h, R = (0.2 + r()) * s * Math.min(w, h); x.fillStyle = rad(x, px, py, 0, R, `rgba(${c},${a * r()})`, `rgba(${c},0)`); x.fillRect(px - R, py - R, R * 2, R * 2); }
}
export function speckle(x, w, h, r, n = 400, c = '0,0,0', a = 0.15, s = 2) { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${c},${a * r()})`; const k = s * (0.5 + r()); x.fillRect(r() * w, r() * h, k, k); } }
export function vignette(x, w, h, a = 0.5, c = '20,12,5') { x.fillStyle = rad(x, w / 2, h / 2, Math.min(w, h) * 0.3, Math.max(w, h) * 0.75, `rgba(${c},0)`, `rgba(${c},${a})`); x.fillRect(0, 0, w, h); }
export function streaks(x, w, h, r, n = 20, c = '30,20,10', a = 0.15) { for (let i = 0; i < n; i++) { const px = r() * w, L = h * (0.2 + r() * 0.7), W = 1 + r() * w * 0.02; x.fillStyle = lin(x, 0, 0, 0, L, `rgba(${c},${a})`, `rgba(${c},0)`); x.fillRect(px, 0, W, L); } }
export function aged(x, w, h, r, c = '#d9ccae') { fill(x, c, 0, 0, w, h); blotches(x, w, h, r, 18, '120,90,40', 0.14); speckle(x, w, h, r, 200, '80,60,30', 0.15); vignette(x, w, h, 0.35, '90,60,25'); }

export function spiral(x, cx, cy, R, turns = 5, o = {}) {
  const n = Math.ceil(turns * 60), r = o.r, ph = o.ph || 0, wob = o.wob || 0, sq = o.sq || 1;
  x.beginPath();
  for (let i = 0; i <= n; i++) { const t = i / n, a = ph + t * turns * 6.2832 * (o.dir || 1), d = R * (o.r0 || 0) + t * R * (1 - (o.r0 || 0)) + (wob ? Math.sin(a * 2.3 + ph) * wob + (r ? (r() - 0.5) * wob * 0.3 : 0) : 0); x.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d * sq); }
  x.stroke();
}
// Lines of handwriting.
export function scrawl(x, x0, y0, w, h, r, o = {}) {
  const gap = o.gap || 14; x.strokeStyle = o.color || 'rgba(30,30,50,.75)'; x.lineWidth = o.lw || 1.4; x.lineJoin = 'round';
  for (let y = y0 + gap; y < y0 + h; y += gap) {
    let px = x0 + (r() < 0.15 ? gap * 2 : 0); const end = x0 + w * (r() < 0.2 ? 0.3 + r() * 0.4 : 0.85 + r() * 0.15);
    while (px < end) {
      const L = Math.min(end - px, gap * (1 + r() * 3.5)); x.beginPath(); x.moveTo(px, y);
      for (let s = 0; s < L; s += 2.5) { const up = r() < 0.12 ? gap * 0.6 : r() < 0.08 ? -gap * 0.3 : gap * (0.1 + r() * 0.25); x.lineTo(px + s + 1, y - up); }
      x.stroke(); px += L + gap * 0.6;
    }
  }
}
// Columns of type, suggested.
export function columns(x, x0, y0, w, h, r, o = {}) {
  const n = o.n || 4, gap = o.gap || 5, cw = w / n; x.fillStyle = o.color || 'rgba(30,28,25,.55)';
  for (let i = 0; i < n; i++) for (let y = y0; y < y0 + h; y += gap) { if (r() < 0.04) { x.fillRect(x0 + i * cw, y, cw * 0.85, gap * 1.6); y += gap * 2; continue; } x.fillRect(x0 + i * cw, y, (cw - gap * 1.5) * (r() < 0.1 ? r() * 0.7 : 1), gap * 0.45); }
}
export function clockFace(x, cx, cy, R, o = {}) {
  disc(x, cx, cy, R, o.rim || '#2a2018'); disc(x, cx, cy, R * 0.92, rad(x, cx, cy, 0, R, o.face || '#efe6cc', o.edge || '#c9b98f'));
  const ink = o.ink || '#1c1712';
  ring(x, cx, cy, R * 0.86, ink, R * 0.015); ring(x, cx, cy, R * 0.8, ink, R * 0.01);
  x.strokeStyle = ink;
  for (let i = 0; i < 60; i++) { const a = i / 60 * 6.2832, l = i % 5 ? 0.8 : 0.78; x.lineWidth = R * (i % 5 ? 0.012 : 0.03); x.beginPath(); x.moveTo(cx + Math.cos(a) * R * l, cy + Math.sin(a) * R * l); x.lineTo(cx + Math.cos(a) * R * 0.86, cy + Math.sin(a) * R * 0.86); x.stroke(); }
  const N = o.roman ? ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'] : ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
  if (o.nums !== false) N.forEach((s, i) => { const a = i / 12 * 6.2832; text(x, s, cx + Math.sin(a) * R * 0.64, cy - Math.cos(a) * R * 0.64, R * (o.roman ? 0.15 : 0.19), { font: 'serif', color: ink }); });
  if (o.hands !== false) {
    const [hh, mm] = o.time || [11, 58];
    for (const [a, L, W] of [[((hh % 12) + mm / 60) / 12, 0.45, 0.06], [mm / 60, 0.72, 0.04]]) {
      x.save(); x.translate(cx, cy); x.rotate(a * 6.2832); x.fillStyle = ink; x.beginPath(); x.moveTo(-R * W / 2, R * 0.12); x.lineTo(-R * W / 2, -R * L * 0.7); x.lineTo(-R * W, -R * L * 0.8); x.lineTo(0, -R * L); x.lineTo(R * W, -R * L * 0.8); x.lineTo(R * W / 2, -R * L * 0.7); x.lineTo(R * W / 2, R * 0.12); x.fill(); x.restore();
    }
    disc(x, cx, cy, R * 0.05, ink);
  }
}
// A night view through a window: stacked blocks and lit panes.
export function nightView(x, w, h, r, o = {}) {
  fill(x, lin(x, 0, 0, 0, h, o.top || '#0b1214', o.low || '#2a3024'), 0, 0, w, h);
  for (let layer = 0; layer < 3; layer++) {
    let px = -r() * 40;
    while (px < w) {
      const bw = w * (0.12 + r() * 0.22), top = h * (0.05 + layer * 0.2 + r() * 0.3), k = 26 - layer * 9;
      fill(x, `rgb(${k},${k + 6},${k + 4})`, px, top, bw, h - top);
      const s = (4 + layer * 4) * w / 512;
      for (let wy = top + s * 2; wy < h; wy += s * 3.2) for (let wx = px + s; wx < px + bw - s; wx += s * 2.4) if (r() < (o.lit ?? 0.22)) fill(x, `rgba(${230 + r() * 25},${170 + r() * 60},${90 + r() * 60},${0.35 + layer * 0.25})`, wx, wy, s * 1.2, s * 1.8);
      px += bw + r() * 6;
    }
  }
  if (o.neon) { x.fillStyle = rad(x, w * 0.7, h * 0.7, 0, w * 0.5, o.neon, 'rgba(0,0,0,0)'); x.fillRect(0, 0, w, h); }
}
// A shop interior glimpsed through glass.
export function shopView(x, w, h, r, o = {}) {
  const warm = o.warm || ['#e8c890', '#8a5a30', '#2a1a10'];
  fill(x, lin(x, 0, 0, 0, h, warm[1], warm[0], warm[2]), 0, 0, w, h);
  for (let i = 0; i < 3; i++) { const px = w * (0.2 + i * 0.3); x.fillStyle = rad(x, px, h * 0.15, 0, h * 0.6, 'rgba(255,240,200,.8)', 'rgba(255,220,160,0)'); x.fillRect(0, 0, w, h); }
  for (let s = 0; s < 4; s++) {
    const y = h * (0.3 + s * 0.14); fill(x, 'rgba(50,30,15,.7)', 0, y, w, h * 0.015);
    for (let px = 0; px < w;) { const bw = w * (0.015 + r() * 0.04), bh = h * (0.04 + r() * 0.08); fill(x, `hsla(${r() * 60 + (o.hue || 0)},${30 + r() * 30}%,${20 + r() * 35}%,.85)`, px, y - bh, bw, bh); px += bw + r() * 6; }
  }
  fill(x, 'rgba(40,24,14,.9)', 0, h * 0.8, w, h * 0.2);
  vignette(x, w, h, 0.6);
}
export function stripes(x, w, h, n, a, b, vertical = true) { for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? b : a; if (vertical) x.fillRect(i * w / n, 0, w / n + 1, h); else x.fillRect(0, i * h / n, w, h / n + 1); } }

// A sheet of signs packed into one texture. defs: { key: [w, h, draw(x, w, h, r)] } in pixels.
export function sheet(S, defs, o = {}) {
  const W = o.w || 1024; let px = 0, py = 0, row = 0; const at = {};
  const keys = Object.keys(defs).sort((a, b) => defs[b][1] - defs[a][1]);
  for (const k of keys) { const [w, h] = defs[k]; if (px + w > W) { px = 0; py += row + 4; row = 0; } at[k] = [px, py, w, h]; px += w + 4; row = Math.max(row, h); }
  const H = Math.ceil((py + row) / 4) * 4;
  const tex = S.tex(W, H, (x, _, __, r) => {
    if (o.bg) fill(x, o.bg, 0, 0, W, H);
    for (const k of keys) { const [a, b, w, h] = at[k]; x.save(); x.translate(a, b); x.beginPath(); x.rect(0, 0, w, h); x.clip(); defs[k][2](x, w, h, r); x.restore(); }
  }, { cap: o.cap || S.tier(256, 1024, 2048, 2048), seed: o.seed || 'sheet' });
  return { tex, uv: k => { const [a, b, w, h] = at[k]; return [(a + 1) / W, 1 - (b + h - 1) / H, (a + w - 1) / W, 1 - (b + 1) / H]; }, aspect: k => at[k][2] / at[k][3] };
}
// A painted shop sign.
export const board = (s, o = {}) => (x, w, h, r) => {
  fill(x, o.bg || '#1e2a24', 0, 0, w, h);
  if (o.border !== false) { x.strokeStyle = o.border || o.fg || '#d8c090'; x.lineWidth = h * 0.03; x.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h - h * 0.16); }
  text(x, s, w / 2, h * (o.sub ? 0.42 : 0.53), h * (o.sub ? 0.5 : 0.62), { font: o.font || 'deco', color: o.fg || '#e6d3a0', max: w * 0.86, shadow: o.shadow, track: o.track });
  if (o.sub) text(x, o.sub, w / 2, h * 0.76, h * 0.17, { font: 'geo', color: o.fg || '#e6d3a0', max: w * 0.8, track: 2 });
  if (!o.clean) { blotches(x, w, h, r, 14, '0,0,0', 0.25, 0.5); streaks(x, w, h, r, 10); }
};
export const neon = (s, c = '#ff5030', o = {}) => (x, w, h) => {
  fill(x, o.bg || '#0a0808', 0, 0, w, h);
  if (o.vertical) { const L = [...s], n = L.length; L.forEach((ch, i) => text(x, ch, w / 2, h * (i + 0.5) / n, Math.min(w * 0.7, h / n * 0.85), { font: o.font || 'geo', color: c, glow: c })); }
  else text(x, s, w / 2, h / 2, h * 0.6, { font: o.font || 'geo', color: c, glow: c, max: w * 0.85, italic: o.italic });
  if (o.frame !== false) { x.strokeStyle = o.frame || c; x.lineWidth = Math.min(w, h) * 0.03; x.shadowColor = o.frame || c; x.shadowBlur = 8; x.strokeRect(x.lineWidth * 2, x.lineWidth * 2, w - x.lineWidth * 4, h - x.lineWidth * 4); x.shadowBlur = 0; }
};
