#!/usr/bin/env node
// studio: capture, compare and measure game frames, and cut trailers. See README.md.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, list, num, parseSize, onOff, UsageError, fail, log, findRepo, exists, mkdir, HOME, readJSON, needFfmpeg } from './lib/util.mjs';

const HELP = `studio <command> [options]

  init <slug> [--dir tests/<slug>/v2]       starter adapter and shot list
  probe <slug|adapter|shots> [--scene id] [--opts json] [--shot id] [--eval js]
                                            what the hook exposes, actors, scenes, events
  capture <shots> <outdir>                  render a shot list
      --tier high  --size 1280x720  --gfx webgl|webgpu|auto  --scale 0.5
      --root <checkout> | --rev <sha> | --baseline
      --only a,b*  --skip c  --tag t  --hud on|off  --format jpg|png  --settle N
      --motion  --video  --jobs N  --retries 2  --timeout 600  --force  --query k=v
      --lock <dir>   reuse the cameras recorded in another capture
      --against <dir>  compare metrics with a baseline capture
  loop <shots> --problem .. --fix .. [--gain g]   one improvement loop (studio loop help)
  compare <before> <after> <out.jpg>        before/after sheet
      --layout deliver|review  --only a,b  --n 6  --cols N  --width W  --title T  --subtitle S
      --ref <dir|name,...>  --labels Before,After  --per-sheet 12  --sort worst|least|most  --flagged
  sheet <dir|images...> <out.jpg>           contact sheet  [--cols 4 --sort worst --flagged --no-stats]
  metrics <dir|images...> [--baseline dir] [--out file.json] [--json] [--limits json]
  survey <slug|adapter|shots> <outdir>      sweep every scene at low cost  [--tier medium --size 480x270 --max N --every N]
  refs "<game>"... [--genre g] [--n 8] [--out /tmp/refs]
  smoke <slug> [--rev sha] [--wait 1500] [--out file] [--tier t] [--gfx g]
  deploy <slug> [--plan] [--push]           gates, restamp, nix build, push, smoke test
  trailer <subcommand> ...                  see: studio trailer help
  serve [--port 8400]                       static server for manual viewing
`;

const argv = process.argv.slice(2), cmd = argv[0], rest = argv.slice(1);

async function main() {
  switch (cmd) {
    case 'init': return init(parseArgs(rest));
    case 'probe': return probe(parseArgs(rest, { flags: ['baseline', 'scenes', 'json'] }));
    case 'capture': return cap(parseArgs(rest, { flags: ['baseline', 'motion', 'video', 'strict', 'metrics', 'sheet', 'forceTier', 'fresh'] }));
    case 'compare': {
      needFfmpeg();
      const o = parseArgs(rest, { flags: ['flagged', 'stats', 'noRef'] });
      const { compare } = await import('./lib/sheet.mjs');
      await compare(o._[0], o._[1], o._[2] || o.out, { layout: o.layout, only: list(o.only), skip: list(o.skip), tag: list(o.tag), n: num(o.n), cols: num(o.cols), width: num(o.width), title: o.title, subtitle: o.subtitle, ref: o.ref ? list(o.ref) : null, noRef: o.noRef, labels: list(o.labels), perSheet: num(o.perSheet), sort: o.sort, flagged: o.flagged, stats: o.stats, maxMB: num(o.maxMb), font: o.font, accent: o.accent });
      return;
    }
    case 'sheet': {
      needFfmpeg();
      const o = parseArgs(rest, { flags: ['flagged', 'stats'] });
      const { contactSheet } = await import('./lib/sheet.mjs');
      const out = o.out || o._.pop();
      await contactSheet(o._.length === 1 ? o._[0] : o._, out, { cols: num(o.cols), width: num(o.width), title: o.title, subtitle: o.subtitle, perSheet: num(o.perSheet), sort: o.sort, flagged: o.flagged, stats: o.stats, only: list(o.only), tag: list(o.tag) });
      return;
    }
    case 'metrics': {
      needFfmpeg();
      const o = parseArgs(rest, { flags: ['json'] });
      if (!o._.length) fail('usage: studio metrics <dir|images...> [--baseline dir]');
      const S = await import('./lib/survey.mjs');
      const set = S.readSet(o._.length === 1 ? o._[0] : o._);
      const limits = o.limits ? (exists(o.limits) ? readJSON(o.limits) : JSON.parse(o.limits)) : undefined;
      const R = await S.analyse(set, { baseline: o.baseline || o.against ? S.readSet(o.baseline || o.against) : null, limits });
      if (o.out || (set.dir && set.manifest)) { const f = S.saveReport(R, set.dir, o.out); log(`wrote ${f} and .md`); }
      console.log(o.json ? JSON.stringify(R, null, 1) : set.dir || o._.length > 3 ? S.brief(R) : JSON.stringify(R.shots, null, 1));
      return;
    }
    case 'survey': return survey(parseArgs(rest, { flags: ['baseline', 'sheet'] }));
    case 'refs': {
      const o = parseArgs(rest, { flags: ['sheet'] });
      const { refsCommand, REFS } = await import('./lib/refs.mjs');
      const got = await refsCommand(o._, { genres: list(o.genre), n: num(o.n, 8), out: o.out || REFS, force: o.force });
      if (o.sheet !== false) {
        const { renderGrid } = await import('./lib/sheet.mjs');
        const { measureFile } = await import('./lib/survey.mjs');
        const { mapLimit } = await import('./lib/image.mjs');
        const items = await mapLimit(got.flatMap(g => g.files.map(f => ({ id: `${g.slug}/${f.slice(0, 2)}`, label: `${g.slug}/${f.slice(0, 2)}`, path: path.join(g.dir, f) }))), 4, async i => ({ ...i, m: await measureFile(i.path) }));
        await renderGrid(items, path.join(o.out || REFS, got.length === 1 ? `${got[0].slug}/_sheet.jpg` : '_sheet.jpg'), { title: got.length === 1 ? got[0].name : 'References', subtitle: 'reference only, do not publish', cols: 4 });
      }
      for (const g of got) console.log(`${g.slug}\t${g.dir}`);
      return;
    }
    case 'loop': case 'loops': return (await import('./lib/loops.mjs')).main(rest);
    case 'deploy': return later('./lib/deploy.mjs');
    case 'smoke': return later('./lib/smoke.mjs');
    case 'trailer': return later('./trailer/cli.mjs');
    case 'serve': {
      const o = parseArgs(rest); const { serve } = await import('./lib/server.mjs');
      const s = await serve({ root: o.root || findRepo(), port: num(o.port, 8400) }); console.log(`${s.origin}/games/`); await new Promise(() => {});
      return;
    }
    default: console.log(HELP); if (cmd && !/^(-h|--help|help)$/.test(cmd)) process.exitCode = 1;
  }
}

const later = async f => (exists(path.join(HOME, f)) ? (await import(f)).main(rest) : fail(`'${cmd}' is not in this version of studio yet`));

function capOpts(o) {
  return { tier: o.tier, size: o.size ? parseSize(o.size) : undefined, scale: num(o.scale), dpr: num(o.dpr), gfx: o.gfx || o.backend, gl: o.gl, root: o.root, rev: o.rev, baseline: o.baseline, game: o.game, adapter: o.adapter,
    only: list(o.only), skip: list(o.skip), tag: list(o.tag), hud: onOff(o.hud), format: o.format, quality: num(o.quality), settle: num(o.settle), grab: o.grab, motion: o.motion, video: o.video,
    jobs: num(o.jobs), retries: num(o.retries), timeout: num(o.timeout), reuse: o.fresh ? 1 : num(o.reuse), force: o.force, forceTier: o.forceTier, query: o.query, verbose: o.verbose, strict: o.strict,
    lock: o.lock ? new Map(readJSON(path.join(o.lock, 'manifest.json')).shots.map(s => [s.id, s])) : null };
}

async function finish(r, o) {
  const S = await import('./lib/survey.mjs');
  let R = null;
  if (o.metrics !== false) {
    R = await S.analyse(S.readSet(r.out), { baseline: o.against ? S.readSet(o.against) : null });
    S.saveReport(R, r.out); console.log(S.brief(R));
  }
  if (o.sheet) { const { contactSheet } = await import('./lib/sheet.mjs'); await contactSheet(r.out, path.join(r.out, '_sheets', 'contact.jpg'), { report: R, sort: o.sort }); }
  console.log(`${r.manifest.shots.filter(s => s.file).length} shots in ${r.out}${r.failed.length ? `, ${r.failed.length} FAILED` : ''}`);
  if (r.failed.length) process.exitCode = 2;
}

async function cap(o) {
  needFfmpeg();
  const { capture } = await import('./lib/capture.mjs');
  await finish(await capture(o._[0], o._[1] || o.out, capOpts(o)), o);
}

async function survey(o) {
  needFfmpeg();
  const { capture } = await import('./lib/capture.mjs');
  const { Session } = await import('./lib/session.mjs');
  const opts = { ...capOpts(o), tier: o.tier || 'medium', size: parseSize(o.size, [480, 270]), hud: onOff(o.hud) ?? false, forceTier: true, retries: num(o.retries, 1), isolate: false };
  const thin = all => { let s = all.filter((_, i) => i % num(o.every, 1) === 0); const max = num(o.max, 0); if (max && s.length > max) s = Array.from({ length: max }, (_, i) => s[Math.floor((i * s.length) / max)]); return s.map(({ motion, device, size, ...x }) => ({ ...x, id: String(x.id).replace(/[^\w.-]+/g, '-') })); };
  const { resolveTarget } = await import('./lib/shots.mjs');
  const T = await resolveTarget(o._[0], o.root ? path.resolve(o.root) : findRepo(), opts);
  if (T.doc) opts.shots = thin(T.doc.shots);
  else opts.discover = async stage => {
    const s = await new Session(stage, { tier: 'min', w: 320, h: 180 }).open();
    try { const all = await s.call('scenes'); if (!all?.length) fail('survey needs scenes() in the adapter, or a shot list'); return thin(all); } finally { await s.close(); }
  };
  const r = await capture(o._[0], o._[1] || o.out, opts);
  await finish(r, { ...o, sheet: o.sheet !== false, sort: o.sort || 'worst' });
}

async function probe(o) {
  const { stageFor } = await import('./lib/capture.mjs');
  const { Session } = await import('./lib/session.mjs');
  const { normalise } = await import('./lib/shots.mjs');
  const X = await stageFor(o._[0], capOpts(o));
  const [w, h] = parseSize(o.size, [640, 360]);
  try {
    const first = X.doc?.shots?.length ? normalise(X.doc).find(x => !o.shot || x.id === o.shot) : null;
    const s = await new Session(X.stage, { tier: o.tier || 'low', w, h, query: X.stage.query(o.tier || 'low', first) }).open();
    const out = { adapter: X.adapter || '(generic)', url: s.url, info: s.info, bootMs: s.bootMs };
    const scenes = await s.call('scenes').catch(e => { out.scenesError = e.message; return null; });
    if (scenes) out.scenes = o.scenes ? scenes : { count: scenes.length, first: scenes.slice(0, 8) };
    let shot = null;
    if (o.scene !== undefined || o.opts) { let sc = o.scene; try { if (/^[[{]|^\d+$/.test(sc)) sc = JSON.parse(sc); } catch {} shot = { id: 'probe', scene: sc, opts: o.opts ? JSON.parse(o.opts) : {}, call: o.call }; }
    else if (X.doc?.shots?.length) shot = normalise(X.doc).find(x => !o.shot || x.id === o.shot);
    else if (scenes?.length) shot = scenes[0];
    if (shot) {
      shot = normalise({ shots: [{ at: num(o.at, 1), ...shot }] })[0];
      try {
        out.loaded = await s.load(shot);
        const r = await s.still(); const f = o.out || `/tmp/studio/probe-${X.slug}.jpg`; mkdir(path.dirname(path.resolve(f))); fs.writeFileSync(f, r.image); out.image = f;
        if (o.watch) await s.run(async (ctx, sec) => { for (let i = 0; i < sec * 30; i++) await ctx.step(1 / 30, { draw: false }); }, num(o.watch));
      } catch (e) { out.error = e.message; }
    }
    if (o.eval) out.eval = await s.run(`async (ctx) => { const T = ctx.T, g = ctx.g, v = ctx.view; return (${o.eval}); }`).catch(e => 'error: ' + e.message);
    Object.assign(out, await s.call('probe'), { log: s.take() });
    console.log(JSON.stringify(out, null, 1));
    await s.close();
  } finally { await X.stage.close(); }
}

async function init(o) {
  const slug = o._[0]; if (!slug) fail('usage: studio init <slug> [--dir tests/<slug>/v2]');
  const repo = findRepo(); if (!exists(path.join(repo, 'games', slug))) fail(`games/${slug} not found`);
  const dir = path.resolve(o.dir || path.join(repo, 'tests', slug, 'v2')); mkdir(dir);
  const own = path.join(HOME, 'adapters', slug), src = exists(own) ? own : path.join(HOME, 'adapters', '_template');
  for (const f of fs.readdirSync(src)) {
    const to = path.join(dir, f);
    if (exists(to) && !o.force) { log(`kept existing ${to}`); continue; }
    fs.writeFileSync(to, fs.readFileSync(path.join(src, f), 'utf8').replaceAll('__SLUG__', slug)); log(`wrote ${to}`);
  }
  const me = path.relative(process.cwd(), path.join(HOME, 'studio.mjs')), rel = p => path.relative(process.cwd(), p) || '.';
  const S = `node ${me.startsWith('..') ? path.join(HOME, 'studio.mjs') : me}`, L = rel(path.join(dir, 'shots.json'));
  console.log(`\n${S} probe ${rel(path.join(dir, 'adapter.mjs'))}\n${S} capture ${L} /tmp/shots/before --baseline\n${S} capture ${L} /tmp/shots/after --against /tmp/shots/before\n${S} compare /tmp/shots/before /tmp/shots/after /tmp/shots/review-1.jpg`);
}

main().then(() => process.exit(process.exitCode || 0), e => {
  if (e instanceof UsageError) console.error(`studio: ${e.message}`); else console.error(e?.stack || e);
  process.exit(1);
});
