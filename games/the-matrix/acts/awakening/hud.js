// 2D painters for act 1 overlays and activities. Only called in the browser.
const G = '#4dffa0', DIM = '#1d6b45';
const mono = (c, px, w = '') => { c.font = `${w} ${Math.round(px)}px "MX Mono", ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace`; };
const sans = (c, px, w = 600) => { c.font = `${w} ${Math.round(px)}px "MX Body", system-ui, "Segoe UI", sans-serif`; };
const serif = (c, px, w = 400) => { c.font = `${w} ${Math.round(px)}px Georgia, "Times New Roman", serif`; };
const hsh = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const unit = (w, h) => Math.min(w / (h > w ? 12 : 16), h / 9);

function glow(c, col = G, b = 10) { c.fillStyle = col; c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = b; }
function flat(c) { c.shadowBlur = 0; }
function scan(c, w, h, a = 0.22) {
  flat(c); c.fillStyle = `rgba(0,0,0,${a})`; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
  const v = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.85)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
}
const KEYS = { keys: { interact: 'E', crouch: 'Z', jump: 'Space', attack: 'J', move: 'WASD' }, pad: { interact: 'Y', crouch: 'D-pad', jump: 'A', attack: 'X', move: 'left stick' }, touch: { interact: 'Use', crouch: 'Duck', jump: 'Jump', attack: 'Act', move: 'the stick' } };
let DEV = 'keys', INP = null, SUBS = false;
export const device = g => { INP = g?.input || null; SUBS = !!g?.ui?.sub; DEV = KEYS[INP?.device] ? INP.device : 'keys'; };
// The control actually bound on this device, when the shell provides it.
export const fmt = t => t.replace(/\{(\w+)\}/g, (m, a) => (INP?.namer && INP.label(a)) || KEYS[DEV][a] || INP?.label?.(a) || a);
export function caption(c, w, h, text, y = 0.88) {
  if (!text) return; text = fmt(text); const u = unit(w, h), px = Math.max(15, u * 0.3); flat(c); sans(c, px); c.textAlign = 'center'; c.textBaseline = 'middle';
  const lines = ['']; for (const wd of text.split(' ')) { const l = lines[lines.length - 1], n = l ? l + ' ' + wd : wd; if (l && c.measureText(n).width > w - 60) lines.push(wd); else lines[lines.length - 1] = n; }
  const lh = px * 1.35, bh = lh * lines.length + px * 0.7, tw = Math.min(w - 20, Math.max(...lines.map(l => c.measureText(l).width)) + px * 2);
  c.fillStyle = 'rgba(0,0,0,0.62)'; c.fillRect(w / 2 - tw / 2, h * y - bh / 2, tw, bh);
  c.fillStyle = '#e8fff0'; lines.forEach((l, i) => c.fillText(l, w / 2, h * y + (i - (lines.length - 1) / 2) * lh, w - 40));
}
// Low edge for meters, clear of subtitles and touch pads.
const low = h => h * (DEV === 'touch' ? 0.74 : SUBS ? 0.76 : 0.9);
function note(c, w, h, s) {
  const a = s.t - s.noteT; if (!s.note || a > 4) return;
  c.globalAlpha = Math.min(1, a * 4, (4 - a) * 2); caption(c, w, h, s.note, DEV === 'touch' ? 0.62 : 0.3); c.globalAlpha = 1;
}
function feedback(c, w, y, s, u) {
  const a = s.t - s.fbT; if (!s.fb || a > 0.7) return;
  c.globalAlpha = 1 - a / 0.7; sans(c, u * 0.32, 700); c.textAlign = 'center'; c.textBaseline = 'middle'; glow(c, /MISS|OFF/.test(s.fb) ? '#ff7a60' : s.fb === 'PERFECT' ? '#fff' : G, 10); c.fillText(s.fb, w / 2, y - a * 20); flat(c); c.globalAlpha = 1;
}
// World point to pixels through the simulation camera.
function toScreen(g, p, w, h) {
  const C = g.cam, n = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f = n(C.look.map((v, i) => v - C.pos[i])), r = n(cr(f, [0, 1, 0])), u = cr(r, f), d = p.map((v, i) => v - C.pos[i]), z = dt(d, f), t = Math.tan(C.fov * Math.PI / 360);
  return [w / 2 + dt(d, r) / (Math.max(z, 0.01) * t) * h / 2, h / 2 - dt(d, u) / (Math.max(z, 0.01) * t) * h / 2, z];
}
function bar(c, x, y, w, h, v, col = G, label = '') {
  flat(c); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 2, y - 2, w + 4, h + 4); c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x, y, w, h);
  glow(c, col, 8); c.fillRect(x, y, w * Math.max(0, Math.min(1, v)), h); flat(c);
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
  // The resolved number, pushed in until one zero fills the screen and opens.
  zero(c, w, h, s, g) {
    const t = g.realTime - s.t0, d = s.dur || 2.4, u = Math.min(1, t / d), e = u * u * u;
    const txt = s.text || '690', size = h * 0.3 * Math.pow(40, e);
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
  mirror(c, w, h) {
    const r = Math.min(h * 0.44, w * 0.46), x = w / 2, y = h / 2;
    c.fillStyle = '#05080a'; c.beginPath(); c.rect(0, 0, w, h); c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); c.fill('evenodd');
    const v = c.createRadialGradient(x, y, r * 0.6, x, y, r); v.addColorStop(0, 'rgba(0,10,10,0)'); v.addColorStop(1, 'rgba(0,10,10,0.75)'); c.fillStyle = v; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    const m = c.createLinearGradient(x - r, y - r, x + r, y + r); m.addColorStop(0, '#dfe8e8'); m.addColorStop(0.4, '#56605f'); m.addColorStop(0.7, '#aab6b4'); m.addColorStop(1, '#2a3030');
    c.strokeStyle = m; c.lineWidth = r * 0.06; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
  },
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
  // A wall of falling digits that thins as the number resolves. The live column holds the tuning band.
  trace(c, w, h, s) {
    const u = unit(w, h), prog = s.locked / s.n; c.fillStyle = '#010805'; c.fillRect(0, 0, w, h);
    const cw = Math.min(u * 0.95, w / (s.n + 1.5)), ch = cw * 0.92, z = 1 + (s.zoom ?? prog) * 0.35;
    const ax = (s.camX ?? s.locked) , top = h * 0.24;
    const X = i => w / 2 + (i - (s.n - 1) / 2 - (ax - (s.n - 1) / 2) * 0.5 * (z - 1) / 0.35) * cw * z;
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
      const x = X(s.locked), y0 = top + ch * z * 1.1, bh = Math.min(h * 0.5, ch * z * 9), Y = v => y0 + bh * (1 - v), bw = cw * z * 0.95;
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
    scan(c, w, h, 0.3); caption(c, w, h, s.label, 0.08);
  },
  keys(c, w, h, s) {
    const u = unit(w, h); c.fillStyle = 'rgba(1,6,3,0.94)'; c.fillRect(0, 0, w, h);
    const fs = Math.min(u * 0.7, (w * 0.9) / (s.msg.length * 0.62)); mono(c, fs); glow(c, G, 16); c.textAlign = 'left'; c.textBaseline = 'middle'; const txt = s.msg.slice(0, s.n), x = w / 2 - c.measureText(s.msg).width / 2;
    c.fillText(txt, x, h * 0.42); if ((s.t * 1.8) % 1 < 0.55) c.fillRect(x + c.measureText(txt).width + 4, h * 0.42 - fs * 0.54, fs * 0.57, fs * 1.08);
    // A row of keys lighting as they are struck.
    for (let i = 0; i < 12; i++) { const on = s.hitK === i && s.t - s.hitT < 0.15; flat(c); c.strokeStyle = on ? '#fff' : DIM; c.fillStyle = on ? G : 'rgba(30,100,70,0.15)'; const kx = w / 2 + (i - 6) * u * 0.6; c.fillRect(kx, h * 0.62, u * 0.5, u * 0.5); c.strokeRect(kx, h * 0.62, u * 0.5, u * 0.5); }
    scan(c, w, h); caption(c, w, h, s.label, 0.8);
  },
  // Generic timing or hold meter with a label, kept low and out of the picture.
  meter(c, w, h, s) {
    const u = unit(w, h), bw = Math.min(u * 5, w * 0.7), x = w / 2 - bw / 2, y = low(h);
    if (s.lo !== undefined) {
      flat(c); c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x, y, bw, 6); c.fillStyle = 'rgba(77,255,160,0.55)'; c.fillRect(x + bw * s.lo, y - 4, bw * (s.hi - s.lo), 14);
      glow(c, '#fff', 8); c.beginPath(); c.arc(x + bw * s.v, y + 3, 7, 0, 7); c.fill(); flat(c);
      if (s.p !== undefined) bar(c, x, y + 22, bw, 3, s.p);
    } else bar(c, x, y, bw, Math.max(4, u * 0.1), s.v, s.color || G);
    caption(c, w, h, s.label, (y - Math.max(26, u * 0.5)) / h);
  },
  breathe(c, w, h, s) {
    const u = unit(w, h), x = w / 2, y = h * 0.7, r = u * (0.35 + s.ring * 0.4);
    const v = c.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, h * 0.9); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${0.7 - s.p * 0.5})`); c.fillStyle = v; c.fillRect(0, 0, w, h);
    c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(x, y, u * 0.85, 0, 7); c.stroke();
    glow(c, s.good ? G : '#e8e0c8', 12); c.lineWidth = 4; c.beginPath(); c.arc(x, y, u * 0.85, -Math.PI / 2, -Math.PI / 2 + 6.283 * s.p); c.stroke();
    c.globalAlpha = 0.35; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.globalAlpha = 1; flat(c);
    sans(c, Math.max(13, u * 0.24)); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(s.inhale ? 'IN' : 'OUT', x, y);
    caption(c, w, h, s.label, (y - u * 1.3) / h);
  },
  tap(c, w, h, s) {
    const u = unit(w, h), px = Math.max(15, u * 0.3), y = low(h) - px, k = fmt('{interact}'); sans(c, px); c.textBaseline = 'middle';
    const kw = Math.max(px * 1.7, c.measureText(k).width + px), tw = c.measureText(s.label).width, x = w / 2 - (kw + tw + px * 0.6) / 2;
    c.globalAlpha = Math.min(1, s.t * 4);
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - px * 0.6, y - px * 1.2, kw + tw + px * 1.8, px * 2.4);
    c.strokeStyle = G; c.lineWidth = 2; c.strokeRect(x, y - px * 0.8, kw, px * 1.6);
    c.fillStyle = G; c.textAlign = 'center'; c.fillText(k, x + kw / 2, y + 1); c.fillStyle = '#e8fff0'; c.textAlign = 'left'; c.fillText(s.label, x + kw + px * 0.6, y + 1, w - 80);
  },
  swipe(c, w, h, s) {
    const u = unit(w, h), L = u * (s.dy ? 0.6 : 1.1), x = w / 2, y = low(h) - (s.dy ? L : 0), a = Math.atan2(-s.dy, s.dx);
    c.save(); c.translate(x, y); c.rotate(a);
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(-L, -4, L * 2, 8); glow(c, G, 10); c.fillRect(-L, -4, L * 2 * s.v, 8);
    const hx = -L + L * 2 * s.v + (s.v < 0.02 ? ((s.t * 1.2) % 1) * L : 0); c.lineWidth = 4; c.beginPath(); c.moveTo(hx - 10, -14); c.lineTo(hx + 4, 0); c.lineTo(hx - 10, 14); c.stroke();
    c.restore(); caption(c, w, h, s.label, (y - (s.dy ? L : 0) - Math.max(30, u * 0.6)) / h);
  },
  chase(c, w, h, s) {
    const u = unit(w, h);
    if (s.danger > 0) { const v = c.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h); v.addColorStop(0, 'rgba(120,0,0,0)'); v.addColorStop(1, `rgba(150,10,10,${0.55 * s.danger})`); c.fillStyle = v; c.fillRect(0, 0, w, h); }
    if (s.gap !== undefined) bar(c, w / 2 - u * 2.5, h * (DEV === 'touch' ? 0.2 : 0.9), u * 5, u * 0.14, s.gap, s.gap < 0.35 ? '#ff6a50' : G, s.gapLabel);
    if (s.prompt) { sans(c, u * 0.42, 700); c.textAlign = 'center'; c.textBaseline = 'middle'; glow(c, s.perfect ? '#ffffff' : G, 14); c.fillText(fmt(s.prompt), w / 2, h * 0.72); flat(c); }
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
    const u = unit(w, h), x = w / 2, y = h * (DEV === 'touch' ? 0.62 : 0.86), r = u * 2.2;
    c.lineWidth = u * 0.16; c.strokeStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.arc(x, y, r, -Math.PI * 0.85, -Math.PI * 0.15); c.stroke();
    c.strokeStyle = 'rgba(77,255,160,0.6)'; c.beginPath(); c.arc(x, y, r, -Math.PI * 0.62, -Math.PI * 0.38); c.stroke();
    c.strokeStyle = 'rgba(255,90,70,0.8)'; for (const k of [-1, 1]) { c.beginPath(); c.arc(x, y, r, -Math.PI / 2 + k * Math.PI * 0.27, -Math.PI / 2 + k * Math.PI * 0.35, k < 0); c.stroke(); }
    const a = -Math.PI / 2 + s.sway * Math.PI * 0.35; c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r * 1.08, y + Math.sin(a) * r * 1.08); c.stroke();
    bar(c, w / 2 - u * 2, y + h * 0.06, u * 4, u * 0.12, s.grip, '#9fd8ff', '');
    if (s.warn) { sans(c, u * 0.45, 700); c.textAlign = 'center'; glow(c, '#ffe0a0', 12); c.fillText(s.warn < 0 ? '◀◀  GUST' : 'GUST  ▶▶', w / 2, h * 0.3); }
    caption(c, w, h, s.label, 0.12);
  },
  hunt(c, w, h, s) {
    const u = unit(w, h), R = u * 2.6, x = h > w ? w / 2 : w * 0.72, y = h * (h > w ? 0.36 : 0.44);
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
    caption(c, w, h, s.label, DEV === 'touch' ? 0.1 : 0.93);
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
    c.globalAlpha = 1; if (!s.wait) caption(c, w, h, s.label, 0.12);
  },
  look(c, w, h, s) {
    const u = unit(w, h); c.strokeStyle = s.on ? G : 'rgba(255,255,255,0.7)'; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, h / 2, u * (s.on ? 0.3 : 0.18), 0, 7); c.stroke();
    if (s.on) { c.fillStyle = G; c.beginPath(); c.arc(w / 2, h / 2, u * 0.3 * s.p, 0, 7); c.globalAlpha = 0.5; c.fill(); c.globalAlpha = 1; }
    if (s.hint) { const x = w / 2 + s.hint * u * 1.2; c.globalAlpha = 0.5 + 0.4 * Math.sin(s.t * 5); glow(c, G, 8); c.beginPath(); c.moveTo(x + s.hint * u * 0.25, h / 2); c.lineTo(x, h / 2 - u * 0.2); c.lineTo(x, h / 2 + u * 0.2); c.fill(); flat(c); c.globalAlpha = 1; }
    caption(c, w, h, s.on ? s.on : s.label, low(h) / h);
  },
  sign(c, w, h, s) {
    const u = unit(w, h), bw = u * 6, bh = u * 3, x = w / 2 - bw / 2, y = h * 0.42 - bh / 2;
    c.fillStyle = '#23262a'; c.fillRect(x - u * 0.4, y - u * 0.6, bw + u * 0.8, bh + u * 1.4); c.fillStyle = '#a9b8a0'; c.fillRect(x, y, bw, bh);
    c.fillStyle = '#222'; mono(c, u * 0.22); c.textAlign = 'left'; c.fillText('X ____________________', x + u * 0.3, y + bh - u * 0.5);
    c.strokeStyle = '#1b2430'; c.lineWidth = 3; c.beginPath(); s.pts.forEach(([px, py], i) => c[i ? 'lineTo' : 'moveTo'](x + bw / 2 + px * bw / 2, y + bh / 2 - py * bh / 2)); c.stroke();
    c.fillStyle = '#c33'; c.beginPath(); c.arc(x + bw / 2 + s.cx * bw / 2, y + bh / 2 - s.cy * bh / 2, 5, 0, 7); c.fill();
    caption(c, w, h, s.label, 0.78);
  },
  attend(c, w, h, s, g) {
    const u = unit(w, h);
    for (const m of s.marks || []) {
      let [x, y, z] = toScreen(g, m, w, h); const off = z < 0 || x < 30 || x > w - 30;
      if (off) { if (z < 0) x = x < w / 2 ? w : 0; const d = x < w / 2 ? -1 : 1; x = d < 0 ? 26 : w - 26; y = h / 2; c.globalAlpha = 0.5; c.fillStyle = '#e8fff0'; c.beginPath(); c.moveTo(x + d * 10, y); c.lineTo(x - d * 4, y - 10); c.lineTo(x - d * 4, y + 10); c.fill(); continue; }
      c.globalAlpha = 0.35 + 0.25 * Math.sin(s.t * 3 + x); c.strokeStyle = '#e8fff0'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, u * 0.16, 0, 7); c.stroke();
    }
    c.globalAlpha = 1;
    c.fillStyle = s.on ? G : 'rgba(255,255,255,0.55)'; c.beginPath(); c.arc(w / 2, h / 2, s.on ? 4 : 2.5, 0, 7); c.fill();
    if (s.on) { c.strokeStyle = G; c.lineWidth = 3; c.beginPath(); c.arc(w / 2, h / 2, u * 0.28, -1.57, -1.57 + 6.283 * s.p); c.stroke(); caption(c, w, h, s.on, 0.5 + u * 0.8 / h); }
    else if (s.t < 5 && s.t - s.noteT > 4) { c.globalAlpha = Math.min(1, 5 - s.t); caption(c, w, h, s.label, 0.1); c.globalAlpha = 1; }
    note(c, w, h, s);
  },
  focus(c, w, h, s) {
    const u = unit(w, h), t = Math.tan(s.fov * Math.PI / 360), x = w / 2 + Math.tan(s.ox) / t * h / 2, y = h / 2 + Math.tan(s.oy) / t * h / 2, r = Math.tan(s.r) / t * h / 2;
    if (!s.on) { const v = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)'); c.fillStyle = v; c.fillRect(0, 0, w, h); }
    c.strokeStyle = s.on ? 'rgba(77,255,160,0.5)' : 'rgba(255,200,100,0.8)'; c.lineWidth = 2; c.setLineDash([6, 8]); c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.setLineDash([]);
    glow(c, s.on ? G : '#ffc860', 8); c.lineWidth = 4; c.beginPath(); c.arc(x, y, r, -1.57, -1.57 + 6.283 * s.p); c.stroke();
    c.beginPath(); c.arc(w / 2, h / 2, 5, 0, 7); c.fill(); flat(c);
    caption(c, w, h, s.label, 0.1);
  },
  timing(c, w, h, s) {
    const u = unit(w, h), bw = Math.min(u * 5, w * 0.7), x = w / 2 - bw / 2, y = low(h), col = s.color || G;
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 4, y - 8, bw + 8, 20); c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(x, y, bw, 4);
    c.globalAlpha = 0.55; c.fillStyle = col; c.fillRect(x + bw * (s.c - s.w), y - 5, bw * s.w * 2, 14); c.globalAlpha = 1; c.fillRect(x + bw * (s.c - s.w * 0.4), y - 5, bw * s.w * 0.8, 14);
    glow(c, '#fff', 8); c.fillRect(x + bw * s.v - 2, y - 10, 4, 24); flat(c);
    if (s.n > 1) for (let i = 0; i < s.n; i++) { c.fillStyle = i < s.hits ? col : 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(w / 2 + (i - (s.n - 1) / 2) * 18, y + 26, 5, 0, 7); c.fill(); }
    feedback(c, w, y - u * 1.1, s, u); caption(c, w, h, s.label, (y - Math.max(30, u * 0.55)) / h);
  },
  struggle(c, w, h, s) {
    const u = unit(w, h), y = low(h) - u * 0.2, col = s.color || (s.futile ? '#ff7a60' : G), sh = (s.dir || 0) * s.k * u * 0.15;
    for (const d of [-1, 1]) { const on = s.want === d, x = w / 2 + d * u * 0.9 + sh; c.globalAlpha = on ? 1 : 0.3; glow(c, col, on ? 12 : 0); c.beginPath(); c.moveTo(x + d * u * 0.3, y); c.lineTo(x - d * u * 0.1, y - u * 0.3); c.lineTo(x - d * u * 0.1, y + u * 0.3); c.fill(); }
    c.globalAlpha = 1; flat(c); sans(c, Math.max(13, u * 0.24)); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(fmt('{interact}'), w / 2 + sh, y);
    bar(c, w / 2 - u * 1.5, y + u * 0.55, u * 3, 5, s.futile ? 1 - (s.clock || 0) : s.v, col);
    caption(c, w, h, s.label, (y - u * 0.8) / h);
  },
  rhythm(c, w, h, s) {
    const u = unit(w, h), x = w / 2, y = low(h) - u * 0.3, R = u * 0.32, col = s.color || G, ph = (s.b || 0) % 1;
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
    glow(c, col, 10); c.lineWidth = 3; c.beginPath(); c.arc(x, y, R, 0, 7); c.stroke();
    c.globalAlpha = 0.3 + ph * 0.7; c.beginPath(); c.arc(x, y, R * (1 + (1 - ph) * 1.8), 0, 7); c.stroke(); c.globalAlpha = 1;
    if (s.t - s.fbT < 0.2 && s.streak) { c.globalAlpha = 0.6; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); c.globalAlpha = 1; }
    flat(c); sans(c, Math.max(12, u * 0.22)); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(fmt('{interact}'), x, y);
    bar(c, x - u * 1.5, y + R + 14, u * 3, 4, s.hits / s.n, col);
    feedback(c, w, y - u * 1.6, s, u); caption(c, w, h, s.label, (y - u * 1.05) / h);
  },
  spots(c, w, h, s, g) {
    const u = unit(w, h); s.aspect = w / h; s.back?.(c, w, h, s, g); flat(c); c.globalAlpha = 1;
    const P = (x, y) => [w / 2 + x * w / 2, h / 2 - y * h / 2];
    for (const t of s.list) {
      if (!t.xy) continue; const [x, y] = P(...t.xy), r = (t.r || 0.16) * h / 2, on = s.cur === t;
      if (t.done) { c.strokeStyle = 'rgba(77,255,160,0.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 7, y); c.lineTo(x - 2, y + 6); c.lineTo(x + 8, y - 6); c.stroke(); continue; }
      c.strokeStyle = on ? G : `rgba(232,255,240,${0.35 + 0.2 * Math.sin(s.t * 3 + x)})`; c.lineWidth = on ? 3 : 1.5;
      if (s.style === 'box') { const k = r * 0.4; c.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(x + a * r, y + b * (r - k)); c.lineTo(x + a * r, y + b * r); c.lineTo(x + a * (r - k), y + b * r); } c.stroke(); }
      else { c.beginPath(); c.arc(x, y, on ? r * 0.7 : Math.min(r * 0.5, u * 0.2), 0, 7); c.stroke(); }
      if (on) caption(c, w, h, t.label, Math.min(0.8, (y + r * 0.8 + 22) / h));
    }
    const [x, y] = P(s.cx, s.cy); glow(c, s.cur ? G : '#fff', 8); c.lineWidth = 2; c.beginPath(); c.arc(x, y, 9, 0, 7); c.stroke(); c.beginPath(); c.arc(x, y, 2.5, 0, 7); c.fill(); flat(c);
    caption(c, w, h, s.label ? s.label + (s.need > 1 ? `  (${s.found}/${s.need})` : '') : '', 0.08); note(c, w, h, s);
  },
};
