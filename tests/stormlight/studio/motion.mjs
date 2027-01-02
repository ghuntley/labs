// Frame sequences for judging motion, acting and staging.
//   node tests/stormlight/studio/motion.mjs OUTDIR [name,name,...]     (Q, W, ROOT optional)
//   python tests/stormlight/studio/motion-sheet.py BEFORE AFTER OUT.jpg name,name
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { serve, STAGE } from './serve.mjs';
const pw = createRequire(import.meta.url)('playwright-core');
const [out = '/tmp/motion', only] = process.argv.slice(2), W = +(process.env.W || 480);
const srv = await serve(); mkdirSync(out, { recursive: true });
const b = await pw.webkit.launch(), p = await b.newPage({ viewport: { width: W, height: Math.round((W * 9) / 16) } }); p.setDefaultTimeout(300000);
let bad = 0; p.on('pageerror', e => { bad++; console.log('pageerror', e.message); }); p.on('console', m => { if (m.type() === 'error') { bad++; console.log('console', m.text().slice(0, 800)); } });
await p.goto(`${srv.url}?trailer=1&q=${process.env.Q || 'low'}`); await p.waitForFunction(() => window.__TRAILER__);
await p.addScriptTag({ content: STAGE }); await p.evaluate(() => window.READY);
await p.addScriptTag({ content: readFileSync(new URL('./motion-stage.js', import.meta.url), 'utf8') });
const list = JSON.parse(readFileSync(new URL('./motion.json', import.meta.url), 'utf8')).filter(s => !only || only.split(',').some(o => s[0] === o || (o.endsWith('*') && s[0].startsWith(o.slice(0, -1)))));
const sf = `${out}/motion.json`, stats = existsSync(sf) ? JSON.parse(readFileSync(sf, 'utf8')) : {};
for (const s of list) {
  try {
    const { r, frames } = await p.evaluate(s => window.MO.run(s), s);
    frames.forEach(([, d], i) => writeFileSync(`${out}/${s[0]}_${String(i).padStart(2, '0')}.jpg`, Buffer.from(d, 'base64')));
    stats[s[0]] = { ...r, labels: frames.map(f => f[0]) }; console.log(s[0], JSON.stringify(r));
  } catch (e) { bad++; console.log(s[0], 'FAILED', e.message); }
}
writeFileSync(sf, JSON.stringify(stats, null, 1));
await b.close(); srv.close(); process.exitCode = bad ? 1 : 0;
