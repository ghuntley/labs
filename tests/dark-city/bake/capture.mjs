// Drives capture.html in headless Chrome.
//   node capture.mjs observe <out dir> ch/scene [ch/scene ...]
//   node capture.mjs capture <jobs.json>      jobs: [{ dir, ch, sc, beat, t, set, show, moving, skip, edge }]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { launch, serve, open } from '../tools/browser.mjs';

const [mode, ...args] = process.argv.slice(2);
const q = process.env.BAKE_Q || 'high';
let jobs;
if (mode === 'observe') jobs = args.slice(1).map(s => ({ dir: path.join(args[0], s.replace('/', '__')), ch: s.split('/')[0], sc: s.split('/')[1] }));
else jobs = JSON.parse(fs.readFileSync(args[0], 'utf8'));

const sink = http.createServer((req, res) => {
  res.setHeader('access-control-allow-origin', '*');
  const [i, name] = req.url.slice(1).split('/');
  if (!name || !jobs[+i]) { res.statusCode = 404; return res.end(); }
  const f = fs.createWriteStream(path.join(jobs[+i].dir, path.basename(name)));
  req.pipe(f); f.on('finish', () => res.end('ok'));
});
await new Promise(r => sink.listen(0, r));
const base = `http://localhost:${sink.address().port}`;

const srv = await serve(), browser = await launch();
let page, n = 0, bad = 0;
const fresh = async () => {
  await page?.close().catch(() => {});
  page = await open(browser, `${srv.base}/tests/dark-city/bake/capture.html?q=${q}`, { w: 320, h: 180 });
  page.setDefaultTimeout(900000);
  await page.waitForFunction(() => window.ready, null, { timeout: 120000 });
};
await fresh();
for (const [i, j] of jobs.entries()) {
  if (n++ && n % 12 === 0) await fresh();
  fs.mkdirSync(j.dir, { recursive: true });
  const t0 = Date.now();
  let timer; const limit = new Promise((_, no) => { timer = setTimeout(() => no(new Error('timed out')), 600000); });
  const ev = (f, x) => Promise.race([page.evaluate(f, x), limit]);
  try {
    if (mode === 'observe') {
      const r = await ev(([c, s]) => window.cap.observe(c, s), [j.ch, j.sc]);
      fs.writeFileSync(path.join(j.dir, 'seen.json'), JSON.stringify(r));
      console.log(`observed ${j.ch}/${j.sc}: ${r.frames.length}s, ${r.lamps.length} lamps, ${r.meshes.length} meshes in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    } else {
      const r = await ev(o => window.cap.capture(o), { ...j, sink: `${base}/${i}` });
      console.log(`captured ${path.basename(j.dir)}: ${r.tris} tris, ${r.meshes} meshes, ${r.lamps} lamps in ${((Date.now() - t0) / 1000).toFixed(1)}s${r.guessed.length ? ' guessed ' + r.guessed.join(',') : ''}`);
    }
  } catch (e) { bad++; console.log('FAIL', j.ch, j.sc, String(e.stack || e).slice(0, 600).replace(/\n/g, ' | ')); await fresh(); }
  clearTimeout(timer);
}
await browser.close(); srv.stop(); sink.close();
process.exit(bad ? 1 : 0);
