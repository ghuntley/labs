// Fixed comparison shots for judging the picture. Each shot in ../bench/shots.json names the film second it answers to.
//
//   node tests/big-lebowski/tools/bench.mjs OUT [--by early] [--tag face,set] [--only regex] [--every 3] [--list extra.json]
//                                              [--q high] [--size 960x540] [--root DIR] [--check]
//   node tests/big-lebowski/tools/bench.mjs --check            headless: every trigger is still reached
//   /tmp/bl/env/bin/python tests/big-lebowski/tools/sheet.py OUT.jpg --cols film,before=DIR,after=OUT [--only regex]
//
// Lines are timed by their text here, so a shot lands on the same moment whether or not voices are present.
// --root renders another checkout (for example a worktree of an older commit) with this list.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
const flag = k => { const i = args.indexOf('--' + k); return i >= 0 && !!args.splice(i, 1); };
const by = opt('by', ''), tag = opt('tag', ''), only = opt('only', ''), every = +opt('every', 1), list = opt('list', ''), q = opt('q', 'high'), size = opt('size', '960x540');
const root = path.resolve(opt('root', path.join(here, '../../..'))), check = flag('check');

let shots = JSON.parse(fs.readFileSync(list || path.join(here, '../bench/shots.json'), 'utf8'));
if (by) shots = shots.filter(s => by.split(',').includes(s.by));
if (tag) shots = shots.filter(s => tag.split(',').some(t => s.tags?.includes(t)));
if (only) shots = shots.filter(s => new RegExp(only).test(s.name) || new RegExp(only).test(s.ch));
if (every > 1) shots = shots.filter((_, i) => i % every === 0);
if (!shots.length) { console.error('no shots match'); process.exit(1); }

if (check) {
  const J = p => import(pathToFileURL(path.join(root, 'games/big-lebowski/js', p)).href);
  const [{ chapterIndex }, { loadChapter, loadLayout }, { Director }, { pilot }] = await Promise.all(['core/chapters.js', 'core/load.js', 'core/director.js', 'core/pilot.js'].map(J));
  let bad = 0;
  for (const o of shots) {
    if (o.preview) continue;
    try {
      const ch = await loadChapter(chapterIndex(o.ch)), g = new Director(ch, o.s || 0, await loadLayout(ch.scenes[o.s || 0].set), {}, { until: o.mark ?? -1, seed: o.seed, flags: o.flags });
      g.start();
      const there = () => (o.line ? (g.dlg || g.bg)?.line?.text.includes(o.line) : o.block ? g.talking?.id === o.block || g.dlg?.line?.block === o.block : o.game ? g.game?.kind === o.game || g.ctl === o.game : true);
      for (let n = 0; n < 60000 && g.mode === 'play' && !there(); n++) g.update(1 / 30, pilot(g, { pace: 0.05 }));
      if (!there()) { bad++; console.log('UNREACHED', o.name, o.ch, o.s, o.line || o.block || o.game); continue; }
      for (let k = 0; k < Math.round((o.at ?? o.skip ?? 0) * 60); k++) g.update(1 / 60, pilot(g, { pace: Infinity }));
      if (g.mode !== 'play') { bad++; console.log('ENDED', o.name); }
    } catch (e) { bad++; console.log('ERROR', o.name, e.message); }
  }
  console.log(`${shots.length - bad}/${shots.length} shots reached`);
  process.exit(bad ? 1 : 0);
}

const out = path.resolve(args[0] || '/tmp/bench'); fs.mkdirSync(out, { recursive: true });
// Rendered aside and merged in, so that several runs can fill one folder.
const tmp = fs.mkdtempSync('/tmp/bench-'), file = path.join(tmp, 'list.json');
fs.writeFileSync(file, JSON.stringify(shots.map(({ by, tags, ref, ...s }) => ({ ...s, mute: true, cost: true }))));
const r = spawnSync(process.execPath, [path.join(root, 'tests/big-lebowski/tools/shot.mjs'), file, tmp, '--q', q, '--size', size], { stdio: 'inherit' });
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(out, f), 'utf8')); } catch { return d; } };
for (const s of shots) if (fs.existsSync(path.join(tmp, s.name + '.jpg'))) fs.copyFileSync(path.join(tmp, s.name + '.jpg'), path.join(out, s.name + '.jpg'));
let stats = {}; try { stats = JSON.parse(fs.readFileSync(path.join(tmp, 'stats.json'), 'utf8')); } catch { /* nothing rendered */ }
const all = new Map(read('shots.json', []).map(s => [s.name, s])); for (const s of shots) all.set(s.name, s);
fs.writeFileSync(path.join(out, 'shots.json'), JSON.stringify([...all.values()], null, 1));
fs.writeFileSync(path.join(out, 'refs.json'), JSON.stringify({ ...read('refs.json', {}), ...Object.fromEntries(shots.map(s => [s.name, s.ref])) }));
fs.writeFileSync(path.join(out, 'stats.json'), JSON.stringify({ ...read('stats.json', {}), ...stats }, null, 1));
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(r.status ?? 1);
