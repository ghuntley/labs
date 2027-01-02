// Captures the fixed shot list through adapter.mjs. Reads the same shots.json as the kit's studio.
//   node tests/recursion/v2/capture.mjs <outdir> [--shots file] [--root checkout] [--tier high]
//        [--size 1280x720] [--only a,b] [--gfx webgl|webgpu] [--jobs 2] [--format jpg|png] [--force]
//   node tests/recursion/v2/capture.mjs <outdir> --survey [--every N] [--size 480x270] [--tier medium]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { HERE, REPO, arg, flag } from './lib.mjs';
import { serve, launch } from './browser.mjs';

const out = process.argv[2];
if (!out || out.startsWith('--')) { console.error('usage: capture.mjs <outdir> [options]'); process.exit(1); }
const survey = flag('survey'), root = path.resolve(arg('root', REPO)), gfx = arg('gfx', 'webgl');
const tier = arg('tier', survey ? 'medium' : 'high'), size = arg('size', survey ? '480x270' : '1280x720'), format = arg('format', 'jpg');
const DEVICES = { phone: '390x844', 'phone-landscape': '844x390', tablet: '1024x768', desktop: '1280x720' };
const list = survey ? { defaults: { at: 0.5, settle: 1, seed: 7 }, shots: [] } : JSON.parse(fs.readFileSync(arg('shots', path.join(HERE, 'shots.json')), 'utf8'));
fs.mkdirSync(out, { recursive: true });
const git = (...a) => { try { return execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim(); } catch { return ''; } };
const commit = git('rev-parse', 'HEAD'), dirty = !!git('status', '--porcelain', '--', 'games/recursion');
const mfile = path.join(out, 'manifest.json');
const old = fs.existsSync(mfile) && !flag('force') ? JSON.parse(fs.readFileSync(mfile, 'utf8')) : { shots: [] };
const done = new Map(old.shots.map(s => [s.id, s]));

// Runs in the page.
function install() {
  return (async () => {
    const base = new URL('./', location.href).href;
    const ctx = { T: window.__TRAILER__, slug: 'recursion', import: p => import(new URL(p, base).href), sleep: ms => new Promise(r => setTimeout(r, ms)) };
    const A = (await import('/__studio/game/adapter.mjs')).default(ctx);
    await A.init(ctx);
    const rig = c => (!c || c === 'game' ? A.camera(null) : A.nativeCamera(c.native || c)) || null;
    window.__CAP__ = {
      scenes: () => A.scenes(),
      async shoot(s, type) {
        const t0 = performance.now();
        await A.load(s, ctx); await A.settle?.(ctx);
        const pose = rig(s.cam);
        if (s.at) A.skip(s.at, ctx);
        await A.settle?.(ctx);
        const t1 = performance.now(), n = Math.max(1, s.settle ?? 2);
        for (let i = 0; i < n; i++) A.step(1 / 60, { speed: 1, draw: true }, ctx);
        const stats = A.stats(ctx), data = await A.capture({ type, quality: 0.92 }, ctx);
        return { data, stats, state: A.state(ctx), cam: pose || null, ms: Math.round(performance.now() - t0), frameMs: Math.round((performance.now() - t1) / (n + 1)) };
      },
    };
  })();
}

const srv = await serve(root), browser = await launch(gfx);
async function page(sz, tr) {
  const [width, height] = sz.split('x').map(Number), p = await browser.newPage({ viewport: { width, height } });
  p.log = { errors: [], warnings: [] };
  p.on('pageerror', e => p.log.errors.push(e.message));
  p.on('console', m => { const t = m.text(); if (/GPU stall|GL Driver|Automatic fallback/.test(t)) return; if (m.type() === 'error') p.log.errors.push(t.slice(0, 600)); else if (m.type() === 'warning') p.log.warnings.push(t.slice(0, 300)); });
  p.setDefaultTimeout(600000);
  await p.goto(`${srv.url}/games/recursion/?trailer=1&q=${tr}${gfx === 'webgpu' ? '&gfx=webgpu' : arg('gfx') ? '&gfx=' + gfx : ''}`);
  await p.waitForFunction(() => window.__TRAILER__ || document.body.dataset.screen === 'error');
  if (!await p.evaluate(() => !!window.__TRAILER__)) throw new Error('game failed to start: ' + [...p.log.errors, ...p.log.warnings].join(' | '));
  await p.evaluate(install);
  return p;
}

let shots = list.shots;
if (survey) { const p = await page(size, tier); const every = +arg('every', 1); shots = (await p.evaluate(() => window.__CAP__.scenes())).filter((_, i) => i % every === 0); await p.close(); }
const only = arg('only')?.split(',');
const all = shots.map(s => ({ ...list.defaults, ...s }));
const keyOf = s => JSON.stringify([s, commit, dirty, tier, size, gfx, format]);
const todo = all.filter(s => (!only || only.includes(s.id)) && !(done.get(s.id)?.key === keyOf(s) && !dirty && fs.existsSync(path.join(out, done.get(s.id).file))));
const save = () => fs.writeFileSync(mfile, JSON.stringify({ game: 'recursion', title: 'Recursion', root, commit, dirty, tier, gfx, size, created: new Date().toISOString(), shots: all.map(s => done.get(s.id)).filter(Boolean) }, null, 1));
let failed = 0;
async function worker() {
  let p = null, pk = '', used = 0;
  for (let s; (s = todo.shift());) {
    const sz = s.size || DEVICES[s.device] || size, tr = s.tier || tier, k = sz + tr;
    try {
      if (!p || pk !== k || used >= 12) { await p?.close(); p = null; p = await page(sz, tr); pk = k; used = 0; }
      used++; p.log.errors = []; p.log.warnings = [];
      const r = await p.evaluate(([s, t]) => window.__CAP__.shoot(s, t), [s, format === 'png' ? 'image/png' : 'image/jpeg']);
      const file = `${s.id}.${format}`, [width, height] = sz.split('x').map(Number);
      if (s.hud) await p.screenshot({ path: path.join(out, file), ...(format === 'png' ? {} : { quality: 92 }) });
      else fs.writeFileSync(path.join(out, file), Buffer.from(r.data.split(',')[1], 'base64'));
      delete r.data;
      done.set(s.id, { id: s.id, label: s.label || s.id, tags: s.tags || [], file, width, height, ...r, errors: p.log.errors, warnings: p.log.warnings, key: keyOf(s) });
      if (p.log.errors.length) failed++;
      console.log(`${s.id} ${(r.ms / 1000).toFixed(1)}s calls=${r.stats.calls} tris=${r.stats.tris} ${r.state.shot || ''} ${p.log.errors.join(' | ')}`);
    } catch (e) { failed++; console.error(`${s.id} FAILED ${e.message}`); done.set(s.id, { id: s.id, file: '', errors: [e.message] }); await p?.close(); p = null; }
    save();
  }
  await p?.close();
}
await Promise.all(Array.from({ length: +arg('jobs', 2) }, worker));
save(); await browser.close(); srv.close();
process.exit(failed ? 1 : 0);
