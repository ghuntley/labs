// Optional render farm over a shared folder. Idle machines pull chunks and drop results back.
//   <farm>/<job>/job.json        what to render
//   <farm>/<job>/src.tar         adapter and helpers
//   <farm>/<job>/out/<n>.mp4     finished chunk, then <n>.json
//   <farm>/workers/<name>.json   heartbeat and current claim
//   <farm>/STOP, <farm>/<job>/CANCEL
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mkdir, exists, readJSON, writeJSON, writeAtomic, copyAtomic, log, sleep, run, sh, findRepo, worktree, fail, fmtDur, packFns, hash, WORK, slugify, HOME } from '../lib/util.mjs';
import { openStage, Session } from '../lib/session.mjs';
import { shotJobs, planChunks, renderRun, runs } from './render.mjs';

const STALE = 180000, BEAT = 30000;
const ls = d => { try { return fs.readdirSync(d); } catch { return []; } };
// Packed functions travel on to the page untouched; only a speed function is needed here.
const unpack = s => { if (s.sh.speed?.__fn) s.sh.speed = (0, eval)(`(${s.sh.speed.__fn})`); return s; };

export async function submit(P, prof, farm, o = {}) {
  if (!farm) fail('--farm <folder> is required');
  farm = mkdir(path.resolve(farm));
  if (P.git.dirty && !o.allowDirty) fail(`games/${P.slug} has uncommitted changes; commit and push them so other machines render the same thing`);
  const sha = P.git.commit && sh('git', ['-C', P.root, 'rev-parse', 'HEAD']) || readJSON(path.join(P.root, '.studio-rev'), {}).commit;
  if (!sha) fail('the farm needs a git checkout');
  const branch = sh('git', ['-C', P.repo, 'rev-parse', '--abbrev-ref', 'HEAD']);
  if (!o.allowDirty && !sh('git', ['-C', P.repo, 'branch', '-r', '--contains', sha])) fail(`commit ${sha.slice(0, 10)} is not on any remote branch; push it first`);
  const jobs = await shotJobs(P, prof, o);
  await P.releaseAudio();
  const fprof = { ...prof, chunk: o.chunk || Math.max(prof.chunk, 150) };
  const chunks = planChunks(jobs, fprof);
  if (!chunks.length) { log('nothing left to render'); return null; }
  const name = slugify(o.name || `${P.slug}-${hash(chunks.map(c => c.name))}`);
  const dir = path.join(farm, name);
  if (exists(path.join(dir, 'job.json'))) { log(`job ${name} is already queued`); return { name, dir }; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'farm-src-'));
  if (P.adapter) {
    const ad = path.dirname(P.adapter);
    for (const f of ls(ad)) { const s = path.join(ad, f); if (/\.(m?js|json|css)$/.test(f) && fs.statSync(s).size < 2e6) fs.copyFileSync(s, path.join(tmp, f)); }
  }
  mkdir(path.join(dir, 'out'));
  await run('tar', ['-cf', tmp + '.tar', '-C', tmp, '.']); copyAtomic(tmp + '.tar', path.join(dir, 'src.tar'));
  fs.rmSync(tmp, { recursive: true }); fs.rmSync(tmp + '.tar');
  const used = new Set(chunks.map(c => c.shot));
  const units = runs(chunks, 1).map((g, i) => ({ n: String(i).padStart(3, '0'), shot: g[0].shot, chunks: g.map(({ from, to }) => ({ from, to })) }));
  units.sort((a, b) => (b.chunks.at(-1).to - b.chunks[0].from) - (a.chunks.at(-1).to - a.chunks[0].from));
  const job = { name, slug: P.slug, sha, branch, gfx: P.gfx, query: P.o.query, baseline: P.baseline, meta: P.meta, adapter: P.adapter && path.basename(P.adapter), prof: fprof, created: new Date().toISOString(), studio: exists(path.join(HOME, 'VERSION')) ? fs.readFileSync(path.join(HOME, 'VERSION'), 'utf8').trim() : undefined,
    shots: Object.fromEntries(jobs.filter(j => used.has(j.id)).map(j => [j.id, packFns({ id: j.id, def: j.def, actions: j.actions, dur: j.dur, key: j.key, tier: j.tier, blur: j.blur, sh: { speed: j.def.speed, dur: j.dur, frames: j.sh.frames } })])), units };
  writeJSON(path.join(dir, 'job.json'), job);
  writeJSON(P.path('farm.json'), { farm, jobs: [...new Set([...(readJSON(P.path('farm.json'), {}).jobs || []), name])] });
  log(`queued ${name}: ${units.length} pieces, ${chunks.reduce((a, c) => a + c.to - c.from, 0)} frames in ${dir}`);
  log(`helpers run: studio trailer work ${farm}`);
  return { name, dir, job };
}

const workers = farm => ls(path.join(farm, 'workers')).filter(f => f.endsWith('.json')).map(f => ({ name: f.slice(0, -5), ...readJSON(path.join(farm, 'workers', f), {}) })).filter(w => Date.now() - (w.t || 0) < STALE);

export function status(farm, name) {
  const dir = path.join(farm, name), job = readJSON(path.join(dir, 'job.json'), null);
  if (!job) return null;
  const have = new Set(ls(path.join(dir, 'out')));
  const busy = new Map(workers(farm).filter(w => w.job === name && w.unit).map(w => [w.unit, w.name]));
  const st = { name, total: job.units.length, done: 0, failed: [], busy: [], open: [], cancelled: exists(path.join(dir, 'CANCEL')) };
  for (const u of job.units) {
    if (have.has(u.n + '.json')) st.done++;
    else if (have.has(u.n + '.fail')) st.failed.push({ unit: u.n, shot: u.shot, error: fs.readFileSync(path.join(dir, 'out', u.n + '.fail'), 'utf8').slice(0, 300) });
    else if (busy.has(u.n)) st.busy.push(`${u.shot}@${busy.get(u.n)}`);
    else st.open.push(u);
  }
  return { ...st, job };
}

// Copies finished chunks into the local work folder.
export async function pull(P, { wait = false, every = 15000, max = 6 * 3600 } = {}) {
  const F = readJSON(P.path('farm.json'), null); if (!F) fail('nothing was submitted from this work folder');
  const t0 = Date.now(); let got = 0, last = '';
  for (;;) {
    let pending = 0; const failed = [];
    for (const name of F.jobs) {
      const st = status(F.farm, name); if (!st) continue;
      for (const u of st.job.units) {
        const s = st.job.shots[u.shot], c = u.chunks[0], dir = P.path(path.join('clips', st.job.prof.kind, `${s.id}-${s.key}`)), base = `${c.from}-${c.to}`;
        const remote = path.join(F.farm, name, 'out', u.n);
        if (exists(path.join(dir, base + '.json')) || !exists(remote + '.json')) continue;
        copyAtomic(remote + '.mp4', path.join(dir, base + '.mp4')); copyAtomic(remote + '.json', path.join(dir, base + '.json')); got++;
      }
      failed.push(...st.failed);
      if (!st.cancelled) pending += st.open.length + st.busy.length;
      const line = `${name}: ${st.done}/${st.total} done${st.busy.length ? `, rendering ${st.busy.join(', ')}` : ''}${st.failed.length ? `, ${st.failed.length} failed` : ''}`;
      if (line !== last) { log(line); last = line; }
    }
    if (!wait || !pending || (Date.now() - t0) / 1000 > max) { for (const f of failed) log(`  ${f.shot} failed: ${f.error}`); return { got, pending, failed }; }
    await sleep(every);
  }
}

export async function work(farm, o = {}) {
  if (!farm) fail('usage: studio trailer work <farm folder> [--name w1] [--idle 600]');
  farm = path.resolve(farm);
  const name = slugify(o.name || `${os.hostname()}-${process.pid}`), me = path.join(mkdir(path.join(farm, 'workers')), name + '.json');
  const repo = o.root ? path.resolve(o.root) : findRepo(), tmp = mkdir(path.join(WORK, 'farm', name));
  let state = { state: 'idle' }, idle = Date.now(), count = 0;
  const beat = () => { try { writeAtomic(me, JSON.stringify({ ...state, t: Date.now(), done: count })); } catch {} };
  const timer = setInterval(beat, o.beat || BEAT); beat();
  const stopped = () => exists(path.join(farm, 'STOP'));
  const broken = new Set();
  log(`${name} watching ${farm}`);
  try {
    while (!stopped() && (Date.now() - idle) / 1000 < (o.idle ?? 900)) {
      let did = false;
      for (const j of ls(farm).sort()) {
        if (j === 'workers' || broken.has(j) || stopped()) continue;
        const st = status(farm, j); if (!st || st.cancelled || !st.open.length) continue;
        const J = st.job, dir = path.join(farm, j);
        // Spread workers so two rarely reach for the same piece.
        const u = st.open[o.spread === false ? 0 : Math.floor(Math.random() * Math.min(3, st.open.length))];
        state = { state: 'claiming', job: j, unit: u.n, since: Date.now() }; beat();
        await sleep(o.settle ?? 1500);
        const rival = workers(farm).find(w => w.name !== name && w.job === j && w.unit === u.n && (w.since < state.since || (w.since === state.since && w.name < name)));
        if (rival || exists(path.join(dir, 'out', u.n + '.json'))) { state = { state: 'idle' }; beat(); did = true; continue; }
        let root;
        try {
          if (sh('git', ['-C', repo, 'cat-file', '-e', J.sha + '^{commit}']) === null && J.branch) sh('git', ['-C', repo, 'fetch', '-q', 'origin', J.branch]);
          root = worktree(repo, J.sha, J.slug);
        } catch (e) { log(`cannot get ${J.sha} for ${j}: ${e.message}`); broken.add(j); state = { state: 'idle' }; beat(); continue; }
        const src = path.join(tmp, j, 'src');
        if (!exists(src)) { mkdir(src); await run('tar', ['-xf', path.join(dir, 'src.tar'), '-C', src]); }
        state.state = 'rendering'; state.shot = u.shot; beat();
        const shot = unpack(J.shots[u.shot]), t0 = Date.now();
        log(`${j}/${u.n} ${u.shot} [${u.chunks[0].from}-${u.chunks[0].to}]`);
        const stage = await openStage({ root, slug: J.slug, adapter: J.adapter ? path.join(src, J.adapter) : null, meta: J.meta, gfx: J.gfx, baseline: J.baseline, commit: J.sha.slice(0, 10), timeout: 900, query: J.query });
        const P = { git: { commit: J.sha.slice(0, 10) } };
        let err = null;
        for (let k = 0; k < 3; k++) {
          const s = new Session(stage, { tier: shot.tier, w: J.prof.w, h: J.prof.h, mode: 'trailer', query: stage.query(shot.tier, shot.def) });
          const watch = setInterval(() => { if (stopped() || exists(path.join(dir, 'CANCEL'))) s.close(); }, 15000);
          try {
            await s.open();
            await renderRun(P, s, shot, u.chunks.map(c => ({ ...c })), J.prof, { outDir: path.join(tmp, j, 'out'), onChunk: (c, meta, file) => { copyAtomic(file, path.join(dir, 'out', u.n + '.mp4')); writeJSON(path.join(dir, 'out', u.n + '.json'), { ...meta, worker: name }); fs.rmSync(file, { force: true }); } });
            err = null; break;
          } catch (e) { err = e; if (e.fatal || stopped() || exists(path.join(dir, 'CANCEL'))) break; log(`  retry: ${e.message.slice(0, 200)}`); } finally { clearInterval(watch); await s.close(); }
        }
        await stage.close();
        if (err && !stopped() && !exists(path.join(dir, 'CANCEL'))) { writeAtomic(path.join(dir, 'out', u.n + '.fail'), err.message); log(`  failed: ${err.message.slice(0, 300)}`); }
        else if (!err) { count++; log(`  done in ${fmtDur((Date.now() - t0) / 1000)}`); }
        state = { state: 'idle' }; beat(); did = true; idle = Date.now();
        break;
      }
      if (!did) { if (o.once) break; await sleep(o.poll || 10000); }
    }
  } finally { clearInterval(timer); fs.rmSync(me, { force: true }); fs.rmSync(tmp, { recursive: true, force: true }); }
  log(`${name} stopped after ${count} pieces`);
  return count;
}
