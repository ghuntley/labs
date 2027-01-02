// Lettering, posters and screen graphics shared by the sets. All wording is original.
import { text, rr, heart, star, hazard, scuff, font } from '../fleet/decal.js';
export { text, rr, heart, star, hazard, scuff, font };

export const rnd = s => { s = (s * 7919 + 13) % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
export const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 100003; return h; };

export function fill(c, w, h, col) { c.fillStyle = col; c.fillRect(0, 0, w, h); }
export function grad(c, x, y, w, h, stops, horiz) {
  const g = horiz ? c.createLinearGradient(x, 0, x + w, 0) : c.createLinearGradient(0, y, 0, y + h);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); c.fillStyle = g; c.fillRect(x, y, w, h);
}
export function disc(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, 7); c.fill(); }
export function ringc(c, x, y, r, col, lw = 2) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, 7); c.stroke(); }
export function poly(c, pts, col) { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill(); }
export function scan(c, w, h, a = 0.2) { c.fillStyle = `rgba(0,0,0,${a})`; const s = Math.max(3, Math.round(h / 80)); for (let y = 0; y < h; y += s) c.fillRect(0, y, w, s / 2); }
export function vignette(c, w, h, a = 0.6) { const g = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); c.fillStyle = g; c.fillRect(0, 0, w, h); }

// A plain sign.
export const sign = (lines, o = {}) => ({
  px: o.px || 384, glow: o.glow || 0,
  draw(c, w, h) {
    if (o.bg !== null) { c.fillStyle = o.bg || '#d8d8d4'; if (o.r) { rr(c, 0, 0, w, h, h * o.r); c.fill(); } else c.fillRect(0, 0, w, h); }
    if (o.border) { c.strokeStyle = o.border; c.lineWidth = Math.max(2, Math.min(w, h) * 0.05); c.strokeRect(c.lineWidth, c.lineWidth, w - c.lineWidth * 2, h - c.lineWidth * 2); }
    if (o.haz) { hazard(c, 0, 0, w, h * 0.14, o.haz, '#111', h * 0.1); hazard(c, 0, h * 0.86, w, h * 0.14, o.haz, '#111', h * 0.1); }
    const m = o.haz ? 0.18 : o.border ? 0.12 : 0.08;
    if (o.sub) {
      text(c, lines, w * 0.06, h * m, w * 0.88, h * (0.62 - m), { f: o.f || 'cond', fill: o.fg || '#151515', size: o.size || 1, track: o.track || 0 });
      text(c, o.sub, w * 0.08, h * 0.62, w * 0.84, h * (0.38 - m), { f: o.f2 || 'cond', fill: o.fg2 || o.fg || '#151515', size: 0.9 });
    } else text(c, lines, w * 0.06, h * m, w * 0.88, h * (1 - 2 * m), { f: o.f || 'cond', fill: o.fg || '#151515', size: o.size || 1, track: o.track || 0, stroke: o.stroke });
    if (o.worn) scuff(c, w, h, 60, hash(lines), 0.5);
  },
});
export const ink = (lines, fg = '#1a1a1a', o = {}) => sign(lines, { bg: null, fg, ...o });
export const lit = (lines, fg = '#ffb040', o = {}) => sign(lines, { bg: '#0a0a0c', fg, glow: 1.6, ...o });

// The Spaceball crest: a ringed ball under a crown of spikes.
export function crest(c, x, y, r, col = '#c8c8c8', bg) {
  if (bg) disc(c, x, y, r, bg);
  c.save(); c.translate(x, y);
  c.strokeStyle = col; c.fillStyle = col; c.lineWidth = r * 0.08;
  c.beginPath(); c.arc(0, 0, r * 0.88, 0, 7); c.stroke();
  c.beginPath(); c.arc(0, r * 0.08, r * 0.36, 0, 7); c.fill();
  c.lineWidth = r * 0.1; c.beginPath(); c.ellipse(0, r * 0.1, r * 0.68, r * 0.2, -0.35, 0, 7); c.stroke();
  for (let i = -1; i <= 1; i++) poly(c, [[i * r * 0.22 - r * 0.09, -r * 0.36], [i * r * 0.26, -r * (i ? 0.6 : 0.72)], [i * r * 0.22 + r * 0.09, -r * 0.36]], col);
  c.restore();
}
// The Druidian crown.
export function crown(c, x, y, r, col = '#d8b050') {
  c.save(); c.translate(x, y); c.fillStyle = col;
  poly(c, [[-r * 0.8, r * 0.4], [-r, -r * 0.45], [-r * 0.45, -r * 0.05], [0, -r * 0.7], [r * 0.45, -r * 0.05], [r, -r * 0.45], [r * 0.8, r * 0.4]], col);
  c.fillRect(-r * 0.8, r * 0.5, r * 1.6, r * 0.2);
  for (const [a, b] of [[-1, -0.55], [0, -0.82], [1, -0.55]]) disc(c, a * r, b * r, r * 0.13, col);
  c.restore();
}
export function shieldCrest(c, x, y, r, a = '#7a1830', b = '#d8b050') {
  c.save(); c.translate(x, y);
  const path = k => { c.beginPath(); c.moveTo(-r * 0.8 * k, -r * k); c.lineTo(r * 0.8 * k, -r * k); c.lineTo(r * 0.8 * k, 0); c.quadraticCurveTo(r * 0.8 * k, r * 0.8 * k, 0, r * 1.15 * k); c.quadraticCurveTo(-r * 0.8 * k, r * 0.8 * k, -r * 0.8 * k, 0); c.closePath(); };
  path(1); c.fillStyle = b; c.fill(); path(0.86); c.fillStyle = a; c.fill();
  crown(c, 0, -r * 0.35, r * 0.4, b); c.fillStyle = b; star(c, 0, r * 0.4, r * 0.28, 6, 0.45); c.fill();
  c.restore();
}

// A propaganda or film poster drawn from a seed.
export function poster(title, o = {}) {
  return { px: o.px || 256, glow: o.glow || 0, draw(c, w, h) {
    const r = rnd(hash(title)), [a, b, f] = o.cols || [['#1a2a50', '#c03020', '#f0d060'], ['#301040', '#e06020', '#fff'], ['#0a3030', '#e0c040', '#fff'], ['#401010', '#e8c8a0', '#fff']][Math.floor(r() * 4)];
    grad(c, 0, 0, w, h, [a, b]);
    const k = o.kind ?? Math.floor(r() * 4), cx = w / 2, cy = h * 0.45;
    if (k === 0) { disc(c, cx, cy, w * 0.3, f); c.globalAlpha = 0.5; for (let i = 0; i < 6; i++) { c.fillStyle = a; c.fillRect(0, cy + i * h * 0.03, w, h * 0.012); } c.globalAlpha = 1; }
    else if (k === 1) { c.fillStyle = f; star(c, cx, cy, w * 0.38, 12, 0.6); c.fill(); disc(c, cx, cy, w * 0.16, a); }
    else if (k === 2) { for (let i = 0; i < 40; i++) disc(c, r() * w, r() * h, r() * 2 + 0.5, '#fff'); poly(c, [[cx, cy - h * 0.25], [cx + w * 0.25, cy + h * 0.15], [cx, cy + h * 0.08], [cx - w * 0.25, cy + h * 0.15]], f); }
    else { for (let i = 0; i < 3; i++) { const x = w * (0.25 + i * 0.25), s = i === 1 ? 1.25 : 1; disc(c, x, cy - h * 0.05 * s, w * 0.09 * s, '#e8b890'); c.fillStyle = i === 1 ? f : '#222'; rr(c, x - w * 0.13 * s, cy + h * 0.03, w * 0.26 * s, h * 0.3, w * 0.06); c.fill(); } }
    o.art?.(c, w, h, r);
    text(c, title, w * 0.06, o.low ? h * 0.66 : h * 0.04, w * 0.88, h * 0.24, { f: o.f || 'retro', fill: o.fg || '#fff', size: 1, stroke: '#000', lw: 0.12 });
    if (o.sub) text(c, o.sub, w * 0.08, h * (o.low ? 0.9 : 0.84), w * 0.84, h * (o.low ? 0.08 : 0.12), { fill: '#fff', size: 0.9, stroke: '#000' });
    if (o.worn) scuff(c, w, h, 40, 5, 0.4);
  } };
}

// A painted portrait in oils: an invented sitter.
export function portrait(seed, o = {}) {
  return { px: 256, draw(c, w, h) {
    const r = rnd(seed + 3), bgs = ['#2a2018', '#1c2a24', '#30202a', '#20283a'];
    const g = c.createRadialGradient(w * 0.5, h * 0.4, 5, w / 2, h / 2, h * 0.7); g.addColorStop(0, o.bg || '#6a5a40'); g.addColorStop(1, bgs[seed % 4]); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const coat = o.coat || ['#7a1820', '#1c3a70', '#2a5a3a', '#4a2a60', '#30343a'][seed % 5], skin = ['#e8c0a0', '#d8a888', '#c89878'][seed % 3], hair = o.hair || ['#e8e0d0', '#6a4a2a', '#c8a060', '#2a2018'][Math.floor(r() * 4)];
    const cx = w / 2, cy = h * 0.4, s = w * 0.16;
    c.fillStyle = coat; c.beginPath(); c.ellipse(cx, h * 1.02, w * 0.46, h * 0.42, 0, 0, 7); c.fill();
    if (o.ermine !== false) { c.fillStyle = '#f0ece4'; c.beginPath(); c.ellipse(cx, h * 0.68, w * 0.3, h * 0.08, 0, 0, 7); c.fill(); for (let i = 0; i < 9; i++) disc(c, cx + (r() - 0.5) * w * 0.5, h * 0.68 + (r() - 0.5) * h * 0.08, 2.5, '#111'); }
    poly(c, [[cx - w * 0.25, h * 0.72], [cx - w * 0.15, h * 0.7], [cx + w * 0.3, h], [cx + w * 0.18, h]], '#c8a040');
    c.fillStyle = skin; c.fillRect(cx - s * 0.35, cy + s * 0.8, s * 0.7, s * 0.9);
    c.fillStyle = hair; c.beginPath(); c.ellipse(cx, cy + s * 0.1, s * 1.25, s * (1.3 + r() * 0.5), 0, 0, 7); c.fill();
    c.fillStyle = skin; c.beginPath(); c.ellipse(cx, cy + s * 0.1, s * 0.85, s * 1.1, 0, 0, 7); c.fill();
    disc(c, cx - s * 0.45, cy + s * 0.4, s * 0.2, 'rgba(220,90,80,.35)'); disc(c, cx + s * 0.45, cy + s * 0.4, s * 0.2, 'rgba(220,90,80,.35)');
    disc(c, cx - s * 0.33, cy, s * 0.09, '#222'); disc(c, cx + s * 0.33, cy, s * 0.09, '#222');
    c.strokeStyle = '#7a3a30'; c.lineWidth = 2.5; c.beginPath(); c.arc(cx, cy + s * 0.55, s * 0.25, 0.3, 2.8); c.stroke();
    if (o.tache || (!o.tache && r() < 0.4)) { c.fillStyle = hair; c.beginPath(); c.ellipse(cx, cy + s * 0.55, s * 0.45, s * 0.12, 0, 0, 7); c.fill(); }
    if (o.crown !== false) crown(c, cx, cy - s * 1.15, s * 0.7);
    if (o.cap) { c.fillStyle = '#222'; c.beginPath(); c.ellipse(cx, cy - s * 0.9, s * 1.3, s * 0.5, 0, 0, 7); c.fill(); c.fillRect(cx - s, cy - s * 0.8, s * 2, s * 0.3); }
    // craquelure and varnish
    c.fillStyle = 'rgba(120,80,20,.15)'; c.fillRect(0, 0, w, h); vignette(c, w, h, 0.5);
  } };
}

// ---- screen graphics. Each takes (c, w, h, t).
export function crt(c, w, h, bg = '#04100c') { fill(c, w, h, bg); }
export function termLines(c, w, h, t = 0, col = '#50e090', seed = 1, title) {
  crt(c, w, h); const r = rnd(seed), rows = 12, lh = h / (rows + 2), off = Math.floor(t * 2);
  c.fillStyle = col;
  if (title) text(c, title, w * 0.06, lh * 0.4, w * 0.88, lh * 1.4, { f: 'term', fill: col, align: 'left', size: 1.1 });
  for (let i = 0; i < rows; i++) {
    const q = rnd(seed * 100 + i + off); let x = w * 0.06; const y = lh * (i + 2.2) * 0.95;
    if (y > h - lh) break;
    const n = 1 + Math.floor(q() * 5); for (let j = 0; j < n && x < w * 0.85; j++) { const l = w * (0.04 + q() * 0.16); c.globalAlpha = 0.5 + q() * 0.5; c.fillRect(x, y, l, lh * 0.5); x += l + w * 0.03; }
  }
  c.globalAlpha = 1; r(); scan(c, w, h); vignette(c, w, h, 0.5);
}
export function bars(c, w, h, t = 0, col = '#ffb040', seed = 2) {
  crt(c, w, h, '#0c0804'); const n = 14, bw = w * 0.88 / n;
  for (let i = 0; i < n; i++) { const v = 0.2 + 0.7 * Math.abs(Math.sin(t * (0.7 + i * 0.13) + i * 1.7 + seed)); for (let j = 0; j < v * 12; j++) { c.fillStyle = j > 8 ? '#ff4030' : col; c.fillRect(w * 0.06 + i * bw, h * 0.9 - (j + 1) * h * 0.065, bw * 0.75, h * 0.05); } }
  scan(c, w, h); vignette(c, w, h, 0.5);
}
export function wave(c, w, h, t = 0, col = '#50c0ff', seed = 3) {
  crt(c, w, h, '#040a14'); c.strokeStyle = 'rgba(80,160,255,.2)'; c.lineWidth = 1;
  for (let i = 1; i < 8; i++) { c.beginPath(); c.moveTo(i * w / 8, 0); c.lineTo(i * w / 8, h); c.moveTo(0, i * h / 8); c.lineTo(w, i * h / 8); c.stroke(); }
  c.strokeStyle = col; c.lineWidth = Math.max(2, h / 80); c.beginPath();
  for (let i = 0; i <= 64; i++) { const x = i / 64; c.lineTo(x * w, h / 2 + Math.sin(x * 12 + t * 4 + seed) * h * 0.2 * Math.sin(x * 3 + t) + Math.sin(x * 40 + t * 9) * h * 0.04); }
  c.stroke(); scan(c, w, h); vignette(c, w, h, 0.5);
}
export function sweep(c, w, h, t = 0, col = '#ff8a20', seed = 4) {
  crt(c, w, h, '#0a0604'); const x = w / 2, y = h / 2, R = Math.min(w, h) * 0.44, r = rnd(seed);
  for (let i = 1; i <= 3; i++) ringc(c, x, y, R * i / 3, col + '66', 2);
  const a = t * 2; c.fillStyle = col; c.globalAlpha = 0.35; c.beginPath(); c.moveTo(x, y); c.arc(x, y, R, a, a + 0.5); c.fill(); c.globalAlpha = 1;
  for (let i = 0; i < 6; i++) { const q = r() * 6.28, d = R * (0.2 + r() * 0.75); disc(c, x + Math.cos(q) * d, y + Math.sin(q) * d, R * 0.04, '#bfe8ff'); }
  scan(c, w, h); vignette(c, w, h, 0.5);
}
export function schematic(c, w, h, t = 0, col = '#40d0ff', seed = 5) {
  crt(c, w, h, '#030a10'); const r = rnd(seed); c.strokeStyle = col; c.lineWidth = Math.max(1.5, h / 120);
  // a long ship in wireframe
  const y = h * 0.5; c.beginPath(); c.moveTo(w * 0.08, y); c.lineTo(w * 0.3, y - h * 0.12); c.lineTo(w * 0.9, y - h * 0.14); c.lineTo(w * 0.92, y + h * 0.14); c.lineTo(w * 0.3, y + h * 0.12); c.closePath(); c.stroke();
  for (let i = 0; i < 12; i++) { const x = w * (0.3 + i * 0.05), hh = h * (0.05 + r() * 0.12); c.strokeRect(x, y - hh, w * 0.04, hh * 2); if ((Math.floor(t * 3) + i) % 7 === 0) { c.fillStyle = col; c.fillRect(x, y - hh, w * 0.04, hh * 2); } }
  c.fillStyle = col; for (let i = 0; i < 5; i++) { c.fillRect(w * 0.08, h * (0.1 + i * 0.04), w * (0.1 + r() * 0.2), h * 0.015); c.fillRect(w * 0.6, h * (0.74 + i * 0.04), w * (0.1 + r() * 0.2), h * 0.015); }
  scan(c, w, h); vignette(c, w, h, 0.5);
}
export function globe(c, x, y, r, t = 0) {
  const g = c.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, '#9fd8ff'); g.addColorStop(0.6, '#2a6ab8'); g.addColorStop(1, '#0a1a40');
  disc(c, x, y, r, g); c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); const q = rnd(9);
  for (let i = 0; i < 12; i++) { const u = ((q() + t * 0.02) % 1.4) - 0.2; c.fillStyle = i % 3 ? 'rgba(90,160,80,.8)' : 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(x - r + u * r * 2, y + (q() - 0.5) * r * 1.5, r * (0.12 + q() * 0.25), r * (0.06 + q() * 0.1), q() * 3, 0, 7); c.fill(); }
  c.restore();
}
export function snow(c, w, h, t = 0, a = 0.6) { const r = rnd(Math.floor(t * 20) + 1); for (let i = 0; i < 500; i++) { const v = r() * 255 | 0; c.fillStyle = `rgba(${v},${v},${v},${a})`; c.fillRect(r() * w, r() * h, w / 80, h / 100); } }
export function testcard(c, w, h) {
  ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'].forEach((k, i) => { c.fillStyle = k; c.fillRect(i * w / 7, 0, w / 7 + 1, h * 0.7); });
  ['#0000c0', '#111', '#c000c0', '#111', '#00c0c0', '#111', '#c0c0c0'].forEach((k, i) => { c.fillStyle = k; c.fillRect(i * w / 7, h * 0.7, w / 7 + 1, h * 0.08); });
  c.fillStyle = '#101018'; c.fillRect(0, h * 0.78, w, h * 0.22); c.fillStyle = '#fff'; c.fillRect(w * 0.18, h * 0.78, w * 0.18, h * 0.22);
}

// Mirror the scene's inset screen (g.screen) onto an in-world canvas. Returns true when it drew.
export function mirror(V, g, out, kinds, fallback, every = 0.12) {
  const S = g.screenS, fn = S && (!kinds || kinds.includes(S.kind)) && (S.draw || V.lib.screens?.[S.kind]);
  if (!fn) { if (out.mirroring) { out.mirroring = false; out.key = undefined; if (fallback) out.draw(fallback); } return false; }
  out.mirroring = true; const now = g.time || 0;
  if (out.mt !== undefined && now - out.mt < every && now >= out.mt) return true;
  out.mt = now;
  out.draw((c, w, h) => { c.save(); c.scale(w / 480, h / 300); try { fn(c, 480, 300, { ...S }, g, every); } catch (e) { /* leave the frame */ } c.restore(); });
  return true;
}

// A monitor that can show either a feed or mirrored graphics.
export function feedScreen(S, idle, kinds) {
  const me = S.monitor('main', idle); if (!me) return () => {};
  const out = { draw: fn => me.userData.redraw(fn) };
  return g => { if (!g.feeds?.has('main')) mirror(S.B.V, g, out, kinds, idle); };
}

const gauge = (c, w, h, v = 0) => {
  const x = w / 2, y = h / 2, R = w / 2, r = rnd(v + 1);
  disc(c, x, y, R, '#111'); disc(c, x, y, R * 0.88, v % 2 ? '#e8dcc0' : '#1c1c1c');
  c.strokeStyle = v % 2 ? '#222' : '#e8dcc0'; c.lineWidth = R * 0.05;
  for (let i = 0; i <= 10; i++) { const a = 2.4 + i * 0.46; c.beginPath(); c.moveTo(x + Math.cos(a) * R * 0.65, y + Math.sin(a) * R * 0.65); c.lineTo(x + Math.cos(a) * R * 0.8, y + Math.sin(a) * R * 0.8); c.stroke(); }
  c.strokeStyle = '#d02010'; c.lineWidth = R * 0.08; c.beginPath(); c.arc(x, y, R * 0.72, 6.0, 7.0); c.stroke();
  const a = 2.6 + r() * 4; c.lineWidth = R * 0.07; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * R * 0.7, y + Math.sin(a) * R * 0.7); c.stroke(); disc(c, x, y, R * 0.1, '#888');
};

export const COMMON = {
  hazard: { px: 256, draw: (c, w, h) => { hazard(c, 0, 0, w, h, '#d8a020', '#151515', Math.min(w, h) * 0.6); scuff(c, w, h, 60, 3, 0.6); } },
  gauge: { px: 96, draw: gauge },
  crt0: { px: 192, glow: 1.3, draw: (c, w, h, v = 0) => termLines(c, w, h, 0, ['#50e090', '#ffb040', '#60c0ff'][v % 3], v + 1) },
  crt1: { px: 192, glow: 1.3, draw: (c, w, h, v = 0) => bars(c, w, h, v, ['#ffb040', '#50e090', '#60c0ff'][v % 3], v) },
  crt2: { px: 192, glow: 1.3, draw: (c, w, h, v = 0) => wave(c, w, h, v * 1.3, ['#50c0ff', '#60ff90', '#ff7050'][v % 3], v) },
  crt3: { px: 192, glow: 1.3, draw: (c, w, h, v = 0) => sweep(c, w, h, v * 2.1, ['#ff8a20', '#40e080', '#40b0ff'][v % 3], v + 2) },
  crt4: { px: 192, glow: 1.3, draw: (c, w, h, v = 0) => schematic(c, w, h, v, ['#40d0ff', '#60ff90', '#ffb040'][v % 3], v + 5) },
  crest: { px: 256, draw: (c, w, h) => crest(c, w / 2, h / 2, w * 0.48, '#d0d0d0', '#1a1a1e') },
  royal: { px: 256, draw: (c, w, h) => shieldCrest(c, w / 2, h * 0.47, w * 0.5) },
  portrait: { px: 256, draw: (c, w, h, v = 0) => portrait(v).draw(c, w, h) },
  exit: lit('EXIT', '#ff4030', { px: 192 }),
  grime: { px: 128, draw: (c, w, h) => { const r = rnd(4); for (let i = 0; i < 14; i++) { const x = w * (0.2 + r() * 0.6), y = h * (0.2 + r() * 0.6), q = w * (0.1 + r() * 0.2), g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, 'rgba(20,15,10,.25)'); g.addColorStop(1, 'rgba(20,15,10,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); } } },
  shade: { px: 64, draw: (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); } },
  clock: { px: 128, draw: (c, w, h) => { const x = w / 2, R = w / 2; disc(c, x, x, R, '#f0e8d8'); c.strokeStyle = '#222'; c.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; c.lineWidth = R * (i % 3 ? 0.04 : 0.08); c.beginPath(); c.moveTo(x + Math.cos(a) * R * 0.75, x + Math.sin(a) * R * 0.75); c.lineTo(x + Math.cos(a) * R * 0.9, x + Math.sin(a) * R * 0.9); c.stroke(); } for (const [a, l, t] of [[-2.6, 0.5, 0.09], [-0.6, 0.75, 0.06]]) { c.lineWidth = R * t; c.beginPath(); c.moveTo(x, x); c.lineTo(x + Math.cos(a) * R * l, x + Math.sin(a) * R * l); c.stroke(); } } },
  note: { px: 128, draw: (c, w, h, v = 0) => { fill(c, w, h, ['#f4f0e0', '#f8e880', '#f0c0c0'][v % 3]); const r = rnd(v + 3); c.fillStyle = '#445'; for (let i = 0; i < 9; i++) c.fillRect(w * 0.1, h * (0.15 + i * 0.09), w * (0.3 + r() * 0.5), h * 0.025); } },
};
