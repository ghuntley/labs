// Set caches in a real browser: baked light is folded into the tint, sets unused for a chapter or two
// are dropped, and a dropped set comes back intact.
//   node tests/the-matrix/betrayal/cache.mjs [--q low] [--webkit]
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../tools/serve.mjs';

const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { /* next */ } }
const A = {}; const args = process.argv.slice(2); for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) A[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
const srv = await serve(0), port = srv.address().port;
const browser = A.webkit ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } }), errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?trailer=1&q=${A.q || 'low'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });

const r = await page.evaluate(async () => {
  const T = window.__TRAILER__, V = T.V, C = await import('./acts/betrayal/view/core.js');
  const visit = async (ch, beat) => {
    V.sweep(); await T.load(ch, beat); await T.step(1 / 30, 2);
    const hosted = [...T.app.g.props.values()].filter(p => p.model);
    for (let i = 0; i < 200 && hosted.some(p => !V.props.has(p.id)); i++) await new Promise(r => setTimeout(r, 50));
    await T.step(1 / 30, 1);
    const s = C.cacheStats(); s.models.sort(); return s;
  };
  const look = () => {
    let sum = 0, n = 0, alpha = 1, env = 0, geo = null, blank = 0;
    V.set.S.model.traverse(o => {
      if (!o.isMesh) return; geo ||= o.geometry;
      if (o.material.envMap) env++;
      if (o.material.map && !(o.material.map.image?.width > 1)) blank++;
      const c = o.geometry.attributes.color; if (!c || !o.geometry.userData.folded) return;
      for (let i = 0; i < c.count; i += 7) { sum += c.getY(i); n++; alpha = Math.min(alpha, c.getW(i)); }
    });
    return { mean: sum / n, n, alpha, env, geo, blank };
  };
  const first = await visit('back-in', 2), a = look();
  const second = await visit('oracle', 0), third = await visit('ambush', 2), fourth = await visit('walls', 1);
  // A prop hosted in a shared set holds the kit.
  const shared = await visit('unplugged', 6);
  // Chapters of later acts age the caches out without visiting this one.
  V.sweep(); const left = C.cacheStats(); for (let i = 0; i < 4; i++) V.sweep(); const gone = C.cacheStats();
  C.trim(-1); const empty = C.cacheStats();
  const again = await visit('back-in', 2), b = look();
  return { keep: V.q.keep ?? 1, fallback: C.isFallback(V.R), first, second, third, fourth, shared, left, gone, empty, again, a: { ...a, geo: 0 }, b: { ...b, geo: 0 }, fresh: a.geo !== b.geo, faults: V.faults, warnings: T.app.g.errors };
});
await browser.close(); srv.close();
for (const k of ['first', 'second', 'third', 'fourth', 'shared', 'left', 'gone', 'empty', 'again']) console.log(k.padEnd(7), JSON.stringify(r[k]));
assert.deepEqual([...errors, ...r.faults, ...r.warnings], []);
assert.ok(r.a.n > 100 && r.a.alpha === 1, 'baked light folded into the tint');
if (!r.fallback) assert.equal(r.a.env, 0, 'no studio environment maps under the full renderer');
assert.ok(r.first.models.includes('alley') && r.first.users === 1);
if (r.keep >= 1) assert.ok(r.second.models.includes('alley'), 'kept for one chapter');
assert.ok(!r.fourth.models.includes('alley'), 'dropped after a few chapters');
assert.ok(r.shared.models.includes('kit-shop') && r.shared.users > 0, 'hosted props hold the kit');
assert.ok(r.left.models.includes('kit-shop'), 'kept just after leaving');
assert.deepEqual(r.gone, { models: [], materials: 0, textures: 0, users: 0 }, 'dropped once later chapters pass');
assert.deepEqual(r.empty, { models: [], materials: 0, textures: 0, users: 0 });
assert.ok(r.fresh && r.b.blank === 0 && Math.abs(r.a.mean - r.b.mean) < 1e-6, 'reloaded intact');
assert.deepEqual(r.again, r.first);
console.log('caches ok');
