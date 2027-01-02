// A browser kept open for quick look development. Start it in the background, then drive it with `lab`.
//   node tests/the-matrix/betrayal/lab/lab.mjs [--q high] [--size 960x540] [--port 7777] [--args gfx=handheld] [--root dir] [--webkit]
//   sh lab/lab 'await go("oracle", 3, "kitchen.1", 1)'     run code with T, V, g and the helpers in helpers.js
//   sh lab/lab grab /tmp/a.jpg                               save the frame (shot keeps the HUD)
//   sh lab/lab reload [q] [args]                             reload the page after editing
//   sh lab/lab size 540x960
import { createRequire } from 'node:module';
import http from 'node:http';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
const A = {}; const av = process.argv.slice(2); for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
const root = resolve(A.root || resolve(import.meta.dirname, '../../../..'));
const { serve } = await import(root + '/tests/the-matrix/tools/serve.mjs');
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core', '/tmp/tools/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { /* next */ } }
let q = A.q || 'high', args = A.args || ''; const [w, h] = (A.size || '960x540').split('x').map(Number);
const srv = await serve(0), port = srv.address().port;
const gl = !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader'];
const browser = A.webkit ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--ignore-gpu-blocklist', ...gl] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
let logs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'log' || (m.type() === 'warning' && !/GPU stall|WebGL/.test(m.text()))) logs.push(`[${m.type()}] ${m.text().slice(0, 2000)}`); });
page.on('pageerror', e => logs.push('[pageerror] ' + (e.stack || e)));
page.on('response', r => { if (r.status() >= 400) logs.push(`[http ${r.status()}] ${r.url()}`); });
const run = b => page.evaluate(`(async()=>{const T=window.__TRAILER__,V=T.V;let g=T.app.g;window.__G=v=>{g=v;};${b}\n})()`);
const open = async () => {
  await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?trailer=1&q=${q}${args ? '&' + args : ''}`);
  await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 240000 });
  await run(readFileSync(import.meta.dirname + '/helpers.js', 'utf8'));
};
await open();
http.createServer((rq, res) => { let b = ''; rq.on('data', d => b += d); rq.on('end', async () => {
  let out; const [cmd, arg = ''] = rq.url.slice(1).split('?'); const f = decodeURIComponent(arg);
  try {
    if (cmd === 'reload') { const [nq, na] = f.split('|'); if (nq) q = nq; if (na !== undefined) args = na; await open(); out = 'ok'; }
    else if (cmd === 'size') { const [a, c] = f.split('x').map(Number); await page.setViewportSize({ width: a, height: c }); await new Promise(r => setTimeout(r, 300)); out = 'ok'; }
    else if (cmd === 'grab') { mkdirSync(dirname(f), { recursive: true }); const d = await run('const s=document.getElementById("scene"),c=document.createElement("canvas");c.width=s.width;c.height=s.height;await T.grab(c);return c.toDataURL("image/jpeg",0.9);'); writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); out = f; }
    else if (cmd === 'shot') { mkdirSync(dirname(f), { recursive: true }); await run('T.draw()'); await page.screenshot({ path: f, type: 'jpeg', quality: 88, timeout: 180000 }); out = f; }
    else if (cmd === 'quit') { res.end('bye\n'); await browser.close(); process.exit(0); }
    else out = await run(b);
  } catch (e) { out = 'ERR ' + e.message; }
  let str; try { str = typeof out === 'string' ? out : JSON.stringify(out); } catch (e) { str = 'ERR ' + e.message; }
  res.end(str + '\n' + [...new Set(logs.splice(0))].slice(0, 12).join('\n') + '\n');
}); }).listen(+(A.port || 7777), '127.0.0.1', () => console.log('ready'));
