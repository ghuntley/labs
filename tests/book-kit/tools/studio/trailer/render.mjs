// Renders trailer shots into resumable chunks, preview strips and low-cost animatic clips.
import fs from 'node:fs';
import path from 'node:path';
import { mkdir, exists, readJSON, writeJSON, log, hash, fmtDur, autoJobs, memInfo, parseSize } from '../lib/util.mjs';
import { encoder, recordFrames } from '../lib/capture.mjs';
import { Session, pool } from '../lib/session.mjs';
import { select } from '../lib/shots.mjs';
import { clipTime, isGameCam } from '../shared/camera.mjs';
import { chunkShots, shotClock } from './timeline.mjs';
import { placeVoices, syncActions, asList } from './project.mjs';

const NOT_RENDERED = ['range', 'frames', 'spare', 'beats', 'bars', 'label', 'tags', 'note', 'say', 'group', 'pick', 'ref', 'weight', 'expect', 'motion'];

// Does the shot's duration affect what is drawn?
const timed = sh => (sh.cam && !isGameCam(sh.cam) && (typeof sh.cam === 'function' || !sh.cam.dur)) || (sh.speed !== undefined && typeof sh.speed !== 'number') || !!sh.each;

export function profile(P, kind = 'final', o = {}) {
  const d = P.doc.render || {}, fps = P.tl.fps;
  if (kind === 'draft') {
    const [w, h] = parseSize(o.size || d.draftSize, [480, 270]), every = Math.max(1, Math.round(fps / (o.draftFps || d.draftFps || 12)));
    return { kind, w, h, fps, every, tier: o.tier || d.draftTier || 'medium', crf: 20, preset: 'veryfast', savings: [], format: 'jpeg', chunk: 1e9 };
  }
  const [w, h] = o.size ? parseSize(o.size) : P.size;
  const sv = o.savings ?? d.savings ?? 'auto';
  return { kind, w, h, fps, every: 1, tier: o.tier || P.tier, crf: o.crf ?? d.crf ?? 12, preset: d.preset || 'veryfast', savings: sv === false || sv === 'none' ? [] : asList(typeof sv === 'string' ? sv.split(',') : sv), format: o.format || d.format || 'raw', chunk: o.chunk || d.chunk || 120, lead: d.lead, blur: d.blur || 0 };
}

// Everything needed to render each shot, with a key that changes only when its pixels would.
export async function shotJobs(P, prof, o = {}) {
  const voices = await placeVoices(P);
  let shots = [...P.tl.shots.values()].filter(s => s.range);
  if (o.only?.length || o.skip?.length) shots = select(shots.map(s => ({ ...s, tags: s.tags || [] })), o);
  return shots.map(sh => {
    const def = Object.fromEntries(Object.entries(sh).filter(([k]) => !NOT_RENDERED.includes(k)));
    if (def.actions) def.actions = def.actions.map(a => ({ ...a, ...(a.t !== undefined ? { t: P.tl.clock.span(a.t) } : {}) }));
    const actions = syncActions(P, sh, voices);
    const blur = prof.kind === 'final' ? sh.blur ?? prof.blur : 0;
    const { dur, id, ...rest } = def;
    const tier = sh.tier && prof.kind === 'final' ? sh.tier : prof.tier;
    const key = hash(rest, timed(sh) ? +dur.toFixed(3) : 0, actions, { w: prof.w, h: prof.h, fps: prof.fps, every: prof.every, tier, gfx: P.gfx, savings: prof.savings, blur, q: P.o.query }, o.anyRev || P.doc.render?.keep ? '' : P.git.stamp, P.adapterHash);
    return { id, def, actions, dur, range: sh.range, key, tier, blur, dir: P.path(path.join('clips', prof.kind, `${id}-${key}`)), sh };
  });
}

// Finished chunks of a shot.
export function chunksOf(dir) {
  if (!exists(dir)) return [];
  return fs.readdirSync(dir).filter(f => /^\d+-\d+\.json$/.test(f)).map(f => readJSON(path.join(dir, f), null)).filter(c => c && exists(path.join(dir, c.file))).map(c => ({ ...c, path: path.join(dir, c.file) })).sort((a, b) => a.from - b.from);
}
export function gaps([a, b], chunks) {
  const out = []; let at = a;
  for (const c of chunks) { if (c.to <= at) continue; if (c.from >= b) break; if (c.from > at) out.push([at, c.from]); at = Math.max(at, c.to); }
  if (at < b) out.push([at, b]);
  return out;
}
// The chunks covering [a, b) in order, each with the part used.
export function cover([a, b], chunks) {
  const out = []; let at = a;
  while (at < b) {
    const c = chunks.filter(c => c.from <= at && c.to > at).sort((x, y) => y.to - x.to)[0];
    if (!c) return null;
    const to = Math.min(b, c.to); out.push({ ...c, use: [at, to] }); at = to;
  }
  return out;
}
export const cuesOf = dir => { const c = chunksOf(dir).sort((x, y) => y.to - x.to)[0]; return c?.cues || readJSON(path.join(dir, 'cues.json'), null)?.cues || null; };

export function planChunks(jobs, prof) {
  const list = [];
  for (const j of jobs) for (const g of gaps(j.range, chunksOf(j.dir))) {
    // Neighbouring gaps of one shot stay together when the whole shot is cheap to redo.
    for (const c of chunkShots([{ id: j.id, range: g, whole: j.sh.whole }], { size: prof.chunk, min: Math.min(45, Math.floor(prof.chunk / 2)) })) list.push({ ...c, key: j.key, name: `${j.id}-${j.key}-${c.from}-${c.to}` });
  }
  return list;
}

const chunkFile = c => `${c.from}-${c.to}`;

// Renders consecutive chunks of one shot in a single page.
export async function renderRun(P, s, job, run, prof, { onFrames, onChunk, outDir } = {}) {
  const t0 = Date.now(), from = run[0].from, to = run.at(-1).to;
  const L = await s.load(job.def, { dur: job.dur, actions: job.actions, savings: prof.savings });
  const { mode, temporal } = await s.call('beginClip', { fps: prof.fps, frames: to, from, grab: job.def.grab, warm: job.def.warm ?? (prof.kind === 'draft' ? 0 : undefined) });
  const lead = prof.lead ?? (temporal ? 6 : 2);
  const map = shotClock({ ...job.sh, range: [0, to] }, prof.fps);
  const dir = mkdir(outDir || job.dir);
  for (const c of run) {
    const c0 = Date.now(), file = path.join(dir, chunkFile(c) + '.mp4');
    const enc = encoder(file, { fps: prof.fps / prof.every, crf: prof.crf, preset: prof.preset, width: prof.w, height: prof.h });
    let r;
    try {
      r = await recordFrames(s, enc, { from: c.from, to: c.to, mode, lead, format: prof.format, blur: job.blur, shutter: job.def.shutter, every: prof.every, batch: 15, onBatch: n => onFrames?.(n - (c.seen || 0), (c.seen = n)) });
      onFrames?.(c.to - c.from - (c.seen || 0));
      await enc.end();
    } catch (e) { enc.abort(); throw e; }
    const end = await s.call('endClip');
    const meta = { shot: job.id, key: job.key, from: c.from, to: c.to, file: path.basename(file), fps: prof.fps, every: prof.every, w: prof.w, h: prof.h, tier: job.tier, backend: end.backend, commit: P.git.commit,
      seconds: +((Date.now() - c0) / 1000).toFixed(1), msPerFrame: Math.round(r.renderMs / Math.max(1, enc.frames)), sendMs: Math.round(r.sendMs / Math.max(1, enc.frames)), loadMs: c === run[0] ? Date.now() - t0 - (Date.now() - c0) : 0,
      saved: end.saved, advanced: L.advanced, cam: end.cam, stats: { calls: end.stats.calls, tris: end.stats.tris, texMB: end.stats.texMB }, warnings: end.warnings, errors: s.take().errors.slice(0, 5),
      cues: end.cues, events: end.events.map(e => ({ e: e.e, t: +clipTime(map, e.g, prof.fps).toFixed(3) })) };
    writeJSON(path.join(dir, chunkFile(c) + '.json'), meta);
    await onChunk?.(c, meta, file);
  }
}

// Groups a shot's consecutive chunks so one page can render several.
export function runs(chunks, per = 2) {
  const out = [];
  for (const c of chunks) { const l = out.at(-1); if (l && l.length < per && l[0].shot === c.shot && l.at(-1).to === c.from) l.push(c); else out.push([c]); }
  return out;
}

export async function render(P, prof, o = {}) {
  const jobs = await shotJobs(P, prof, o);
  await P.releaseAudio();
  if (o.force) for (const j of jobs) fs.rmSync(j.dir, { recursive: true, force: true });
  const chunks = planChunks(jobs, prof), byId = new Map(jobs.map(j => [j.id, j]));
  const total = chunks.reduce((a, c) => a + c.to - c.from, 0), all = jobs.reduce((a, j) => a + j.range[1] - j.range[0], 0);
  if (!total) { log(`all ${all} frames already rendered in ${P.path('clips/' + prof.kind)}`); return { jobs, failed: [] }; }
  const stage = await P.stage();
  const parallel = o.jobs || P.doc.render?.jobs || (prof.kind === 'draft' ? autoJobs({ tier: prof.tier, pixels: prof.w * prof.h }) : Math.min(2, autoJobs({ tier: prof.tier, pixels: prof.w * prof.h })));
  // With one worker a whole shot goes through one page; with several, split for balance.
  const groups = runs(chunks, parallel === 1 || prof.kind === 'draft' ? 1e9 : o.per || 1);
  groups.sort((a, b) => (b.at(-1).to - b[0].from) - (a.at(-1).to - a[0].from));
  log(`${P.slug} ${prof.kind}: ${total} frames${all > total ? ` (${all - total} already done)` : ''} in ${chunks.length} chunks · ${prof.w}x${prof.h} @ ${+(prof.fps / prof.every).toFixed(2)} fps · ${prof.tier} · ${Math.min(parallel, groups.length)} parallel → ${P.path('clips/' + prof.kind)}`);
  const t0 = Date.now(); let done = 0, lastLog = t0;
  const progress = n => { done += n; if (Date.now() - lastLog > 30000 && done) { lastLog = Date.now(); const el = (Date.now() - t0) / 1000; log(`  ${done}/${total} frames, ${(el / done).toFixed(2)} s/frame, ~${fmtDur((el / done) * (total - done))} left`); } };
  const work = groups.map((g, i) => { const j = byId.get(g[0].shot); return { id: `${j.id}[${g[0].from}-${g.at(-1).to}]`, g, j, view: { tier: j.tier, w: prof.w, h: prof.h, dpr: 1, touch: false, query: stage.query(j.tier, j.def) } }; });
  const failed = [];
  await pool(stage, work, async (s, w) => {
    if (s.fellBack && o.strict) throw Object.assign(new Error('WebGPU fell back to WebGL'), { fatal: true });
    let mine = 0; const a = Date.now();
    try {
      await renderRun(P, s, w.j, w.g, prof, { onFrames: n => { mine += n; progress(n); }, onChunk: (c, m) => { for (const x of [...(m.warnings || []), ...(m.errors || [])].slice(0, 2)) log(`  ${w.id}: ${x}`); } });
    } catch (e) { done -= mine; for (const c of w.g) c.seen = 0; throw e; }
    const el = (Date.now() - t0) / 1000;
    log(`[${done}/${total}] ${w.id}  ${fmtDur((Date.now() - a) / 1000)}${done < total ? `  ~${fmtDur((el / Math.max(1, done)) * (total - done))} left` : ''}`);
    return true;
  }, { parallel, retries: o.retries ?? 2, reuse: prof.kind === 'draft' ? P.meta.reuse ?? 6 : 1, mode: 'trailer', memLimit: () => memInfo().avail < 1.2 * 2 ** 30, onFail: (w, e) => { failed.push({ id: w.id, error: e.message }); log(`${w.id} FAILED: ${e.message.slice(0, 500)}`); } });
  const secs = (Date.now() - t0) / 1000;
  log(`rendered ${done} frames in ${fmtDur(secs)} (${(secs / Math.max(1, done)).toFixed(2)} s/frame)`);
  return { jobs, failed, seconds: secs, frames: done };
}

// ------------------------------------------------------------------ previews
export async function preview(P, o = {}) {
  const [w, h] = parseSize(o.size, [480, 270]), n = o.n || 5;
  const prof = { ...profile(P, 'draft', { size: [w, h], tier: o.tier }), kind: 'preview' };
  const jobs = await shotJobs(P, prof, o);
  await P.releaseAudio();
  const out = mkdir(o.out ? path.resolve(o.out) : P.path('preview'));
  const stage = await P.stage();
  const rows = new Map(), todo = [];
  for (const j of jobs) {
    const [a, b] = o.full ? [0, Math.max(j.range[1], j.sh.frames)] : j.range;
    const picks = Array.from({ length: n }, (_, i) => Math.round(a + ((b - 1 - a) * i) / Math.max(1, n - 1)));
    const d = path.join(out, j.id), key = hash(j.key, picks), old = readJSON(path.join(d, 'info.json'), null);
    if (!o.force && old?.key === key) { rows.set(j.id, old); continue; }
    todo.push({ id: j.id, j, picks, d, key, view: { tier: j.tier, w, h, dpr: 1, touch: false, query: stage.query(j.tier, j.def) } });
  }
  if (todo.length) log(`previewing ${todo.length} shots at ${w}x${h} ${prof.tier}`);
  let k = 0;
  await pool(stage, todo, async (s, t) => {
    fs.rmSync(t.d, { recursive: true, force: true }); mkdir(t.d);
    const a = Date.now();
    await s.load(t.j.def, { dur: t.j.dur, actions: t.j.actions });
    const { temporal } = await s.call('beginClip', { fps: prof.fps, frames: t.picks.at(-1) + 1, warm: 0 });
    const files = [];
    for (const i of t.picks) { const f = path.join(t.d, `${String(i).padStart(4, '0')}.jpg`); fs.writeFileSync(f, await s.frame(i, { quality: 0.88, lead: temporal ? 2 : 0, converge: temporal ? 6 : 0 })); files.push(f); }
    const end = await s.call('endClip'), map = shotClock({ ...t.j.sh, range: [0, t.picks.at(-1) + 1] }, prof.fps);
    const info = { id: t.id, key: t.key, picks: t.picks, files: files.map(f => path.basename(f)), fps: prof.fps, warnings: end.warnings, errors: s.take().errors.slice(0, 3), cues: end.cues, events: end.events.map(e => ({ e: e.e, t: +clipTime(map, e.g, prof.fps).toFixed(2) })), cam: end.cam };
    writeJSON(path.join(t.d, 'info.json'), info);
    rows.set(t.id, info);
    log(`[${++k}/${todo.length}] ${t.id}  ${fmtDur((Date.now() - a) / 1000)}${info.warnings.length ? '  ' + info.warnings[0] : ''}`);
  }, { parallel: o.jobs || autoJobs({ tier: prof.tier, pixels: w * h }), retries: 1, reuse: P.meta.reuse ?? 6, mode: 'trailer', onFail: (t, e) => { rows.set(t.id, { id: t.id, failed: e.message }); log(`${t.id} FAILED: ${e.message.slice(0, 400)}`); } });
  const list = jobs.map(j => ({ ...rows.get(j.id), dir: path.join(out, j.id), sh: j.sh }));
  const { previewSheet } = await import('./review.mjs');
  const files = await previewSheet(list, path.join(out, 'preview.jpg'), { title: `${P.title} · preview`, subtitle: `${prof.tier} ${w}×${h} · ${P.git.commit || ''}`, cols: n });
  return { files, rows: list, failed: list.filter(r => r.failed) };
}

// Lists events and cues of shots without drawing.
export async function scout(P, o = {}) {
  const prof = { ...profile(P, 'draft', { size: [320, 180], tier: 'min' }) };
  const jobs = await shotJobs(P, prof, o);
  await P.releaseAudio();
  const stage = await P.stage(), out = [];
  const s = await new Session(stage, { tier: 'min', w: 320, h: 180, query: stage.query('min', jobs[0]?.def) }).open();
  try {
    for (const j of jobs) {
      const to = o.seconds ? Math.round(o.seconds * prof.fps) : j.range[1];
      try {
        const L = await s.load(j.def, { dur: j.dur, actions: j.actions });
        await s.call('beginClip', { fps: prof.fps, frames: to, warm: 0 });
        const end = await s.call('clipDry', to), map = shotClock({ ...j.sh, range: [0, to] }, prof.fps);
        out.push({ id: j.id, advanced: L.advanced, events: end.events.map(e => ({ e: e.e, t: +clipTime(map, e.g, prof.fps).toFixed(2) })), cues: end.cues, state: end.state, warnings: end.warnings });
      } catch (e) { out.push({ id: j.id, failed: e.message }); }
    }
  } finally { await s.close(); }
  return out;
}
