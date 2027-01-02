// Strips of frames for reviewing motion in a neutral studio.
//   node tests/the-dark-forest/motion/review.mjs out.jpg <set | rows.json | '[{...}]'> [w=240] [h=320]
// Sets are in sets.mjs. ROOT=dir reviews another checkout.
import { createRequire } from 'node:module';
import { writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve } from '../shots.mjs';
import SETS from './sets.mjs';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const [out, what, ...rest] = process.argv.slice(2), o = Object.fromEntries(rest.map(a => a.split('=')));
let rows = SETS[what] || (what.startsWith('clips:') ? what.slice(6).split(',').map(clip => ({ clip, id: o.id || 'luoji', n: +(o.n || 6), every: +(o.every || 1), warm: 0.1, yaw: +(o.yaw || 0.5) })) : JSON.parse(what.startsWith('[') ? what : readFileSync(what, 'utf8')));
if (o.only) rows = rows.slice(...o.only.split('-').map(Number));
const srv = await serve(resolve(process.env.ROOT || resolve(import.meta.dirname, '../../..')));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', ...(process.env.GL_ARGS ?? '--enable-unsafe-swiftshader').split(' ').filter(Boolean)] });
const p = await b.newPage({ viewport: { width: 400, height: 400 } }); p.setDefaultTimeout(0);
let errors = 0;
p.on('pageerror', e => { console.log('error', e.stack || e.message); process.exit(1); });
p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { if (errors++ < 5) console.log('error', m.text().slice(0, 2000)); } else if (process.env.LOG) console.log(m.text()); });
await p.route('**/motion/studio.html*', r => r.fulfill({ contentType: 'text/html', body: readFileSync(resolve(import.meta.dirname, 'studio.html'), 'utf8') }));
await p.goto(`http://127.0.0.1:${srv.address().port}/tests/the-dark-forest/motion/studio.html?q=${o.q || 'medium'}`);
await p.waitForFunction('window.V?.ready', null, { timeout: 90000 });
const img = await p.evaluate(s => window.V.sheet(s), { rows, w: +(o.w || 240), h: +(o.h || 320), cols: +(o.cols || 1) });
writeFileSync(out, Buffer.from(img.split(',')[1], 'base64')); console.log(out);
await b.close(); srv.close();
if (errors) process.exitCode = 1;
