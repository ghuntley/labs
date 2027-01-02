// Renders several views of one scene in a single browser session.
// node tests/dark-city/gfx/shots.mjs 'scene=room&q=high' /tmp/out 960x540 'name=js' 'name2=js2' ...
import { launch, serve, open } from '../tools/browser.mjs';
const [query, out, size = '960x540', ...shots] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number);
const s = await serve(), b = await launch();
try {
  const t0 = Date.now();
  const p = await open(b, `${s.base}/tests/dark-city/gfx/dev.html?${query}`, { w, h });
  await Promise.race([p.waitForFunction(() => window.ready, null, { timeout: 240000 }), new Promise((_, no) => { if (p.errors.length) no(new Error(p.errors[0])); p.on('pageerror', no); })]);
  console.log('ready in', Date.now() - t0, 'ms', JSON.stringify(await p.evaluate(() => R.stats())));
  for (const sh of shots.length ? shots : ['a=']) {
    const i = sh.indexOf('='), name = sh.slice(0, i), code = sh.slice(i + 1);
    const t1 = Date.now();
    const r = await p.evaluate(`(async () => { ${code}
})()`); await p.evaluate(() => step(1));
    await p.screenshot({ path: `${out}-${name}.png` });
    console.log(name, Date.now() - t1, 'ms', r === undefined ? '' : JSON.stringify(r));
  }
  if (p.errors.length) process.exitCode = 1;
} finally { await b.close(); s.stop(); }
