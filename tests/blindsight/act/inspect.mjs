// Runs scenes headless and reports what the director and performers chose.
//   node tests/blindsight/act/inspect.mjs [regex] [--list file] [--js 'expression over (A, V, g, act)']
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { createServer } from 'node:http';
const here = dirname(import.meta.filename), root = resolve(here, '../../..');
const pw = createRequire(import.meta.url)(process.env.PW || '/tmp/pw/node_modules/playwright-core');
const av = process.argv.slice(2), A = {}; let rx = '.';
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[++i]; else rx = av[i];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' };
const srv = createServer(async (q, res) => { try { let f = resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if ((await stat(f)).isDirectory()) f += '/index.html'; res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }).end(await readFile(f)); } catch { res.writeHead(404).end(); } });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const chrome = process.env.CHROME || ['/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
const br = await pw.chromium.launch({ executablePath: chrome, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await br.newPage({ viewport: { width: 640, height: 360 } }); page.setDefaultTimeout(200000);
page.on('pageerror', e => console.log('[pageerror]', e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) console.log(m.text().slice(0, 800)); });
await page.goto(`http://127.0.0.1:${srv.address().port}/games/blindsight/?trailer=1&q=${A.q || 'low'}`);
await page.waitForFunction(() => window.__TRAILER__);
for (const s of JSON.parse(readFileSync(A.list || here + '/shots.json', 'utf8')).filter(s => new RegExp(rx).test(s.id))) {
  const r = await page.evaluate(async ([s, js]) => {
    const A = window.__TRAILER__, V = A.view, { hub } = await import('/games/blindsight/js/gfx/core/hub.js'), act = hub.services.act;
    const t0 = performance.now(); await A.scene(s.scene, { seed: 7, warm: 0.6, voice: true, ...s.o }); const g = A.game; A.skip(s.at ?? 1);
    const f = v => v && [v.x, v.y, v.z].map(x => +x.toFixed(2)).join(',');
    if (js) return new Function('A', 'V', 'g', 'act', 'f', `return (${js})`)(A, V, g, act, f);
    const S = act.director.shot;
    return { ms: Math.round(performance.now() - t0), p: f(g.p), cam: f(V.camPos), fov: Math.round(V.fov), on: S?.a?.id, with: S?.with?.id, size: S?.size?.toFixed(2),
      cast: [...V.figs].filter(([, x]) => x.actor).map(([id, x]) => `${id}:${x.actor.state}/${x.actor.clip}${x.intent.gesture ? '+' + x.intent.gesture : ''}${x.actor.table ? '[table ' + x.actor.table.y.toFixed(2) + '@' + x.actor.table.d.toFixed(2) + ']' : ''}${x.actor.hold ? '[' + x.actor.hold + ']' : ''}@${f(x.root.position)}`).join(' ') };
  }, [s, A.js || '']);
  console.log(s.id, JSON.stringify(r));
}
await br.close(); srv.close();
