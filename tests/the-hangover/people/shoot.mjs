// Contact sheets of the cast.
//   node tests/the-hangover/people/shoot.mjs script.mjs [--q medium] [--out /tmp/cast-shots] [--only name]
// script.mjs exports [{ name, cols, size: [w, h], look, env, shots: [{ cast: [{ who, pose, act, t, face, marks, hold }], cam: 'face:20' }] }]
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';

const A = {}; const argv = process.argv.slice(2); let script;
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); A[k] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; } else script = argv[i];
const out = A.out || '/tmp/cast-shots'; mkdirSync(out, { recursive: true });
let sheets = (await import(pathToFileURL(resolve(script)).href)).default;
if (A.only) sheets = sheets.filter(s => A.only.split(',').some(o => s.name.includes(o)));

const server = await serve(0), browser = await launch(); let code = 0;
try {
  const [w0, h0] = sheets[0].size || [400, 400];
  const page = await browser.newPage({ viewport: { width: w0, height: h0 } }); const seen = new Set();
  // --assets dir serves cast files from elsewhere, for trying out builds
  if (A.assets) await page.route('**/assets/people/**', r => { const f = A.assets + '/' + new URL(r.request().url()).pathname.split('/assets/people/')[1]; return existsSync(f) ? r.fulfill({ path: f }) : r.continue(); });
  page.on('pageerror', e => { console.log('page error:', e.stack || e.message); code = 1; });
  page.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning' || A.v) && !seen.has(t)) { seen.add(t); console.log(m.type() + ':', t.slice(0, 4000)); if (/Shader Error|VALIDATE_STATUS|people:/.test(t)) code = 1; } });
  await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=${A.q || 'medium'}`);
  const died = new Promise((_, no) => page.on('console', m => { if (/SyntaxError|does not provide an export/.test(m.text())) no(new Error(m.text())); }));
  await Promise.race([died, page.waitForFunction(() => window.__capture?.ready, null, { timeout: 180000 })]);
  await page.addScriptTag({ url: '/tests/the-hangover/people/studio.js', type: 'module' });
  await page.waitForFunction(() => window.__studio, null, { timeout: 20000 });
  let cur = null;
  for (const s of sheets) {
    const t0 = Date.now(), [w, h] = s.size || [400, 400];
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(([w, h]) => window.__capture.view.R.resize(w, h), [w, h]);
    const key = JSON.stringify([s.look, s.env]);
    if (key !== cur) { await page.evaluate(o => window.__studio.open(o), { look: s.look, env: s.env }); cur = key; }
    const r = await page.evaluate(([sh, cols, w, h]) => window.__studio.sheet(sh, cols, w, h), [s.shots, s.cols || 4, w, h]);
    const f = `${out}/${s.name}.jpg`; writeFileSync(f, Buffer.from(r.url.split(',')[1], 'base64'));
    console.log(f, ((Date.now() - t0) / 1000).toFixed(1) + 's', r.faults.length ? r.faults : '');
    if (r.faults.length) code = 1;
  }
} catch (e) { console.log(e); code = 1; } finally { await browser.close(); server.close(); }
process.exit(code);
