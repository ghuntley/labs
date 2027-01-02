// studio trailer <command>
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, list, num, parseSize, fail, log, exists, mkdir, readJSON, findRepo, needFfmpeg, loadModule, HOME } from '../lib/util.mjs';

const HELP = `studio trailer <command> <trailer.json|.mjs> [options]

  init <slug|shots.json> [--out file]     starter trailer built from the game's shot list
  lines <trailer|slug> [words...]         search voice lines  [--speaker s --max 4 --min 1 --grep re --n 40]
  tracks <trailer|slug>                   music the game offers, with tempo  [--detect]
  line <trailer> <id|words> <out.wav>     extract one voice line
  plan <trailer>                          print the timeline
  events <trailer> [--only a] [--seconds 10]   events and sound cues per shot, without drawing
  preview <trailer> [--n 5 --size 480x270 --tier medium --only a,b]   strips of stills
  animatic <trailer> [out.mp4] [--fps 12 --size 480x270 --tier medium --no-burn]
  mix <trailer> [--stems]                 soundtrack only
  card <trailer> [name] [--t 2 --out card.jpg]   one frame of a card
  bench <trailer> [--only a,b --frames 12 --try x,y+z --parallel 1,2]   measure render savings
  render <trailer> [--only a --jobs 2 --chunk 120 --savings x,y|none --force]
  submit <trailer> --farm <dir>           queue the render for other machines
  work <farm dir> [--name w --idle 900]   render queued pieces
  pull <trailer> [--wait]                 collect farm results
  farm <dir> [--stop | --cancel job]      farm status
  edit <trailer> [out.mp4] [--preset slow --crf 17 --reuse --draft]
  check <file.mp4|trailer> [--no-asr --model small.en]
  sheet <file.mp4|trailer> [out.jpg]      first, middle and last frame of every cut
  make <trailer> [out.mp4]                render, edit and check

Common: --work <dir> (default /tmp/studio/trailer/<slug>) --tier --size --gfx --rev --query --force`;

const FLAGS = ['wait', 'stems', 'reuse', 'draft', 'asr', 'burn', 'detect', 'stop', 'once', 'json', 'full', 'all', 'strict', 'allowDirty', 'allowMissing', 'baseline', 'io', 'check'];

export async function main(argv) {
  const [cmd, ...rest] = argv;
  if (!cmd || /^(help|-h|--help)$/.test(cmd)) { console.log(HELP); return; }
  const o = parseArgs(rest, { flags: FLAGS });
  needFfmpeg();
  const po = { work: o.work, tier: o.tier, size: o.size, gfx: o.gfx, rev: o.rev, baseline: o.baseline, query: o.query, verbose: o.verbose, timeout: num(o.timeout), adapter: o.adapter, game: o.game, bpm: num(o.bpm), fit: o.fit, duration: num(o.duration) };

  if (cmd === 'init') return init(o);
  if (cmd === 'work') { const { work } = await import('./farm.mjs'); await work(o._[0] || o.farm, { name: o.name, idle: num(o.idle), once: o.once, root: o.root }); return; }
  if (cmd === 'farm') return farmCmd(o);
  if ((cmd === 'check' || cmd === 'sheet') && /\.(mp4|mov|mkv|wav|m4a)$/i.test(o._[0] || '')) return cmd === 'check' ? checkCmd(o._[0], o) : sheetCmd(o._[0], o._[1] || o.out);

  let file = o._[0];
  if (['lines', 'tracks', 'line'].includes(cmd) && file && !exists(file)) {
    // Bare slug: a scratch description is enough.
    const { WORK, writeJSON } = await import('../lib/util.mjs');
    const f = path.join(mkdir(path.join(WORK, 'trailer', file)), 'scratch.json'); writeJSON(f, { game: file, shots: [] }); po.work ||= path.dirname(f); file = f;
  }
  const { openProject } = await import('./project.mjs');
  const P = await openProject(file, po);
  try {
    if (cmd === 'lines') return await lines(P, o);
    if (cmd === 'tracks') return await tracks(P, o);
    if (cmd === 'line') {
      const { writeWav, seconds } = await import('../lib/audio.mjs');
      const v = await P.bank.voice(o._[1]); await writeWav(v.pcm, o._[2] || 'line.wav');
      console.log(`${seconds(v.pcm).toFixed(2)}s ${v.meta.speaker || ''}: ${v.meta.text || ''}\n${pauses(v.pcm)}`); return;
    }
    const R = await import('./render.mjs');
    const sel = { only: list(o.only), skip: list(o.skip), force: o.force, jobs: num(o.jobs), retries: num(o.retries), strict: o.strict };
    const lenient = ['plan', 'preview', 'events', 'bench', 'card'].includes(cmd);
    const tl = P.plan({ lenient, all: o.all || (['preview', 'events'].includes(cmd) && !!o.only) });
    const profOpts = { chunk: num(o.chunk), savings: o.savings, format: o.format };
    const out = o._[1] || o.out;
    switch (cmd) {
      case 'plan': {
        const { describe } = await import('./timeline.mjs');
        console.log(describe(tl));
        const { placeVoices } = await import('./project.mjs');
        let end = 0;
        for (const v of await placeVoices(P)) { if (v.silent) continue; console.log(`voice ${v.t.toFixed(2).padStart(6)}–${(v.t + v.dur).toFixed(2).padEnd(6)} ${v.t < end - 0.05 ? 'OVERLAP ' : ''}${v.t + v.dur > tl.length + 0.05 ? 'PAST END ' : ''}${v.meta.speaker ? v.meta.speaker + ': ' : ''}${v.meta.text || v.meta.id}`); end = v.t + v.dur; }
        const jobs = await R.shotJobs(P, R.profile(P, 'final', profOpts));
        const left = R.planChunks(jobs, R.profile(P, 'final', profOpts)).reduce((a, c) => a + c.to - c.from, 0);
        console.log(`${left} frames still to render · work folder ${P.work}`);
        return;
      }
      case 'events': {
        for (const r of await R.scout(P, { ...sel, seconds: num(o.seconds) })) {
          if (o.json) { console.log(JSON.stringify(r)); continue; }
          console.log(`\n${r.id}${r.advanced ? ` (after ${r.advanced}s)` : ''}`);
          if (r.failed) { console.log('  FAILED ' + r.failed); continue; }
          const g = {}; for (const e of r.events) (g[e.e] ||= []).push(e.t);
          for (const [k, t] of Object.entries(g)) console.log(`  ${k.padEnd(18)} ${t.slice(0, 16).join(' ')}${t.length > 16 ? ` … (${t.length})` : ''}`);
          const c = {}; for (const q of r.cues) (c[q.voice !== undefined ? 'voice:' + q.voice : q.name] ||= []).push(q.t.toFixed(2));
          for (const [k, t] of Object.entries(c)) console.log(`  ♪ ${k.padEnd(16)} ${t.slice(0, 12).join(' ')}${t.length > 12 ? ` … (${t.length})` : ''}`);
        }
        return;
      }
      case 'preview': { const r = await R.preview(P, { ...sel, n: num(o.n), size: o.size, tier: o.tier, out: o.out, full: o.full }); if (r.failed.length) process.exitCode = 2; return; }
      case 'card': {
        const { CardPress } = await import('./cards.mjs');
        const c = tl.cuts.find(c => c.kind === 'card' && (!o._[1] || c.name === o._[1]));
        const cp = new CardPress(P, { w: 1920, h: 1080, fps: tl.fps, dir: P.path('cards') });
        try { console.log(await cp.still(c?.card || { kind: o._[1] || 'end', ...(P.doc.cards?.[o._[1] || 'end'] || {}) }, num(o.t, 2), c?.dur || 4, path.resolve(o.out || P.path(`card-${o._[1] || c?.name || 'end'}.jpg`)))); } finally { await cp.close(); }
        return;
      }
      case 'bench': { const B = await import('./bench.mjs'); const r = await B.bench(P, { ...sel, size: o.size, tier: o.tier, frames: num(o.frames), shots: num(o.shots), try: list(o.try), parallel: o.parallel && list(o.parallel).map(Number), io: o.io, out: o.out }); console.log(B.formatBench(r)); return; }
      case 'render': { const r = await R.render(P, R.profile(P, o.draft ? 'draft' : 'final', profOpts), sel); if (r.failed.length) process.exitCode = 2; return; }
      case 'submit': { await (await import('./farm.mjs')).submit(P, R.profile(P, 'final', profOpts), o.farm || P.doc.farm, { ...sel, chunk: num(o.chunk), name: o.name, allowDirty: o.allowDirty }); return; }
      case 'pull': { const r = await (await import('./farm.mjs')).pull(P, { wait: o.wait }); console.log(`${r.got} pieces collected, ${r.pending} pending`); if (r.failed.length) process.exitCode = 2; return; }
      case 'animatic': {
        const prof = R.profile(P, 'draft', { size: o.size, tier: o.tier, draftFps: num(o.fps) });
        const r = await R.render(P, prof, sel);
        const { edit } = await import('./edit.mjs');
        const e = await edit(P, out, { draft: true, prof, burn: o.burn });
        await sheetCmd(e.out);
        console.log(e.out); if (r.failed.length) process.exitCode = 2; return;
      }
      case 'mix': { const { edit } = await import('./edit.mjs'); const e = await edit(P, null, { audioOnly: true, allowMissing: true, stems: o.stems, prof: R.profile(P, o.draft ? 'draft' : 'final', profOpts), reuse: true }); console.log(e.audio.wav); return; }
      case 'edit': { const { edit } = await import('./edit.mjs'); const e = await edit(P, out, { draft: o.draft, preset: o.preset, crf: num(o.crf), reuse: o.reuse, allowMissing: o.allowMissing, stems: o.stems, profOpts }); console.log(e.out); return; }
      case 'check': return await checkCmd(out || P.path(o.draft ? 'animatic.mp4' : `${P.slug}-trailer.mp4`), o);
      case 'sheet': return await sheetCmd(P.path(o.draft ? 'animatic.mp4' : `${P.slug}-trailer.mp4`), out);
      case 'make': {
        const r = await R.render(P, R.profile(P, 'final', profOpts), sel);
        if (r.failed.length) { process.exitCode = 2; return; }
        await P.close();
        const { edit } = await import('./edit.mjs');
        const e = await edit(P, out, { preset: o.preset, crf: num(o.crf), profOpts });
        await sheetCmd(e.out);
        if (o.check !== false) await checkCmd(e.out, o);
        return;
      }
      default: fail(`unknown trailer command "${cmd}"\n\n${HELP}`);
    }
  } finally { await P.close(); }
}

async function checkCmd(file, o) {
  const { check, formatCheck } = await import('./check.mjs');
  const expect = {}; if (o.duration) expect.duration = num(o.duration); if (o.size && /\.mp4$/.test(o._[0])) [expect.w, expect.h] = parseSize(o.size);
  const r = await check(file, { asr: o.asr === true ? 'force' : o.asr, model: o.model, lang: o.lang, expect });
  console.log(o.json ? JSON.stringify(r, null, 1) : formatCheck(r));
  if (!r.pass) process.exitCode = 2;
}
async function sheetCmd(file, out) {
  const { sidecar } = await import('./edit.mjs'); const { cutSheet } = await import('./review.mjs');
  const s = readJSON(sidecar(file), null) || fail(`no edit notes for ${file}`);
  out ||= sidecar(file).replace(/(\.edit)?\.json$/, '.cuts.jpg');
  await cutSheet(file, s.cuts, s.voice, out, { title: `${s.title} · ${s.draft ? 'animatic' : 'trailer'}`, fps: s.fps, subtitle: `${s.duration}s · ${s.cuts.length} cuts · ${s.bpm} bpm${s.mix ? ` · ${s.mix.lufs} LUFS` : ''}` });
  console.log(out);
}

async function farmCmd(o) {
  const farm = o._[0] || o.farm; if (!farm) fail('usage: studio trailer farm <dir>');
  if (o.stop) { fs.writeFileSync(path.join(farm, 'STOP'), ''); console.log('workers will stop'); return; }
  if (o.cancel) { fs.writeFileSync(path.join(farm, o.cancel, 'CANCEL'), ''); console.log(`cancelled ${o.cancel}`); return; }
  const { status } = await import('./farm.mjs');
  for (const j of fs.readdirSync(farm)) { const s = status(farm, j); if (s) console.log(`${j}: ${s.done}/${s.total} done, ${s.open.length} open${s.busy.length ? `, rendering ${s.busy.join(', ')}` : ''}${s.cancelled ? ', cancelled' : ''}${s.failed.map(f => `\n  failed ${f.shot}: ${f.error}`).join('')}`); }
}

// Gaps inside a line, useful for trimming.
function pauses(x) {
  const B = 960, e = []; for (let i = 0; i + B * 2 <= x.length; i += B * 2) { let s = 0; for (let j = 0; j < B * 2; j += 2) s += x[i + j] ** 2; e.push(Math.sqrt(s / B)); }
  const th = Math.max(...e) * 0.06, out = []; let a = -1;
  e.forEach((v, i) => { if (v < th) { if (a < 0) a = i; } else { if (a > 0 && i - a >= 8) out.push(`${(a * 0.02).toFixed(2)}–${(i * 0.02).toFixed(2)}`); a = -1; } });
  return out.length ? `pauses: ${out.join('  ')}` : 'no clear pauses';
}

async function lines(P, o) {
  let L = await P.bank.lines();
  if (!L.length) fail('no voice lines found. Add audio.lines to the adapter, or a manifest at tests/<slug>/v2/inventory/voices.jsonl.');
  const q = o._.slice(1).join(' ').toLowerCase(), re = o.grep && new RegExp(o.grep, 'i');
  L = L.filter(l => (!q || q.split(/\s+/).every(w => String(l.text).toLowerCase().includes(w))) && (!re || re.test(l.text)) && (!o.speaker || String(l.speaker).toLowerCase() === o.speaker.toLowerCase()) && (!o.scene || String(l.scene ?? l.group ?? '').startsWith(o.scene)) && (l.duration ?? 0) <= num(o.max, 1e9) && (l.duration ?? 1e9) >= num(o.min, 0));
  const n = num(o.n, 60);
  if (o.json) { console.log(JSON.stringify(L.slice(0, n), null, 1)); return; }
  for (const l of L.slice(0, n)) console.log(`${String(l.id).padEnd(14)} ${(l.duration ?? 0).toFixed(1).padStart(5)}s ${String(l.speaker ?? '').slice(0, 12).padEnd(12)} ${String(l.scene ?? l.group ?? '').slice(0, 10).padEnd(10)} ${l.text}`);
  console.log(`${L.length} lines${L.length > n ? `, showing ${n}` : ''}${P.bank.manifest ? ` from ${P.bank.manifest.file}` : ''}`);
}
async function tracks(P, o) {
  const T = await P.bank.tracks();
  if (!T.length) { console.log('no music found. Add audio.tracks and audio.music to the adapter, or give music: { file }.'); return; }
  const { detectTempo } = await import('./dsp.mjs');
  for (const t of T) {
    let extra = '';
    if (o.detect || (!t.bpm && o.detect !== false && T.length <= 16)) { try { const a = await P.bank.music(t.file && !t.bpm ? { file: t.file } : t.id, 40); const d = detectTempo(a.pcm); extra = ` ~${d.bpm} bpm detected (first beat ${d.offset}s, confidence ${d.confidence}), ${(a.pcm.length / 96000).toFixed(1)}s`; } catch (e) { extra = ' ' + e.message.slice(0, 80); } }
    console.log(`${String(t.id).padEnd(20)} ${t.bpm ? t.bpm + ' bpm' : ''}${t.duration ? ` ${(+t.duration).toFixed(1)}s` : ''}${t.file ? ' ' + t.file : ''}${extra}`);
  }
}

// ------------------------------------------------------------------ starter
async function init(o) {
  const target = o._[0] || fail('usage: studio trailer init <slug|shots.json> [--out file]');
  const { resolveTarget, normalise } = await import('../lib/shots.mjs');
  const repo = findRepo();
  const T = await resolveTarget(target, repo);
  let doc = T.doc, listFile = T.listFile;
  if (!doc && T.adapter) for (const n of ['shots.json', 'shots.mjs']) { const f = path.join(path.dirname(T.adapter), n); if (exists(f)) { doc = await loadModule(f); listFile = f; break; } }
  const builtin = T.adapter?.startsWith(HOME);
  const out = path.resolve(o.out || path.join(T.adapter && !builtin ? path.dirname(T.adapter) : path.join(repo, 'tests', T.slug, 'v2'), 'trailer.json'));
  if (exists(out) && !o.force) fail(`${out} exists (--force overwrites)`);
  const shots = doc ? normalise(Array.isArray(doc) ? { shots: doc } : doc).filter(s => !s.device && !s.size) : [];
  const { starter } = await import('./starter.mjs');
  const t = starter({ slug: T.slug, title: doc?.title || T.meta.title, shots, bpm: num(o.bpm, 120) });
  if (T.adapter && !builtin && path.dirname(T.adapter) !== path.dirname(out)) t.adapter = path.relative(path.dirname(out), T.adapter);
  mkdir(path.dirname(out));
  fs.writeFileSync(out, pretty(t) + '\n');
  const rel = path.relative(process.cwd(), out);
  console.log(`wrote ${rel}${listFile ? ` from ${path.relative(process.cwd(), listFile)}` : ''}\n\nstudio trailer tracks ${rel}\nstudio trailer lines ${rel} --max 4\nstudio trailer preview ${rel}\nstudio trailer animatic ${rel}\nstudio trailer make ${rel}`);
}
// One shot or cut per line keeps the file readable.
export function pretty(t) {
  const one = v => JSON.stringify(v).replace(/,"/g, ', "').replace(/":/g, '": ');
  const body = Object.entries(t).map(([k, v]) => {
    if (Array.isArray(v) && v.length && typeof v[0] === 'object') return `  "${k}": [\n${v.map(x => '    ' + one(x)).join(',\n')}\n  ]`;
    if (k === 'shots' || k === 'cards') return `  "${k}": {\n${Object.entries(v).map(([a, b]) => `    "${a}": ${one(b)}`).join(',\n')}\n  }`;
    return `  "${k}": ${one(v)}`;
  });
  return `{\n${body.join(',\n')}\n}`;
}
