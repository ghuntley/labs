// Image survey metrics. Pure functions over { width, height, data: rgb24 }.
// Images are analysed with their long side at ANALYSIS px so numbers compare across sizes.

export const ANALYSIS = 960;
const r3 = v => Math.round(v * 1000) / 1000, r1 = v => Math.round(v * 10) / 10;

export function lumaOf({ width, height, data }) {
  const n = width * height, L = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 3) L[i] = 0.2126 * data[j] + 0.7152 * data[j + 1] + 0.0722 * data[j + 2];
  return L;
}
function pct(hist, total, p) { let acc = 0; const want = total * p; for (let i = 0; i < hist.length; i++) { acc += hist[i]; if (acc >= want) return i; } return hist.length - 1; }
const quant = (arr, p) => { if (!arr.length) return 0; const s = Float64Array.from(arr).sort(); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

// Separable box blur.
function box(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let i = -r; i <= r; i++) s += src[o + Math.min(w - 1, Math.max(0, i))];
    for (let x = 0; x < w; x++) { tmp[o + x] = s * k; s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += tmp[Math.min(h - 1, Math.max(0, i)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s * k; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return out;
}

const HUES = [[15, 'red'], [45, 'orange'], [70, 'yellow'], [160, 'green'], [200, 'cyan'], [255, 'blue'], [290, 'violet'], [335, 'magenta'], [361, 'red']];
function hueOf(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 1e-6) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

export function measure(img) {
  const { width: w, height: h, data } = img, n = w * h, L = lumaOf(img);
  const hist = new Uint32Array(256);
  let sum = 0, sum2 = 0, chroma = 0, wsat = 0, wsum = 0, clip = 0, clipC = 0, sr = 0, sg = 0, sb = 0, vivid = 0;
  let rgS = 0, rgS2 = 0, ybS = 0, ybS2 = 0, cr = 0, cg = 0, cb = 0, cn = 0;
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    const r = data[j], g = data[j + 1], b = data[j + 2], l = L[i];
    hist[Math.min(255, Math.round(l))]++; sum += l; sum2 += l * l; sr += r; sg += g; sb += b;
    const mx = r > g ? (r > b ? r : b) : g > b ? g : b, mn = r < g ? (r < b ? r : b) : g < b ? g : b;
    if (l >= 250) clip++;
    if (mx >= 254) clipC++;
    chroma += mx - mn;
    if (l > 20) {
      const s = (mx - mn) / mx; wsat += mx - mn; wsum += mx; if (s > 0.7 && mx > 110) vivid++;
      if (l < 235) { cr += r; cg += g; cb += b; cn++; }
    }
    const rg = r - g, yb = 0.5 * (r + g) - b; rgS += rg; rgS2 += rg * rg; ybS += yb; ybS2 += yb * yb;
  }
  const mean = sum / n, std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  const P = p => pct(hist, n, p);
  const luma = { mean: r1(mean), p1: P(0.01), p5: P(0.05), p25: P(0.25), p50: P(0.5), p75: P(0.75), p95: P(0.95), p99: P(0.99) };
  let crushed = 0; for (let i = 0; i < 8; i++) crushed += hist[i];
  const mrg = rgS / n, myb = ybS / n;
  const colorfulness = Math.sqrt(Math.max(0, rgS2 / n - mrg * mrg) + Math.max(0, ybS2 / n - myb * myb)) + 0.3 * Math.hypot(mrg, myb);
  if (!cn) { cr = sr; cg = sg; cb = sb; cn = n; }
  const ar = cr / cn, ag = cg / cn, ab = cb / cn, amx = Math.max(ar, ag, ab, 1e-3), amn = Math.min(ar, ag, ab);
  const hue = hueOf(ar, ag, ab);
  // How much of the frame leans the same way as the average: a cast, as opposed to a few vivid objects.
  let lean = 0, leanN = 0; const vx = ar - (ar + ag + ab) / 3, vy = ag - (ar + ag + ab) / 3, vz = ab - (ar + ag + ab) / 3, vl = Math.hypot(vx, vy, vz) || 1;
  for (let i = 0; i < n; i += 7) {
    if (L[i] <= 20 || L[i] >= 235) continue;
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2], m = (r + g + b) / 3, d = Math.hypot(r - m, g - m, b - m);
    leanN++; if (d > 6 && ((r - m) * vx + (g - m) * vy + (b - m) * vz) / (d * vl) > 0.7) lean++;
  }

  // ---- structure
  const B1 = box(L, w, h, 1), B4 = box(L, w, h, 4), B16 = box(L, w, h, Math.max(4, Math.round(Math.max(w, h) / 60)));
  const T = Math.max(8, Math.round(Math.max(w, h) / 24)), tw = Math.floor(w / T), th = Math.floor(h / T);
  const G = new Float32Array(n);
  let lc = 0, edges = 0, fine = 0, coarse = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = L[i + 1] - L[i - 1], gy = L[i + w] - L[i - w], g = Math.sqrt(gx * gx + gy * gy) * 0.5;
    G[i] = g;
    const d = L[i] - B16[i]; lc += d * d;
    const f = B1[i] - L[i], c = B4[i] - B1[i]; fine += f * f; coarse += c * c;
    // Threshold eases off in the dark so night scenes still count.
    if (g > 2.5 + 0.03 * L[i]) edges++;
  }
  // Per tile: acutance = steepest 1px slope relative to the tile's tonal range.
  const acut = [], tileDetail = [], tileMean = []; let flat = 0, tiles = 0;
  const buf = new Float32Array(T * T);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    let lo = 255, hi = 0, m = 0, m2 = 0, k = 0, e = 0, gs = 0;
    for (let y = ty * T; y < ty * T + T; y++) for (let x = tx * T; x < tx * T + T; x++) {
      const i = y * w + x, l = L[i]; if (l < lo) lo = l; if (l > hi) hi = l; m += l; m2 += l * l; buf[k++] = G[i]; gs += G[i]; if (G[i] > 2.5 + 0.03 * l) e++;
    }
    tiles++; m /= k; const sd = Math.sqrt(Math.max(0, m2 / k - m * m));
    tileDetail.push(e / k); tileMean.push(m);
    if (gs / k < 0.6 + 0.004 * m && sd < 6) flat++;
    if (hi - lo > 24) {
      // Edge steepness: the 1px slope at the strongest edges against the step across 8px.
      buf.sort(); const cut = Math.max(2, buf[Math.floor(k * 0.96)]);
      {
        let num = 0, den = 0;
        for (let y = Math.max(5, ty * T); y < Math.min(h - 5, ty * T + T); y++) for (let x = Math.max(5, tx * T); x < Math.min(w - 5, tx * T + T); x++) {
          const i = y * w + x; if (G[i] < cut) continue;
          const horiz = Math.abs(L[i + 1] - L[i - 1]) >= Math.abs(L[i + w] - L[i - w]), st = horiz ? 1 : w;
          let a = 255, b = 0; for (let d = -5; d <= 5; d++) { const v = L[i + d * st]; if (v < a) a = v; if (v > b) b = v; }
          const g1 = Math.max(Math.abs(L[i + st] - L[i]), Math.abs(L[i] - L[i - st]));
          if (b - a > 12) { num += g1; den += b - a; }
        }
        if (den > 0) acut.push(num / den);
      }
    }
  }
  // Crete-Roffet perceptual blur: how much neighbour variation survives a further blur.
  let v0 = 0, v1 = 0; const BB = box(L, w, h, 3);
  for (let y = 1; y < h; y += 1) for (let x = 1; x < w; x++) {
    const i = y * w + x;
    const a = Math.abs(L[i] - L[i - 1]), b = Math.abs(BB[i] - BB[i - 1]); v0 += a; v1 += Math.max(0, a - b);
    const c = Math.abs(L[i] - L[i - w]), d = Math.abs(BB[i] - BB[i - w]); v0 += c; v1 += Math.max(0, c - d);
  }
  // Centre-weighted exposure, where subjects usually sit.
  let cs = 0, cc = 0; for (let y = Math.floor(h * 0.25); y < h * 0.75; y += 2) for (let x = Math.floor(w * 0.3); x < w * 0.7; x += 2) { cs += L[y * w + x]; cc++; }

  return {
    luma, centre: r1(cs / Math.max(1, cc)), subject: r1(quant(tileMean, 0.9)),
    crushed: r3(crushed / n), clipped: r3(clip / n), clippedChannel: r3(clipC / n),
    contrast: r1(std), range: luma.p95 - luma.p5, localContrast: r1(Math.sqrt(lc / n)),
    saturation: r3(wsum ? wsat / wsum : 0), chroma: r1(chroma / n), vivid: r3(vivid / n), colorfulness: r1(colorfulness),
    cast: { rg: r3(sr / Math.max(1, sg)), bg: r3(sb / Math.max(1, sg)), strength: r3((amx - amn) / amx), hue: Math.round(hue), name: HUES.find(x => hue < x[0])[1], cover: r3(leanN ? lean / leanN : 0) },
    sharpness: r3(acut.length ? quant(acut, 0.9) : 0),
    blur: r3(v0 > 0 ? 1 - v1 / v0 : 1),
    micro: r3(Math.sqrt(fine / Math.max(1e-6, coarse))),
    detail: r3(edges / n), detailPeak: r3(quant(tileDetail, 0.9)), flat: r3(tiles ? flat / tiles : 1),
  };
}

// Difference between two images of the same size.
export function diff(a, b) {
  const w = a.width, h = a.height, n = w * h, A = lumaOf(a), B = lumaOf(b);
  let mae = 0, se = 0, changed = 0;
  for (let i = 0; i < n; i++) {
    const j = i * 3, d0 = Math.abs(a.data[j] - b.data[j]), d1 = Math.abs(a.data[j + 1] - b.data[j + 1]), d2 = Math.abs(a.data[j + 2] - b.data[j + 2]);
    mae += (d0 + d1 + d2) / 3; se += (d0 * d0 + d1 * d1 + d2 * d2) / 3; if (Math.max(d0, d1, d2) > 16) changed++;
  }
  // SSIM over 8x8 windows.
  const C1 = 6.5025, C2 = 58.5225; let s = 0, k = 0;
  for (let y = 0; y + 8 <= h; y += 8) for (let x = 0; x + 8 <= w; x += 8) {
    let ma = 0, mb = 0, va = 0, vb = 0, cv = 0;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const p = (y + j) * w + x + i, u = A[p], v = B[p]; ma += u; mb += v; va += u * u; vb += v * v; cv += u * v; }
    ma /= 64; mb /= 64; va = va / 64 - ma * ma; vb = vb / 64 - mb * mb; cv = cv / 64 - ma * mb;
    s += ((2 * ma * mb + C1) * (2 * cv + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2)); k++;
  }
  const mse = se / n;
  return { mae: r3(mae / n), ssim: r3(k ? s / k : 1), changed: r3(changed / n), psnr: mse > 0 ? r1(10 * Math.log10(65025 / mse)) : 99 };
}

// ------------------------------------------------------------------ flags
// Thresholds sit near the 2nd-10th / 90th-98th percentiles of ~190 store screenshots
// from 33 current high-end games. TYPICAL holds their 10th, 50th and 90th percentiles.
export const TYPICAL = {
  'luma.p5': [1, 12, 26], 'luma.p50': [18, 47, 117], 'luma.p95': [80, 171, 227], 'luma.mean': [26, 64, 115],
  crushed: [0, 0.02, 0.24], clipped: [0, 0, 0.008], contrast: [27, 49, 67], range: [72, 156, 211], localContrast: [10.5, 20, 27.6],
  saturation: [0.2, 0.32, 0.55], colorfulness: [16, 30, 55], 'cast.strength': [0.08, 0.27, 0.54],
  sharpness: [0.62, 0.7, 0.77], subject: [56, 118, 197], blur: [0.18, 0.23, 0.31], detail: [0.15, 0.31, 0.52], flat: [0, 0.06, 0.22],
};
export const LIMITS = {
  blackP99: 24, emptyContrast: 5, emptyDetail: 0.01, blownClipped: 0.25, blownP50: 215,
  darkSubject: 46, darkP95: 55, brightP50: 170, brightMean: 165,
  crushed: 0.4, clipped: 0.04, clippedChannel: 0.1,
  washedP5: 45, washedP1: 30, washedRange: 150,
  flatContrast: 22, flatRelative: 0.3, flatRange: 60, flatLocal: 8,
  overSat: 0.64, overChroma: 45, overVivid: 0.3, overColorful: 78, underSat: 0.1,
  castStrength: 0.62, castCover: 0.85,
  blurrySharp: 0.56,
  lowDetail: 0.1, lowDetailPeak: 0.3, flatArea: 0.45,
  unchangedMae: 2.5, unchangedSsim: 0.97,
};
// Mirrors runtime/core/quality.js.
export const BUDGETS = { min: { calls: 120, tris: 150e3, texMB: 48 }, low: { calls: 120, tris: 250e3, texMB: 96 }, medium: { calls: 180, tris: 450e3, texMB: 160 }, high: { calls: 400, tris: 2e6, texMB: 512 }, ultra: { calls: 600, tris: 4e6, texMB: 900 } };

const ALIASES = { dark: ['too-dark', 'crushed'], night: ['too-dark', 'crushed'], bright: ['too-bright'], fog: ['washed-out', 'flat'], foggy: ['washed-out', 'flat'], snow: ['washed-out', 'too-bright'], hazy: ['washed-out', 'flat'], mono: ['desaturated'], monochrome: ['desaturated'], neon: ['oversaturated', 'color-cast'], stylised: ['oversaturated', 'color-cast', 'desaturated'], stylized: ['oversaturated', 'color-cast', 'desaturated'], space: ['crushed', 'too-dark', 'low-detail'], sky: ['low-detail', 'washed-out'], dof: ['blurry', 'low-detail'], same: ['unchanged'], keep: ['unchanged'] };
export const tolerated = (expect = [], tags = []) => new Set([...[].concat(expect), ...tags.filter(t => /^(night|space|snow|fog|mono|monochrome|neon|dof)$/.test(t))].flatMap(e => [e, ...(ALIASES[e] || [])]));

const pc = v => `${Math.round(v * 100)}%`;
// -> [{ flag, level: 'error'|'warn'|'info', why }]
export function flags(m, { expect, tags = [], limits, tier, errors, cost, compare = true } = {}) {
  const T = { ...LIMITS, ...(limits || {}) }, out = [], ok = tolerated(expect, tags);
  const add = (flag, level, why) => { if (!ok.has(flag)) out.push({ flag, level, why }); };
  const { luma: l } = m, face = tags.includes('face'), close = face || tags.includes('closeup');
  if (errors?.length) add('errors', 'error', `${errors.length} page error${errors.length > 1 ? 's' : ''}: ${String(errors[0]).slice(0, 120)}`);
  if (l.p99 < T.blackP99) { add('black', 'error', `frame is black (p99 ${l.p99})`); }
  else if (l.p50 > T.blownP50 || m.clipped > T.blownClipped) add('blown', 'error', `frame is blown out (p50 ${l.p50}, ${pc(m.clipped)} clipped)`);
  else if (m.contrast < T.emptyContrast || (m.detail < T.emptyDetail && m.contrast < 12)) add('empty', 'error', `frame is nearly uniform (contrast ${m.contrast})`);
  else {
    const dark = (m.subject ?? l.p75) < T.darkSubject || l.p95 < T.darkP95;
    if (dark) add('too-dark', 'warn', `lit areas reach only ${Math.round(m.subject ?? l.p75)} (p50 ${l.p50}, p95 ${l.p95})`);
    if (l.p50 > T.brightP50 || l.mean > T.brightMean) add('too-bright', 'warn', `p50 ${l.p50}, mean ${Math.round(l.mean)}`);
    if (m.crushed > T.crushed) add('crushed', 'warn', `${pc(m.crushed)} of pixels below 8`);
    if (m.clipped > T.clipped || m.clippedChannel > T.clippedChannel) add('clipped', 'warn', `${pc(m.clipped)} clipped, ${pc(m.clippedChannel)} with a clipped channel`);
    const washed = l.p5 > T.washedP5 || (l.p1 > T.washedP1 && m.range < T.washedRange);
    if (washed) add('washed-out', 'warn', `lifted blacks (p5 ${l.p5}) over range ${m.range}`);
    else if (!dark && ((m.contrast < T.flatContrast && m.contrast / Math.max(20, l.mean) < T.flatRelative * 2) || m.contrast / Math.max(20, l.mean) < T.flatRelative || (m.range < T.flatRange && l.mean > 40) || (m.localContrast < T.flatLocal && m.contrast < 30))) add('flat', 'warn', `low contrast (rms ${m.contrast}, range ${m.range}, local ${m.localContrast})`);
    const over = (m.saturation > T.overSat && m.chroma > T.overChroma) || m.vivid > T.overVivid || m.colorfulness > T.overColorful;
    if (over) add('oversaturated', 'warn', `saturation ${m.saturation}, ${pc(m.vivid)} vivid`);
    if (m.saturation < T.underSat && !dark) add('desaturated', 'info', `saturation ${m.saturation}`);
    if (!(over && !ok.has('oversaturated')) && m.cast.strength > T.castStrength && m.cast.cover > T.castCover && m.chroma > 30) add('color-cast', 'warn', `${m.cast.name} cast ${m.cast.strength} over ${pc(m.cast.cover)} of the frame`);
    if (m.sharpness < T.blurrySharp) add('blurry', 'warn', `edge sharpness ${m.sharpness} (typical 0.70)`);
    else if (!dark && (close ? m.detailPeak < T.lowDetailPeak * 0.8 : m.detail < T.lowDetail || m.detailPeak < T.lowDetailPeak || (m.flat > T.flatArea && m.detail < 0.2))) add('low-detail', 'warn', `detail ${m.detail} (typical 0.31), ${pc(m.flat)} featureless`);
  }
  if (compare && m.diff && m.diff.mae < T.unchangedMae && m.diff.ssim > T.unchangedSsim) add('unchanged', 'warn', `almost identical to baseline (ssim ${m.diff.ssim}, diff ${m.diff.mae})`);
  const B = BUDGETS[tier], c = cost || m.cost;
  if (B && c) {
    const over = [];
    // Measured totals include shadow and post passes, so allow headroom unless the main pass is known.
    const calls = c.mainCalls ?? (c.calls ? c.calls / 2 : 0), tris = c.mainTris ?? (c.tris ? c.tris / 2 : 0);
    if (calls > B.calls) over.push(`${Math.round(calls)} draw calls > ${B.calls}`);
    if (tris > B.tris) over.push(`${Math.round(tris / 1000)}k triangles > ${B.tris / 1000}k`);
    if (c.texMB > B.texMB) over.push(`${Math.round(c.texMB)} MB textures > ${B.texMB}`);
    if (over.length) add('over-budget', 'info', over.join(', '));
  }
  return out;
}

export const getPath = (o, k) => k.split('.').reduce((a, b) => a?.[b], o);
const med = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
const avg = a => { const s = a.filter(Number.isFinite); return s.length ? s.reduce((x, y) => x + y, 0) / s.length : null; };
export const SUMMARY_KEYS = ['luma.p5', 'luma.p50', 'luma.p95', 'luma.mean', 'crushed', 'clipped', 'contrast', 'range', 'localContrast', 'saturation', 'colorfulness', 'cast.strength', 'cast.rg', 'cast.bg', 'sharpness', 'blur', 'detail', 'flat'];
export const COST_KEYS = ['calls', 'tris', 'mainCalls', 'mainTris', 'texMB', 'targetMB', 'downloadMB', 'frameMs', 'loadMs'];

// Marks shots far from the rest of the same game (robust z-score).
export function outliers(rows, keys = ['luma.p50', 'saturation', 'contrast', 'sharpness', 'detail', 'cost.calls', 'cost.tris', 'cost.texMB', 'cost.frameMs'], z = 3.5) {
  if (rows.length < 8) return;
  for (const k of keys) {
    const v = rows.map(r => getPath(r, k)), m = med(v); if (m === null) continue;
    const mad = med(v.map(x => Math.abs(x - m))) * 1.4826; if (!(mad > 1e-6)) continue;
    rows.forEach((r, i) => {
      const s = (v[i] - m) / mad;
      if (Math.abs(s) > z && !(k.startsWith('cost') && s < 0) && Math.abs(v[i] - m) > Math.abs(m) * 0.5) (r.flags ||= []).push({ flag: 'outlier', level: 'info', why: `${k} ${r3(v[i])} vs game median ${r3(m)}` });
    });
  }
}

export function summarise(rows) {
  const out = { shots: rows.length, median: {}, cost: {}, flags: {} };
  for (const k of SUMMARY_KEYS) { const v = med(rows.map(r => getPath(r, k))); if (v !== null) out.median[k] = r3(v); }
  for (const k of COST_KEYS) { const v = rows.map(r => r.cost?.[k]).filter(Number.isFinite); if (v.length) out.cost[k] = { median: r1(med(v)), mean: r1(avg(v)), max: r1(Math.max(...v)) }; }
  for (const r of rows) for (const f of new Set((r.flags || []).map(f => f.flag))) out.flags[f] = (out.flags[f] || 0) + 1;
  out.flagged = rows.filter(r => r.flags?.some(f => f.level !== 'info')).length;
  const d = rows.filter(r => r.diff); if (d.length) out.diff = { mae: r3(med(d.map(r => r.diff.mae))), ssim: r3(med(d.map(r => r.diff.ssim))), changed: r3(med(d.map(r => r.diff.changed))) };
  // Game-level remarks against typical high-end frames.
  const notes = [], M = out.median;
  if (rows.length >= 4) {
    if (M['luma.p5'] > 26) notes.push(`blacks are lifted across the game (median p5 ${M['luma.p5']}, typical 12): check fog, ambient fill and grade`);
    if (M.range < 110) notes.push(`tonal range is narrow (median ${M.range}, typical 156)`);
    if (M.detail < 0.2) notes.push(`frames are sparse (median detail ${M.detail}, typical 0.31)`);
    if (M.sharpness < 0.62) notes.push(`frames are soft overall (median sharpness ${M.sharpness}, typical 0.70)`);
    if (M.saturation > 0.5) notes.push(`colour is strong overall (median saturation ${M.saturation}, typical 0.32)`);
    if (M.saturation < 0.18) notes.push(`colour is muted overall (median saturation ${M.saturation}, typical 0.32)`);
    if (M['luma.p50'] < 22) notes.push(`the game is dark overall (median p50 ${M['luma.p50']})`);
    if (M['luma.p50'] > 120) notes.push(`the game is bright overall (median p50 ${M['luma.p50']})`);
  }
  out.notes = notes;
  return out;
}
// How far a frame sits from typical high-end frames, 0 (inside the usual range) upward.
// One-sided where more is rarely a problem. Used to rank shots, never as a target to tune against.
export function gap(m, { expect, tags = [] } = {}) {
  if (!m?.luma) return { score: 0, parts: {} };
  const ok = tolerated(expect, tags), close = tags.includes('face') || tags.includes('closeup'), parts = {};
  const below = (k, v, lo, span, w, skip) => { if (!skip && v < lo) parts[k] = Math.min(1.5, (lo - v) / span) * w; };
  const above = (k, v, hi, span, w, skip) => { if (!skip && v > hi) parts[k] = Math.min(1.5, (v - hi) / span) * w; };
  const dim = ok.has('too-dark') || ok.has('crushed'), haze = ok.has('washed-out'), sparse = ok.has('low-detail');
  if (close) below('detail', m.detailPeak, 0.5, 0.3, 0.8, sparse); else { below('detail', m.detail, 0.24, 0.16, 1.2, sparse); above('empty areas', m.flat, 0.18, 0.3, 0.6, sparse); }
  below('softness', m.sharpness, 0.64, 0.12, 1, ok.has('blurry'));
  above('lifted blacks', m.luma.p5, 24, 40, 0.9, haze);
  below('narrow range', m.range / Math.max(60, m.luma.mean + 60), 0.95, 0.5, 0.7, haze || ok.has('flat'));
  below('local contrast', m.localContrast, 13, 7, 0.5, haze || dim);
  below('darkness', m.subject ?? m.luma.p75, 60, 30, 1, dim);
  above('crushed shadows', m.crushed, 0.25, 0.3, 0.6, dim);
  above('brightness', m.luma.mean, 125, 40, 0.7, ok.has('too-bright'));
  above('clipping', m.clipped, 0.01, 0.05, 0.6, ok.has('clipped'));
  if (m.chroma > 30) above('saturation', m.saturation, 0.55, 0.2, 0.7, ok.has('oversaturated'));
  below('dull colour', m.saturation, 0.18, 0.12, 0.4, ok.has('desaturated'));
  for (const k in parts) { parts[k] = r3(parts[k]); if (parts[k] < 0.05) delete parts[k]; }
  return { score: r3(Object.values(parts).reduce((a, b) => a + b, 0)), parts };
}

export const severity = r => (r.flags || []).reduce((s, f) => s + ({ error: 10, warn: 3, info: 0.5 }[f.level] || 0), 0);
