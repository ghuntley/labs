// Motion strips on the real characters, optionally beside an earlier version of the animator.
//   node tests/shrek/anim/film.mjs out.jpg shrek/roar,fiona/shrug,knight/thrust/sword [--old <git ref>] [--n 6] [--yaw 0.6] [--size 200x240] [--per 2]
//   A clip '@name' plays a raw library clip; 'say:angry' talks. Rows may also come from a JSON file of
//   { who, clip, held, dur, at, yaw, pitch, zoom, live, data, setup } where setup is JS run with X in scope.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, cp, rm } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { extname, resolve } from 'node:path';
import { launch } from '../tools/browser.mjs';

const root = resolve(import.meta.dirname, '../../..'), [out, list, ...rest] = process.argv.slice(2), A = {};
for (let i = 0; i < rest.length; i += 2) A[rest[i].slice(2)] = rest[i + 1];
let rows = list.endsWith('.json') ? JSON.parse(await readFile(list, 'utf8')) : list.split(',');
if (A.who) rows = rows.map(r => (typeof r === 'string' && !r.includes('/') ? `${A.who}/${r}` : r));
if (A.live) rows = rows.map(r => (typeof r === 'string' ? (([who, clip, held]) => ({ who, clip, held, live: true }))(r.split('/')) : r));
let old = null;
if (A.old) {
  old = await mkdtemp('/tmp/oldanim-');
  execSync(`git -C ${root} archive ${A.old} games/shrek/anim games/shrek/assets/anim | tar -x -C ${old}`);
  await cp(`${old}/games/shrek/assets/anim`, `${old}/games/shrek/anim/assets`, { recursive: true });
}
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = p === '/extra.bin' ? A.extra : p.startsWith('/dev/') ? resolve(import.meta.dirname, 'studio', '.' + p.slice(4)) : p.startsWith('/games/shrek/_old/') ? resolve(old, 'games/shrek/anim', '.' + p.slice(17)) : resolve(root, '.' + p);
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream' }).end(b); } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const browser = await launch(), page = await browser.newPage();
page.on('pageerror', e => console.log('[pageerror]', e.stack || e));
page.on('console', m => { if (/error|warn|log/.test(m.type())) console.log(`[${m.type()}]`, m.text().slice(0, 1200)); });
await page.goto(`http://127.0.0.1:${srv.address().port}/dev/index.html${A.extra ? '?extra' : ''}`);
await page.waitForFunction(() => window.READY, null, { timeout: 90000 });
const [w, h] = (A.size || '180x220').split('x').map(Number);
const url = await page.evaluate(([r, o]) => window.film(r, o), [rows, { old: !!old, n: +(A.n || 6), w, h, yaw: +(A.yaw ?? 0.6), per: +(A.per || (old ? 2 : 1)) }]);
await writeFile(out, Buffer.from(url.split(',')[1], 'base64'));
await browser.close(); srv.close(); if (old) await rm(old, { recursive: true });
console.log(out); process.exit(0);
