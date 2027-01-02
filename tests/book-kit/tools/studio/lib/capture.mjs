// Captures a shot list from one checkout.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { mkdir, exists, readJSON, writeJSON, writeAtomic, log, gitInfo, resolveRoot, findRepo, autoJobs, memInfo, fmtDur, fmtNum, hash, dirBytes, fail, TIERS, ffmpeg, WORK, round } from './util.mjs';
import { resolveTarget, normalise, select, viewportFor, shotKey } from './shots.mjs';
import { openStage, pool, Session } from './session.mjs';
import { imageSize, tile, encode, decode } from './image.mjs';
import { diff } from './metrics.mjs';

// Does a shot look different depending on what the page rendered before it?
// Many games leak state between scenes; for those every shot gets a fresh page.
export async function leakCheck(stage, shots, { tier = 'high', key, samples = 3 } = {}) {
  const file = path.join(WORK, 'leaks.json'), memo = readJSON(file, {});
  if (key && memo[key]) return memo[key];
  const q0 = shots[0]?.query, d0 = shots[0]?.demo;
  const plain = shots.filter(s => !s.device && !s.size && s.query === q0 && s.demo === d0);
  if (plain.length < 2) return { leaks: false, worst: 0 };
  const pick = Array.from({ length: Math.min(samples, plain.length) }, (_, i) => ({ ...plain[Math.floor((i * plain.length) / Math.min(samples, plain.length))], motion: null, hud: false }));
  const shoot = async order => {
    const s = await new Session(stage, { tier, w: 384, h: 216, query: stage.query(tier, pick[0]) }).open(), out = {};
    try { for (const sh of order) { await s.load(sh); out[sh.id] = await decode((await s.still({ settle: s.info.temporal ? 8 : 2, grab: 'canvas' })).image, { width: 192, height: 108 }); } } finally { await s.close(); }
    return out;
  };
  let res;
  try {
    const [a, b] = await Promise.all([shoot(pick), shoot([...pick].reverse())]);
    const d = pick.map(sh => ({ id: sh.id, ...diff(a[sh.id], b[sh.id]) })).sort((x, y) => y.mae - x.mae);
    res = { leaks: d[0].mae > 1.5 || d.some(x => x.ssim < 0.97), worst: d[0].mae, shot: d[0].id };
  } catch (e) { return { leaks: false, worst: 0, error: e.message }; }
  if (key) writeJSON(file, { ...readJSON(file, {}), [key]: res });
  return res;
}

export const normGfx = g => ({ gl: 'webgl', webgl: 'webgl', webgl2: 'webgl', gpu: 'webgpu', webgpu: 'webgpu', auto: 'auto' }[g || 'webgl'] || fail(`unknown backend ${g} (webgl, webgpu, auto)`));

export async function stageFor(target, o = {}) {
  const repo = o.root ? path.resolve(o.root) : findRepo();
  const T = await resolveTarget(target, repo, o);
  const R = resolveRoot(o, T.slug);
  if (!T.meta.path && !exists(path.join(R.root, 'games', T.slug))) fail(`games/${T.slug} not found in ${R.root}`);
  const git = gitInfo(R.root, T.slug);
  const stage = await openStage({ ...R, slug: T.slug, adapter: T.adapter, meta: T.meta, gfx: normGfx(o.gfx), gl: o.gl, commit: git.commit, timeout: o.timeout || 600, verbose: o.verbose, query: o.query, env: o.env, args: o.chromeArgs });
  return { ...T, ...R, git, stage };
}

// Pipes frames into an H.264 file.
export function encoder(file, { fps = 60, crf = 16, preset = 'veryfast', width, height, scale, pix = 'yuv420p' } = {}) {
  let p = null, done = null, err = '', n = 0, kind;
  const tmp = file.replace(/\.mp4$/, '') + `.part${process.pid}.mp4`;
  const startEnc = h => {
    kind = h['x-jpeg'] ? 'jpeg' : 'raw';
    const vf = [];
    if (h['x-flip'] === '1') vf.push('vflip');
    const W = width || +h['x-w'], H = height || +h['x-h'];
    if (scale) vf.push(`scale=${scale[0]}:${scale[1]}:flags=lanczos:out_color_matrix=bt709:out_range=tv`);
    else vf.push(`scale=${W && H ? `${W}:${H}:` : 'trunc(iw/2)*2:trunc(ih/2)*2:'}flags=lanczos+accurate_rnd+full_chroma_int:out_color_matrix=bt709:out_range=tv`);
    vf.push(`format=${pix}`);
    const input = kind === 'jpeg' ? ['-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', 'pipe:0'] : ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${h['x-w']}x${h['x-h']}`, '-framerate', String(fps), '-i', 'pipe:0'];
    p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...input, '-vf', vf.join(','), '-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-g', String(Math.round(fps)), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-r', String(fps), '-movflags', '+faststart', tmp], { stdio: ['pipe', 'ignore', 'pipe'] });
    p.stderr.on('data', d => (err += d)); p.stdin.on('error', () => {});
    done = new Promise((ok, no) => { p.on('error', no); p.on('close', c => (c ? no(new Error('ffmpeg: ' + err.slice(-1500))) : ok())); }); done.catch(() => {});
  };
  return {
    get frames() { return n; },
    async write(buf, h = { 'x-jpeg': '1' }) {
      if (!p) startEnc(h);
      if (p.exitCode !== null) await done;
      n++;
      if (!p.stdin.write(buf)) await Promise.race([new Promise(r => p.stdin.once('drain', r)), done]);
    },
    async end() { if (!p) throw new Error('no frames were rendered'); p.stdin.end(); await done; fs.renameSync(tmp, file); return file; },
    abort() { if (p) { p.kill('SIGKILL'); } fs.rmSync(tmp, { force: true }); },
  };
}

// Renders frames [from, to) of the begun clip into an encoder.
export async function recordFrames(s, enc, { from = 0, to, mode, lead = 0, format = 'raw', blur = 0, shutter, batch = 30, onBatch, stepFps, every = 1 }) {
  let renderMs = 0, sendMs = 0;
  if (mode === 'page') {
    for (let i = from; i < to; i += every) {
      const t0 = Date.now(); await s.call('frameAt', i, { lead, stepFps }); const img = await s.screenshot({ quality: 0.95 }); renderMs += Date.now() - t0;
      await enc.write(img, { 'x-jpeg': '1' });
      if (((i - from) / every + 1) % batch === 0) onBatch?.(i + every - from);
    }
    return { renderMs, sendMs };
  }
  const sink = s.stage.server.sink((b, h) => enc.write(b, h));
  try {
    const span = batch * every;
    for (let i = from; i < to; i += span) {
      const r = await s.callT(Math.max(s.stage.timeout, batch * 60000), 'clipRun', { from: i, to: Math.min(to, i + span), sink: sink.url, lead, format, blur, shutter, stepFps, every });
      renderMs += r.renderMs; sendMs += r.sendMs; onBatch?.(Math.min(to, i + span) - from);
    }
  } finally { sink.close(); }
  return { renderMs, sendMs };
}

async function motion(s, shot, out) {
  const M = shot.motion, fps = M.fps || 30, n = Math.max(2, Math.round(M.dur * fps)), k = Math.max(2, Math.min(M.frames || 6, n));
  const picks = Array.from({ length: k }, (_, i) => Math.round((i * (n - 1)) / (k - 1)));
  const { mode } = await s.call('beginClip', { fps, frames: n, grab: shot.grab });
  const res = { dur: M.dur, frames: k };
  let imgs = [];
  if (M.video) {
    const file = path.join(out, `${shot.id}.mp4`), enc = encoder(file, { fps, crf: 18 });
    try { await recordFrames(s, enc, { to: n, mode }); await enc.end(); } catch (e) { enc.abort(); throw e; }
    res.video = path.basename(file);
    const tmp = fs.mkdtempSync(path.join(mkdir(WORK), 'strip-'));
    await ffmpeg(['-i', file, '-vf', `select='${picks.map(i => `eq(n\\,${i})`).join('+')}'`, '-fps_mode', 'passthrough', '-q:v', '3', path.join(tmp, '%03d.jpg')]);
    imgs = fs.readdirSync(tmp).sort().map(f => fs.readFileSync(path.join(tmp, f))); fs.rmSync(tmp, { recursive: true });
  } else for (const i of picks) imgs.push(await s.frame(i, { quality: 0.9, lead: s.info.temporal ? 3 : 0 }));
  const [w, h] = await imageSize(imgs[0]);
  const cols = M.cols || (w < h ? k : k > 4 ? Math.ceil(k / 2) : k);
  await encode(await tile(imgs, { cols, cell: Math.min(w, w < h ? 270 : 640) }), path.join(out, `${shot.id}.strip.jpg`));
  res.strip = `${shot.id}.strip.jpg`;
  return res;
}

export async function capture(target, out, o = {}) {
  if (!out) fail('usage: studio capture <shots.json> <outdir> [options]');
  const tier = o.tier || 'high'; if (!TIERS.includes(tier)) fail(`unknown tier ${tier} (${TIERS.join(', ')})`);
  const X = await stageFor(target, o), { stage } = X;
  try {
    let doc = X.doc;
    if (o.shots) doc = { ...(doc || {}), shots: o.shots };
    if (!doc && o.discover) doc = { shots: await o.discover(stage, X) };
    if (!doc?.shots?.length) fail('no shots to capture');
    const all = normalise(doc, { hud: o.hud }), shots = select(all, o);
    out = mkdir(path.resolve(out));
    const ext = o.format === 'png' ? 'png' : 'jpg', type = ext === 'png' ? 'image/png' : 'image/jpeg';
    const mf = path.join(out, 'manifest.json'), old = readJSON(mf, null);
    const adapterHash = X.adapter ? hash(...fs.readdirSync(path.dirname(X.adapter)).filter(f => /\.m?js$/.test(f) && (f === path.basename(X.adapter) || !/shots|test|trailer/.test(f))).slice(0, 20).map(f => fs.readFileSync(path.join(path.dirname(X.adapter), f)))) : 'generic';
    const prev = new Map((old?.game === X.slug ? old.shots : []).map(s => [s.id, s]));
    const entries = new Map();
    const manifest = { game: X.slug, title: doc.title || X.meta.title || old?.title || X.slug, root: X.root, commit: X.git.commit, dirty: X.git.dirty, baseline: X.baseline, tier, gfx: stage.gfx, size: o.size || [1280, 720], adapter: X.adapter, list: X.listFile, created: new Date().toISOString(), info: old?.info, download: old?.download, shots: [] };
    const save = () => { manifest.shots = all.map(s => entries.get(s.id) || prev.get(s.id)).filter(Boolean); writeJSON(mf, manifest); };
    const jobs = [];
    for (const s of shots) {
      if (o.motion && !s.motion) s.motion = { dur: 2, frames: 6, ...(o.video ? { video: true } : {}) };
      else if (o.video && s.motion) s.motion.video = true;
      const locked = o.lock?.get(s.id)?.cam;
      if (locked?.look && s.lock !== false && s.cam?.face === undefined && !s.motion) s.cam = { ...locked };
      const v = viewportFor(s, o), t = (o.forceTier ? tier : s.tier) || tier;
      const view = { ...v, tier: t, query: stage.query(t, s) };
      const key = shotKey(s, [X.git.stamp, adapterHash, view, stage.gfx, ext, o.settle ?? doc.settle]);
      const meta = { id: s.id, label: s.label, tags: s.tags, group: s.group, pick: s.pick, ref: s.ref, expect: s.expect, note: s.note, hud: s.hud, device: s.device };
      const p = prev.get(s.id);
      if (!o.force && p && p.key === key && p.file && exists(path.join(out, p.file))) { entries.set(s.id, { ...p, ...meta }); continue; }
      jobs.push({ id: s.id, shot: s, view, key, meta });
    }
    // Keep shots that share a page setup together.
    const order = [...new Set(jobs.map(j => Session.key(j.view)))];
    jobs.sort((a, b) => order.indexOf(Session.key(a.view)) - order.indexOf(Session.key(b.view)));
    const [W, H] = manifest.size;
    const parallel = o.jobs || autoJobs({ tier, pixels: W * H });
    log(`${X.slug} @ ${X.git.commit || X.root}${X.git.dirty ? '+' : ''}${X.baseline ? ' (baseline)' : ''} · ${tier} · ${W}x${H} · ${stage.gfx} · ${jobs.length} to capture${shots.length > jobs.length ? `, ${shots.length - jobs.length} unchanged` : ''} · ${Math.min(parallel, jobs.length) || 0} parallel${X.adapter ? '' : ' · generic adapter'}`);
    let reuse = o.reuse;
    if (reuse === undefined && jobs.length && X.meta.reuse === undefined && o.isolate !== false) {
      const L = await leakCheck(stage, all, { tier, key: hash(X.slug, adapterHash, X.baseline ? 'base' : 'work', stage.gfx) });
      if (L.leaks) { reuse = 1; log(`shots in this game depend on what was rendered before (${L.shot} differs by ${L.worst.toFixed(1)}); using a fresh page per shot. --reuse 8 overrides.`); }
    }
    manifest.isolated = reuse === 1 || undefined;
    const t0 = Date.now(); let done = 0, boot = 0, warned = false; const files = new Map();
    const onInt = () => { save(); process.exit(130); }; process.once('SIGINT', onInt);
    await pool(stage, jobs, async (s, j) => {
      if (s.fellBack && !warned) { warned = true; if (o.strict) fail('WebGPU was requested but the game fell back to WebGL'); log('warning: WebGPU requested but the game is running on WebGL'); }
      manifest.info = { backend: s.info.backend, engine: s.info.engine, three: s.info.three, gpu: s.info.gpu, tier: s.info.tier };
      if (!doc.title && !X.meta.title && s.info.title) manifest.title = s.info.title;
      const a = Date.now();
      const L = await s.load(j.shot);
      const r = await s.still({ type, quality: o.quality || 0.93, settle: o.settle, listSettle: doc.settle, grab: o.grab });
      const file = `${j.id}.${ext}`;
      writeAtomic(path.join(out, file), r.image);
      const [width, height] = await imageSize(r.image);
      const mo = j.shot.motion ? await motion(s, j.shot, out) : undefined;
      const logs = s.take();
      for (const [f, b] of s.files) files.set(f, b);
      boot = Math.max(boot, s.bootBytes);
      const e = { ...j.meta, key: j.key, file, retries: s.attempt || undefined, width, height, tier: j.view.tier, backend: r.backend, ms: Date.now() - a, loadMs: L.loadMs, frameMs: r.frameMs, settled: r.settled, cam: r.cam, camMode: r.camMode || undefined, stats: r.stats, state: r.state, download: { bytes: s.bytes - s.mark, total: s.bytes }, motion: mo, errors: logs.errors, warnings: [...r.warnings, ...logs.missing, ...logs.warnings].slice(0, 20) };
      entries.set(j.id, e); save(); done++;
      const eta = ((Date.now() - t0) / done) * (jobs.length - done) / 1000;
      log(`[${done}/${jobs.length}] ${j.id}  ${fmtDur(e.ms / 1000)}  ${r.stats.calls} calls ${fmtNum(r.stats.tris)} tris ${Math.round(r.stats.texMB)}MB${e.errors.length ? `  ! ${e.errors[0].slice(0, 100)}` : ''}${r.warnings.length ? `  (${r.warnings[0]})` : ''}${jobs.length - done > 2 ? `  ~${fmtDur(eta)} left` : ''}`);
      return e;
    }, { parallel, retries: o.retries ?? 2, reuse, memLimit: () => memInfo().avail < 1.5 * 2 ** 30,
      onFail: (j, err, r) => { done++; log(`[${done}/${jobs.length}] ${j.id}  FAILED: ${err.message.slice(0, 400)}${r.errors?.length ? ` | ${r.errors[0]}` : ''}`); entries.set(j.id, { ...j.meta, key: j.key, failed: err.message.slice(0, 1000), errors: r.errors || [] }); save(); } });
    process.removeListener('SIGINT', onInt);
    if (jobs.length) {
      const total = [...files.values()].reduce((a, b) => a + b, 0), gdir = path.join(X.root, 'games', X.slug);
      manifest.download = { totalMB: round(total / 1e6, 2), bootMB: round(boot / 1e6, 2), gameMB: exists(gdir) ? round(dirBytes(gdir) / 1e6, 2) : undefined };
      manifest.seconds = Math.round((Date.now() - t0) / 1000);
    }
    save();
    return { manifest, out, failed: manifest.shots.filter(s => s.failed && shots.some(x => x.id === s.id)) };
  } finally { await stage.close(); }
}
