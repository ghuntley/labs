// node tests/dark-city/props/shots.mjs outdir 'name?query' ...   or   --all [perSheet] [extra query]
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';
import { LIB } from '../../../games/dark-city/js/props/index.js';
const [dir, ...rest] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
let jobs = rest.map(a => [a.slice(0, a.indexOf('?')), a.slice(a.indexOf('?') + 1)]);
if (rest[0] === '--all') {
  const n = +(rest[1] || 12), total = Object.values(LIB).reduce((s, e) => s + e.length - 1, 0); jobs = [];
  for (let i = 0; i < total; i += n) jobs.push([`sheet${String(i / n).padStart(2, '0')}`, `from=${i}&n=${n}&${rest[2] || ''}`]);
}
const [w, h] = (process.env.SIZE || '1280x800').split('x').map(Number);
const s = await serve(), b = await launch();
let bad = 0;
for (const [name, q] of jobs) {
  const p = await open(b, `${s.base}/tests/dark-city/props/dev.html?${q}`, { w, h });
  try { await p.waitForFunction(() => window.ready, null, { timeout: 120000 }); await p.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 88 }); console.log(name); }
  catch (e) { console.error(name, e.message); bad++; }
  bad += p.errors.length; await p.close();
}
await b.close(); s.stop(); process.exit(bad ? 1 : 0);
