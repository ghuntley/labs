// Renders relief bench scenes, with relief off and on.
//   node tests/the-matrix/relief/shoot.mjs wall 'ground:{"mat":"rock"}' --q high --size 960x540 --out /tmp/relief
//   node tests/the-matrix/relief/shoot.mjs --serve [8411]
//   MX_BROWSER=webkit runs in Playwright WebKit.
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { serve } from '../gfx/shoot.mjs';

export async function launch() {
  const req = createRequire(import.meta.url); let pw;
  for (const p of [process.env.PW, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core', '/tmp/tools/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { /* next */ } }
  if (!pw) throw new Error('playwright-core missing: npm i --prefix /tmp/pw playwright-core');
  if (process.env.MX_BROWSER === 'webkit') return pw.webkit.launch();
  const gl = !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'];
  return pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--ignore-gpu-blocklist', ...gl] });
}

export async function open({ q = 'high', size = '960x540', args = '' } = {}) {
  const srv = await serve(0), [width, height] = size.split('x').map(Number), browser = await launch();
  const page = await browser.newPage({ viewport: { width, height } }); page.setDefaultTimeout(300000);
  const errors = [];
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' || /^relief|Shader Error|shader/i.test(t) && m.type() === 'warning') { errors.push(t); console.log(`[${m.type()}]`, t.slice(0, 3000)); } else if (m.type() === 'warning') console.log('[warning]', t.slice(0, 300)); });
  page.on('pageerror', e => { errors.push(String(e)); console.log('[pageerror]', e.stack || e); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/tests/the-matrix/relief/bench.html?q=${q}${args ? '&' + args : ''}`);
  const close = async () => { await browser.close(); srv.close(); };
  const failed = new Promise((_, no) => page.once('pageerror', e => no(e)));
  try { await Promise.race([page.waitForFunction(() => window.B?.ready, null, { timeout: 60000 }), failed]); } catch (e) { await close(); throw new Error(errors[0] || e.message); }
  return { page, errors, close };
}

export const save = (file, url) => writeFile(file, Buffer.from(url.split(',')[1], 'base64'));

if (process.argv[1] === import.meta.filename) {
  const A = {}, list = [], av = process.argv.slice(2);
  for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else list.push(av[i]);
  if (A.serve) { const s = await serve(A.serve === true ? 8411 : +A.serve); console.log(`http://127.0.0.1:${s.address().port}/tests/the-matrix/relief/bench.html?scene=wall`); }
  else {
    const out = A.out || '/tmp/relief'; await mkdir(out, { recursive: true });
    const B = await open({ q: A.q, size: A.size, args: A.args });
    const jobs = list[0] === 'all' || !list.length ? await B.page.evaluate(() => Object.keys(window.B.SCENES)) : list;
    for (const j of jobs) {
      const i = j.indexOf(':'), name = i < 0 ? j : j.slice(0, i), o = i < 0 ? {} : JSON.parse(j.slice(i + 1)), tag = o.name || (o.mat ? `${name}-${o.mat}` : name);
      const t = Date.now();
      try {
        const st = await B.page.evaluate(([n, o]) => window.B.load(n, o), [name, o]);
        if (A.eval) await B.page.evaluate(`(async()=>{const B=window.B,R=B.R;${A.eval}})()`);
        const modes = A.modes ? JSON.parse(A.modes) : { off: { pom: 0 }, on: { pom: 1 } };
        for (const [k, v] of Object.entries(modes)) await save(join(out, `${tag}-${k}.jpg`), await B.page.evaluate(v => { window.B.set(v); return window.B.shot(); }, v));
        console.log(tag, Date.now() - t, 'ms', JSON.stringify(st));
      } catch (e) { console.log('FAIL', tag, e.message); B.errors.push(e.message); }
    }
    await B.close(); process.exit(B.errors.length ? 1 : 0);
  }
}
