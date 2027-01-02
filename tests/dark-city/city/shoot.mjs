// node shoot.mjs '<query>' out.png [WxH] [js] [more.png js ...]  — several shots from one page load.
import { launch, serve, open } from '../tools/browser.mjs';
const [query, ...rest] = process.argv.slice(2);
let w = 1280, h = 720;
if (/^\d+x\d+$/.test(rest[0])) [w, h] = rest.shift().split('x').map(Number);
const s = await serve(), b = await launch();
try {
  const p = await open(b, `${s.base}/tests/dark-city/city/dev.html?${query}`, { w, h });
  p.on('console', m => { if (m.type() === 'error' && m.text().length > 600) console.error(m.text().slice(0, 6000)); });
  await Promise.race([p.waitForFunction(() => window.ready, null, { timeout: 240000 }), new Promise((_, rej) => p.on('pageerror', e => rej(e)))]);
  for (let i = 0; i < rest.length; i += 2) {
    const t0 = Date.now();
    const r = await p.evaluate(rest[i + 1] || 'step(1)');
    await p.screenshot({ path: rest[i], timeout: 180000 });
    console.log(rest[i], JSON.stringify(r), (Date.now() - t0) + 'ms');
  }
  if (p.errors.length) process.exitCode = 1;
} finally { await b.close(); s.stop(); }
