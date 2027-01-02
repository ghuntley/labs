// Captures the fixed shot list through adapter.mjs. Reads the same shots.json as the kit's studio.
// For day-to-day work use loop.mjs, which keeps browsers warm and compares the result.
//   node tests/recursion/v2/capture.mjs <outdir> [--shots file] [--root checkout] [--tier high]
//        [--size 1280x720] [--only a,b] [--gfx webgl|webgpu] [--jobs N] [--format jpg|png] [--force]
//        [--motion] [--frames N] [--scale 0.5] [--query k=v]
//   node tests/recursion/v2/capture.mjs <outdir> --survey [--every N] [--size 480x270] [--tier medium]
// --only takes shot ids, tags or areas.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { HERE, REPO, arg, flag, isMain } from './lib.mjs';
import { serve, launch } from './browser.mjs';

const DEVICES = { phone: '390x844', 'phone-landscape': '844x390', tablet: '820x1180', 'tablet-landscape': '1180x820', desktop: '1280x720' };
export const defaultJobs = () => Math.max(1, Math.min(6, Math.ceil(os.availableParallelism() * 0.75)));

const git = (root, ...a) => { try { return execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
// Changes whenever anything the game serves, or the adapter, changes.
export function fingerprint(root) {
  const h = crypto.createHash('sha1');
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f); else { const s = fs.statSync(f); h.update(`${f}:${s.size}:${s.mtimeMs};`); }
    }
  };
  walk(path.join(root, 'games/recursion')); h.update(fs.readFileSync(path.join(HERE, 'adapter.mjs')));
  return h.digest('hex').slice(0, 12);
}

// Runs in the page.
async function install() {
  const base = new URL('./', location.href).href;
  const ctx = { T: window.__TRAILER__, slug: 'recursion', import: p => import(new URL(p, base).href), sleep: ms => new Promise(r => setTimeout(r, ms)) };
  const A = (await import('/__studio/game/adapter.mjs')).default(ctx);
  await A.init(ctx);
  const rig = c => (!c || c === 'game' ? A.camera(null) : A.nativeCamera(c.native || c)) || null;
  // Advances `n` frames and draws the last, then holds still for as many more as the renderer needs.
  const still = (o, n, frames) => {
    const want = Math.max(1, frames || A.local.frames()), own = A.local.settles();
    for (let i = 0; i < n - 1; i++) A.step(1 / 60, { speed: 1, draw: false }, ctx);
    A.step(1 / 60, { speed: 1, draw: true }, ctx);
    const stats = A.local.stats();
    if (!own) for (let i = 1; i < want; i++) A.step(0, { speed: 1, draw: true }, ctx);
    return { stats, data: A.local.grab({ ...o, settle: own ? want - 1 : 0 }) };
  };
  window.__CAP__ = {
    scenes: () => A.scenes(),
    scale: k => A.local.scale(k),
    async shoot(s, type, frames) {
      const t0 = performance.now(), o = { type, quality: 0.92 };
      // The same order and timing as studio, so both tools give the same frame.
      await A.load(s, ctx); await A.settle?.(ctx);
      A.step(1 / 60, { speed: 1, draw: false }, ctx);
      if (s.at) A.skip(s.at, ctx);
      await A.settle?.(ctx);
      const pose = rig(s.cam);
      await A.local.prepare();
      const t1 = performance.now(), f = still(o, 2, frames), data = await f.data;
      const r = { data, stats: f.stats, state: A.state(ctx), cam: pose || null, ms: Math.round(performance.now() - t0), loadMs: Math.round(t1 - t0), frameMs: Math.round(performance.now() - t1) };
      if (s.clip) {
        const { dur = 2, frames: k = 6 } = s.clip; r.clip = [];
        for (let i = 0; i < k; i++) { A.skip(Math.max(0, dur / k - 1 / 60), ctx); r.clip.push(await still(o, 1, Math.min(4, frames || A.local.frames())).data); }
      }
      return r;
    },
  };
}

const bytes = d => Buffer.from(d.slice(d.indexOf(',') + 1), 'base64');

// Browsers and pages that can outlive one capture. Each worker has its own browser, and so its own GPU process.
export class Capturer {
  constructor() { this.workers = []; this.servers = new Map(); }
  server(root) { if (!this.servers.has(root)) this.servers.set(root, serve(root)); return this.servers.get(root); }
  async worker(i, gfx) {
    const w = this.workers[i];
    if (w && w.gfx === gfx && w.browser.isConnected()) return w;
    await w?.browser.close().catch(() => {});
    return (this.workers[i] = { gfx, browser: await launch(gfx), page: null, key: '', used: 0, seen: new Set() });
  }
  async page(w, { root, gfx, query, print }, size, tier) {
    const key = [root, gfx, query, print, tier].join('|'), [width, height] = size.split('x').map(Number);
    if (w.page && w.key === key && w.used < 40) {
      if (w.size !== size) {
        await w.page.setViewportSize({ width, height });
        w.size = size;
      }
      return w.page;
    }
    await w.page?.close().catch(() => {}); w.page = null;
    const srv = await this.server(root), p = await w.browser.newPage({ viewport: { width, height } });
    p.log = { errors: [], warnings: [] };
    p.on('pageerror', e => p.log.errors.push(e.message));
    p.on('console', m => { const t = m.text(); if (/GPU stall|GL Driver|Automatic fallback/.test(t)) return; if (m.type() === 'error') p.log.errors.push(t.slice(0, 600)); else if (m.type() === 'warning') p.log.warnings.push(t.slice(0, 300)); });
    p.setDefaultTimeout(600000);
    try {
      await p.goto(`${srv.url}/games/recursion/?trailer=1&q=${tier}${gfx ? '&gfx=' + gfx : ''}${query ? '&' + query : ''}`);
      await p.waitForFunction(() => window.__TRAILER__ || document.body.dataset.screen === 'error');
      if (!await p.evaluate(() => !!window.__TRAILER__)) throw new Error('game failed to start: ' + [...p.log.errors, ...p.log.warnings].join(' | '));
      await p.evaluate(install);
    } catch (e) { await p.close().catch(() => {}); throw e; }
    Object.assign(w, { page: p, key, size, used: 0 });
    return p;
  }
  async close() {
    await Promise.all(this.workers.map(w => w?.browser.close().catch(() => {})));
    for (const s of this.servers.values()) (await s).close();
    this.workers = []; this.servers.clear();
  }

  // o: { out, shots, root, tier, size, only, gfx, jobs, format, force, survey, every, motion, frames, query, cost, log }
  async capture(o) {
    const out = path.resolve(o.out), root = path.resolve(o.root || REPO), survey = !!o.survey;
    const tier = o.tier || (survey ? 'medium' : 'high'), size = o.size || (survey ? '480x270' : '1280x720'), format = o.format || 'jpg', log = o.log || console.log;
    const env = { root, gfx: o.gfx || '', query: o.query || '', print: fingerprint(root) };
    const list = survey ? { defaults: { at: 0.5, seed: 7 }, shots: [] } : typeof o.shots === 'object' ? o.shots : JSON.parse(fs.readFileSync(o.shots || path.join(HERE, 'shots.json'), 'utf8'));
    fs.mkdirSync(out, { recursive: true });
    const commit = git(root, 'rev-parse', 'HEAD'), dirty = !!git(root, 'status', '--porcelain', '--', 'games/recursion');
    const mfile = path.join(out, 'manifest.json');
    const old = fs.existsSync(mfile) && !o.force ? JSON.parse(fs.readFileSync(mfile, 'utf8')) : { shots: [] };
    const done = new Map(old.shots.map(s => [s.id, s]));

    let shots = list.shots;
    if (survey) { const p = await this.page(await this.worker(0, env.gfx || 'webgl'), env, size, tier); shots = (await p.evaluate(() => window.__CAP__.scenes())).filter((_, i) => i % (o.every || 1) === 0); }
    const only = o.only ? [o.only].flat().flatMap(s => String(s).split(',')).filter(Boolean) : null;
    const all = shots.map(s => ({ ...list.defaults, ...s }));
    const want = s => !only || only.includes(s.id) || only.includes(s.area) || only.includes(s.group) || (s.tags || []).some(t => only.includes(t));
    if (only && !all.some(want)) throw new Error(`no shot matches ${only}. Shots: ${all.map(s => s.id).join(' ')}`);
    const scale = +o.scale || 1;
    const keyOf = s => JSON.stringify([s, env.print, tier, size, scale, env.gfx, env.query, format, !!o.motion, o.frames || 0]);
    const fresh = s => { const d = done.get(s.id); return d?.key === keyOf(s) && !d.errors?.length && fs.existsSync(path.join(out, d.file)); };
    // costly shots first, so no worker is left with the longest one at the end
    const todo = all.filter(s => want(s) && !fresh(s)).sort((a, b) => (o.cost?.[b.id] || 0) - (o.cost?.[a.id] || 0));
    const meta = s => ({ id: s.id, label: s.label || s.id, tags: s.tags || [], group: s.group, area: s.area, pick: s.pick, ref: s.ref, expect: s.expect, weight: s.weight, hud: !!s.hud, device: s.device });
    const save = () => fs.writeFileSync(mfile, JSON.stringify({ game: 'recursion', title: 'Recursion', root, commit, dirty, tier, gfx: env.gfx || 'webgl', size, scale, print: env.print, created: new Date().toISOString(), shots: all.map(s => done.get(s.id)).filter(Boolean) }, null, 1));
    let failed = 0; const t0 = Date.now(), count = todo.length;

    const jobs = Math.min(count, +o.jobs || defaultJobs());
    // A worker prefers shots it drew before, whose shaders it still holds, and otherwise takes one nobody holds.
    const held = s => this.workers.slice(0, jobs).findIndex(w => w?.seen.has(s.id));
    const next = i => { let k = todo.findIndex(s => held(s) === i); if (k < 0) k = todo.findIndex(s => held(s) < 0); return todo.splice(Math.max(0, k), 1)[0]; };
    const run = async i => {
      const w = await this.worker(i, env.gfx || 'webgl');
      for (let s; (s = next(i));) {
        w.seen.add(s.id);
        const sz = s.size || DEVICES[s.device] || size, tr = s.tier || tier;
        try {
          const p = await this.page(w, env, sz, tr), k = s.hud ? 1 : scale; w.used++; p.log.errors = []; p.log.warnings = [];
          await p.evaluate(k => window.__CAP__.scale(k), k);
          const clip = o.motion ? s.motion || { dur: 2, frames: 6 } : null;
          const r = await p.evaluate(([s, t, f]) => window.__CAP__.shoot(s, t, f), [{ ...s, clip }, format === 'png' ? 'image/png' : 'image/jpeg', +o.frames || 0]);
          const file = `${s.id}.${format}`, [width, height] = sz.split('x').map(v => Math.round(v * k));
          if (s.hud) await p.screenshot({ path: path.join(out, file), ...(format === 'png' ? {} : { quality: 92 }) });
          else fs.writeFileSync(path.join(out, file), bytes(r.data));
          delete r.data;
          if (r.clip) { r.motion = { dur: clip.dur, frames: r.clip.length, files: r.clip.map((d, k) => { const f = `${s.id}.m${k}.${format}`; fs.writeFileSync(path.join(out, f), bytes(d)); return f; }) }; delete r.clip; }
          done.set(s.id, { ...meta(s), file, width, height, tier: tr, ...r, errors: p.log.errors, warnings: p.log.warnings, key: keyOf(s) });
          if (p.log.errors.length) failed++;
          log(`${s.id} ${(r.ms / 1000).toFixed(1)}s calls=${r.stats.calls} tris=${r.stats.tris} ${r.state.shot || ''} ${p.log.errors.join(' | ')}`);
        } catch (e) {
          failed++; log(`${s.id} FAILED ${e.message}`); done.set(s.id, { ...meta(s), file: '', failed: e.message.slice(0, 1000), errors: [e.message] });
          await w.page?.close().catch(() => {}); w.page = null;
        }
        save();
      }
    };
    await Promise.all(Array.from({ length: Math.min(count, +o.jobs || defaultJobs()) }, (_, i) => run(i)));
    save();
    return { out, failed, count, sec: (Date.now() - t0) / 1000, ids: all.filter(want).map(s => s.id) };
  }
}

export const cliOptions = () => ({ shots: arg('shots'), root: arg('root'), tier: arg('tier'), size: arg('size'), only: arg('only'), gfx: arg('gfx'), jobs: arg('jobs'), format: arg('format'),
  force: flag('force'), survey: flag('survey'), every: +arg('every', 1), motion: flag('motion'), frames: arg('frames'), scale: arg('scale'), query: arg('query') });

if (isMain(import.meta.url)) {
  const out = process.argv[2];
  if (!out || out.startsWith('--')) { console.error('usage: capture.mjs <outdir> [options]'); process.exit(1); }
  const c = new Capturer(); let code = 0;
  try { const r = await c.capture({ out, ...cliOptions() }); console.log(`${r.count} shots in ${r.sec.toFixed(0)}s`); code = r.failed ? 1 : 0; } catch (e) { console.error(e.message); code = 1; }
  await c.close(); process.exit(code);
}
