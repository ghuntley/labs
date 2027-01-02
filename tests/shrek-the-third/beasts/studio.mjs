// node tests/shrek-the-third/beasts/studio.mjs job.json|'{...}' out.jpg  [more job/out pairs]
// Shorthands: --compare shrek  --turn shrek,fiona [--old 1]  --faces shrek  --clips shrek@wave,jab  --lineup a,b,c
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, browser, page } from '../tools/lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { FACES, CLIPS, CAST } = await import('../../../games/shrek-the-third/core/vocab.js');
const argv = process.argv.slice(2), jobs = [];
const opt = {}; const rest = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[++i]; else rest.push(argv[i]);
const [w, h] = (opt.size || '320x400').split('x').map(Number);
const all = {}; for (const k of ['frame', 'base', 'face', 'clip']) if (opt[k]) all[k] = opt[k];
for (const k of ['yaw', 'pitch', 'zoom', 'speed', 't', 'u', 'seed', 'lod']) if (opt[k] !== undefined) all[k] = +opt[k];
if (opt.fx) all.fx = Object.fromEntries(opt.fx.split(',').map(f => [f, 1]));
if (opt.held) all.held = { handR: opt.held };
if (opt.old) all.old = true;
if (opt.turn) { const ids = opt.turn.split(','), yaws = (opt.yaws || '0,0.7,1.57,3.14').split(',').map(Number); jobs.push([{ cols: +opt.cols || yaws.length, w, h, all, cells: ids.flatMap(cast => yaws.map(yaw => ({ cast, yaw }))) }, rest[0]]); }
else if (opt.faces) { const list = opt.list ? opt.list.split(',') : FACES; jobs.push([{ cols: +opt.cols || 6, w: opt.size ? w : 256, h: opt.size ? h : 256, all: { frame: 'face', yaw: 0.25, ...all }, cells: list.map(face => ({ cast: opt.faces, face, label: face })) }, rest[0]]); }
else if (opt.clips) { const [cast, list] = opt.clips.split('@'); const n = +opt.n || 5; const names = list === 'all' ? Object.keys(CLIPS) : list.split(',');
  jobs.push([{ cols: +opt.cols || (n === 1 ? 8 : n), w: opt.size ? w : 220, h: opt.size ? h : 260, all: { yaw: 0.7, ...all }, cells: names.flatMap(clip => { const loop = CLIPS[clip]?.loop; return Array.from({ length: n }, (_, i) => { const u = n === 1 ? undefined : (i + (loop ? 0 : 0.5)) / n; return loop ? { cast, base: clip, t: (u ?? 0.3) * CLIPS[clip].dur, label: `${clip} ${(u ?? 0.3).toFixed(2)}` } : { cast, clip, u }; }); }) }, rest[0]]); }
else if (opt.compare) { // before and after rows for each character
  const views = [{ yaw: 0.4 }, { yaw: 1.57 }, { yaw: 3.14 }, { frame: 'face', yaw: 0.3 }, { frame: 'face', yaw: 0.3, face: 'laugh' }, { base: 'walk', speed: 1.6, t: 0.3, yaw: 0.9 }, { base: 'fight_idle', clip: 'jab', yaw: 0.9 }, { base: 'sit', yaw: 0.9 }];
  jobs.push([{ cols: views.length, w: opt.size ? w : 240, h: opt.size ? h : 300, all, cells: opt.compare.split(',').flatMap(cast => [true, false].flatMap(old => views.map(v => ({ cast, old, ...v, label: `${old ? 'before' : 'after'} ${v.face || v.clip || v.base || cast}` })))) }, rest[0]]);
}
else if (opt.lineup) { let ids = opt.lineup === 'all' ? Object.keys(CAST) : opt.lineup === 'costumes' ? Object.entries(CAST).flatMap(([k, v]) => v[3].map(c => k + ':' + c)) : opt.lineup.split(','); jobs.push([{ cols: +opt.cols || 6, w, h, all, cells: ids.map(cast => ({ cast })) }, rest[0]]); }
else for (let i = 0; i < rest.length; i += 2) jobs.push([JSON.parse(existsSync(rest[i]) ? readFileSync(rest[i], 'utf8') : rest[i]), rest[i + 1]]);

if (opt.pre) for (const [j] of jobs) j.pre = opt.pre;
const srv = await serve(0, { '/__studio/': here, ...(opt.mount ? { '/__tmp/': resolve(opt.mount) } : {}) });
const b = await browser();
const p = await page(b, srv.url.replace(/\/games.*/, '/__studio/studio.html'), { verbose: true });
let code = 0;
try {
  await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
  for (const [job, out] of jobs) {
    const st = await p.evaluate(j => window.run(j), job);
    const seen = new Set(); for (const s of st) { const k = s.cast || s.crowd || JSON.stringify(s); if (!seen.has(k)) { seen.add(k); console.log(JSON.stringify(s)); } }
    const data = await p.evaluate(() => document.querySelector('canvas').toDataURL('image/jpeg', 0.9));
    mkdirSync(dirname(resolve(out || '/tmp/shots/studio.jpg')), { recursive: true }); writeFileSync(resolve(out || '/tmp/shots/studio.jpg'), Buffer.from(data.split(',')[1], 'base64'));
    console.log(out);
  }
} catch (e) { console.error(e); code = 1; }
if (p.errors.length) code = 1;
await b.close(); srv.close(); process.exit(code);
