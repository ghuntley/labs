// A browser kept open for quick experiments.
//   node tests/stormlight/studio/probe.mjs &                      (W, H, Q, PORT optional)
//   node tests/stormlight/studio/probe.mjs [-r] [-s out.jpg] 'await S.shot("wok-024", 0); return S.draw()'
// -r reloads the page to pick up edits. -f file runs a file. Code runs as an async function with S, T, V, G, M in scope.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const PORT = +(process.env.PORT || 9912), args = process.argv.slice(2);

if (args.length) {
  const d = {};
  while (args.length) { const a = args.shift(); if (a === '-r') d.reload = 1; else if (a === '-s') d.shot = resolve(args.shift()); else if (a === '-f') d.code = readFileSync(args.shift(), 'utf8'); else d.code = a; }
  const r = await (await fetch(`http://127.0.0.1:${PORT}`, { method: 'POST', body: JSON.stringify(d) })).text();
  if (r.trim()) console.log(r.trim()); process.exit(r.startsWith('ERROR') ? 1 : 0);
}
const { serve, STAGE } = await import('./serve.mjs');
const pw = createRequire(import.meta.url)('playwright-core'), W = +(process.env.W || 960), H = +(process.env.H || Math.round((W * 9) / 16));
const srv = await serve();
const b = process.env.CHROME && !process.env.WEBKIT ? await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }) : await pw.webkit.launch();
const p = await b.newPage({ viewport: { width: W, height: H } }); p.setDefaultTimeout(280000);
for (const s of ['SIGHUP', 'SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
b.on('disconnected', () => process.exit(1));
const logs = []; p.on('console', m => { if (['error', 'warning', 'log'].includes(m.type())) logs.push(m.text().slice(0, 1500)); }); p.on('pageerror', e => logs.push('ERR ' + e.message));
const boot = async () => { await p.goto(`${process.env.STORMLIGHT_URL || srv.url}?trailer=1&q=${process.env.Q || 'high'}`); await p.waitForFunction(() => window.__TRAILER__, null, { timeout: 90000 }); await p.addScriptTag({ content: STAGE }); await p.evaluate(() => window.READY); };
await boot();
createServer(async (req, res) => {
  let s = ''; for await (const c of req) s += c; let out = '';
  try {
    const { code, shot, reload } = JSON.parse(s);
    if (reload) await boot();
    if (code) { const r = await p.evaluate(`(async()=>{${code}\n})()`); if (r !== undefined) out += typeof r === 'string' ? r : JSON.stringify(r); }
    if (shot) { if (shot.endsWith('.png')) await p.screenshot({ path: shot }); else writeFileSync(shot, Buffer.from(await p.evaluate(() => window.G.canvas.toDataURL('image/jpeg', 0.9).slice(23)), 'base64')); }
  } catch (e) { out = 'ERROR ' + e.message + out; }
  if (logs.length) { out += '\n' + logs.join('\n'); logs.length = 0; }
  res.end(out + '\n');
}).listen(PORT, '127.0.0.1', () => console.log('ready'));
