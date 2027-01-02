// Makes studio's capture faster for this game. Two things in studio (b70287fd) cost
// about half the time of a loop:
//  - clearing all storage of an origin also drops Chrome's compiled shaders, and a new
//    port each run means a new origin;
//  - every page shares one browser, and shots land on a different page each run.
// `patched` returns a private copy of studio with both worked around. Each patch is
// skipped when the code it looks for is gone, so a newer studio just runs as shipped.
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SELF = fileURLToPath(import.meta.url), ME = pathToFileURL(SELF).href;
const WORK = process.env.SC_WORK || '/tmp/snow-crash';

const PATCHES = {
  'lib/browser.mjs': [["storageTypes: 'all'", "storageTypes: 'local_storage,indexeddb,cookies,cache_storage,service_workers,file_systems'"]],
  'lib/server.mjs': [['export async function serve(', `import '${ME}';\nexport async function serve(`]],
  'lib/capture.mjs': [['export async function capture(target, out, o = {}) {', `import { lanes } from '${ME}';\nexport const capture = (target, out, o = {}) => lanes(captureHere, ${JSON.stringify('DIR')}, target, out, o);\nasync function captureHere(target, out, o = {}) {`]],
};

export function patched(dir) {
  const read = f => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return ''; } };
  const version = read('VERSION').trim();
  if (!version) return dir; // a checkout of studio is left alone
  const stamp = `${version}:${fs.statSync(SELF).mtimeMs}:${SELF}`, to = path.join(WORK, 'studio');
  try { if (fs.readFileSync(path.join(to, '.stamp'), 'utf8') === stamp) return to; } catch { /* not built yet */ }
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(dir, to, { recursive: true });
  for (const [f, list] of Object.entries(PATCHES)) {
    let src = read(f);
    for (const [a, b] of list) if (src.includes(a)) src = src.replace(a, () => b.replace('"DIR"', JSON.stringify(to)));
    if (src) fs.writeFileSync(path.join(to, f), src);
  }
  fs.writeFileSync(path.join(to, '.stamp'), stamp);
  return to;
}

// The same port every run, or any free one.
if (process.env.SC_LANES) {
  const listen = http.Server.prototype.listen;
  let next = +(process.env.SC_PORT || 18330);
  http.Server.prototype.listen = function (port, ...rest) {
    if (port !== 0) return listen.call(this, port, ...rest);
    const theirs = this.listeners('error');
    this.removeAllListeners('error');
    const back = () => { this.removeListener('error', retry); this.removeListener('listening', back); for (const f of theirs) this.on('error', f); };
    const retry = e => { back(); if (e.code === 'EADDRINUSE') listen.call(this, 0, ...rest); else this.emit('error', e); };
    this.once('error', retry); this.once('listening', back);
    return listen.call(this, next++, ...rest);
  };
}

const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const family = s => [].concat(s.tags || []).find(t => ['meta', 'interior', 'ride', 'water', 'night', 'day', 'exterior'].includes(t)) || [].concat(s.tags || [])[1] || '';
const cost = s => (s.tags?.includes('ride') ? 1.4 : 1);

// Splits a shot list into stable groups of related shots with similar cost.
export function split(shots, n) {
  const sorted = [...shots].sort((a, b) => family(a).localeCompare(family(b)) || String(a.scene).localeCompare(String(b.scene)));
  const total = sorted.reduce((t, s) => t + cost(s), 0), out = Array.from({ length: n }, () => []);
  let at = 0;
  for (const s of sorted) { out[Math.min(n - 1, Math.floor(((at + cost(s) / 2) / total) * n))].push(s.id); at += cost(s); }
  return out;
}

export async function lanes(here, dir, target, out, o) {
  const n = o.jobs || Math.max(1, Math.min(3, Math.floor(os.cpus().length / 2)));
  const doc = typeof target === 'string' && target.endsWith('.json') ? json(target) : null;
  const all = o.shots || doc?.shots;
  if (process.env.SC_LANE || n < 2 || !all || o.lock || o.discover || o.tag?.length || o.skip?.length || o.only?.some(k => k.includes('*'))) return here(target, out, o);
  const want = new Set(o.only?.length ? o.only : all.map(s => s.id));
  if (want.size < 6) return here(target, out, o);
  // A subset keeps each shot in its usual lane unless that leaves the lanes lopsided.
  let groups = split(all, n).map(g => g.filter(id => want.has(id)));
  if (Math.max(...groups.map(g => g.length)) > (want.size / n) * 1.4) groups = split(all.filter(s => want.has(s.id)), n);
  out = path.resolve(out); fs.mkdirSync(out, { recursive: true });
  const mf = path.join(out, 'manifest.json'), before = json(mf);
  const t0 = Date.now();
  const U = await import(pathToFileURL(path.join(dir, 'lib/util.mjs')).href);
  if (o.baseline || o.rev) {
    // Export the revision once and share it between lanes.
    const shared = path.join(U.worktree(path.resolve(o.root || U.findRepo()), o.rev || U.BASELINE, doc.game || 'snow-crash'), '..');
    for (let i = 0; i < n; i++) { const w = path.join(WORK, 'lanes', String(i), 'wt'); fs.mkdirSync(path.dirname(w), { recursive: true }); if (!fs.existsSync(w)) fs.symlinkSync(shared, w); }
  }
  const runs = await Promise.all(groups.map((ids, i) => {
    if (!ids.length) return null;
    const home = path.join(WORK, 'lanes', String(i)), tmp = path.join(home, 'out');
    fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    if (before) {
      const mine = before.shots.filter(s => ids.includes(s.id));
      for (const s of mine) for (const f of [s.file, s.motion?.strip, s.motion?.video]) if (f && fs.existsSync(path.join(out, f))) fs.copyFileSync(path.join(out, f), path.join(tmp, f));
      fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify({ ...before, shots: mine }));
    }
    const job = path.join(home, 'job.json');
    fs.writeFileSync(job, JSON.stringify({ dir, target: path.resolve(target), out: tmp, o: { ...o, only: ids, jobs: 1 } }));
    const env = { ...process.env, SC_LANE: '1', SC_PORT: String(18340 + i * 5), STUDIO_HOME: home };
    return new Promise(ok => spawn(process.execPath, [SELF, job], { env, stdio: 'inherit' }).on('close', () => ok({ tmp, ids, man: json(path.join(tmp, 'manifest.json')) })));
  }));
  const done = runs.filter(r => r?.man);
  if (done.length) {
    const by = new Map((before?.shots || []).map(s => [s.id, s]));
    for (const r of done) for (const s of r.man.shots) {
      if (!r.ids.includes(s.id) || !s.file) continue;
      for (const f of [s.file, s.motion?.strip, s.motion?.video]) if (f && fs.existsSync(path.join(r.tmp, f))) fs.copyFileSync(path.join(r.tmp, f), path.join(out, f));
      by.set(s.id, s);
    }
    const head = done.find(r => r.man.seconds !== undefined)?.man || done[0].man;
    fs.writeFileSync(mf, JSON.stringify({ ...before, ...head, seconds: Math.round((Date.now() - t0) / 1000), shots: all.map(s => by.get(s.id)).filter(Boolean) }, null, 1));
  }
  // Everything is cached now; this pass only picks up what a lane failed to capture.
  const quiet = process.env.STUDIO_QUIET; process.env.STUDIO_QUIET = '1';
  try { return await here(target, out, { ...o, force: false }); } finally { if (quiet === undefined) delete process.env.STUDIO_QUIET; else process.env.STUDIO_QUIET = quiet; }
}

if (process.argv[1] === SELF) {
  const j = json(process.argv[2]);
  // Not awaited here: capture.mjs imports this module.
  import(pathToFileURL(path.join(j.dir, 'lib/capture.mjs')).href).then(m => m.capture(j.target, j.out, j.o))
    .then(() => process.exit(0), e => { console.error(e); process.exit(1); });
}
