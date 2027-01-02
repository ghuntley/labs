#!/usr/bin/env node
// Captures a scene from a running game for the baker, and photographs it before and after relighting.
//
//   node tools/light/capture.mjs <url> <adapter.mjs> [--out /tmp/cap] [--id name] [--query k=v]
//   node tools/light/capture.mjs <url> <adapter.mjs> --bake [--quality draft] [--profile lite|volume] [--budget KB] [--set k=v] [--shots dir]
//   node tools/light/capture.mjs <url> <adapter.mjs> --shots dir [--only after|before] [--cams a,b] [--variant v] [--opts '{json}'] [--eval js]
//
// <url> is absolute, or a path such as /games/recursion/?trailer=1 served from the repository root.
// The adapter is an ES module loaded in the page. It exports default async (ctx) => ({
//   root, renderer, scene, camera, three,     // the host's objects; `three` is the host's THREE namespace
//   capture: { ... },                          // options for captureScene
//   relight: { ... },                          // options for light.relight
//   cameras: { name: { pos, target, fov } },
//   look(cam), render(n),                      // place the camera and draw n frames
//   applied(handle, light), removed(),         // optional hooks around relighting
// }).
// Bakes go to <--lib dir>/<id>/, served at /lib/light/<id>/.
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const HOME = process.env.KIT_HOME || '/tmp/kit';
const req = createRequire(path.join(process.env.KIT_NODE || path.join(HOME, 'node_modules'), 'x.js'));
const { chromium } = req('playwright-core');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; }, has = k => args.includes('--' + k);
const [target, adapter] = args;
if (!target || !adapter) { console.error(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 17).join('\n')); process.exit(1); }
const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), ROOT = path.resolve(KIT, '../..');
const out = path.resolve(opt('out', '/tmp/cap')), lib = path.resolve(opt('lib', path.join(HOME, 'lib/light'))), shots = opt('shots');
const [W, H] = opt('size', '1280x720').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const mounts = { '/__kit/': path.join(KIT, 'runtime'), '/__adapter/': path.dirname(path.resolve(adapter)), '/lib/light/': lib, '/lib/': path.join(HOME, 'lib') };
let saved = null;
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (q.method === 'POST' && u.startsWith('/__save/')) {
    const parts = []; q.on('data', c => parts.push(c));
    q.on('end', () => { saved = path.join(out, path.basename(u)); fs.writeFileSync(saved, Buffer.concat(parts)); s.end('ok'); });
    return;
  }
  let f = path.join(ROOT, u);
  for (const [m, d] of Object.entries(mounts)) if (u.startsWith(m)) { f = path.join(d, u.slice(m.length)); break; }
  if (u.endsWith('/')) f = path.join(f, 'index.html');
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'access-control-allow-origin': '*' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
const origin = `http://localhost:${srv.address().port}`;

const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-unsafe-swiftshader', '--disable-web-security', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.setDefaultTimeout(600000);
  p.on('pageerror', e => { console.error('PAGEERR', e.message); code = 1; });
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' || process.env.VERBOSE) console.error(m.type(), m.text().slice(0, 3000)); });
  await p.goto(/^https?:/.test(target) ? target : origin + target, { waitUntil: 'load' });
  const info = await p.evaluate(async ([origin, mod, query, id]) => {
    const kit = await import(origin + '/__kit/light/index.js');
    const params = new URLSearchParams(query);
    const A = await (await import(`${origin}/__adapter/${mod}`)).default({ params, kit, origin });
    A.cameras ||= A.capture?.cameras || {};
    window.__KL = { A, kit, origin, id };
    return { id: id || A.capture?.id || 'capture', cams: Object.keys(A.cameras) };
  }, [origin, path.basename(adapter), opt('query', ''), opt('id')]);

  if (!shots || has('bake') || has('capture')) {
    const rep = await p.evaluate(async id => {
      const { A, kit, origin } = window.__KL;
      const cap = await kit.captureScene(A.root, { cameras: A.cameras, ...A.capture, id });
      await fetch(`${origin}/__save/${id}.bin`, { method: 'POST', body: cap.bytes });
      return cap.report;
    }, info.id);
    console.log('captured', saved, (fs.statSync(saved).size / 1e6).toFixed(2) + ' MB', JSON.stringify(rep));
  }
  if (has('bake')) {
    const py = fs.existsSync(path.join(HOME, 'venv/bin/python')) ? path.join(HOME, 'venv/bin/python') : 'python3';
    const extra = args.flatMap((a, i) => ['--set', '--profile', '--budget'].includes(a) ? [a, args[i + 1]] : []);
    const r = spawnSync(py, ['-m', 'light', 'bake', saved, '--out', lib, '--quality', opt('quality', 'draft'), ...extra], { stdio: 'inherit', env: { ...process.env, PYTHONPATH: path.join(KIT, 'py') } });
    if (r.status) throw new Error('bake failed');
  }
  if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    const cams = opt('cams') ? opt('cams').split(',') : info.cams.length ? info.cams : [''];
    const shoot = async tag => {
      for (const c of cams) {
        await p.evaluate(async ([c, n]) => { const { A } = window.__KL; if (c) await A.look?.(A.cameras[c], c); await A.render?.(n); }, [c, +opt('steps', 3)]);
        await p.screenshot({ path: path.join(shots, `${c || 'view'}-${tag}.jpg`), type: 'jpeg', quality: 92 });
      }
    };
    const only = opt('only');
    if (only !== 'after') await shoot('before');
    if (only !== 'before') {
      const rep = await p.evaluate(async ([id, tier, over, variant, debug]) => {
        const { A, kit, origin } = window.__KL;
        const light = await kit.embed({ renderer: A.renderer, scene: A.scene, camera: A.camera, tier, debug: !!debug });
        const t = performance.now();
        const h = await light.relight(`${origin}/lib/light/${id}/`, A.root, { three: A.three, variant: variant || undefined, ...A.relight, ...over });
        const ms = performance.now() - t;
        await A.applied?.(h, light);
        if (debug) h.shading?.debug(debug);
        window.__KL.h = h; window.__KL.light = light;
        return { ...h.stats(), loadMs: Math.round(ms) };
      }, [info.id, opt('tier', 'high'), JSON.parse(opt('opts', '{}')), opt('variant'), +opt('debug', 0)]);
      console.log('relit', JSON.stringify(rep));
      // --eval runs in the page with `h` (the handle), `light` and `A` (the adapter) in scope
      if (opt('eval')) console.log('eval', JSON.stringify(await p.evaluate(`(async ({ h, light, A }) => { ${opt('eval')} })(window.__KL)`)));
      await shoot(opt('tag', 'after'));
    }
  }
} catch (e) { console.error(e.stack || e.message); code = 1; } finally { await b.close(); srv.close(); }
process.exit(code);
