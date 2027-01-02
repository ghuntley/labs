// node tests/dark-city/fx/shoot.mjs <outdir> <scene[@t],scene|all> [query] [WxH]
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';
const [out = '/tmp/fxshots', list = 'all', query = 'q=high&hdr=1', size = '960x540'] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const s = await serve(), b = await launch();
try {
  const p = await open(b, `${s.base}/tests/dark-city/fx/dev.html?shot=1&scene=none&${query}`, { w, h });
  await Promise.race([p.waitForFunction(() => window.ready, null, { timeout: 120000 }), new Promise((_, no) => p.once("pageerror", no))]);
  const names = list === 'all' ? await p.evaluate(() => Object.keys(window.SCENES)) : list.split(',');
  for (const n of names) {
    const [name, t] = n.split('@'), t0 = Date.now();
    try {
      const st = await p.evaluate(([name, t]) => window.show(name, t), [name, t ? +t : undefined]);
      await p.screenshot({ path: `${out}/${n.replace('@', '_')}.png` });
      console.log(n, `${Date.now() - t0}ms`, JSON.stringify(st));
    } catch (e) { console.log(n, 'FAILED', e.message); process.exitCode = 1; }
  }
  if (p.errors.length) process.exitCode = 1;
} finally { await b.close(); s.stop(); }
