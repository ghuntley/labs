// node tests/dark-city/tools/snap.mjs '/tests/dark-city/gfx/dev.html?x=1' out.png [1280x720] [evalBeforeShot]
// Waits for window.ready === true.
import { launch, serve, open } from './browser.mjs';
const [url, out = '/tmp/snap.png', size = '1280x720', code] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number);
const s = await serve(), b = await launch();
try {
  const p = await open(b, s.base + url, { w, h });
  await p.waitForFunction(() => window.ready, null, { timeout: 180000 });
  if (code) { const r = await p.evaluate(code); if (r !== undefined) console.log(JSON.stringify(r)); }
  await p.screenshot({ path: out });
  if (p.errors.length) process.exitCode = 1;
} finally { await b.close(); s.stop(); }
