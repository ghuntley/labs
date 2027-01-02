// Comparison and contact sheets, laid out in HTML and photographed by headless Chrome.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { esc, mkdir, WORK, log, fail, fmtBytes, fmtNum, exists, readJSON, writeAtomic } from './util.mjs';
import { launch } from './browser.mjs';
import { imageSize, mapLimit } from './image.mjs';
import { readSet, analyse, measureFile } from './survey.mjs';
import { severity } from './metrics.mjs';
import { resolveRef, refPool, refLabel } from './refs.mjs';
import { select } from './shots.mjs';

const FONT = `Inter, "Public Sans", "Source Sans 3", "Noto Sans", "Liberation Sans", "DejaVu Sans", Arial, sans-serif`;
const MONO = `"JetBrains Mono", "Cascadia Mono", "DejaVu Sans Mono", "Liberation Mono", monospace`;
const url = f => pathToFileURL(path.resolve(f)).href;

// Photographs an HTML body. Keeps JPEG output under maxBytes by lowering quality.
export class Press {
  async open() { this.b ||= await launch({ plain: true }); return this; }
  async render(html, file, { width, maxBytes = 0, quality = 90, scale = 1, transparent = false } = {}) {
    await this.open();
    const tmp = path.join(mkdir(path.join(WORK, 'html')), `s${process.pid}-${Math.random().toString(36).slice(2)}.html`);
    fs.writeFileSync(tmp, html);
    const p = await this.b.newPage({ viewport: { width, height: 800 }, deviceScaleFactor: scale });
    try {
      await p.goto(url(tmp), { waitUntil: 'load', timeout: 120000 });
      await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); });
      const h = await p.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
      await p.setViewportSize({ width, height: Math.min(h, 16000) });
      if (h > 16000) log('warning: sheet is very tall; use fewer items per sheet');
      mkdir(path.dirname(path.resolve(file)));
      if (/\.png$/i.test(file)) { writeAtomic(file, await p.screenshot({ type: 'png', fullPage: true, omitBackground: transparent })); return { file, width, height: h, bytes: fs.statSync(file).size }; }
      let q = quality, buf = await p.screenshot({ type: 'jpeg', quality: q, fullPage: true });
      while (maxBytes && buf.length > maxBytes && q > 40) { q -= buf.length > maxBytes * 1.4 ? 10 : 4; buf = await p.screenshot({ type: 'jpeg', quality: q, fullPage: true }); }
      writeAtomic(file, buf);
      return { file, width: Math.round(width * scale), height: Math.round(h * scale), bytes: buf.length, quality: q };
    } finally { await p.close(); fs.rmSync(tmp, { force: true }); }
  }
  async close() { await this.b?.close(); this.b = null; }
}

const page = (css, body, width) => `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}html,body{width:${width}px;background:#0e0f12;color:#e9e7e2;font-family:${FONT};-webkit-font-smoothing:antialiased}
img{display:block;width:100%;height:100%;object-fit:cover}
.cell{position:relative;overflow:hidden;background:#17181c}.cell.fit img{object-fit:contain}
.miss{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#c66;font-size:20px;padding:20px;text-align:center}
${css}</style><body>${body}</body>`;
const img = (f, why = 'missing') => (f && exists(f) ? `<img src="${url(f)}">` : `<div class="miss">${esc(String(why).slice(0, 160))}</div>`);

// ------------------------------------------------------------------ choosing pairs
// Picks n varied pairs: marked ones first, then by visible change, spread over tags.
export function choosePairs(pairs, n = 6) {
  const marked = pairs.filter(p => p.pick);
  if (marked.length) return marked.sort((a, b) => (typeof a.pick === 'number' && typeof b.pick === 'number' ? a.pick - b.pick : 0)).slice(0, Math.max(n, Math.min(6, marked.length)));
  const land = pairs.filter(p => p.aspect >= 1.2 && !p.failed && !p.sa?.hud);
  const pool = land.length >= Math.min(4, n) ? land : pairs;
  if (pool.length <= n) return pool;
  const score = p => (p.m?.diff ? 1 - p.m.diff.ssim + p.m.diff.mae / 100 : 0.5) - severity(p.m || {}) * 0.05;
  const left = [...pool].sort((a, b) => score(b) - score(a)), got = [], seen = new Map();
  while (got.length < n && left.length) {
    let bi = 0, bs = -1e9;
    left.forEach((p, i) => { const keys = [p.group, ...(p.tags || [])].filter(Boolean); const s = score(p) - keys.reduce((a, k) => a + (seen.get(k) || 0) * 0.25, 0) - (p.m && got.some(g => g.m && Math.abs(g.m.luma.p50 - p.m.luma.p50) < 8) ? 0.05 : 0); if (s > bs) { bs = s; bi = i; } });
    const [p] = left.splice(bi, 1); got.push(p); for (const k of [p.group, ...(p.tags || [])].filter(Boolean)) seen.set(k, (seen.get(k) || 0) + 1);
  }
  return pairs.filter(p => got.includes(p));
}

// Matches each shot with the unused reference closest in exposure and colour.
async function assignRefs(pairs, pool) {
  if (!pool.length) return;
  const R = await mapLimit(pool, 4, async f => ({ f, m: await measureFile(f), used: 0 }));
  for (const p of pairs) {
    if (p.ref || !p.m?.luma) continue;
    const d = r => Math.abs(r.m.luma.p50 - p.m.luma.p50) / 60 + Math.abs(r.m.saturation - p.m.saturation) * 2 + Math.abs(r.m.cast.rg - p.m.cast.rg) + Math.abs(r.m.cast.bg - p.m.cast.bg) + Math.abs(r.m.detail - p.m.detail) + r.used * 0.6;
    const best = R.reduce((a, b) => (d(b) < d(a) ? b : a)); best.used++; p.ref = best.f;
  }
}

// ------------------------------------------------------------------ layouts
function deliverHTML(pairs, o) {
  const W = o.width, cols = o.cols || 1, three = pairs.some(p => p.ref), k = three ? 3 : 2;
  const pad = Math.round(W * 0.018), gap = Math.round(W * 0.005), cgap = Math.round(W * 0.02), u = W / 2560;
  const px = v => `${Math.round(v * u * (cols > 1 ? 0.8 : 1))}px`;
  const css = `${o.fontFace || ''}
  body{padding:${pad}px ${pad}px ${Math.round(pad * 0.8)}px;background:#0d0e10}
  header{display:flex;align-items:baseline;justify-content:space-between;margin:0 0 ${Math.round(pad * 0.7)}px;gap:40px}
  h1{font-family:${o.font ? `"${o.font}",` : ''}${FONT};font-weight:${o.font ? 600 : 650};font-size:${Math.round(58 * u)}px;letter-spacing:${o.font ? '0.01em' : '-0.02em'};color:#f4f1ea;line-height:1.1}
  header p{font-size:${Math.round(26 * u)}px;color:#9a9890;letter-spacing:.02em;white-space:nowrap}
  .grid{display:grid;grid-template-columns:repeat(${cols},1fr);gap:${Math.round(pad * 0.75)}px ${cgap}px}
  .cap{display:flex;align-items:baseline;gap:${px(16)};margin:0 0 ${px(12)};font-size:${px(28)};font-weight:600;color:#e6e2d9}
  .cap span{font-weight:400;color:#8d8b85;font-size:${px(22)}}
  .row{display:grid;grid-template-columns:repeat(${k},1fr);gap:${gap}px}
  .cell{border-radius:${px(6)}}
  .tag{position:absolute;left:${px(16)};top:${px(16)};padding:${px(7)} ${px(14)} ${px(8)};border-radius:${px(5)};font-size:${px(19)};font-weight:650;letter-spacing:.12em;text-transform:uppercase;background:rgba(12,12,14,.72);color:#d9d6cf;backdrop-filter:blur(6px)}
  .tag.after{background:${o.accent || '#f1ede4'};color:#111}
  .low .tag{top:auto;left:auto;right:${px(16)};bottom:${px(16)}}`;
  const body = `<header><h1>${esc(o.title)}</h1><p>${esc(o.subtitle ?? 'Visual overhaul')}</p></header><div class="grid">${pairs.map(p => {
    const ar = Math.min(2.4, Math.max(cols > 1 ? 1.3 : 1.5, p.aspect)), fit = Math.abs(ar - p.aspect) > 0.05 ? ' fit' : '';
    const cell = (f, t, c = '') => `<div class="cell${fit}${p.sa?.hud ? ' low' : ''}" style="aspect-ratio:${ar}">${img(f)}<div class="tag ${c}">${esc(t)}</div></div>`;
    return `<section><div class="cap">${esc(p.label)}${p.note ? `<span>${esc(p.note)}</span>` : ''}</div><div class="row">${cell(p.before, o.labels[0])}${cell(p.after, o.labels[1], 'after')}${three ? `<div class="cell" style="aspect-ratio:${ar}">${img(p.ref, 'no reference')}<div class="tag">${esc(p.ref ? refLabel(p.ref) : 'Reference')}</div></div>` : ''}</div></section>`;
  }).join('')}</div>`;
  return page(css, body, W);
}

const n0 = v => (v == null ? '–' : Math.round(v)), n2 = v => (v == null ? '–' : v.toFixed(2));
function statLine(m, s) {
  if (!m?.luma) return '';
  const c = m.cost || s?.stats || {};
  const bits = [`L ${m.luma.p5}/${m.luma.p50}/${m.luma.p95}`, `C${n0(m.contrast)}`, `S${n2(m.saturation)}`, `${m.cast.name} ${n2(m.cast.strength)}`, `sh${n2(m.sharpness)}`, `d${n2(m.detail)}`];
  if (m.crushed > 0.1) bits.push(`crush${Math.round(m.crushed * 100)}%`);
  if (m.clipped > 0.01) bits.push(`clip${(m.clipped * 100).toFixed(0)}%`);
  if (c.calls != null) bits.push(`${c.calls}dc ${fmtNum(c.tris || 0)}tri ${n0(c.texMB)}M`);
  if (c.frameMs != null || s?.frameMs != null) bits.push(`${c.frameMs ?? s.frameMs}ms`);
  return bits.join(' ');
}
const chips = m => (m?.flags || []).filter(f => f.flag !== 'outlier').map(f => `<i class="${f.level}">${esc(f.flag)}</i>`).join('');
const REVIEW_CSS = `
  body{padding:20px}
  header{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:14px;gap:30px}
  h1{font-size:30px;font-weight:650} header p{font:16px ${MONO};color:#9b9a96}
  .notes{color:#e0b060;font-size:17px;margin:-4px 0 14px}
  .grid{display:grid;gap:18px 22px}
  .cap{display:flex;gap:10px;align-items:center;font-size:19px;font-weight:600;margin-bottom:6px;white-space:nowrap;overflow:hidden}
  .cap b{font:15px ${MONO};color:#8a8984;font-weight:400}.cap em{margin-left:auto;font:normal 15px ${MONO};color:#8a8984}
  i{font:600 13px ${FONT};font-style:normal;padding:2px 7px;border-radius:3px;background:#3a3b40;color:#c9c7c0}
  i.warn{background:#7a5410;color:#ffe2a8}i.error{background:#8e1f1f;color:#ffd6d6}
  .row{display:grid;gap:4px}
  .st{font:13.5px/1.5 ${MONO};color:#a3a29c;padding:4px 2px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tag{position:absolute;left:8px;top:8px;padding:2px 8px;font-size:13px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;background:rgba(0,0,0,.65);color:#ddd;border-radius:3px}
  .why{font-size:14px;color:#d8b878;padding:2px}`;

function reviewHTML(pairs, o) {
  const three = pairs.some(p => p.ref), k = three ? 3 : 2, cols = o.cols || (three ? 1 : 2);
  const body = `<header><h1>${esc(o.title)}</h1><p>${esc(o.subtitle || '')}</p></header>${o.notes?.length ? `<div class="notes">${o.notes.map(esc).join(' · ')}</div>` : ''}
  <div class="grid" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${pairs.map(p => {
    const ar = Math.min(2.4, Math.max(1.25, p.aspect)), fit = Math.abs(ar - p.aspect) > 0.05 ? ' fit' : '';
    const cell = (f, t, st, why) => `<div><div class="cell${fit}" style="aspect-ratio:${ar}">${img(f, why)}<div class="tag">${esc(t)}</div></div>${o.stats === false ? '' : `<div class="st">${esc(st)}</div>`}</div>`;
    const why = (p.m?.flags || []).filter(f => f.level !== 'info').map(f => f.why).join(' · ');
    return `<section><div class="cap">${esc(p.label)}${p.label !== p.id ? `<b>${esc(p.id)}</b>` : ''}${chips(p.m)}<em>${p.m?.diff ? `ssim ${p.m.diff.ssim.toFixed(2)}` : ''}</em></div>
    <div class="row" style="grid-template-columns:repeat(${k},minmax(0,1fr))">${cell(p.before, o.labels[0], statLine(p.mb, p.sb), p.sb?.failed)}${cell(p.after, o.labels[1], statLine(p.m, p.sa), p.sa?.failed)}${three ? cell(p.ref, p.ref ? refLabel(p.ref) : 'ref', statLine(p.mr), 'no reference') : ''}</div>${why && o.stats !== false ? `<div class="why">${esc(why)}</div>` : ''}</section>`;
  }).join('')}</div>`;
  return page(REVIEW_CSS, body, o.width);
}

function gridHTML(items, o) {
  const cols = o.cols || Math.min(6, Math.max(2, Math.ceil(Math.sqrt(items.length * 0.6))));
  const body = `<header><h1>${esc(o.title || '')}</h1><p>${esc(o.subtitle || '')}</p></header>${o.notes?.length ? `<div class="notes">${o.notes.map(esc).join(' · ')}</div>` : ''}
  <div class="grid" style="grid-template-columns:repeat(${cols},minmax(0,1fr));gap:12px 10px">${items.map(it => {
    const ar = o.aspect || 16 / 9, fit = it.aspect && Math.abs(it.aspect - ar) > 0.08 ? ' fit' : '';
    return `<section><div class="cell${fit}" style="aspect-ratio:${ar}">${img(it.path, it.failed)}</div><div class="cap" style="font-size:16px;margin:5px 0 0">${esc(it.label || it.id)}${chips({ flags: (it.m?.flags || []).filter(f => f.level !== 'info') })}</div>${o.stats === false || !it.m?.luma ? '' : `<div class="st" style="font-size:12px;padding:0">${esc(it.sub || statLine(it.m, it))}</div>`}${it.sub && !it.m ? `<div class="st" style="font-size:12px;padding:0">${esc(it.sub)}</div>` : ''}</section>`;
  }).join('')}</div>`;
  return page(REVIEW_CSS, body, o.width);
}

function pageName(file, i, n) {
  if (n === 1) return file;
  // review-1.jpg continues as review-1b.jpg, leaving review-2.jpg for the next round.
  if (i === 0) return file;
  return /-\d+\.\w+$/.test(file) ? file.replace(/(\.\w+)$/, `${String.fromCharCode(97 + Math.min(25, i))}${i > 25 ? i : ''}$1`) : file.replace(/(\.\w+)$/, `-${i + 1}$1`);
}
const chunk = (a, n) => { const k = Math.ceil(a.length / n); let per = Math.ceil(a.length / k); if (per % 2 && per < n) per++; return Array.from({ length: k }, (_, i) => a.slice(i * per, i * per + per)).filter(c => c.length); };
const describe = M => (M ? [M.commit && M.commit + (M.dirty ? '+' : ''), M.tier, M.info?.backend || M.gfx, M.size?.join('×')].filter(Boolean).join(' ') : '');

async function metricsFor(set, baseline) {
  if (!baseline && set.dir) { const c = readJSON(path.join(set.dir, 'metrics.json'), null); if (c?.shots?.length === set.shots.length && c.shots.every((r, i) => { const s = set.shots[i]; if (r.id !== s.id) return false; if (!s.path) return true; const st = fs.statSync(s.path); return r.stamp === `${st.size}:${Math.round(st.mtimeMs)}`; })) return c; }
  return analyse(set, { baseline });
}

export async function compare(beforeDir, afterDir, out, o = {}) {
  if (!out) fail('usage: studio compare <beforeDir> <afterDir> <out.jpg> [--layout deliver|review]');
  const A = readSet(beforeDir), B = readSet(afterDir);
  const layout = o.layout || (/comparison/i.test(path.basename(out)) ? 'deliver' : 'review');
  if (!['deliver', 'review'].includes(layout)) fail('--layout must be deliver or review');
  const [RA, RB] = [await metricsFor(A), await metricsFor(B, A)];
  const ia = new Map(A.shots.map(s => [s.id, s])), ma = new Map(RA.shots.map(s => [s.id, s])), mb = new Map(RB.shots.map(s => [s.id, s]));
  const base = B.manifest?.list ? path.dirname(B.manifest.list) : process.cwd();
  let shots = select(B.shots.map(s => ({ ...s, tags: s.tags || [] })), o).filter(s => ia.has(s.id));
  const lost = B.shots.filter(s => !ia.has(s.id)).length; if (lost && !o.only?.length) log(`${lost} shot(s) have no counterpart in ${beforeDir}`);
  if (!shots.length) fail('the two folders share no shot ids');
  let pairs = await mapLimit(shots, 8, async s => {
    const a = ia.get(s.id), f = s.path || a.path, [w, h] = s.width ? [s.width, s.height] : f ? await imageSize(f) : [16, 9];
    const ref = o.noRef ? null : resolveRef(s.ref, { base });
    if (s.ref && !ref && !o.noRef) log(`reference not found for ${s.id}: ${s.ref}`);
    return { id: s.id, label: s.label || s.id, tags: s.tags, group: s.group, pick: s.pick, note: s.note, before: a.path, after: s.path, sa: s, sb: a, m: mb.get(s.id), mb: ma.get(s.id), aspect: w / h, ref, failed: !s.path || !a.path };
  });
  const title = o.title || B.manifest?.title || A.manifest?.title || path.basename(path.resolve(afterDir));
  const labels = o.labels?.length === 2 ? o.labels : ['Before', 'After'];
  const press = new Press(), files = [];
  try {
    if (layout === 'deliver') {
      pairs = pairs.filter(p => !p.failed);
      // Store screenshots never go into a deliverable unless asked for by name.
      if (!o.ref) for (const p of pairs) p.ref = null; else log('warning: reference images in a deliverable; keep third-party screenshots out of published files');
      if (!o.only?.length) pairs = choosePairs(pairs, o.n || 6);
      if (pairs.length < 4 || pairs.length > 6) log(`note: the deliverable expects 4-6 pairs, this has ${pairs.length}`);
      if (o.ref) await assignRefs(pairs, refPool(o.ref, { base }));
      let fontFace = '', font = o.font;
      if (font && exists(font)) { fontFace = `@font-face{font-family:SheetTitle;src:url("${url(font)}")}`; font = 'SheetTitle'; }
      const width = Math.min(4000, Math.max(1200, o.width || (o.cols === 2 ? 3200 : 2560)));
      files.push(await press.render(deliverHTML(pairs, { ...o, width, title, labels, font, fontFace }), out, { width, maxBytes: (o.maxMB || 4.8) * 1e6, quality: 90 }));
    } else {
      if (o.ref) await assignRefs(pairs, refPool(o.ref, { base }));
      await mapLimit(pairs, 4, async p => { if (p.ref) p.mr = await measureFile(p.ref); });
      if (o.flagged) pairs = pairs.filter(p => severity(p.m || {}) >= 3);
      if (o.sort === 'worst') pairs.sort((a, b) => severity(b.m || {}) - severity(a.m || {}));
      if (o.sort === 'least') pairs.sort((a, b) => (b.m?.diff?.ssim ?? 0) - (a.m?.diff?.ssim ?? 0));
      if (o.sort === 'most') pairs.sort((a, b) => (a.m?.diff?.ssim ?? 1) - (b.m?.diff?.ssim ?? 1));
      if (!pairs.length) fail('nothing to show');
      const three = pairs.some(p => p.ref), width = o.width || (three ? 2400 : 2800);
      const pages = chunk(pairs, o.perSheet || (three ? 8 : pairs.length <= 16 ? 16 : 12));
      const c = RB.summary.cost, ca = RA.summary.cost;
      const costLine = c.calls && ca.calls ? ` · ${n0(ca.calls.median)}→${n0(c.calls.median)} dc · ${fmtNum(ca.tris?.median || 0)}→${fmtNum(c.tris?.median || 0)} tris · ${n0(ca.texMB?.median)}→${n0(c.texMB?.median)} MB` : '';
      for (let i = 0; i < pages.length; i++) {
        const subtitle = o.subtitle ?? `${describe(A.manifest)} → ${describe(B.manifest)}${costLine} · ${RB.summary.flagged}/${RB.summary.shots} flagged${pages.length > 1 ? ` · ${i + 1}/${pages.length}` : ''}`;
        files.push(await press.render(reviewHTML(pages[i], { ...o, width, title, labels, subtitle, notes: i === 0 ? RB.summary.notes : [] }), pageName(out, i, pages.length), { width, maxBytes: (o.maxMB || 12) * 1e6, quality: 86 }));
      }
    }
  } finally { await press.close(); }
  for (const f of files) log(`${f.file}  ${f.width}x${f.height}  ${fmtBytes(f.bytes)}`);
  return { files, pairs: pairs.map(p => p.id), report: RB };
}

export async function contactSheet(src, out, o = {}) {
  if (!out) fail('usage: studio sheet <dir|images...> <out.jpg>');
  const S = readSet(src);
  const R = o.stats === false ? null : o.report || (await metricsFor(S));
  const mi = new Map((R?.shots || []).map(r => [r.id, r]));
  let items = select(S.shots.map(s => ({ ...s, tags: s.tags || [], m: mi.get(s.id) })), o);
  if (o.flagged) items = items.filter(i => severity(i.m || {}) >= 3);
  if (o.sort === 'worst') items.sort((a, b) => severity(b.m || {}) - severity(a.m || {}));
  if (!items.length) fail('nothing to show');
  await mapLimit(items, 8, async i => { if (i.path) { const [w, h] = i.width ? [i.width, i.height] : await imageSize(i.path); i.aspect = w / h; } });
  return renderGrid(items, out, { title: S.manifest?.title || (S.dir ? path.basename(S.dir) : 'Contact sheet'), subtitle: [describe(S.manifest), R && `${R.summary.flagged}/${R.summary.shots} flagged`].filter(Boolean).join(' · '), notes: R?.summary.notes, ...Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) });
}
export async function renderGrid(items, out, o = {}) {
  const press = o.press || new Press(), files = [];
  try {
    const pages = chunk(items, o.perSheet || 48), width = o.width || 2400;
    for (let i = 0; i < pages.length; i++) files.push(await press.render(gridHTML(pages[i], { ...o, width, notes: i ? [] : o.notes, subtitle: (o.subtitle || '') + (pages.length > 1 ? ` · ${i + 1}/${pages.length}` : '') }), pageName(out, i, pages.length), { width, maxBytes: (o.maxMB || 10) * 1e6, quality: 85 }));
  } finally { if (!o.press) await press.close(); }
  for (const f of files) log(`${f.file}  ${f.width}x${f.height}  ${fmtBytes(f.bytes)}`);
  return files;
}
