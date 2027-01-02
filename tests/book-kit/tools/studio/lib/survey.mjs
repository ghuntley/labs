// Applies metrics to capture folders or loose images and writes reports.
import fs from 'node:fs';
import path from 'node:path';
import { exists, readJSON, writeJSON, fmtNum, round, fail } from './util.mjs';
import { decode, listImages, mapLimit, imageSize } from './image.mjs';
import { measure, diff, flags, summarise, outliers, severity, ANALYSIS, TYPICAL, getPath } from './metrics.mjs';

// A capture folder, a plain folder of images, or a list of files -> { dir, manifest, shots: [{ id, path, ... }] }
export function readSet(src) {
  const srcs = [].concat(src);
  if (srcs.length === 1 && exists(srcs[0]) && fs.statSync(srcs[0]).isDirectory()) {
    const dir = path.resolve(srcs[0]), mf = path.join(dir, 'manifest.json');
    const manifest = exists(mf) ? foreign(readJSON(mf, null), dir) : null;
    if (manifest) return { dir, manifest, shots: manifest.shots.map(s => ({ ...s, path: s.file ? path.join(dir, s.file) : null })) };
    return { dir, manifest: null, shots: listImages(dir).map(f => ({ id: path.basename(f).replace(/\.[^.]+$/, ''), path: f })) };
  }
  for (const f of srcs) if (!exists(f)) fail(`no such file or folder: ${f}`);
  return { dir: null, manifest: null, shots: srcs.map(f => ({ id: path.basename(f).replace(/\.[^.]+$/, ''), path: path.resolve(f) })) };
}

// Accepts manifests written by other capture scripts.
function foreign(m, dir) {
  if (!m || typeof m !== 'object') return null;
  let shots = Array.isArray(m) ? m : m.shots || m.frames || m.captures;
  if (shots && !Array.isArray(shots) && typeof shots === 'object') shots = Object.entries(shots).map(([id, v]) => ({ id, ...(typeof v === 'string' ? { file: v } : v) }));
  if (!Array.isArray(shots)) return null;
  const out = Array.isArray(m) ? {} : { ...m };
  if (typeof out.size === 'string') out.size = out.size.split(/[x×]/).map(Number);
  if (typeof out.commit === 'string') out.commit = out.commit.slice(0, 10);
  out.shots = shots.filter(s => s && s.id !== undefined).map(s => {
    const id = String(s.id); let file = s.file || s.image || s.path || s.img;
    if (file && path.isAbsolute(file)) file = path.basename(file);
    if (!file && !s.failed) file = ['.jpg', '.png', '.webp', '.jpeg'].map(e => id + e).find(f => exists(path.join(dir, f)));
    const st = s.stats || s.cost; let stats = st;
    if (st && typeof st === 'object') { stats = { ...st }; stats.calls ??= st.drawCalls ?? st.draws; stats.tris ??= st.triangles; stats.texMB ??= st.textureMB ?? st.texMb ?? st.textureMb; for (const k in stats) if (stats[k] === undefined) delete stats[k]; }
    let cam = s.cam;
    if (cam?.pos && !cam.look) cam = cam.dir ? { pos: cam.pos, look: cam.pos.map((v, i) => v + cam.dir[i] * 8), fov: cam.fov } : cam.at || cam.target ? { pos: cam.pos, look: cam.at || cam.target, fov: cam.fov } : cam;
    return { ...s, id, file, stats, cam, tags: [].concat(s.tags || []) };
  });
  return out;
}

export function costOf(s) {
  const st = s.stats; if (!st) return undefined;
  const c = {};
  for (const k of ['calls', 'tris', 'mainCalls', 'mainTris', 'texMB', 'targetMB']) if (Number.isFinite(st[k])) c[k] = st[k];
  for (const [k, v] of Object.entries(st)) if (!(k in c) && typeof v === 'number' && !['textures', 'passes', 'programs', 'geometries', 'heapMB'].includes(k)) c[k] = v;
  if (s.download) c.downloadMB = round(s.download.bytes / 1e6, 2);
  if (s.frameMs !== undefined) c.frameMs = s.frameMs;
  if (s.loadMs !== undefined) c.loadMs = s.loadMs;
  return c;
}

const cache = new Map();
export async function measureFile(f) {
  const st = fs.statSync(f), k = `${f}:${st.size}:${st.mtimeMs}`;
  if (!cache.has(k)) cache.set(k, decode(f, { max: ANALYSIS }).then(measure));
  return cache.get(k);
}
export async function diffFiles(a, b, width = 480) {
  const [w, h] = await imageSize(a), height = Math.max(8, Math.round((width * h) / w));
  const [A, B] = await Promise.all([decode(a, { width, height }), decode(b, { width, height })]);
  return diff(A, B);
}

export async function analyse(set, { baseline, limits, compare = true } = {}) {
  const base = baseline ? new Map(baseline.shots.filter(s => s.path).map(s => [s.id, s])) : null;
  const prev = set.dir ? readJSON(path.join(set.dir, 'metrics.json'), null) : null;
  const cachedRows = R => new Map((R?.version === VERSION && R.tool === 'studio' ? R.shots : []).map(r => [r.id, r]));
  const prevBy = cachedRows(prev), baseBy = cachedRows(baseline?.dir ? readJSON(path.join(baseline.dir, 'metrics.json'), null) : null);
  const pure = r => Object.fromEntries(Object.entries(r).filter(([k]) => !['flags', 'diff', 'before', 'cost', 'baseStamp'].includes(k)));
  const rows = await mapLimit(set.shots, 4, async s => {
    const head = { id: s.id, label: s.label, tags: s.tags, group: s.group };
    if (!s.path || !exists(s.path)) return { ...head, failed: s.failed || 'missing', flags: [{ flag: 'failed', level: 'error', why: String(s.failed || 'missing image').slice(0, 200) }] };
    const stamp = stampOf(s.path), old = prevBy.get(s.id);
    const m = old?.stamp === stamp ? pure(old) : await measureFile(s.path);
    const row = { ...m, ...head, stamp };
    const cost = costOf(s); if (cost) row.cost = cost;
    const b = base?.get(s.id);
    if (b && exists(b.path)) {
      row.baseStamp = stampOf(b.path);
      if (old?.diff && old.stamp === stamp && old.baseStamp === row.baseStamp) { row.diff = old.diff; row.before = old.before; }
      else {
        row.diff = await diffFiles(b.path, s.path);
        const bm = baseBy.get(s.id)?.stamp === row.baseStamp ? baseBy.get(s.id) : await measureFile(b.path);
        row.before = { 'luma.p50': bm.luma.p50, 'luma.p5': bm.luma.p5, contrast: bm.contrast, saturation: bm.saturation, sharpness: bm.sharpness, detail: bm.detail, crushed: bm.crushed, cost: costOf(b) };
      }
    }
    row.flags = flags(row, { expect: s.expect, tags: s.tags || [], limits, tier: s.tier || set.manifest?.tier, errors: s.errors, compare });
    return row;
  });
  const good = rows.filter(r => !r.failed);
  outliers(good);
  const game = summarise(good);
  game.failed = rows.length - good.length;
  if (game.failed) game.flags.failed = game.failed;
  const groups = {};
  for (const r of good) for (const g of r.group ? [r.group] : []) (groups[g] ||= []).push(r);
  const M = set.manifest;
  return { tool: 'studio', version: VERSION, game: M?.game, title: M?.title, commit: M?.commit, tier: M?.tier, gfx: M?.gfx, size: M?.size, download: M?.download, summary: game,
    groups: Object.keys(groups).length ? Object.fromEntries(Object.entries(groups).map(([g, r]) => [g, summarise(r)])) : undefined, shots: rows };
}
const VERSION = 1;
export const stampOf = f => { const st = fs.statSync(f); return `${st.size}:${Math.round(st.mtimeMs / 1000)}`; };

const f2 = v => (v == null ? '–' : Math.abs(v) >= 100 ? String(Math.round(v)) : Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2));
const pc = v => (v == null ? '–' : (v * 100).toFixed(v < 0.1 ? 1 : 0) + '%');
const delta = (a, b, fmt = f2) => (b == null ? fmt(a) : `${fmt(b)}→${fmt(a)}`);

export function report(R) {
  const S = R.summary, L = [];
  L.push(`# Survey: ${R.title || R.game || 'images'}`, '');
  L.push([R.commit && `commit \`${R.commit}\``, R.tier && `tier ${R.tier}`, R.gfx, R.size && [].concat(R.size).join('×'), `${S.shots} shots`, `${S.flagged} flagged`, S.failed && `${S.failed} failed`].filter(Boolean).join(' · '), '');
  if (S.notes.length) L.push(...S.notes.map(n => `- ${n}`), '');
  L.push('## Overall', '', '| metric | median | typical range |', '| --- | --- | --- |');
  for (const [k, v] of Object.entries(S.median)) { const t = TYPICAL[k]; L.push(`| ${k} | ${v}${t && (v < t[0] || v > t[2]) ? ' ⚠' : ''} | ${t ? `${t[0]} – ${t[2]} (mid ${t[1]})` : ''} |`); }
  if (S.diff) L.push('', `Change from baseline: median SSIM ${S.diff.ssim}, mean abs difference ${S.diff.mae}, ${pc(S.diff.changed)} of pixels changed.`);
  if (Object.keys(S.cost).length) {
    L.push('', '## Cost', '', '| | median | mean | max |', '| --- | --- | --- | --- |');
    for (const [k, c] of Object.entries(S.cost)) L.push(`| ${k} | ${fmtNum(c.median)} | ${fmtNum(c.mean)} | ${fmtNum(c.max)} |`);
    L.push('', '`calls`/`tris` cover every pass in the frame; `main*` is the largest scene pass. `frameMs` is wall time on this machine.');
  }
  if (R.download) L.push('', `Download: ${f2(R.download.totalMB)} MB fetched in total, ${f2(R.download.bootMB)} MB at boot${R.download.gameMB ? `, game folder ${f2(R.download.gameMB)} MB` : ''}.`);
  if (R.groups) {
    L.push('', '## Groups', '', '| group | shots | p50 | p95 | sat | R/G | B/G | detail | calls | tris |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const [g, s] of Object.entries(R.groups)) { const m = s.median; L.push(`| ${g} | ${s.shots} | ${m['luma.p50']} | ${m['luma.p95']} | ${f2(m.saturation)} | ${f2(m['cast.rg'])} | ${f2(m['cast.bg'])} | ${f2(m.detail)} | ${s.cost.calls ? fmtNum(s.cost.calls.median) : '–'} | ${s.cost.tris ? fmtNum(s.cost.tris.median) : '–'} |`); }
  }
  const bad = R.shots.filter(r => r.flags?.length).sort((a, b) => severity(b) - severity(a));
  if (bad.length) { L.push('', '## Flags', ''); for (const r of bad) L.push(`- **${r.id}**: ${r.flags.map(f => `${f.level === 'info' ? '' : '**'}${f.flag}${f.level === 'info' ? '' : '**'} (${f.why})`).join('; ')}`); }
  const hasCost = R.shots.some(r => r.cost), hasDiff = R.shots.some(r => r.diff);
  L.push('', '## Shots', '', `| shot | p5/p50/p95 | crush | clip | contrast | sat | cast | sharp | detail |${hasCost ? ' calls | tris | tex MB | ms |' : ''}${hasDiff ? ' ssim |' : ''}`, `|${' --- |'.repeat(9 + (hasCost ? 4 : 0) + (hasDiff ? 1 : 0))}`);
  for (const r of R.shots) {
    if (r.failed) { L.push(`| ${r.id} | failed |`); continue; }
    const b = r.before || {}, c = r.cost || {};
    L.push(`| ${r.id} | ${r.luma.p5}/${delta(r.luma.p50, b['luma.p50'])}/${r.luma.p95} | ${pc(r.crushed)} | ${pc(r.clipped)} | ${delta(r.contrast, b.contrast)} | ${delta(r.saturation, b.saturation)} | ${r.cast.name} ${f2(r.cast.strength)} | ${delta(r.sharpness, b.sharpness)} | ${delta(r.detail, b.detail)} |${hasCost ? ` ${c.calls != null ? delta(c.calls, b.cost?.calls, fmtNum) : '–'} | ${c.tris != null ? delta(c.tris, b.cost?.tris, fmtNum) : '–'} | ${c.texMB != null ? delta(c.texMB, b.cost?.texMB) : '–'} | ${c.frameMs ?? '–'} |` : ''}${hasDiff ? ` ${r.diff ? r.diff.ssim : '–'} |` : ''}`);
  }
  return L.join('\n') + '\n';
}

export function brief(R) {
  const S = R.summary, m = S.median, L = [];
  if (S.shots) L.push(`${S.shots} shots · luma p5/p50/p95 ${m['luma.p5']}/${m['luma.p50']}/${m['luma.p95']} · contrast ${f2(m.contrast)} · sat ${f2(m.saturation)} · sharp ${f2(m.sharpness)} · detail ${f2(m.detail)}`);
  if (S.cost.calls) L.push(`cost median ${fmtNum(S.cost.calls.median)} calls, ${fmtNum(S.cost.tris?.median || 0)} tris, ${f2(S.cost.texMB?.median)} MB tex (max ${fmtNum(S.cost.calls.max)} / ${fmtNum(S.cost.tris?.max || 0)} / ${f2(S.cost.texMB?.max)})`);
  for (const n of S.notes) L.push(`note: ${n}`);
  for (const r of [...R.shots].sort((a, b) => severity(b) - severity(a))) { const f = (r.flags || []).filter(f => f.level !== 'info'); if (f.length) L.push(`  ${r.id}: ${f.map(f => `${f.flag} (${f.why})`).join('; ')}`); }
  return L.join('\n');
}

export function saveReport(R, dir, out) {
  const j = out || path.join(dir, 'metrics.json');
  writeJSON(j, R); fs.writeFileSync(j.replace(/\.json$/, '') + '.md', report(R));
  return j;
}
export { getPath };
