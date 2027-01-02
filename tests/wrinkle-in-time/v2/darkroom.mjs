// Runs in a blank page of the capture browser: measures frames and lays out contact sheets.
const load = async src => { const im = new Image(); im.src = src; await im.decode(); return im; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const r1 = v => Math.round(v * 10) / 10, r3 = v => Math.round(v * 1000) / 1000;

async function pixels(src, w = 320, h) {
  const im = await load(src); h ||= Math.max(1, Math.round(w * im.height / im.width));
  const c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h);
  return { d: g.getImageData(0, 0, w, h).data, w, h };
}

// Luma on 0..255; shares on 0..1.
export async function measure(src, expect = []) {
  const { d, w, h } = await pixels(src), n = w * h, Y = new Float32Array(n), hist = new Uint32Array(256);
  let sum = 0, sq = 0, crushed = 0, clipped = 0, sat = 0, R = 0, G = 0, B = 0;
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], y = 0.2126 * r + 0.7152 * g + 0.0722 * b, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    Y[i] = y; hist[Math.min(255, Math.round(y))]++; sum += y; sq += y * y; R += r; G += g; B += b;
    if (y < 8) crushed++; if (y > 250) clipped++; sat += (mx - mn) / Math.max(mx, 1);
  }
  const pct = p => { let a = 0; for (let i = 0; i < 256; i++) { a += hist[i]; if (a >= p * n) return i; } return 255; };
  let edge = 0, flat = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, e = Math.abs(Y[i] - Y[i + 1]) + Math.abs(Y[i] - Y[i + w]); edge += e; if (e < 1.5) flat++; }
  const mean = sum / n, m = { mean: r1(mean), p5: pct(0.05), p50: pct(0.5), p95: pct(0.95), contrast: r1(Math.sqrt(Math.max(0, sq / n - mean * mean))), crushed: r3(crushed / n), clipped: r3(clipped / n), saturation: r3(sat / n), detail: r1(edge / n), flat: r3(flat / n), cast: r3((Math.max(R, G, B) - Math.min(R, G, B)) / Math.max(R + G + B, 1)) };
  const dark = expect.includes('dark') || expect.includes('space'), flags = [];
  if (m.p95 < 12) flags.push('black');
  else if (m.contrast < 4) flags.push('empty');
  else {
    if (!dark && m.mean < 35) flags.push('too-dark');
    if (!dark && m.crushed > 0.25) flags.push('crushed');
    if (m.mean > 190) flags.push('too-bright');
    if (m.clipped > 0.04) flags.push('clipped');
    if ((m.p95 - m.p5 < 60 && m.mean > 60) || (m.p5 > 70 && m.contrast < 35)) flags.push('washed-out');
    if (m.saturation > 0.62 && !dark && m.mean > 35) flags.push('oversaturated');
    if (m.detail < 2.5 && !dark) flags.push('low-detail');
  }
  return { ...m, flags };
}

// Mean absolute difference on 0..255 and the share of pixels that visibly changed.
export async function diff(a, b) {
  const A = await pixels(a, 240, 135), B = await pixels(b, 240, 135), n = 240 * 135; let sum = 0, ch = 0;
  for (let i = 0; i < n; i++) { const e = (Math.abs(A.d[i * 4] - B.d[i * 4]) + Math.abs(A.d[i * 4 + 1] - B.d[i * 4 + 1]) + Math.abs(A.d[i * 4 + 2] - B.d[i * 4 + 2])) / 3; sum += e; if (e > 12) ch++; }
  return { mae: r1(sum / n), changed: r3(ch / n) };
}

// tiles: [{ src, label, warn }]. A null tile leaves a gap.
export async function sheet(tiles, { cols = 4, width = 480, title = '' } = {}) {
  const h = Math.round(width * 9 / 16), gap = 4, top = title ? 40 : 0, rows = Math.ceil(tiles.length / cols);
  const c = canvas(cols * (width + gap) + gap, rows * (h + gap) + gap + top), g = c.getContext('2d');
  g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.textBaseline = 'top';
  if (title) { g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.fillText(title, 10, 10); }
  const ims = await Promise.all(tiles.map(t => (t?.src ? load(t.src).catch(() => null) : null)));
  const fs = Math.max(12, Math.round(width / 34)); g.font = `bold ${fs}px sans-serif`;
  tiles.forEach((t, i) => {
    if (!t) return;
    const x = gap + (i % cols) * (width + gap), y = top + gap + Math.floor(i / cols) * (h + gap), im = ims[i];
    g.fillStyle = '#16161a'; g.fillRect(x, y, width, h);
    if (im) { const k = Math.min(width / im.width, h / im.height), w = im.width * k, hh = im.height * k; g.drawImage(im, x + (width - w) / 2, y + (h - hh) / 2, w, hh); }
    if (t.label) { const tw = g.measureText(t.label).width; g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(x, y, tw + 12, fs + 8); g.fillStyle = t.warn ? '#ffb060' : '#fff'; g.fillText(t.label, x + 6, y + 4); }
  });
  return c.toDataURL('image/jpeg', 0.88);
}
