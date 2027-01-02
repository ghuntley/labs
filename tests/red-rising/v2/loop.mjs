#!/usr/bin/env node
// One command per improvement loop: capture the fixed shots, measure them and lay them beside
// the baseline and the previous loop.
//
//   node tests/red-rising/v2/loop.mjs                  next loop: all shots at 1280x720 on high
//   node tests/red-rising/v2/loop.mjs hall faces       only these shots, tags or groups (a quick look)
//   node tests/red-rising/v2/loop.mjs --fast combat    half size, for trying things out
//   node tests/red-rising/v2/loop.mjs --n 7            recapture loop 7 in place
//   node tests/red-rising/v2/loop.mjs motion [shots]   strips of motion for shots that define `motion`
//   node tests/red-rising/v2/loop.mjs sweep [--every 3] [--tier medium]   every scene, small, flagged
//   node tests/red-rising/v2/loop.mjs review 1 [shots] 12 or more before/after pairs for a review gate
//   node tests/red-rising/v2/loop.mjs log "problem" "change" large [--commit sha]
//   node tests/red-rising/v2/loop.mjs base             make sure the baseline exists
//
// Options: --tier --size --gfx webgl|webgpu --query k=v --jobs --force --ref <image or folder> --out <dir>
// Output goes to $RR_WORK/loops/NNN (/tmp/rr by default): shots, sheet.jpg, compare-N.jpg, metrics.json, report.md.
// The baseline comes from $RR_NOTES/baseline when that folder exists and is captured otherwise.
import fs from 'node:fs';
import path from 'node:path';
import { HERE, REPO, WORK, args, readJson, baselineRoot, darkroom, flags, git } from './harness.mjs';
import { capture, shotList, Pool } from './capture.mjs';

const a = args(undefined, ['fast', 'force', 'quiet']);
const NOTES = process.env.RR_NOTES || '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/games/red-rising';
const LOOPS = path.join(WORK, 'loops');
const GROUPS = { faces: ['face'], fight: ['combat'], places: ['interior', 'exterior', 'underground'], quick: [] };
const list = shotList();
const common = { tier: a.tier, size: a.size || (a.fast ? '640x360' : '1280x720'), gfx: a.gfx, query: a.query, jobs: a.jobs, force: a.force, settle: a.settle, log: a.quiet ? () => {} : console.log };
const pool = new Pool();
const pad = n => String(n).padStart(3, '0');
const loops = () => (fs.existsSync(LOOPS) ? fs.readdirSync(LOOPS).filter(d => /^\d+$/.test(d) && fs.existsSync(path.join(LOOPS, d, 'manifest.json'))).map(Number).sort((x, y) => x - y) : []);
const shotsIn = d => Object.fromEntries(readJson(path.join(d, 'manifest.json'), { shots: [] }).shots.filter(s => fs.existsSync(path.join(d, s.file))).map(s => [s.id, { ...s, path: path.join(d, s.file) }]));

function pick(words) {
  if (!words.length) return [];
  const ids = new Set();
  for (const w of words.flatMap(x => x.split(','))) {
    const hit = list.shots.filter(s => s.id === w || s.scene === w || s.group === w || (w === 'quick' && s.pick) || (GROUPS[w] || [w]).some(t => s.tags?.includes(t)));
    const found = hit.length ? hit : list.shots.filter(s => s.id.includes(w));
    if (!found.length) { console.error(`no shot or tag "${w}". Shots: ${list.shots.map(s => s.id).join(' ')}\nTags: ${[...new Set(list.shots.flatMap(s => s.tags || []))].join(' ')}`); process.exit(1); }
    found.forEach(s => ids.add(s.id));
  }
  return [...ids];
}

// Baseline frames for these shots, from the store or captured now.
async function baseline(ids) {
  const dir = path.join(WORK, 'baseline'), kept = path.join(NOTES, 'baseline');
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(path.join(dir, 'manifest.json')) && fs.existsSync(path.join(kept, 'manifest.json'))) fs.cpSync(kept, dir, { recursive: true });
  const have = shotsIn(dir), need = (ids.length ? ids : list.shots.map(s => s.id)).filter(id => !have[id]);
  if (need.length) { console.log(`capturing ${need.length} baseline shots`); await capture({ out: dir, root: baselineRoot(), list, only: need, jobs: a.jobs, pool }); }
  return shotsIn(dir);
}

// The latest earlier frame of each shot.
function previous(n) {
  const prev = {};
  for (const k of loops()) if (k < n) for (const [id, s] of Object.entries(shotsIn(path.join(LOOPS, pad(k))))) prev[id] = { ...s, loop: k };
  return prev;
}

async function room() { return darkroom(pool.workers.find(w => w.ctx)?.ctx); }

const note = (s, m) => `${s.id}  ${s.scene || ''}  ${m ? `L${Math.round(m.luma.mean)} ${m.flags.join(' ')}` : ''}`;

async function measure(R, dir, shots, refs = {}) {
  const m = await R.measure(shots.map(s => ({ id: s.id, file: path.join(dir, s.file), refs: Object.fromEntries(Object.entries(refs).filter(([, r]) => r[s.id]).map(([k, r]) => [k, r[s.id].path])) })));
  for (const s of shots) { m[s.id].flags = flags(m[s.id], s); m[s.id].cost = { calls: s.stats?.calls, tris: s.stats?.tris, texMB: s.stats?.texMB, frameMs: s.frameMs }; }
  fs.writeFileSync(path.join(dir, 'metrics.json'), JSON.stringify(m, null, 1));
  return m;
}

async function sheets(R, dir, name, shots, spec) {
  const per = spec.per || 24, files = [];
  for (let i = 0; i < shots.length; i += per) {
    const part = shots.slice(i, i + per), many = shots.length > per;
    files.push(await R.compose(path.join(dir, `${name}${many ? '-' + (i / per + 1) : ''}.jpg`), { ...spec, title: spec.title + (many ? `  (${i / per + 1}/${Math.ceil(shots.length / per)})` : ''), cells: part.flatMap(spec.cells) }));
  }
  return files;
}

function refFor(s) {
  const r = a.ref || s.ref; if (!r) return null;
  const f = path.resolve(a.ref && fs.existsSync(a.ref) && fs.statSync(a.ref).isDirectory() && s.ref ? path.join(a.ref, s.ref) : r);
  if (!fs.existsSync(f)) return null;
  if (!fs.statSync(f).isDirectory()) return f;
  const all = fs.readdirSync(f).filter(x => /\.(jpe?g|png|webp)$/i.test(x)).sort();
  return all.length ? path.join(f, all[list.shots.findIndex(x => x.id === s.id) % all.length]) : null;
}

async function loop(words) {
  const only = pick(words), trial = !!(a.fast || a.out || (only.length && !a.n));
  const n = +(a.n || (loops().at(-1) || 0) + 1);
  const dir = a.out ? path.resolve(a.out) : trial ? path.join(WORK, 'try') : path.join(LOOPS, pad(n));
  if (trial) fs.rmSync(dir, { recursive: true, force: true });
  const base = await baseline(only), prev = previous(n);
  const t0 = Date.now(), r = await capture({ ...common, out: dir, list, only, pool });
  const shots = r.shots.filter(s => r.taken.includes(s.id));
  const R = await room(), m = await measure(R, dir, shots, { base, prev });
  const title = `red-rising ${trial ? 'try' : 'loop ' + n}  ${r.commit}${r.dirty ? '+' : ''}  ${r.tier} ${r.size}${a.gfx ? ' ' + a.gfx : ''}`;
  const def = Object.fromEntries(list.shots.map(s => [s.id, s]));
  const hasPrev = shots.some(s => prev[s.id]), hasRef = shots.some(s => refFor(def[s.id]));
  const heads = ['baseline', ...(hasPrev ? ['previous'] : []), trial ? 'now' : `loop ${n}`, ...(hasRef ? ['reference'] : [])];
  const w = heads.length > 2 ? 560 : 720;
  // Most changed first, so the effect of this loop is on the first sheet.
  const moved = s => (m[s.id].diff?.prev || m[s.id].diff?.base)?.changed ?? 0;
  const order = hasPrev ? [...shots].sort((x, y) => moved(y) - moved(x)) : shots;
  const files = [
    ...(shots.length > 3 ? await sheets(R, dir, 'sheet', shots, { title, cols: 4, per: 24, cells: s => [{ file: path.join(dir, s.file), text: note(s, m[s.id]), warn: m[s.id].flags.length }] }) : []),
    ...await sheets(R, dir, 'compare', order, { title, cols: heads.length, heads, w, h: w * 9 / 16, per: 6, cells: s => [
      { file: base[s.id]?.path, text: `${s.id}  ${s.label || ''}` },
      ...(hasPrev ? [{ file: prev[s.id]?.path, text: prev[s.id] ? `loop ${prev[s.id].loop}` : '' }] : []),
      { file: path.join(dir, s.file), text: `${note(s, m[s.id])}  ${Math.round(moved(s) * 100)}% changed`, warn: m[s.id].flags.length },
      ...(hasRef ? [{ file: refFor(def[s.id]), text: '' }] : [])] }),
  ];
  await R.close();
  report(dir, title, shots, m, r, base, (Date.now() - t0) / 1000, files);
  return r.failed.length;
}

function report(dir, title, shots, m, r, base, secs, files) {
  const rows = shots.map(s => { const q = m[s.id], b = base?.[s.id]?.stats;
    return `| ${s.id} | ${s.state?.set || ''} | ${Math.round(q.luma.mean)} | ${q.range} | ${q.detail} | ${q.diff?.base ? Math.round(q.diff.base.changed * 100) + '%' : ''} | ${q.diff?.prev ? Math.round(q.diff.prev.changed * 100) + '%' : ''} | ${q.cost.calls ?? ''}${b?.calls ? '/' + b.calls : ''} | ${q.cost.tris ? Math.round(q.cost.tris / 1000) + 'k' : ''}${b?.tris ? '/' + Math.round(b.tris / 1000) + 'k' : ''} | ${q.flags.join(' ')} |`; });
  const text = [`# ${title}`, '', `${shots.length} shots in ${secs.toFixed(0)} s`, '', '| shot | set | luma | range | detail | vs base | vs prev | calls | tris | flags |', '|---|---|---|---|---|---|---|---|---|---|', ...rows, '',
    ...r.failed.map(f => `FAILED ${f.id}: ${f.error}`), ...shots.filter(s => s.errors?.length).map(s => `ERROR ${s.id}: ${s.errors[0]}`)].join('\n') + '\n';
  fs.writeFileSync(path.join(dir, 'report.md'), text);
  const bad = shots.filter(s => m[s.id].flags.length);
  console.log(`\n${title}: ${shots.length} shots in ${secs.toFixed(0)} s`);
  for (const s of bad) console.log(`  ! ${s.id}: ${m[s.id].flags.join(' ')}`);
  for (const f of r.failed) console.log(`  FAILED ${f.id}: ${f.error}`);
  console.log([path.join(dir, 'report.md'), ...files].join('\n'));
}

async function motion(words) {
  const only = pick(words), dir = path.resolve(a.out || path.join(WORK, 'motion'));
  const l = { ...list, shots: list.shots.map(s => (only.includes(s.id) && !s.motion ? { ...s, motion: { dur: 1.5, frames: 6 } } : s)) };
  const r = await capture({ ...common, size: a.size || '640x360', out: dir, list: l, only, motion: true, pool });
  const R = await room(), files = [];
  for (const s of r.shots.filter(s => r.taken.includes(s.id) && s.motion)) {
    const k = Math.min(8, s.motion.frames), idx = Array.from({ length: k }, (_, i) => Math.floor(i * s.motion.frames / k));
    files.push(await R.compose(path.join(dir, `${s.id}.strip.jpg`), { title: `${s.id} over ${s.motion.dur} s`, cols: 4, w: 400, h: 225,
      cells: idx.map(i => ({ file: path.join(dir, s.motion.dir, `${String(i).padStart(3, '0')}.jpg`), text: `${(i * s.motion.dur / s.motion.frames).toFixed(2)} s` })) }));
    if (s.motion.video) files.push(path.join(dir, s.motion.video));
  }
  await R.close(); console.log(files.join('\n'));
  return r.failed.length;
}

async function sweep(words) {
  const inv = readJson(path.join(HERE, 'inventory/sets.json'));
  const every = +(a.every || 1), dir = path.resolve(a.out || path.join(WORK, a.baseline ? 'sweep-base' : 'sweep'));
  const shots = [];
  inv.scenes.filter((s, i) => i % every === 0 && (!words.length || words.some(w => s.id === w || s.id.startsWith(w + '.') || s.set === w))).forEach(s => {
    shots.push({ id: s.id, scene: s.id, label: s.title, tags: [s.kind], at: 0.3 });
    if (!['talk', 'explore', 'parley'].includes(s.kind)) shots.push({ id: `${s.id}-play`, scene: s.id, label: `${s.title} (${s.kind})`, tags: [s.kind], opts: { until: 'play' }, at: 1.5 });
  });
  const l = { ...list, shots };
  const t0 = Date.now(), r = await capture({ ...common, tier: a.tier || 'medium', size: a.size || '480x270', out: dir, list: l, root: a.baseline ? baselineRoot() : undefined, pool, settle: a.settle ?? 4 });
  const got = r.shots.filter(s => r.taken.includes(s.id)), base = a.baseline ? {} : shotsIn(path.join(WORK, 'sweep-base'));
  const R = await room(), m = await measure(R, dir, got, { base });
  const cell = s => [{ file: path.join(dir, s.file), text: note(s, m[s.id]), warn: m[s.id].flags.length }];
  const bad = got.filter(s => m[s.id].flags.length), title = `red-rising sweep ${r.commit} ${r.tier}`;
  const files = [...await sheets(R, dir, 'flagged', bad, { title: title + ': flagged', cols: 4, per: 32, w: 400, h: 225, cells: cell }),
    ...await sheets(R, dir, 'sheet', got, { title, cols: 6, per: 48, w: 320, h: 180, cells: cell })];
  await R.close();
  report(dir, title, got, m, r, base, (Date.now() - t0) / 1000, files);
  return r.failed.length;
}

async function review([num = '1', ...words]) {
  const prev = previous(Infinity), base = await baseline([]);
  let ids = pick(words);
  if (!ids.length) {
    const fixed = list.shots.filter(s => prev[s.id]);
    ids = [...fixed.filter(s => s.pick), ...fixed.filter(s => !s.pick)].slice(0, 12).map(s => s.id);
    ids.sort((x, y) => list.shots.findIndex(s => s.id === x) - list.shots.findIndex(s => s.id === y));
  }
  ids = ids.filter(id => prev[id] && base[id]);
  if (ids.length < 12) console.warn(`only ${ids.length} pairs; a review wants 12`);
  const R = await room(), out = path.resolve(a.out || path.join(WORK, 'review'));
  const files = await sheets(R, out, `review-${num}`, ids.map(id => prev[id]), { title: `Red Rising, review ${num}: before and after`, cols: 4, w: 640, h: 360, per: 12,
    cells: s => [{ file: base[s.id].path, text: `before: ${s.label || s.id}` }, { file: s.path, text: `after (loop ${s.loop})` }] });
  await R.close(); console.log(files.join('\n'));
  return 0;
}

function log([problem, change, gain]) {
  if (!problem || !change || !['large', 'medium', 'small'].includes(gain)) { console.error('usage: loop.mjs log "problems" "what changed" large|medium|small [--n N] [--commit sha]'); return 1; }
  const f = path.join(fs.existsSync(NOTES) ? NOTES : WORK, 'loops.md');
  const old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '# red-rising improvement loops\n';
  const n = +(a.n || Math.max(0, ...[...old.matchAll(/^## (\d+)\./gm)].map(x => +x[1])) + 1);
  fs.writeFileSync(f, `${old.trimEnd()}\n\n## ${n}. ${problem}\n- Changed: ${change}\n- Gain: ${gain}\n${a.commit ? `- Deployed: ${a.commit === true ? git(REPO, 'rev-parse', '--short=8', 'HEAD') : a.commit}\n` : ''}`);
  console.log(`loop ${n} logged in ${f}`);
  return 0;
}

const [cmd, ...rest] = a._;
let code = 0;
try {
  if (cmd === 'motion') code = await motion(rest);
  else if (cmd === 'sweep') code = await sweep(rest);
  else if (cmd === 'review') code = await review(rest);
  else if (cmd === 'log') code = log(rest);
  else if (cmd === 'base') { console.log(`${Object.keys(await baseline([])).length} baseline shots in ${path.join(WORK, 'baseline')}`); }
  else if (cmd === 'help') console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\nimport')[0].replace(/^#!.*\n|^\/\/ ?/gm, ''));
  else code = await loop(a._);
} finally { await pool.close(); }
process.exit(code ? 1 : 0);
