// Measures what each render saving buys and what it costs in picture quality.
import path from 'node:path';
import { mkdir, log, writeJSON, median, parseSize, fmtDur } from '../lib/util.mjs';
import { Session } from '../lib/session.mjs';
import { recordFrames } from '../lib/capture.mjs';
import { decode } from '../lib/image.mjs';
import { diff, measure } from '../lib/metrics.mjs';
import { shotJobs, profile } from './render.mjs';

const sinkNull = { write: async () => {} };

// Renders `n` frames of a shot and returns timing plus a few lossless stills.
async function trial(stage, job, { w, h, fps, n, savings = [], format = 'raw', keep = 3, enc }) {
  const s = await new Session(stage, { tier: job.tier, w, h, mode: 'trailer', query: stage.query(job.tier, job.def) }).open();
  try {
    const from = job.range[0];
    const applied = savings.length ? await s.call('savings', savings) : [];
    if (savings.length && !applied.length) return null;
    await s.load(job.def, { dur: job.dur, actions: job.actions });
    const { mode } = await s.call('beginClip', { fps, frames: from + n + 4, from });
    // Warm shaders and caches.
    await recordFrames(s, sinkNull, { from, to: from + 3, mode, format });
    const picks = new Set(Array.from({ length: keep }, (_, i) => Math.round(((n - 1) * (i + 1)) / keep)));
    const stills = []; let i = 0;
    const grab = { write: async (b, hd) => { if (picks.has(i++)) stills.push({ b, hd }); if (enc) await enc.write(b, hd); } };
    const t0 = Date.now();
    const r = await recordFrames(s, grab, { from: from + 3, to: from + 3 + n, mode, format, batch: n });
    const wall = (Date.now() - t0) / n;
    const imgs = [];
    for (const { b, hd } of stills) {
      if (hd['x-jpeg']) { imgs.push(await decode(b)); continue; }
      const W = +hd['x-w'], H = +hd['x-h'], d = new Uint8Array(W * H * 3);
      for (let y = 0; y < H; y++) { const sy = hd['x-flip'] === '1' ? H - 1 - y : y; for (let x = 0; x < W; x++) { const a = (sy * W + x) * 4, o = (y * W + x) * 3; d[o] = b[a]; d[o + 1] = b[a + 1]; d[o + 2] = b[a + 2]; } }
      imgs.push({ width: W, height: H, data: d });
    }
    return { applied, ms: r.renderMs / n, wall, send: r.sendMs / n, imgs };
  } finally { await s.close(); }
}

export async function bench(P, o = {}) {
  const [w, h] = o.size ? parseSize(o.size) : P.size, n = o.frames || 12;
  const prof = { ...profile(P, 'final', { size: [w, h], tier: o.tier }), savings: [] };
  let jobs = await shotJobs(P, prof, o);
  await P.releaseAudio();
  if (!o.only?.length && jobs.length > (o.shots || 2)) { const k = o.shots || 2; jobs = Array.from({ length: k }, (_, i) => jobs[Math.floor(((i + 0.5) * jobs.length) / k)]); }
  const stage = await P.stage(), out = mkdir(o.out || P.path('bench'));
  const probe = await new Session(stage, { tier: prof.tier, w: 320, h: 180, query: stage.query(prof.tier, jobs[0].def) }).open();
  const table = await probe.call('listSavings'); await probe.close();
  const names = o.try?.length ? o.try : Object.keys(table);
  const rows = new Map(); const base = {};
  log(`benchmarking ${names.length} savings on ${jobs.map(j => j.id).join(', ')} at ${w}x${h} ${prof.tier}, ${n} frames each`);
  const cmp = (A, B) => { const d = A.imgs.map((im, i) => diff(im, B.imgs[i])); const sh = A.imgs.map((im, i) => measure(B.imgs[i]).sharpness / (measure(im).sharpness || 1)); return { ssim: Math.min(...d.map(x => x.ssim)), psnr: Math.min(...d.map(x => x.psnr)), mae: Math.max(...d.map(x => x.mae)), sharp: +median(sh).toFixed(3) }; };
  const record = (name, r, B, about) => {
    const row = rows.get(name) || { name, about, speed: [], ssim: 1, psnr: 99, mae: 0, sharp: [] };
    const c = cmp(B, r); row.speed.push(B.ms / r.ms); row.ssim = Math.min(row.ssim, c.ssim); row.psnr = Math.min(row.psnr, c.psnr); row.mae = Math.max(row.mae, c.mae); row.sharp.push(c.sharp);
    rows.set(name, row);
    log(`  ${name.padEnd(22)} ${r.ms.toFixed(0).padStart(6)} ms  ${(B.ms / r.ms).toFixed(2)}x  ssim ${c.ssim}  psnr ${c.psnr}  sharpness x${c.sharp}`);
  };
  const opt = { w, h, fps: prof.fps, n };
  for (const j of jobs) {
    await trial(stage, j, { ...opt, n: 2, keep: 1 }); // fill the shader cache
    const A = await trial(stage, j, opt), B = await trial(stage, j, opt);
    const ref = { ...B, ms: Math.min(A.ms, B.ms) }; base[j.id] = ref;
    log(`${j.id}: ${ref.ms.toFixed(0)} ms/frame render, ${B.wall.toFixed(0)} ms wall`);
    record('(repeat)', A, ref, 'run-to-run noise');
    for (const name of names) {
      const r = await trial(stage, j, { ...opt, savings: name.split('+') }).catch(e => { log(`  ${name}: ${e.message.slice(0, 120)}`); return null; });
      if (r) record(name, r, ref, table[name]?.about || '');
    }
    if (o.io !== false) {
      const r = await trial(stage, j, { ...opt, format: 'jpeg' });
      record('(jpeg transfer)', { ...r, ms: r.wall }, { ...ref, ms: B.wall }, 'JPEG instead of raw frames');
    }
  }
  const res = [...rows.values()].map(r => ({ name: r.name, about: r.about, speedup: +(r.speed.reduce((a, b) => a * b, 1) ** (1 / r.speed.length)).toFixed(3), ssim: r.ssim, psnr: r.psnr, mae: r.mae, sharp: +median(r.sharp).toFixed(3) }));
  const floor = res.find(r => r.name === '(repeat)');
  const good = res.filter(r => !r.name.startsWith('(') && r.speedup > 1.05 && r.ssim >= Math.min(o.minSsim ?? 0.97, floor.ssim - 0.005) && r.sharp > 0.93);
  let combo = null;
  if (good.length > 1 && !o.try?.length) {
    const set = good.map(g => g.name), sp = []; let worst = 1;
    for (const j of jobs) { const r = await trial(stage, j, { ...opt, savings: set }); sp.push(base[j.id].ms / r.ms); worst = Math.min(worst, cmp(base[j.id], r).ssim); }
    combo = { name: set.join('+'), speedup: +(sp.reduce((a, b) => a * b, 1) ** (1 / sp.length)).toFixed(3), ssim: worst };
    log(`  combined ${combo.name}: ${combo.speedup}x ssim ${combo.ssim}`);
  }
  let par = null;
  if (o.parallel) {
    par = {};
    for (const k of o.parallel) { const t0 = Date.now(); await Promise.all(Array.from({ length: k }, (_, i) => trial(stage, jobs[i % jobs.length], { ...opt, keep: 1 }))); par[k] = +((Date.now() - t0) / (k * n)).toFixed(0); log(`  ${k} parallel: ${par[k]} ms per frame overall (with loading)`); }
  }
  const total = [...P.tl.shots.values()].reduce((a, s) => a + (s.range ? s.range[1] - s.range[0] : 0), 0), ms = median(Object.values(base).map(b => b.wall));
  const best = combo && combo.ssim >= (o.minSsim ?? 0.97) - 0.01 ? combo.name.split('+') : good.sort((a, b) => b.speedup - a.speedup).slice(0, 1).map(g => g.name);
  const report = { size: [w, h], tier: prof.tier, frames: n, msPerFrame: Math.round(ms), estimate: fmtDur((ms * total) / 1000), rows: res, combo, parallel: par, recommend: best };
  writeJSON(path.join(out, 'bench.json'), report);
  return report;
}

export function formatBench(r) {
  const L = [`${r.size.join('x')} ${r.tier}: ${r.msPerFrame} ms/frame; this trailer would take about ${r.estimate}`, '', '| saving | speedup | worst SSIM | worst PSNR | sharpness | what |', '| --- | --- | --- | --- | --- | --- |'];
  for (const x of r.rows) L.push(`| ${x.name} | ${x.speedup.toFixed(2)}x | ${x.ssim} | ${x.psnr} | ${x.sharp} | ${x.about} |`);
  if (r.combo) L.push(`| ${r.combo.name} | ${r.combo.speedup.toFixed(2)}x | ${r.combo.ssim} | | | combined |`);
  if (r.parallel) L.push('', 'parallel: ' + Object.entries(r.parallel).map(([k, v]) => `${k} → ${v} ms`).join(', '));
  L.push('', r.recommend.length ? `suggested: "render": { "savings": ${JSON.stringify(r.recommend)} }` : 'no saving was both faster and invisible');
  return L.join('\n');
}
