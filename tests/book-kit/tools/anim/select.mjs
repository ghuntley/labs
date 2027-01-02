#!/usr/bin/env node
// Builds one game's clip pack from the library.
//   node tools/anim/select.mjs --sets core,talk,melee --clips 'swim*,read' --out games/<slug>/assets/kit/anim/clips.bin
//   node tools/anim/select.mjs --list [filter]
// Options: --exclude globs, --sex m|f (drop the other sex's takes where both exist), --add extra.bin (repeatable, wins over the library),
//          --alias gameName=clip,..., --from file.bin (use this pack instead of the library), --max-kb N (fail above a budget).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { Writer, readFile } from './pack.mjs';
import { SHIFTS } from '../../runtime/anim/library.js';

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const THEMES = { core: ['idle', 'loco', 'move'], talk: ['talk', 'gesture'], daily: ['seat', 'daily', 'work', 'special'], combat: ['fight', 'react'] };
export const themeOf = cat => Object.keys(THEMES).find(t => THEMES[t].includes(cat)) || 'daily';

const CORE = ['idle', 'idle_2', 'walk', 'walk_slow', 'walk_fast', 'jog', 'run', 'sprint', 'turn_l90', 'turn_r90', 'nod', 'shake', 'shrug', 'wave', 'point', 'talk', 'listen', 'fidget_scratch'];
const has = (m, t) => m.tags?.includes(t);
// Install sets: predicates on (name, meta).
export const SETS = {
  all: () => true,
  core: n => CORE.includes(n),
  loco: (n, m) => m.cat === 'loco' || m.cat === 'move',
  idle: (n, m) => m.cat === 'idle',
  talk: (n, m) => m.cat === 'talk' || m.cat === 'gesture' || /^idle_(nervous|angry|sad|arms_folded|wait|look)/.test(n),
  seat: (n, m) => m.cat === 'seat' || n.startsWith('sit'),
  daily: (n, m) => m.cat === 'daily' || m.cat === 'work',
  fists: (n, m) => n.startsWith('fist') || m.cat === 'react',
  melee: (n, m) => /^(sword|greatsword|spear|shield|axe)/.test(n) || m.cat === 'react',
  guns: (n, m) => /^(pistol|rifle|bow)/.test(n) || m.cat === 'react',
  combat: (n, m) => m.cat === 'fight' || m.cat === 'react' || /^walk_(back|l|r)$/.test(n),
  young: (n, m) => has(m, 'child') || has(m, 'teen'),
  scifi: (n, m) => /^(pistol|rifle|float|type|operate|interact|phone|work_bench)/.test(n),
  medieval: (n, m) => /^(sword|greatsword|spear|shield|bow|ride|hammer|chop|dig|pray|kneel|magic)/.test(n),
  crowd: n => /^(idle|idle_2|idle_wait|idle_look|idle_arms_folded|walk|walk_slow|walk_fast|jog|talk|talk_2|listen|cheer|clap|wave|dance|march)$/.test(n),
};

const glob = g => new RegExp('^' + g.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
const base = n => n.replace(/_f$/, '');

// names available -> chosen names
export function choose(clips, { sets = [], include = [], exclude = [], sex } = {}) {
  for (const s of sets) if (!SETS[s]) throw new Error(`unknown set '${s}'. Sets: ${Object.keys(SETS).join(', ')}`);
  const inc = include.map(glob), exc = exclude.map(glob), out = new Set();
  for (const [n, m] of Object.entries(clips)) {
    const b = base(n);
    if ((sets.some(s => SETS[s](b, m)) || inc.some(r => r.test(n) || r.test(b))) && !exc.some(r => r.test(n) || r.test(b))) out.add(n);
  }
  // bring along what the chosen clips lean on
  for (const n of [...out]) {
    const m = clips[n];
    if (m.pair?.clip && clips[m.pair.clip]) out.add(m.pair.clip);
    for (const [k, v] of Object.entries(SHIFTS)) { const [a, b] = k.split('>'); if ((a === m.posture || b === m.posture) && clips[v] && !exc.some(r => r.test(v))) out.add(v); }
  }
  if (sex) for (const n of [...out]) { const m = clips[n]; if (m.sex && m.sex !== sex && out.has(n.endsWith('_f') ? base(n) : n + '_f')) out.delete(n); }
  return [...out];
}

export function libraryPacks() {
  const dir = path.join(process.env.KIT_LIB || '/tmp/kit/lib', 'anim/clips');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.bin')).map(f => path.join(dir, f)) : [];
  return (files.length ? files : [path.join(kit, 'assets/anim/clips.bin')]).map(readFile);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2), opt = {}, add = [];
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2), v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; if (k === 'add') add.push(v); else opt[k] = v; }
  const list = v => (v && v !== true ? String(v).split(',').filter(Boolean) : []);
  const packs = opt.from ? [readFile(opt.from)] : libraryPacks(), clips = {}, from = {};
  for (const p of packs) for (const n in p.meta.clips) { clips[n] = p.meta.clips[n]; from[n] = p; }
  if (opt.list) {
    const r = opt.list === true ? /./ : new RegExp(opt.list);
    for (const [n, m] of Object.entries(clips)) if (r.test(n) || r.test(m.cat)) console.log(`${n.padEnd(22)} ${m.cat.padEnd(8)} ${m.dur.toFixed(2).padStart(6)}s ${m.loop ? 'loop' : '    '} ${(m.len / 1024).toFixed(1).padStart(5)}KB ${m.speed ? m.speed + 'm/s ' : ''}${m.hits ? 'hit@' + m.hits[0].t : ''}`);
    console.log('sets:', Object.keys(SETS).join(' ')); process.exit(0);
  }
  if (!opt.out) { console.error('usage: select.mjs --sets core,talk --clips a,b* --out <dir>/anim/clips.bin [--exclude ..] [--sex m|f] [--add x.bin] [--alias a=b]'); process.exit(1); }
  const sets = list(opt.sets), include = list(opt.clips);
  const names = choose(clips, { sets: sets.length || include.length || add.length ? sets : ['all'], include, exclude: list(opt.exclude), sex: opt.sex });
  for (const g of include) if (!Object.keys(clips).some(n => glob(g).test(n) || glob(g).test(base(n)))) console.warn(`no clip matches '${g}'`);
  const w = new Writer();
  for (const n of names) w.copy(from[n], n);
  for (const f of add) { const p = readFile(f); for (const n in p.meta.clips) w.copy(p, n); }
  if (opt.alias) w.meta.aliases = Object.fromEntries(list(opt.alias).map(a => a.split('=')));
  const size = w.save(opt.out);
  const missing = ['idle', 'walk'].filter(n => !w.parts.has(n) && !w.parts.has(n + '_f') && !w.meta.aliases?.[n]);
  if (missing.length) console.warn(`warning: pack has no ${missing.join(' or ')}; add --sets core`);
  const credits = path.join(kit, 'runtime/anim/CREDITS.md');
  if (fs.existsSync(credits) && !opt['no-credits']) fs.copyFileSync(credits, path.join(path.dirname(path.resolve(opt.out)), 'CREDITS.md'));
  console.log(`${w.parts.size} clips, ${(size / 1024).toFixed(0)} KB -> ${opt.out}`);
  if (opt['max-kb'] && size / 1024 > +opt['max-kb']) { console.error(`over the ${opt['max-kb']} KB budget`); process.exit(2); }
}
