// node tests/dark-city/cast/shots.mjs out_prefix 'query1' 'query2' ...   (SIZE=1280x720)
// Each query may end with '@@js' to run before the shot.
import { launch, serve, open } from '../tools/browser.mjs';
const [out, ...qs] = process.argv.slice(2);
const [w, h] = (process.env.SIZE || '1280x720').split('x').map(Number);
const s = await serve(), b = await launch();
let bad = 0;
try {
  for (const [i, q] of qs.entries()) {
    const [query, code] = q.split('@@');
    const p = await open(b, `${s.base}/tests/dark-city/cast/dev.html?shot&${query}`, { w, h });
    p.on('console', (m) => { if (/Shader Error/.test(m.text())) p.errors.push(m.text()); });
    try {
      await Promise.race([p.waitForFunction(() => window.ready, null, { timeout: 120000 }), new Promise((_, no) => p.on('pageerror', no))]);
      if (code) { const r = await p.evaluate(code); if (r !== undefined) console.log(JSON.stringify(r)); }
      await p.screenshot({ path: `${out}${qs.length > 1 ? i : ''}.png` });
    } catch (e) { console.error('failed', q, e.message); bad++; }
    if (p.errors.length) bad++;
    await p.close();
  }
} finally { await b.close(); s.stop(); }
process.exitCode = bad ? 1 : 0;
