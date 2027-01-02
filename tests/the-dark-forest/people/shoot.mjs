// Contact sheets of the cast in a neutral studio.
//   node tests/the-dark-forest/people/shoot.mjs out.jpg luoji,shi[:costume] [cam=face:0.4] [cols=6] [w=320] [h=320] [q=high] [moods=joy,sad] [poses=sit,walk] [json='{...}']
// cam kinds: face eyes mouth bust mid hand full, as kind:yaw:zoom:pitch. Several cams may be joined with '+'.
import { createRequire } from 'node:module';
import { writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve } from '../shots.mjs';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const [out, ids, ...rest] = process.argv.slice(2), o = Object.fromEntries(rest.map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
const cams = (o.cam || 'face:0.4').split('+').map(c => { const [k, ...n] = c.split(':'); return [k, ...n.map(Number)]; });
const each = o.each ? JSON.parse(o.each) : {};
let cells = [];
for (const id of ids.split(',')) for (const cam of cams) {
  if (o.moods) for (const mood of o.moods.split(',')) cells.push({ id, cam, mood });
  else if (o.poses) for (const pose of o.poses.split(',')) cells.push(pose === 'walk' ? { id, cam, speed: 1.4, label: id + ' walk' } : pose === 'run' ? { id, cam, speed: 5, label: id + ' run' } : { id, cam, pose });
  else if (o.w8) for (const w of o.w8.split(',')) cells.push({ id, cam, w: { [w]: 1 }, label: w });
  else cells.push({ id, cam, label: cams.length > 1 ? `${id} ${cam.join(' ')}` : id });
}
const spec = o.json ? JSON.parse(o.json.startsWith('{') ? o.json : readFileSync(o.json, 'utf8')) : { cells, each, cols: +(o.cols || Math.min(6, cells.length)), w: +(o.w || 320), h: +(o.h || 320) };
const root = resolve(process.env.ROOT || resolve(import.meta.dirname, '../../..'));
const srv = await serve(root);
const gl = process.env.GL_ARGS ?? '--enable-unsafe-swiftshader';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', ...gl.split(' ').filter(Boolean)] });
const p = await b.newPage({ viewport: { width: 400, height: 400 } }); p.setDefaultTimeout(0);
let errors = 0, started = false;
p.on('pageerror', e => { errors++; console.log('error', e.stack || e.message); if (!started) process.exit(1); });
p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { if (errors++ < 5) console.log('error', m.text().slice(0, 3000)); } else if (process.env.LOG) console.log(m.text()); });
p.on('response', r => { if (r.status() >= 400 && !r.url().includes('favicon')) { errors++; console.log('missing', r.url()); } });
if (process.env.ROOT) await p.route('**/studio.html*', r => r.fulfill({ contentType: 'text/html', body: readFileSync(resolve(import.meta.dirname, 'studio.html'), 'utf8') }));
await p.goto(`http://127.0.0.1:${srv.address().port}/tests/the-dark-forest/people/studio.html?q=${o.q || 'high'}`);
await p.waitForFunction('window.V?.ready', null, { timeout: 60000 }); started = true;
const r = await p.evaluate(s => window.V.sheet(s), spec);
writeFileSync(out, Buffer.from(r.img.split(',')[1], 'base64'));
for (const [k, v] of Object.entries(r.info)) console.log(k, JSON.stringify(v));
await b.close(); srv.close();
if (errors) process.exitCode = 1;
