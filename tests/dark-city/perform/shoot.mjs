// Renders frame strips or clips with sound from the studio.
//   node tests/dark-city/perform/shoot.mjs out_dir specs.json [--only regex] [--size 240x240] [--n 8] [--cols 8] [--q high]
//   node tests/dark-city/perform/shoot.mjs out_dir specs.json --clip [--size 480x480] [--fps 25]
// specs.json: [{ name, ...spec for studio.js }]. ROOT=/other/checkout renders another checkout with this studio.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch, open } from '../tools/browser.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), root = process.env.ROOT || path.resolve(here, '../../..');
const [out, file, ...av] = process.argv.slice(2), O = {};
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) O[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
let list = JSON.parse(file.startsWith('[') ? file : fs.readFileSync(file, 'utf8'));
if (O.only) list = list.filter(s => new RegExp(O.only).test(s.name));
const [w, h] = (O.size || (O.clip ? '480x480' : '240x240')).split('x').map(Number);
fs.mkdirSync(out, { recursive: true });

const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const f = /^\/tests\/dark-city\/perform\/(dev\.html|studio\.js)$/.test(p) ? path.join(here, path.basename(p)) : path.join(root, p);
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); s.end(d); });
}).listen(0);
const b = await launch(), page = await open(b, `http://localhost:${srv.address().port}/tests/dark-city/perform/dev.html?shot&q=${O.q || 'high'}`, { w: 640, h: 640 });
page.setDefaultTimeout(600000);
await page.waitForFunction(() => window.studio);
const save = (f, d) => fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'));
for (const s of list) {
  const t0 = Date.now();
  try {
    if (!O.clip) {
      const r = await page.evaluate(([s, o]) => window.studio.strip(s, o), [s, { w: s.w || w, h: s.h || h, n: O.n && +O.n, cols: O.cols && +O.cols }]);
      save(`${out}/${s.name}.jpg`, r.img);
    } else {
      const fps = +(O.fps || 25), dir = `${out}/${s.name}.frames`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
      const info = await page.evaluate(([s, o]) => window.studio.begin(s, o), [s, { w, h, fps }]);
      let n = 0;
      for (;;) { const fr = await page.evaluate(() => window.studio.more(25)); for (const d of fr) save(`${dir}/${String(n++).padStart(5, '0')}.jpg`, d); if (fr.length < 25) break; }
      const args = ['-y', '-v', 'error', '-framerate', String(fps), '-i', `${dir}/%05d.jpg`];
      info.lines.forEach((l, i) => {
        const pk = fs.readFileSync(`${root}/games/dark-city/assets/voice/${l.ch}.bin`), f = `${dir}/${i}.mp3`; fs.writeFileSync(f, pk.subarray(l.bytes[0], l.bytes[0] + l.bytes[1])); args.push('-i', f);
      });
      if (info.lines.length) args.push('-filter_complex', info.lines.map((l, i) => `[${i + 1}]adelay=${Math.round(l.at * 1000)}:all=1[a${i}]`).join(';') + ';' + info.lines.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${info.lines.length}:normalize=0,apad[a]`, '-map', '0:v', '-map', '[a]', '-c:a', 'aac', '-shortest');
      execFileSync('ffmpeg', [...args, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', `${out}/${s.name}.mp4`]);
      fs.rmSync(dir, { recursive: true, force: true });
    }
    console.log(s.name, `${((Date.now() - t0) / 1000).toFixed(1)}s`);
  } catch (e) { console.log('FAIL', s.name, e.message.split('\n').slice(0, 3).join(' ')); process.exitCode = 1; }
}
await b.close(); srv.close();
