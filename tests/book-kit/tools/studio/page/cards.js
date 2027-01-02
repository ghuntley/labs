// Draws title cards, end cards and captions. Runs in a blank page; every frame is a pure function of t.
(() => {
  const cl = t => Math.min(1, Math.max(0, t)), out3 = t => 1 - (1 - cl(t)) ** 3, out5 = t => 1 - (1 - cl(t)) ** 5, io = t => { t = cl(t); return t * t * (3 - 2 * t); };
  const rng = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const rgba = (c, a) => { const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(c || ''); if (!m) return c; let h = m[1]; if (h.length === 3) h = [...h].map(x => x + x).join(''); const n = parseInt(h, 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  const THEMES = {
    cinematic: { font: '"Noto Serif Display","Noto Serif",Georgia,serif', body: 'Inter,"Noto Sans",sans-serif', weight: 500, upper: true, track: 0.16, color: '#f2ede4', accent: '#c9a46a', bg: '#07070a', glow: 0.35, motion: 'track', dust: 60 },
    modern: { font: 'Inter,"Noto Sans",sans-serif', body: 'Inter,"Noto Sans",sans-serif', weight: 800, upper: true, track: 0.02, color: '#ffffff', accent: '#ff5a36', bg: '#0a0a0c', glow: 0, motion: 'rise', dust: 0 },
    tech: { font: 'Inter,"Noto Sans",sans-serif', body: '"JetBrains Mono","DejaVu Sans Mono",monospace', weight: 300, upper: true, track: 0.28, color: '#e8f4ff', accent: '#4fd1ff', bg: '#03070c', glow: 0.6, motion: 'flicker', dust: 40, grid: true },
    literary: { font: '"Noto Serif",Georgia,serif', body: '"Noto Serif",Georgia,serif', weight: 400, upper: false, track: 0.02, color: '#f4ecdc', accent: '#b89b72', bg: '#100d0a', glow: 0.15, motion: 'fade', dust: 30, italic: true },
    bold: { font: 'Inter,"Noto Sans",sans-serif', body: 'Inter,"Noto Sans",sans-serif', weight: 900, upper: true, track: -0.01, color: '#ffffff', accent: '#ffd23f', bg: '#111111', glow: 0, motion: 'slam', dust: 0 },
    minimal: { font: 'Inter,"Noto Sans",sans-serif', body: 'Inter,"Noto Sans",sans-serif', weight: 300, upper: false, track: 0.04, color: '#f5f5f5', accent: '#9a9a9a', bg: '#000000', glow: 0, motion: 'fade', dust: 0 },
  };

  let C, X, W, H, K, S, T, bg, logo, dust = [], grain;
  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('cannot load image ' + src)); i.src = src; });

  window.setup = async spec => {
    S = spec; W = spec.w;
    // Short cards move faster so the words are readable for most of their time.
    S.pace = Math.max(1, Math.min(3, (spec.kind === 'end' || spec.kind === 'title' ? 3 : 2.4) / (spec.dur || 3))); H = spec.h; K = H / 1080;
    C = document.getElementById('c'); C.width = W; C.height = H; X = C.getContext('2d', { willReadFrequently: true });
    const st = spec.style || {};
    T = { ...THEMES[st.theme || 'cinematic'] || THEMES.cinematic, ...st };
    for (const [i, f] of (spec.fonts || []).entries()) {
      const ff = new FontFace('F' + i, `url(${f.url})`, { weight: f.weight || '100 900', style: f.italic ? 'italic' : 'normal' });
      try { document.fonts.add(await ff.load()); T[f.role] = `"F${i}", ${T[f.role]}`; if (f.role === 'font' && f.adjust) T.adjust = f.adjust; } catch (e) { console.warn('font failed', f.url); }
    }
    await Promise.all([`${T.weight} 80px ${T.font}`, `400 40px ${T.body}`, `600 40px ${T.body}`].map(f => document.fonts.load(f).catch(() => {})));
    bg = spec.bgUrl ? await loadImg(spec.bgUrl) : null;
    if (bg) {
      // Blur once, at reduced size.
      const c = document.createElement('canvas'); c.width = 480; c.height = Math.round((480 * H) / W); const x = c.getContext('2d'), s = Math.max(c.width / bg.width, c.height / bg.height) * 1.1;
      x.filter = `blur(${((S.blur ?? 14) * c.height) / 1080}px) brightness(${S.dim ?? 0.32}) saturate(0.9)`;
      x.drawImage(bg, (c.width - bg.width * s) / 2, (c.height - bg.height * s) / 2, bg.width * s, bg.height * s); bg = c;
    }
    logo = spec.logoUrl ? await loadImg(spec.logoUrl) : null;
    const r = rng(spec.seed || 7);
    dust = Array.from({ length: T.dust || 0 }, () => ({ x: r(), y: r(), z: 0.3 + r(), p: r() * 6.28, s: 0.6 + r() * 1.8 }));
    grain = document.createElement('canvas'); grain.width = grain.height = 256; const g = grain.getContext('2d'), d = g.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0);
    if (spec.draw) window.custom = (0, eval)(`(${spec.draw})`);
    return true;
  };

  const font = (px, fam = T.font, w = T.weight, it = false) => { X.font = `${it ? 'italic ' : ''}${w} ${px * K}px ${fam}`; };
  const width = (s, tr) => { const ch = [...s]; return ch.reduce((a, c) => a + X.measureText(c).width, 0) + tr * Math.max(0, ch.length - 1); };
  function spaced(s, x, y, tr, align = 'center', per) {
    const w = width(s, tr); let px = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    X.textAlign = 'left';
    if (!tr && !per) { X.fillText(s, px, y); return w; }
    [...s].forEach((c, i, all) => { const cw = X.measureText(c).width; if (per) { X.save(); per(i, all.length, px + cw / 2, y); X.fillText(c, px, y); X.restore(); } else X.fillText(c, px, y); px += cw + tr; });
    return w;
  }
  function wrap(s, max, tr) {
    const lines = [];
    for (const para of String(s).split('\n')) {
      let cur = '';
      for (const w of para.split(/\s+/)) { const n = cur ? cur + ' ' + w : w; if (cur && width(n, tr) > max) { lines.push(cur); cur = w; } else cur = n; }
      lines.push(cur);
    }
    return lines;
  }
  // Largest size at which the text fits.
  function fit(s, px, max, maxLines, track, fam, w) {
    px /= T.adjust || 1;
    const even = (L, tr) => { if (L.length < 2) return L; let m = max; for (let i = 0; i < 30; i++) { const N = wrap(s, m * 0.96, tr); if (N.length > L.length) break; L = N; m *= 0.96; } return L; };
    const p0 = px;
    for (let i = 0; i < 40; i++) {
      font(px, fam, w); const tr = px * K * track, L = wrap(s, max, tr);
      // Prefer one line when a modest reduction gets there.
      const want = px > p0 * 0.72 && !String(s).includes('\n') ? 1 : maxLines;
      if (L.length <= want && L.every(l => width(l, tr) <= max)) return { px, L: even(L, tr) };
      px *= 0.95;
    }
    return { px, L: wrap(s, max, px * K * track) };
  }
  const up = s => (T.upper ? String(s).toUpperCase() : String(s));

  function backdrop(t, dur) {
    X.globalAlpha = 1; X.globalCompositeOperation = 'source-over'; X.filter = 'none';
    X.fillStyle = T.bg; X.fillRect(0, 0, W, H);
    if (bg) {
      const z = 1.02 + 0.06 * (t / dur), s = Math.max(W / bg.width, H / bg.height) * z;
      X.drawImage(bg, (W - bg.width * s) / 2, (H - bg.height * s) / 2, bg.width * s, bg.height * s);
    }
    let g = X.createRadialGradient(W / 2, H * 0.48, 0, W / 2, H * 0.48, W * 0.55);
    g.addColorStop(0, rgba(T.accent, (T.haze ?? 0.13) * out3(t / 1.2))); g.addColorStop(1, rgba(T.accent, 0));
    X.fillStyle = g; X.fillRect(0, 0, W, H);
    if (T.grid) {
      X.strokeStyle = rgba(T.accent, 0.07); X.lineWidth = K; X.beginPath();
      for (let i = -12; i <= 12; i++) { X.moveTo(W / 2 + i * 40 * K, H * 0.62); X.lineTo(W / 2 + i * 260 * K, H); }
      for (let j = 0; j < 8; j++) { const u = ((j + (t * 0.6) % 1) / 8) ** 2, y = H * 0.62 + u * H * 0.38; X.moveTo(0, y); X.lineTo(W, y); }
      X.stroke();
    }
    for (const d of dust) {
      const x = ((d.x + t * 0.008 * d.z + Math.sin(t * 0.5 + d.p) * 0.004) % 1) * W, y = (((d.y - t * 0.012 * d.z) % 1) + 1) % 1 * H;
      X.fillStyle = rgba(T.accent, (0.15 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.3 + d.p))) * d.z * 0.8);
      X.beginPath(); X.arc(x, y, d.s * d.z * 1.6 * K, 0, 6.283); X.fill();
    }
    g = X.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)'); X.fillStyle = g; X.fillRect(0, 0, W, H);
  }

  // One line of display type with the theme's entrance.
  function headline(s, x, y, px, t, { align = 'center', track = T.track, color = T.color, delay = 0 } = {}) {
    const u = (t - delay) * (S.pace || 1); if (u <= 0) return;
    const m = S.motion || T.motion; let tr = px * K * track, a = 1, sc = 1, dy = 0, blur = 0, per;
    if (m === 'track') { const k = out5(u / 1.6), room = Math.max(0, (W * 0.94 - width(s, tr)) / Math.max(1, s.length)); tr += Math.min(room, px * K * 0.12) * (1 - k); a = out3(u / 0.7); blur = 10 * (1 - out3(u / 0.6)); sc = 1 + 0.012 * u; }
    else if (m === 'rise') { a = 1; per = (i, n) => { const k = out5((u - i * 0.025) / 0.6); X.globalAlpha *= cl(k * 1.5); X.translate(0, (1 - k) * px * 0.5 * K); }; }
    else if (m === 'slam') { const k = out5(u / 0.35); sc = 1.5 - 0.5 * k + 0.01 * u; a = cl(u / 0.08); }
    else if (m === 'flicker') { const f = Math.floor(u * 24); a = u > 0.5 ? 1 : [0, 1, 0.2, 1, 0, 0.8, 1, 0.4, 1, 1, 0.7, 1][f] ?? 1; per = (i, n) => { if (u < (i / n) * 0.4) X.globalAlpha = 0; }; sc = 1 + 0.008 * u; }
    else if (m === 'type') { per = (i, n) => { if (u < (i / n) * Math.min(1.2, n * 0.05)) X.globalAlpha = 0; }; }
    else { a = io(u / 0.8); sc = 1 + 0.01 * u; blur = 4 * (1 - out3(u / 0.8)); }
    X.save(); X.translate(x, y); X.scale(sc, sc); X.translate(0, dy);
    X.globalAlpha *= a; X.textBaseline = 'alphabetic';
    if (blur > 0.3) X.filter = `blur(${blur * K}px)`;
    if (T.glow) { X.shadowColor = rgba(T.accent, 0.8 * T.glow + 0.1); X.shadowBlur = 50 * K * T.glow + 10 * K; }
    let fill = color;
    if (T.sheen ?? (T.motion === 'track')) { fill = X.createLinearGradient(0, -px * K * 0.8, 0, px * K * 0.1); fill.addColorStop(0, '#ffffff'); fill.addColorStop(0.55, color); fill.addColorStop(1, T.sheen || T.accent); }
    X.fillStyle = fill; spaced(s, 0, 0, tr, align, per);
    if (T.glow) { X.shadowBlur = 0; spaced(s, 0, 0, tr, align, per); }
    X.restore();
  }
  function small(s, x, y, px, t, delay, { color = T.color, alpha = 0.85, track = 0.08, w = 400, align = 'center', it = false, max = 1300 } = {}) {
    const k = out3(((t - delay) * (S.pace || 1)) / 0.7); if (k <= 0) return 0;
    font(px, T.body, w, it); const tr = px * K * track, L = wrap(s, max * K, tr);
    X.save(); X.globalAlpha *= k * alpha; X.fillStyle = color; X.textBaseline = 'alphabetic';
    L.forEach((l, i) => spaced(l, x, y + (i * px * 1.4 + (1 - k) * 14) * K, tr, align));
    X.restore(); return L.length * px * 1.4;
  }
  function rule(x, y, w, t, delay) {
    const k = out5(((t - delay) * (S.pace || 1)) / 1); if (k <= 0 || T.rule === false) return;
    const hw = (w / 2) * k * K, g = X.createLinearGradient(x - hw, 0, x + hw, 0);
    g.addColorStop(0, rgba(T.accent, 0)); g.addColorStop(0.5, rgba(T.accent, 0.95)); g.addColorStop(1, rgba(T.accent, 0));
    X.fillStyle = g; X.fillRect(x - hw, y, hw * 2, Math.max(1, 2 * K));
  }

  function titleCard(t, dur, end) {
    const sp = Math.min(1, dur / 3);
    const title = up(S.title || ''), { px, L } = fit(title, S.size || T.size || (T.weight >= 800 ? 170 : 140), W * 0.78, 2, T.track);
    const lh = px * 1.12, blockH = logo ? (S.logoHeight || 320) : lh * L.length;
    const below = (S.subtitle ? 90 : 0) + (end && S.url ? 110 : 0);
    const top = 540 - (blockH + below) / 2;
    if (S.kicker) small(String(S.kicker).toUpperCase(), W / 2, (top - 30) * K, 26, t, 0.05, { color: T.accent, track: 0.35, w: 500, alpha: 1 });
    if (logo) {
      const k = out5(t / 1.2), h = blockH * K * (1.06 - 0.06 * k + 0.01 * t), w = (h * logo.width) / logo.height;
      X.save(); X.globalAlpha = cl(t / 0.5); X.drawImage(logo, (W - w) / 2, (top + blockH / 2) * K - h / 2, w, h); X.restore();
    } else L.forEach((l, i) => { font(px); headline(l, W / 2, (top + lh * (i + 0.82)) * K, px, t, { delay: i * 0.12 }); });
    let y = top + blockH + 22;
    if (S.subtitle || (end && S.url)) rule(W / 2, y * K, 760, t, 0.35 * sp);
    y += 70;
    if (S.subtitle) { small(S.subtitle, W / 2, y * K, 44, t, 0.55 * sp, { it: T.italic, track: T.italic ? 0.01 : 0.06 }); y += 100; }
    if (end && S.url) {
      if (S.cta) { small(String(S.cta).toUpperCase(), W / 2, (y - 10) * K, 24, t, 0.8 * sp, { color: T.accent, track: 0.3, w: 600, alpha: 1 }); y += 46; }
      small(S.url, W / 2, y * K, 38, t, 0.95 * sp, { color: S.cta ? T.color : T.accent, track: 0.03, w: 600, alpha: 1, max: 1700 });
    }
    if (S.footer) small(S.footer, W / 2, 1010 * K, 22, t, 1.2 * sp, { alpha: 0.55, track: 0.05, max: 1600 });
  }

  function textCard(t, dur) {
    const lines = S.lines || [S.text || S.title || ''];
    const txt = up(lines.join('\n')), track = T.textTrack ?? Math.min(T.track, 0.14);
    const { px, L } = fit(txt, S.size || 72, W * 0.74, 4, track);
    const lh = px * 1.35, top = 540 - (lh * L.length) / 2 - (S.subtitle ? 30 : 0);
    const step = S.stagger ?? Math.min(0.3, (dur * 0.25) / L.length);
    L.forEach((l, i) => { font(px); headline(l, W / 2, (top + lh * (i + 0.75)) * K, px, t, { track, delay: i * step }); });
    if (S.subtitle) small(S.subtitle, W / 2, (top + lh * L.length + 60) * K, 34, t, 0.4 + step * L.length, { alpha: 0.7, it: T.italic });
  }

  // Transparent overlays.
  function overlay(t, dur) {
    X.clearRect(0, 0, W, H);
    const a = Math.min(io(t / (S.fadeIn ?? 0.25)), io((dur - t) / (S.fadeOut ?? 0.3)));
    X.save(); X.globalAlpha = a;
    const pos = S.pos || (S.kind === 'sub' ? 'bottom' : 'center');
    if (S.kind === 'sub') {
      font(S.size || 40, T.subFont || 'Inter,"Noto Sans",sans-serif', 500);
      const L = wrap(S.text, W * 0.7, 0), px = S.size || 40;
      X.textAlign = 'center'; X.textBaseline = 'alphabetic';
      L.forEach((l, i) => { const y = H - (S.margin ?? 80) * K - (L.length - 1 - i) * px * 1.3 * K; X.lineJoin = 'round'; X.lineWidth = 6 * K; X.strokeStyle = 'rgba(0,0,0,0.75)'; X.strokeText(l, W / 2, y); X.fillStyle = '#fff'; X.fillText(l, W / 2, y); });
    } else if (pos === 'lower' || pos === 'left') {
      const x = 120 * K, y = (pos === 'lower' ? 860 : 560) * K, k = out5(t / 0.6);
      const g = X.createLinearGradient(0, 0, W * 0.6, 0); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      X.fillStyle = g; X.fillRect(0, y - 130 * K, W * 0.6, 230 * K);
      X.fillStyle = T.accent; X.fillRect(x, y - 70 * K, 5 * K, 110 * K * k);
      font(S.size || 54); X.shadowColor = 'rgba(0,0,0,0.6)'; X.shadowBlur = 16 * K;
      headline(up(S.text), x + 32 * K, y, S.size || 54, t, { align: 'left', track: Math.min(T.track, 0.1) });
      X.shadowBlur = 0;
      if (S.subtitle) small(S.subtitle, x + 34 * K, y + 48 * K, 30, t, 0.2, { align: 'left', alpha: 0.9 });
    } else {
      const cy = { top: 220, center: 540, bottom: 860 }[pos] ?? 540;
      const g = X.createRadialGradient(W / 2, cy * K, 0, W / 2, cy * K, W * 0.5); g.addColorStop(0, `rgba(0,0,0,${S.shade ?? 0.5})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      X.fillStyle = g; X.fillRect(0, 0, W, H);
      const track = Math.min(T.track, 0.14), { px, L } = fit(up(S.text), S.size || 84, W * 0.8, 3, track), lh = px * 1.25;
      X.shadowColor = 'rgba(0,0,0,0.7)'; X.shadowBlur = 24 * K;
      L.forEach((l, i) => { font(px); headline(l, W / 2, (cy + (i - (L.length - 1) / 2) * lh + px * 0.35) * K, px, t, { track, delay: i * 0.1 }); });
      X.shadowColor = 'rgba(0,0,0,0.9)'; X.shadowBlur = 12 * K;
      if (S.subtitle) small(S.subtitle, W / 2, (cy + (L.length / 2) * lh + 50) * K, 34, t, 0.3, { alpha: 0.95 });
    }
    X.restore();
  }

  function frame(t) {
    const dur = S.dur;
    X.setTransform(1, 0, 0, 1, 0, 0); X.globalAlpha = 1; X.filter = 'none'; X.shadowBlur = 0; X.globalCompositeOperation = 'source-over';
    if (window.custom) { X.clearRect(0, 0, W, H); window.custom(X, t, { ...S, W, H, K, theme: T, bg, logo, ease: out3, clamp: cl }); return; }
    if (S.overlay) return overlay(Math.max(0, t), dur);
    const tt = Math.max(0, t);
    backdrop(tt, dur);
    X.save();
    if (S.kind === 'text' || (!S.kind && (S.text || S.lines))) textCard(tt, dur); else titleCard(tt, dur, S.kind === 'end');
    X.restore();
    if (S.flash) { const f = Math.max(0, 1 - tt / (S.flash === true ? 0.4 : S.flash)); if (f > 0) { X.fillStyle = rgba(S.flashColor || '#ffffff', f * f * 0.8); X.fillRect(0, 0, W, H); } }
    if (T.grain !== 0) { X.save(); X.globalAlpha = T.grain ?? 0.035; X.globalCompositeOperation = 'overlay'; const o = Math.floor(tt * 24) * 37; X.translate(-(o % 256), -((o * 7) % 256)); X.fillStyle = X.createPattern(grain, 'repeat'); X.fillRect(0, 0, W + 256, H + 256); X.restore(); }
    const fo = S.fadeOut ?? (S.kind === 'end' ? 0.5 : 0);
    if (fo && tt > dur - fo) { X.fillStyle = `rgba(0,0,0,${cl((tt - (dur - fo)) / fo)})`; X.fillRect(0, 0, W, H); }
    if (S.fadeIn && tt < S.fadeIn) { X.fillStyle = `rgba(0,0,0,${1 - cl(tt / S.fadeIn)})`; X.fillRect(0, 0, W, H); }
  }

  window.run = async ({ n, fps, t0, sink, png }) => {
    for (let i = 0; i < n; i++) {
      frame(t0 + i / fps);
      const body = png ? await new Promise(r => C.toBlob(r, 'image/png')) : X.getImageData(0, 0, W, H).data;
      const r = await fetch(sink, { method: 'POST', body }); if (!r.ok) throw new Error(await r.text());
    }
  };
  window.still = t => { frame(t); return C.toDataURL('image/jpeg', 0.92); };
})();
