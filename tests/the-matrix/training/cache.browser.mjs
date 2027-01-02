// Browser check that shared set views survive being cached: leave, return, and find the same
// objects with transient state reset. Needs a renderer with R.stashSet.
//   node tests/the-matrix/training/cache.browser.mjs [--q low]
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const pw = createRequire(import.meta.url)(process.env.PW || '/tmp/pw/node_modules/playwright-core');
const i = process.argv.indexOf('--q'), q = i > 0 ? process.argv[i + 1] : 'low';
const GL = !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'];
const srv = await serve(0);
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: GL });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
const errs = [];
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', e => errs.push(String(e)));
await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?trailer=1&q=${q}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });
const out = await page.evaluate(async () => {
  const T = window.__TRAILER__, V = T.V, res = [];
  if (!V.R.stashSet) return ['skip: renderer has no set cache'];
  const ok = (c, m) => res.push((c ? 'ok   ' : 'FAIL ') + m);
  const cases = [
    ['neb-core', '', { power: 0.2, alarm: 1, code: true }, g => { g.prop('chair0').set({ pos: [5, 0, 5] }); g.prop('screens').set({ state: -1 }); g.addProp('wreck', { pos: [0, 0, 0] }); g.addProp('static', { pos: [0, 0, 0] }); }],
    ['neb-quarters', '', { power: 0.2 }, g => g.prop('door').set({ state: 1 })],
    ['neb-cockpit', '', { power: 0.1, contact: 1, outside: false, track: [0, 3, 20] }, () => {}],
    ['construct', 'chairs', { appear: 0.3 }, g => g.prop('tv').set({ state: 2 })],
    ['dojo', '', {}, () => {}],
  ];
  const snap = () => {
    const S = V.set.S, a = [];
    V.root.traverse(o => { if (o.isPoints || o.isSprite || o.userData.idle) return; a.push(o.visible ? 1 : 0); if (o.name.includes('p_') || o.parent === V.root) a.push(o.position.toArray().map(v => v.toFixed(2)).join(), o.scale.x.toFixed(2)); });
    return JSON.stringify([a, S.lights.filter(l => !l.flicker).map(l => l.l.intensity.toFixed(2)), S.power]);
  };
  const others = () => V.scene.children.filter(c => !c.name.startsWith('fig:')).length;
  for (const [id, variant, dirty, mess] of cases) {
    await T.sandbox(id, { variant }); const g = T.app.g;
    await T.step(0.1, 2);
    const root = V.root, before = snap(), kids = others();
    ok(V.set.cache === true && typeof V.set.resume === 'function', `${id} opts into caching`);
    g.call('set', dirty); mess(g); await T.step(0.5, 6);
    if (Object.keys(dirty).length) ok(snap() !== before, `${id} reacts to g.call('set')`);
    if (id === 'construct') { const u = V.set.S.mats.tv.uniforms; ok(u.tAtlas.value.image?.width > 256, 'television pictures are loaded'); ok(u.uState.value.x > 0.9, 'television is on'); }
    await g.stage('greybox'); await T.step(0.1, 1);
    ok(!root.parent, `${id} is stashed`);
    await g.stage(id, { variant }); await T.step(0.1, 2);
    ok(V.root === root, `${id} is reused`);
    const after = snap(); let d = 0; while (d < after.length && after[d] === before[d]) d++;
    ok(after === before, `${id} state is reset${after === before ? '' : `: ${before.slice(d - 40, d + 60)} -> ${after.slice(d - 40, d + 60)}`}`);
    if (id === 'construct') ok(V.set.S.mats.tv.uniforms.uState.value.x === 0, 'television is off again');
    ok(others() === kids, `${id} leaves nothing behind in the scene`);
    // A call made in the same frame a new beat starts must survive the per-beat reset.
    if (Object.keys(dirty).length) { g.clearBeat(); g.call('set', dirty); await T.step(0.5, 6); ok(snap() !== before, `${id} keeps a call made at beat start`); }
    ok(!g.errors.length, `${id} no warnings ${g.errors.join('; ')}`);
  }
  return res;
});
console.log(out.join('\n')); for (const e of errs) console.log('[error]', e.slice(0, 400));
await browser.close(); srv.close();
process.exit(errs.length || out.some(l => l.startsWith('FAIL')) ? 1 : 0);
