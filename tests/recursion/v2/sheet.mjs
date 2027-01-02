// Measures captures and lays them out in comparison sheets. Numbers come from the kit's studio metrics
// when those are installed; otherwise, and for layout, a browser canvas does the work.
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './browser.mjs';
import { studio, references } from './studio.mjs';

const url = f => `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(f).toString('base64')}`;
const read = d => (d && fs.existsSync(path.join(d, 'manifest.json')) ? JSON.parse(fs.readFileSync(path.join(d, 'manifest.json'), 'utf8')) : { shots: [] });

// Runs in the page.
function tools() {
  const load = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; return [c, x]; };
  const W = 320, H = 180;
  const pixels = img => { const [, x] = canvas(W, H); x.drawImage(img, 0, 0, W, H); return x.getImageData(0, 0, W, H).data; };
  const r1 = v => Math.round(v * 10) / 10, r3 = v => Math.round(v * 1000) / 1000;
  function measure(d) {
    const n = W * H, L = new Float32Array(n), hist = new Uint32Array(256); let sum = 0, sq = 0, sat = 0, rg = 0, yb = 0, rg2 = 0, yb2 = 0;
    for (let i = 0; i < n; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], l = 0.2126 * r + 0.7152 * g + 0.0722 * b; L[i] = l; hist[Math.round(l)]++; sum += l; sq += l * l;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b); sat += mx ? (mx - mn) / mx : 0;
      const a = r - g, c = (r + g) / 2 - b; rg += a; yb += c; rg2 += a * a; yb2 += c * c;
    }
    const pct = p => { let k = 0; for (let i = 0; i < 256; i++) { k += hist[i]; if (k >= p * n) return i; } return 255; };
    const share = (a, b) => { let k = 0; for (let i = a; i <= b; i++) k += hist[i]; return k / n; };
    let edge = 0, flat = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, e = Math.abs(4 * L[i] - L[i - 1] - L[i + 1] - L[i - W] - L[i + W]); edge += e; if (e < 1.5) flat++; }
    const mean = sum / n, m = (W - 2) * (H - 2);
    const colorful = Math.sqrt(Math.max(0, rg2 / n - (rg / n) ** 2) + Math.max(0, yb2 / n - (yb / n) ** 2)) + 0.3 * Math.hypot(rg / n, yb / n);
    return { luma: r1(mean), p5: pct(0.05), p50: pct(0.5), p95: pct(0.95), contrast: r1(Math.sqrt(Math.max(0, sq / n - mean * mean))), crushed: r3(share(0, 7)), clipped: r3(share(251, 255)),
      saturation: r3(sat / n), colorfulness: r1(colorful), detail: r1(edge / m), flat: r3(flat / m) };
  }
  function diff(a, b) { let s = 0, ch = 0; for (let i = 0; i < a.length; i += 4) { const e = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3; s += e; if (e > 12) ch++; } const n = a.length / 4; return { mae: r1(s / n), changed: r3(ch / n) }; }
  function label(x, t, px, py, size, color = '#fff') {
    x.font = `600 ${size}px sans-serif`; const w = x.measureText(t).width;
    x.fillStyle = 'rgba(0,0,0,0.72)'; x.fillRect(px, py, w + 12, size + 10); x.fillStyle = color; x.fillText(t, px + 6, py + size + 2);
  }
  function fit(x, img, px, py, w, h) { const k = Math.min(w / img.width, h / img.height), iw = img.width * k, ih = img.height * k; x.drawImage(img, px + (w - iw) / 2, py + (h - ih) / 2, iw, ih); }
  window.S = {
    async measure({ now, others }) {
      const d = pixels(await load(now)), m = measure(d);
      for (const k in others) if (others[k]) m[k] = diff(pixels(await load(others[k])), d);
      return m;
    },
    // cells: [{ src, text, warn }] laid out in `cols` columns
    async sheet({ cells, cols, w, title }) {
      const h = Math.round(w * 9 / 16), top = title ? 44 : 0, rows = Math.ceil(cells.length / cols), [c, x] = canvas(cols * w, rows * h + top);
      x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
      if (title) { x.font = '600 24px sans-serif'; x.fillStyle = '#fff'; x.fillText(title, 12, 31); }
      const size = Math.max(12, Math.round(w / 34));
      for (const [i, cell] of cells.entries()) {
        const px = (i % cols) * w, py = top + Math.floor(i / cols) * h;
        if (cell.src) fit(x, await load(cell.src), px + 1, py + 1, w - 2, h - 2);
        if (cell.text) label(x, cell.text, px + 4, py + 4, size);
        if (cell.warn) label(x, cell.warn, px + 4, py + h - size - 14, size, '#ffb060');
      }
      return c.toDataURL('image/jpeg', 0.88);
    },
  };
}

const SAME = { stylised: ['oversaturated', 'desaturated'], mono: ['desaturated'], dark: ['dark', 'crushed'], night: ['dark', 'crushed'], fog: ['washed-out', 'flat'], snow: ['washed-out', 'bright'], space: ['dark', 'crushed', 'flat'] };
export function flags(m, expect = [], tags = []) {
  const f = [], ok = new Set([...expect, ...tags].flatMap(e => [e, ...(SAME[e] || [])]));
  if (m.luma < 6) f.push('black'); else if (m.luma < 28) f.push('dark');
  if (m.luma > 200) f.push('blown'); else if (m.luma > 165) f.push('bright');
  if (m.crushed > 0.35) f.push('crushed');
  if (m.clipped > 0.08) f.push('clipped');
  if (m.contrast < 8) f.push('empty'); else if (m.p95 - m.p5 < 60) f.push('washed-out');
  if (m.flat > 0.75) f.push('flat');
  if (m.detail < 3) f.push('low-detail');
  if (m.colorfulness < 6) f.push('desaturated');
  if (m.saturation > 0.7) f.push('oversaturated');
  return f.filter(k => !ok.has(k));
}

const SEVERE = ['black', 'blown', 'empty', 'errors', 'failed'];
const r2 = v => Math.round(v * 100) / 100;

async function measureStudio(S, dir, shots, others, names, find, refs) {
  const set = S.survey.readSet(dir), keep = new Set(shots.map(s => s.id));
  set.shots = set.shots.filter(s => keep.has(s.id));
  const base = names.includes('baseline') ? S.survey.readSet(others.baseline) : null;
  const R = await S.survey.analyse(set, { baseline: base, compare: false });
  S.survey.saveReport(R, dir);
  const rows = new Map(R.shots.map(r => [r.id, r])), metrics = {};
  await Promise.all(shots.map(async s => {
    const r = rows.get(s.id), f = (r.flags || []).filter(f => f.level !== 'info');
    const q = { flags: f.map(f => f.flag), why: f.map(f => `${f.flag}: ${f.why}`), severity: S.metrics.severity({ flags: f }) };
    if (!r.failed) {
      const g = S.metrics.gap(r, { expect: s.expect, tags: s.tags || [] });
      Object.assign(q, { luma: r.luma.p50, contrast: r.contrast, detail: r.detail, sharp: r.sharpness, gap: r2(g.score), gaps: Object.entries(g.parts).sort((a, b) => b[1] - a[1]).map(([k]) => k), calls: s.stats?.calls, tris: s.stats?.tris, ms: s.ms });
      for (const k of names) { const o = find(k, s.id); if (o) { const d = k === 'baseline' && r.diff ? r.diff : await S.survey.diffFiles(o, path.join(dir, s.file)); q[k] = { mae: r2(d.mae), ssim: d.ssim, changed: d.changed }; } }
    }
    metrics[s.id] = q;
  }));
  const ref = {};
  if (names.length && refs.length) {
    const dirs = await references(S, refs), pool = S.refs.refPool(dirs);
    if (pool.length) {
      const pairs = shots.filter(s => s.file).map(s => ({ id: s.id, m: rows.get(s.id), ref: S.refs.resolveRef(s.ref) }));
      await S.sheet.assignRefs(pairs, pool);
      for (const p of pairs) if (p.ref) ref[p.id] = { file: p.ref, label: S.refs.refLabel(p.ref) };
    }
  }
  return { metrics: Object.fromEntries(shots.map(s => [s.id, metrics[s.id]])), notes: R.summary.notes, ref };
}

export class Sheets {
  async open() { if (!this.page) { this.browser = await launch(); this.page = await this.browser.newPage(); await this.page.evaluate(tools); } return this.page; }
  async close() { await this.browser?.close().catch(() => {}); this.page = null; }
  async sheet(file, cells, { cols = 4, w = 480, title = '' } = {}) {
    const p = await this.open(), data = await p.evaluate(o => window.S.sheet(o), { cells: cells.map(c => ({ ...c, src: c.src ? url(c.src) : null })), cols, w, title });
    fs.writeFileSync(file, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64')); return file;
  }
  // Measures every shot in `dir`, compares it with the same shot in each of `others` ({ name: dir }),
  // and writes metrics.json, sheet-N.jpg and, when there is something to compare, compare-N.jpg.
  // o.refs names games whose frames sit beside each comparison. o.worstFirst orders the sheets by severity.
  async review(dir, { others = {}, ids = null, title = '', per = 6, refs = [], worstFirst = false } = {}) {
    const m = read(dir), shots = m.shots.filter(s => !ids || ids.includes(s.id));
    const sets = Object.fromEntries(Object.entries(others).map(([k, d]) => [k, new Map(read(d).shots.filter(s => s.file && fs.existsSync(path.join(d, s.file))).map(s => [s.id, path.join(d, s.file)]))]));
    const find = (k, id) => sets[k].get(id) || null;
    const names = Object.keys(others).filter(k => shots.some(s => find(k, s.id)));
    let metrics = {}, notes = [], ref = {};
    const S = await studio();
    if (S) try { ({ metrics, notes, ref } = await measureStudio(S, dir, shots, others, names, find, refs)); } catch (e) { console.error(`studio metrics failed: ${e.message}`); metrics = {}; }
    if (!Object.keys(metrics).length) {
      const p = await this.open();
      for (const s of shots) {
        if (!s.file) { metrics[s.id] = { flags: ['failed'], severity: 10, errors: s.errors }; continue; }
        const r = await p.evaluate(o => window.S.measure(o), { now: url(path.join(dir, s.file)), others: Object.fromEntries(names.map(k => { const f = find(k, s.id); return [k, f && url(f)]; })) });
        const f = [...flags(r, s.expect, s.tags), ...(s.errors?.length ? ['errors'] : [])];
        metrics[s.id] = { ...r, flags: f, severity: f.reduce((a, k) => a + (SEVERE.includes(k) ? 10 : 3), 0), calls: s.stats?.calls, tris: s.stats?.tris, ms: s.ms };
      }
    }
    fs.writeFileSync(path.join(dir, 'review.json'), JSON.stringify({ notes, shots: metrics }, null, 1));
    for (const f of fs.readdirSync(dir)) if (/^(sheet|compare)-\d+\.jpg$/.test(f)) fs.rmSync(path.join(dir, f));
    const files = [];
    const cell = (s, text, src = s.file && path.join(dir, s.file), warn = metrics[s.id].flags.join(' ')) => ({ src, text, warn });
    const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
    const order = worstFirst ? [...shots].sort((a, b) => metrics[b.id].severity - metrics[a.id].severity) : shots;
    for (const [i, part] of chunk(order, 24).entries()) files.push(await this.sheet(path.join(dir, `sheet-${i + 1}.jpg`), part.map(s => cell(s, s.id)), { cols: Math.min(4, part.length), w: part.length <= 4 ? 800 : 560, title }));
    if (names.length) {
      // the most changed shots lead
      const last = names[names.length - 1], ranked = [...shots].sort((a, b) => (metrics[b.id][last]?.mae ?? 0) - (metrics[a.id][last]?.mae ?? 0));
      const withRef = Object.keys(ref).length > 0, cols = names.length + 1 + (withRef ? 1 : 0);
      for (const [i, part] of chunk(ranked, per).entries()) {
        const cells = part.flatMap(s => [...names.map(k => cell(s, `${s.id} · ${k}`, find(k, s.id), '')), cell(s, `${s.id} · now${metrics[s.id][last] ? ` · Δ${metrics[s.id][last].mae}` : ''}`),
          ...(withRef ? [{ src: ref[s.id]?.file, text: ref[s.id] ? `reference · ${ref[s.id].label}` : '' }] : [])]);
        files.push(await this.sheet(path.join(dir, `compare-${i + 1}.jpg`), cells, { cols, w: cols > 3 ? 560 : cols > 2 ? 640 : 800, title }));
      }
    }
    for (const s of shots) if (s.motion?.files) {
      s.motion.strip = `${s.id}.strip.jpg`;
      files.push(await this.sheet(path.join(dir, s.motion.strip), s.motion.files.map((f, k) => ({ src: path.join(dir, f), text: `${s.id} ${k + 1}` })), { cols: 3, w: 640 }));
    }
    if (shots.some(s => s.motion?.files)) fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m, null, 1));
    return { metrics, files, notes, studio: !!S && Object.values(metrics).some(q => q.gap !== undefined) };
  }
}
