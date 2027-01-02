// node tests/shrek-the-third/motion/studio.mjs job.json|'{...}' out.jpg [more pairs]
// Shorthand: --cast shrek --clips jab,kick [--both] [--n 6] [--base fight_idle] out.jpg
//            --frame close|medium|ecu|low|high frames the shot from actor.eye as the game camera does
//            --cast shrek --raw walk,idle out.jpg     --cast shrek --say angry,happy out.jpg     --cast shrek --speed 1.5,5 out.jpg
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { serve, browser, page, args } from '../tools/lib.mjs';

const o = args(), jobs = [], { CLIPS } = await import('../../../games/shrek-the-third/core/vocab.js');
const [w, h] = (o.size || '200x240').split('x').map(Number), n = +(o.n || 6);
const all = {}; for (const k of ['yaw', 'pitch', 'zoom', 'dur', 'seed', 'from', 'warm']) if (o[k] !== undefined) all[k] = +o[k];
for (const k of ['base', 'frame']) if (o[k]) all[k] = o[k];
if (o.held) all.held = { handR: o.held };
const both = rows => (o.both ? rows.flatMap(r => [{ ...r, on: false }, r]) : rows);
const casts = String(o.cast || 'townsman').split(',');
let rows = null;
if (o.clips) rows = casts.flatMap(cast => o.clips.split(',').map(c => (CLIPS[c]?.loop ? { cast, base: c } : { cast, clip: c })));
if (o.raw) rows = casts.flatMap(cast => o.raw.split(',').map(raw => ({ cast, raw })));
if (o.say) rows = casts.flatMap(cast => o.say.split(',').map(emo => ({ cast, say: { emo, int: +(o.int || 0.8) } })));
if (o.speed) rows = casts.flatMap(cast => String(o.speed).split(',').map(v => ({ cast, speed: +v, dir: +(o.dir || 0) })));
if (rows) jobs.push([{ w, h, n, all, rows: both(rows) }, o._[0] || '/tmp/m/out.jpg']);
else for (let i = 0; i < o._.length; i += 2) jobs.push([JSON.parse(existsSync(o._[i]) ? readFileSync(o._[i], 'utf8') : o._[i]), o._[i + 1]]);

const srv = await serve(0, { '/__motion/': import.meta.dirname });
const b = await browser();
const p = await page(b, srv.url.replace(/\/games.*/, '/__motion/studio.html'), { verbose: true });
let code = 0;
try {
  for (let i = 0; i < 900 && !p.errors.length && !(await p.evaluate(() => window.ready)); i++) await p.waitForTimeout(100);
  if (p.errors.length) throw new Error('studio failed to load');
  for (const [job, out] of jobs) {
    const st = await p.evaluate(j => window.run(j), job); for (const s of st) console.log(JSON.stringify(s));
    const data = await p.evaluate(() => document.querySelector('canvas').toDataURL('image/jpeg', 0.88));
    mkdirSync(dirname(resolve(out)), { recursive: true }); writeFileSync(resolve(out), Buffer.from(data.split(',')[1], 'base64')); console.log(out);
  }
} catch (e) { console.error(e); code = 1; }
if (p.errors.length) code = 1;
await b.close(); srv.close(); process.exit(code);
