// 2D painters for act 1 overlays and activities. Only called in the browser.
const G = '#4dffa0', DIM = '#1d6b45';
const mono = (c, px, w = '') => { c.font = `${w} ${Math.round(px)}px ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace`; };
const sans = (c, px, w = 600) => { c.font = `${w} ${Math.round(px)}px system-ui, "Segoe UI", sans-serif`; };
const serif = (c, px, w = 400) => { c.font = `${w} ${Math.round(px)}px Georgia, "Times New Roman", serif`; };
const hsh = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const unit = (w, h) => Math.min(w / 16, h / 9);

function glow(c, col = G, b = 10) { c.fillStyle = col; c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = b; }
function flat(c) { c.shadowBlur = 0; }
function scan(c, w, h, a = 0.22) {
  flat(c); c.fillStyle = `rgba(0,0,0,${a})`; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
  const v = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.85)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
}
const KEYS = { keys: { interact: 'E', crouch: 'Z', jump: 'Space' }, pad: { interact: 'Y', crouch: 'D-pad', jump: 'A' }, touch: { interact: 'Use', crouch: 'Duck', jump: 'Jump' } };
let DEV = 'keys';
export const device = g => { DEV = KEYS[g?.input?.device] ? g.input.device : 'keys'; };
export const fmt = t => t.replace(/\{(\w+)\}/g, (m, a) => KEYS[DEV][a] || a);
export function caption(c, w, h, text, y = 0.88) {
  if (!text) return; text = fmt(text); const u = unit(w, h); flat(c); sans(c, Math.max(15, u * 0.3)); c.textAlign = 'center'; c.textBaseline = 'middle';
  const tw = Math.min(w - 20, c.measureText(text).width + u * 0.8); c.fillStyle = 'rgba(0,0,0,0.62)'; c.fillRect(w / 2 - tw / 2, h * y - u * 0.32, tw, u * 0.64);
  c.fillStyle = '#e8fff0'; c.fillText(text, w / 2, h * y, w - 40);
}
function bar(c, x, y, w, h, v, col = G, label = '') {
  flat(c); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 3, y - 3, w + 6, h + 6); c.fillStyle = col; c.fillRect(x, y, w * Math.max(0, Math.min(1, v)), h);
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1; c.strokeRect(x - 3, y - 3, w + 6, h + 6);
  if (label) { sans(c, Math.max(13, h * 1.5)); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#e8fff0'; c.fillText(label, x + w / 2, y - 9); }
}
function rain(c, w, h, t, alpha = 1) {
  const px = Math.max(12, Math.round(h / 34)), cols = Math.ceil(w / px); mono(c, px); c.textAlign = 'center'; c.textBaseline = 'top';
  const gl = '0123456789Z:.=*+-<>|¦ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍ';
  for (let i = 0; i < cols; i++) {
    const sp = 6 + hsh(i) * 14, len = 8 + hsh(i + 9) * 22, rows = h / px + len, head = (t * sp + hsh(i + 3) * 80) % (rows + 10);
    for (let k = 0; k < len; k++) { const r = Math.floor(head) - k; if (r < 0 || r * px > h) continue; c.globalAlpha = alpha * (1 - k / len); c.fillStyle = k === 0 ? '#eafff2' : G; c.fillText(gl[Math.floor(hsh(i * 31 + r * 7 + Math.floor(t * 4 + i)) * gl.length)], i * px + px / 2, r * px); }
  }
  c.globalAlpha = 1;
}

// Full-screen overlays for g.screen({kind, paint}).
export const SCREENS = {
  rain(c, w, h, s, g) { const t = g.realTime - s.t0; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); rain(c, w, h, t + 3, s.alpha ?? 1); scan(c, w, h); },
  title(c, w, h, s, g) {
    const t = g.realTime - s.t0, u = unit(w, h); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); rain(c, w, h, t + 5, Math.max(0.08, 0.6 - t));
    const txt = s.text || 'THE MATRIX'; serif(c, u * 1.15); c.textAlign = 'center'; c.textBaseline = 'middle';
    const sp = u * 1.15; [...txt].forEach((ch, i) => { const off = t > 2.2 && hsh(i) < (t - 2.2) * 0.7; if (off) return; glow(c, '#c9ffd9', 18); c.globalAlpha = Math.min(1, t * 1.5); c.fillText(ch, w / 2 + (i - (txt.length - 1) / 2) * sp, h / 2); });
    c.globalAlpha = 1; scan(c, w, h);
  },
  // Phosphor terminal. {lines, cps, big, zoom}
  term(c, w, h, s, g) {
    const t = g.realTime - s.t0, u = unit(w, h); c.fillStyle = '#010603'; c.fillRect(0, 0, w, h);
    c.save(); const z = 1 + (s.zoom || 0) * t; c.translate(w / 2, h / 2); c.scale(z, z); c.translate(-w / 2, -h / 2);
    const px = u * (s.big ? 0.62 : 0.36); mono(c, px); glow(c, G, 14); c.textBaseline = 'top'; c.textAlign = 'left';
    let n = s.cps === 0 ? 1e9 : Math.floor(Math.max(0, t - (s.delay || 0)) * (s.cps || 22)); const x = w * (s.x ?? 0.14); let y = h * (s.y ?? 0.3), cx = x, cy = y;
    for (const l of s.lines || []) { if (n < 0) break; const part = l.slice(0, n); c.fillText(part, x, y); cx = x + c.measureText(part).width; cy = y; n -= l.length + 8; y += px * 1.6; }
    if ((t * 1.8) % 1 < 0.55) c.fillRect(cx + 2, cy, px * 0.6, px);
    c.restore(); scan(c, w, h);
  },
  // Ending or chapter card.
  card(c, w, h, s, g) {
    const t = g.realTime - s.t0, u = unit(w, h); c.fillStyle = s.bg || '#000'; c.globalAlpha = Math.min(1, t * 2); c.fillRect(0, 0, w, h);
    c.textAlign = 'center'; c.textBaseline = 'middle'; glow(c, s.color || '#d8ffe6', 12); serif(c, u * 0.7); c.fillText(s.text || '', w / 2, h * 0.45, w * 0.9);
    flat(c); sans(c, u * 0.3, 400); c.fillStyle = '#a9c9b5'; c.fillText(s.sub || '', w / 2, h * 0.45 + u * 0.9, w * 0.9);
  },
  // Newspaper clippings in a search window.
  search(c, w, h, s, g) {
    const t = g.realTime - s.t0, u = unit(w, h); c.fillStyle = '#02100c'; c.fillRect(0, 0, w, h);
    const heads = ['GLOBAL HUNT FOR HACKER CONTINUES', 'AIRPORT SIEGE: ONE SUSPECT', 'WHO IS MORPHEUS?', 'POLICE BAFFLED BY VANISHING MAN', 'REWARD POSTED FOR NET FUGITIVE'];
    for (let i = 0; i < 5; i++) {
      if (t < i * 0.45) break; const x = w * (0.08 + 0.13 * i), y = h * (0.1 + 0.09 * ((i * 2) % 5)), bw = u * 7, bh = u * 4.2;
      c.fillStyle = '#0c3a30'; c.fillRect(x, y, bw, bh); c.fillStyle = '#5fe0c0'; c.fillRect(x, y, bw, u * 0.3);
      c.fillStyle = '#8ff5d8'; c.fillRect(x + u * 0.15, y + u * 0.45, bw - u * 0.3, bh - u * 0.6);
      c.fillStyle = '#062018'; serif(c, u * 0.42, 700); c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText(heads[i], x + u * 0.3, y + u * 0.6, bw - u * 0.6);
      c.fillStyle = '#0b2a22'; c.fillRect(x + bw - u * 2.3, y + u * 1.3, u * 1.9, u * 2.4); c.fillStyle = '#3a8a74'; c.beginPath(); c.arc(x + bw - u * 1.35, y + u * 2.2, u * 0.5, 0, 7); c.fill(); c.fillRect(x + bw - u * 2.1, y + u * 2.8, u * 1.5, u * 0.9);
      c.fillStyle = 'rgba(6,32,24,0.55)'; for (let r = 0; r < 16; r++) c.fillRect(x + u * 0.3, y + u * 1.35 + r * u * 0.15, u * (3.6 + hsh(r + i) * 0.5), u * 0.06);
    }
    mono(c, u * 0.4); glow(c); c.textAlign = 'left'; c.fillText('searching' + '.'.repeat(1 + ((t * 3) | 0) % 3), w * 0.08, h * 0.9); scan(c, w, h);
  },
  // Round mirror vignette.
  mirror(c, w, h) { const r = h * 0.44; c.fillStyle = '#05080a'; c.beginPath(); c.rect(0, 0, w, h); c.arc(w / 2, h / 2, r, 0, 7, true); c.fill('evenodd'); c.strokeStyle = '#9aa'; c.lineWidth = h * 0.02; c.beginPath(); c.arc(w / 2, h / 2, r, 0, 7); c.stroke(); },
  // Pages from Smith's dossier.
  dossier(c, w, h, s, g) {
    const t = g.realTime - s.t0, u = unit(w, h), bw = u * 9, bh = u * 6.4, x = w / 2 - bw / 2, y = h / 2 - bh / 2 - u * 0.4;
    c.globalAlpha = Math.min(1, t * 4); c.fillStyle = '#173d26'; c.fillRect(x - u * 0.2, y - u * 0.2, bw + u * 0.4, bh + u * 0.4); c.fillStyle = '#dfe6d6'; c.fillRect(x, y, bw, bh);
    c.fillStyle = '#1a1f1a'; c.textAlign = 'left'; c.textBaseline = 'top'; mono(c, u * 0.36, 700); c.fillText(s.title, x + u * 0.5, y + u * 0.45, bw - u);
    c.fillRect(x + u * 0.5, y + u * 1, bw - u, 2); mono(c, u * 0.25);
    (s.lines || []).forEach((l, i) => c.fillText(l, x + u * 0.5, y + u * 1.35 + i * u * 0.48, bw - u * 3.6));
    for (let i = 0; i < 2; i++) { const px = x + bw - u * 2.7, py = y + u * 1.4 + i * u * 2.3; c.fillStyle = '#39443c'; c.fillRect(px, py, u * 2.2, u * 2); c.fillStyle = '#7d8a80'; c.beginPath(); c.arc(px + u * (0.9 + i * 0.4), py + u * 0.8, u * 0.36, 0, 7); c.fill(); c.fillRect(px + u * (0.4 + i * 0.4), py + u * 1.25, u, u * 0.75); c.strokeStyle = '#a22'; c.lineWidth = 3; c.beginPath(); c.arc(px + u * (0.9 + i * 0.4), py + u * 0.8, u * 0.55, 0, 7); c.stroke(); }
    c.save(); c.translate(x + u * 2, y + bh - u * 0.8); c.rotate(-0.12); c.strokeStyle = c.fillStyle = 'rgba(150,30,30,0.7)'; c.lineWidth = 3; mono(c, u * 0.34, 700); c.strokeRect(-u * 1.4, -u * 0.3, u * 2.8, u * 0.6); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.stamp || 'RESTRICTED', 0, 0); c.restore();
  },
};

// ---------------------------------------------------------------- activity painters
export const DRAW = {
  trace(c, w, h, s) {
    const u = unit(w, h); c.fillStyle = '#010603'; c.fillRect(0, 0, w, h);
    const z = 1 + s.locked / s.n * 0.25; c.save(); c.translate(w / 2, h / 2); c.scale(z, z); c.translate(-w / 2, -h / 2);
    const cw = u * 0.95, x0 = w / 2 - cw * s.n / 2, top = h * 0.3, tick = Math.floor(s.t * 18);
    mono(c, u * 0.26); c.textAlign = 'left'; c.textBaseline = 'top'; glow(c, G, 8); c.fillText('LINE OPEN  //  TRACE RUNNING', x0, h * 0.17);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < s.n; i++) {
      const x = x0 + (i + 0.5) * cw;
      if (i < s.locked) { mono(c, u * 0.8, 700); glow(c, '#d8ffe6', 16); c.fillText(s.digits[i], x, top); continue; }
      const act = i === s.locked;
      for (let r = 0; r < 14; r++) { mono(c, u * (r ? 0.42 : 0.8), r ? '' : 700); c.globalAlpha = (act ? 1 : 0.4) * (1 - r / 15); glow(c, G, act ? 10 : 0); c.fillText(String(Math.floor(hsh(i * 17 + r * 3 + tick - r) * 10)), x, top + (r ? u * 0.4 + r * u * 0.45 : 0)); }
      c.globalAlpha = 1;
      if (act) {
        // Vertical tuning scale beside the active column.
        const bx = x + cw * 0.75, by = top + u * 0.7, bh = u * 3.6; flat(c); c.fillStyle = '#010603'; c.fillRect(bx - u * 0.5, by - u * 0.2, u * 1.3, bh + u * 0.4);
        glow(c, DIM, 0); c.lineWidth = 2; c.strokeRect(bx, by, u * 0.3, bh);
        glow(c, G, 12); c.globalAlpha = 0.45; c.fillRect(bx - u * 0.1, by + bh * (1 - s.band - s.width), u * 0.5, bh * s.width * 2); c.globalAlpha = 1;
        glow(c, s.inside ? '#ffffff' : '#ffd27a', 12); const cy = by + bh * (1 - s.cur); c.beginPath(); c.moveTo(bx - u * 0.05, cy); c.lineTo(bx - u * 0.4, cy - u * 0.18); c.lineTo(bx - u * 0.4, cy + u * 0.18); c.fill(); c.fillRect(bx, cy - 2, u * 0.3, 4);
        c.fillRect(bx + u * 0.5, by + bh * (1 - s.lock), u * 0.1, bh * s.lock);
      }
    }
    c.restore(); scan(c, w, h); caption(c, w, h, s.label, 0.1);
  },
  keys(c, w, h, s) {
    const u = unit(w, h); c.fillStyle = 'rgba(1,6,3,0.94)'; c.fillRect(0, 0, w, h);
    mono(c, u * 0.7); glow(c, G, 16); c.textAlign = 'left'; c.textBaseline = 'middle'; const txt = s.msg.slice(0, s.n), x = w / 2 - c.measureText(s.msg).width / 2;
    c.fillText(txt, x, h * 0.42); if ((s.t * 1.8) % 1 < 0.55) c.fillRect(x + c.measureText(txt).width + 4, h * 0.42 - u * 0.38, u * 0.4, u * 0.76);
    // A row of keys lighting as they are struck.
    for (let i = 0; i < 12; i++) { const on = s.hitK === i && s.t - s.hitT < 0.15; flat(c); c.strokeStyle = on ? '#fff' : DIM; c.fillStyle = on ? G : 'rgba(30,100,70,0.15)'; const kx = w / 2 + (i - 6) * u * 0.6; c.fillRect(kx, h * 0.62, u * 0.5, u * 0.5); c.strokeRect(kx, h * 0.62, u * 0.5, u * 0.5); }
    scan(c, w, h); caption(c, w, h, s.label, 0.8);
  },
  // Generic timing or hold meter with a label.
  meter(c, w, h, s) {
    const u = unit(w, h), bw = u * 6, x = w / 2 - bw / 2, y = h * 0.74;
    if (s.lo !== undefined) {
      flat(c); c.fillStyle = 'rgba(0,0,0,0.65)'; c.fillRect(x - 4, y - 4, bw + 8, u * 0.3 + 8); c.fillStyle = 'rgba(77,255,160,0.5)'; c.fillRect(x + bw * s.lo, y, bw * (s.hi - s.lo), u * 0.3);
      c.strokeStyle = G; c.lineWidth = 2; c.strokeRect(x + bw * s.lo, y, bw * (s.hi - s.lo), u * 0.3);
      c.fillStyle = '#fff'; c.fillRect(x + bw * s.v - 3, y - 8, 6, u * 0.3 + 16);
      if (s.p !== undefined) bar(c, x, y + u * 0.6, bw, u * 0.12, s.p);
    } else bar(c, x, y, bw, u * 0.22, s.v, s.color || G);
    caption(c, w, h, s.label, 0.66);
  },
  chase(c, w, h, s) {
    const u = unit(w, h);
    if (s.danger > 0) { const v = c.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h); v.addColorStop(0, 'rgba(120,0,0,0)'); v.addColorStop(1, `rgba(150,10,10,${0.55 * s.danger})`); c.fillStyle = v; c.fillRect(0, 0, w, h); }
    if (s.gap !== undefined) bar(c, w / 2 - u * 2.5, h * 0.9, u * 5, u * 0.14, s.gap, s.gap < 0.35 ? '#ff6a50' : G, s.gapLabel);
    if (s.prompt) { sans(c, u * 0.42, 700); c.textAlign = 'center'; c.textBaseline = 'middle'; glow(c, s.perfect ? '#ffffff' : G, 14); c.fillText(s.prompt, w / 2, h * 0.62); flat(c); }
    if (s.aim > 0) { c.strokeStyle = `rgba(255,80,60,${0.4 + s.aim * 0.6})`; c.lineWidth = 4; c.beginPath(); c.arc(w / 2, h * 0.55, u * (1.4 - s.aim), 0, 7); c.stroke(); }
  },
  stealth(c, w, h, s) {
    const u = unit(w, h), x = w / 2, y = h * 0.14;
    // Eye that opens with suspicion.
    const o = 0.08 + s.det * 0.5; c.fillStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.arc(x, y, u * 0.6, 0, 7); c.fill();
    c.strokeStyle = s.det > 0.6 ? '#ff5a48' : s.det > 0.05 ? '#ffc860' : '#bfe8d8'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - u * 0.42, y); c.quadraticCurveTo(x, y - u * o * 1.6, x + u * 0.42, y); c.quadraticCurveTo(x, y + u * o * 1.6, x - u * 0.42, y); c.stroke();
    if (s.det > 0.05) { c.fillStyle = c.strokeStyle; c.beginPath(); c.arc(x, y, u * 0.1 * (0.5 + s.det), 0, 7); c.fill(); }
    sans(c, u * 0.24); c.textAlign = 'center'; c.fillStyle = '#e8fff0'; c.fillText(s.det > 0.6 ? 'SPOTTED' : s.det > 0.05 ? 'SUSPICIOUS' : s.hidden ? 'HIDDEN' : s.crouch ? 'UNSEEN' : 'EXPOSED', x, y + u * 0.95);
    if (s.dir !== undefined && s.det > 0.05) { c.save(); c.translate(w / 2, h / 2); c.rotate(s.dir); c.fillStyle = c.strokeStyle; c.beginPath(); c.moveTo(0, -h * 0.3); c.lineTo(-u * 0.3, -h * 0.3 + u * 0.4); c.lineTo(u * 0.3, -h * 0.3 + u * 0.4); c.fill(); c.restore(); }
    if (s.go) { sans(c, u * 0.5, 700); c.textBaseline = 'middle'; glow(c, s.go === 'GO' ? G : '#ffc860', 12); c.fillText(s.go, w / 2, h * 0.8); }
    caption(c, w, h, s.label, 0.9);
  },
  ledge(c, w, h, s) {
    const u = unit(w, h), x = w / 2, y = h * 0.86, r = u * 2.2;
    c.lineWidth = u * 0.16; c.strokeStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.arc(x, y, r, -Math.PI * 0.85, -Math.PI * 0.15); c.stroke();
    c.strokeStyle = 'rgba(77,255,160,0.6)'; c.beginPath(); c.arc(x, y, r, -Math.PI * 0.62, -Math.PI * 0.38); c.stroke();
    c.strokeStyle = 'rgba(255,90,70,0.8)'; for (const k of [-1, 1]) { c.beginPath(); c.arc(x, y, r, -Math.PI / 2 + k * Math.PI * 0.27, -Math.PI / 2 + k * Math.PI * 0.35, k < 0); c.stroke(); }
    const a = -Math.PI / 2 + s.sway * Math.PI * 0.35; c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r * 1.08, y + Math.sin(a) * r * 1.08); c.stroke();
    bar(c, w / 2 - u * 2, h * 0.93, u * 4, u * 0.12, s.grip, '#9fd8ff', '');
    if (s.warn) { sans(c, u * 0.45, 700); c.textAlign = 'center'; glow(c, '#ffe0a0', 12); c.fillText(s.warn < 0 ? '◀◀  GUST' : 'GUST  ▶▶', w / 2, h * 0.3); }
    caption(c, w, h, s.label, 0.12);
  },
  hunt(c, w, h, s) {
    const u = unit(w, h), R = u * 2.6, x = w * 0.72, y = h * 0.46;
    c.fillStyle = 'rgba(10,12,14,0.92)'; c.fillRect(x - R * 1.25, y - R * 1.25, R * 2.5, R * 3.1);
    c.save(); c.beginPath(); c.arc(x, y, R, 0, 7); c.clip(); c.fillStyle = '#061a2a'; c.fillRect(x - R, y - R, R * 2, R * 2);
    for (let i = 0; i < 160; i++) { const a = hsh(i) * 6.28, r = Math.sqrt(hsh(i + 50)) * R; c.fillStyle = `rgba(120,190,255,${0.05 + 0.12 * hsh(i + Math.floor(s.t * 12))})`; c.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r, 3, 3); }
    c.strokeStyle = 'rgba(120,190,255,0.2)'; c.lineWidth = 1; for (let i = 1; i < 4; i++) { c.beginPath(); c.arc(x, y, R * i / 4, 0, 7); c.stroke(); }
    const P = (px, py) => [x + px * R, y - py * R];
    // The bug as a wriggling chain.
    for (let i = 10; i >= 0; i--) { const [bx, by] = P(s.bx - Math.cos(s.ba) * i * 0.025 + Math.sin(s.t * 14 + i) * 0.012, s.by - Math.sin(s.ba) * i * 0.025); glow(c, '#dff2ff', 8); c.beginPath(); c.arc(bx, by, u * (0.13 - i * 0.008), 0, 7); c.fill(); }
    const [cx, cy] = P(s.cx, s.cy); glow(c, s.on ? G : '#ffd27a', 10); c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, s.r * R, 0, 7); c.stroke();
    c.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(cx + dx * s.r * R * 0.7, cy + dy * s.r * R * 0.7); c.lineTo(cx + dx * s.r * R * 1.3, cy + dy * s.r * R * 1.3); } c.stroke();
    c.restore(); flat(c);
    // Gauge.
    const gx = x - R * 0.75, gy = y + R * 1.45, gr = u * 0.75; c.fillStyle = '#e8e2cc'; c.beginPath(); c.arc(gx, gy + gr * 0.4, gr, Math.PI, 0); c.fill();
    c.strokeStyle = '#c22'; c.lineWidth = 6; c.beginPath(); c.arc(gx, gy + gr * 0.4, gr * 0.9, Math.PI * (1.5 - s.win), Math.PI * (1.5 + s.win)); c.stroke();
    const na = Math.PI * (1 + s.needle); c.strokeStyle = '#111'; c.lineWidth = 3; c.beginPath(); c.moveTo(gx, gy + gr * 0.4); c.lineTo(gx + Math.cos(na) * gr * 0.9, gy + gr * 0.4 + Math.sin(na) * gr * 0.9); c.stroke();
    bar(c, x - R * 0.2, gy, R * 1.2, u * 0.18, s.p, '#7cc4ff', s.phase ? 'CHARGED' : 'SUCTION');
    caption(c, w, h, s.label, 0.9);
  },
  lock(c, w, h, s) {
    const u = unit(w, h), bw = u * 8, bh = u * 3.4, x = w / 2 - bw / 2, y = h * 0.5 - bh / 2;
    c.fillStyle = 'rgba(0,12,6,0.82)'; c.fillRect(x, y, bw, bh); c.strokeStyle = DIM; c.lineWidth = 1; c.strokeRect(x, y, bw, bh);
    for (let i = 1; i < 8; i++) { c.beginPath(); c.moveTo(x + bw * i / 8, y); c.lineTo(x + bw * i / 8, y + bh); c.stroke(); }
    const wave = (f, ph, col, amp) => { glow(c, col, 10); c.lineWidth = 3; c.beginPath(); for (let i = 0; i <= 120; i++) { const k = i / 120, v = Math.sin(k * f * 6.28 + ph) * amp; c.lineTo(x + k * bw, y + bh / 2 - v * bh * 0.4); } c.stroke(); };
    wave(2 + s.target * 5, s.t * 3, 'rgba(255,255,255,0.5)', 0.8); wave(2 + s.cur * 5, s.t * 3, s.on ? G : '#ffc860', 0.8);
    bar(c, x, y + bh + u * 0.5, bw, u * 0.16, s.p, G, `${s.stage + 1} / ${s.stages}`);
    caption(c, w, h, s.label, y / h - 0.06);
  },
  pills(c, w, h, s) {
    const u = unit(w, h);
    for (const [k, col, name, side] of [[-1, '#3a7bff', 'BLUE', 'Wake at home'], [1, '#ff3a3a', 'RED', 'See the truth']]) {
      const on = s.sel === k, x = w / 2 + k * Math.min(u * 6.4, w * 0.4), y = h * 0.62;
      c.globalAlpha = on ? 1 : 0.55; glow(c, col, on ? 24 : 6); c.beginPath(); c.ellipse(x, y, u * 0.42, u * 0.18, -0.4, 0, 7); c.fill();
      if (on) { c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, u * 0.65, -Math.PI / 2, -Math.PI / 2 + 6.283 * Math.max(0.02, s.p)); c.stroke(); }
      flat(c); c.textAlign = 'center'; sans(c, u * 0.3, 700); c.fillStyle = '#fff'; c.fillText(name, x, y + u * 1.05); sans(c, u * 0.22, 400); c.fillText(side, x, y + u * 1.4);
    }
    c.globalAlpha = 1; caption(c, w, h, s.label, 0.12);
  },
  look(c, w, h, s) {
    const u = unit(w, h); c.strokeStyle = s.on ? G : 'rgba(255,255,255,0.7)'; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, h / 2, u * (s.on ? 0.3 : 0.18), 0, 7); c.stroke();
    if (s.on) { c.fillStyle = G; c.beginPath(); c.arc(w / 2, h / 2, u * 0.3 * s.p, 0, 7); c.globalAlpha = 0.5; c.fill(); c.globalAlpha = 1; }
    if (s.hint) { const x = w / 2 + s.hint * u * 1.2; c.globalAlpha = 0.5 + 0.4 * Math.sin(s.t * 5); glow(c, G, 8); c.beginPath(); c.moveTo(x + s.hint * u * 0.25, h / 2); c.lineTo(x, h / 2 - u * 0.2); c.lineTo(x, h / 2 + u * 0.2); c.fill(); flat(c); c.globalAlpha = 1; }
    caption(c, w, h, s.on ? s.on : s.label, 0.86);
  },
  sign(c, w, h, s) {
    const u = unit(w, h), bw = u * 6, bh = u * 3, x = w / 2 - bw / 2, y = h * 0.42 - bh / 2;
    c.fillStyle = '#23262a'; c.fillRect(x - u * 0.4, y - u * 0.6, bw + u * 0.8, bh + u * 1.4); c.fillStyle = '#a9b8a0'; c.fillRect(x, y, bw, bh);
    c.fillStyle = '#222'; mono(c, u * 0.22); c.textAlign = 'left'; c.fillText('X ____________________', x + u * 0.3, y + bh - u * 0.5);
    c.strokeStyle = '#1b2430'; c.lineWidth = 3; c.beginPath(); s.pts.forEach(([px, py], i) => c[i ? 'lineTo' : 'moveTo'](x + bw / 2 + px * bw / 2, y + bh / 2 - py * bh / 2)); c.stroke();
    c.fillStyle = '#c33'; c.beginPath(); c.arc(x + bw / 2 + s.cx * bw / 2, y + bh / 2 - s.cy * bh / 2, 5, 0, 7); c.fill();
    caption(c, w, h, s.label, 0.78);
  },
};
