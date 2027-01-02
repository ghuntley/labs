#!/usr/bin/env node
// Captures the fixed shot list from any checkout, including the untouched baseline.
//   node tests/red-rising/v2/capture.mjs <outdir> [--root <checkout> | --baseline] [--tier high] [--size 1280x720]
//        [--only a,b] [--tag t] [--shots shots.json] [--jobs 2] [--gfx webgl|webgpu] [--query k=v]
//        [--motion] [--force] [--format jpg|png]
// Shots already captured from the same files are skipped. For day-to-day work use loop.mjs.
// shots.json and adapter.mjs follow the studio format, so `studio.mjs capture` can take over.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { HERE, REPO, WORK, args, launch, serve, fingerprint, baselineRoot, defaultJobs, sha, git, readJson } from './harness.mjs';

const DEVICES = { phone: [390, 844], 'phone-landscape': [844, 390], tablet: [810, 1080], desktop: [1280, 720] };

// Runs in the page: drives the adapter through one shot.
async function inPage({ shot, adapter, tier, gfx, type, settle, motion }) {
  const T = window.__TRAILER__;
  const ctx = window.__ctx ||= { T, slug: 'red-rising', tier, gfx, width: innerWidth, height: innerHeight, t: 0, events: [],
    import: p => import(new URL(p, location.href).href), sleep: ms => new Promise(r => setTimeout(r, ms)) };
  if (!window.__A) { const m = (await import(adapter)).default; window.__A = typeof m === 'function' ? await m(ctx) : m; await window.__A.init?.(ctx); }
  const A = window.__A, dt = 1 / 60, rad = d => d * Math.PI / 180;
  ctx.shot = shot; ctx.t = 0; ctx.events = []; ctx.width = innerWidth; ctx.height = innerHeight;
  const actor = who => {
    const all = A.actors(ctx);
    return typeof who === 'number' ? all[who] : who === 'hero' ? all.find(a => a.hero) : who === 'speaker' ? all.find(a => a.speaking) || all.find(a => a.hero)
      : who === 'foe' ? all.find(a => a.foe) : all.find(a => a.id === who);
  };
  const FRAME = { face: [0.62, 0], bust: [1.15, -0.14], waist: [2, -0.4], body: [4.2, -0.8] };
  const solve = c => {
    if (c.pos) return c;
    if (c.face !== undefined) {
      const a = actor(c.face); if (!a) throw new Error(`no actor ${c.face}`);
      const k = a.height / 1.75, [d0, dy] = FRAME[c.frame || 'face'], d = c.dist ?? d0 * k, yaw = a.yaw + rad(c.angle ?? 20), p = rad(c.pitch || 0);
      const look = [a.head[0], a.head[1] + dy * k, a.head[2]];
      const pos = A.clampCamera(look, [look[0] + Math.sin(yaw) * Math.cos(p) * d, look[1] + Math.sin(p) * d, look[2] + Math.cos(yaw) * Math.cos(p) * d], ctx);
      return { pos, look, fov: c.fov || 30, dof: c.dof ?? 0.6 };
    }
    if (c.orbit !== undefined) {
      const a = Array.isArray(c.orbit) ? { pos: c.orbit, yaw: 0 } : actor(c.orbit); if (!a) throw new Error(`no actor ${c.orbit}`);
      const yaw = (c.abs ? 0 : a.yaw) + rad(c.angle ?? 30), d = c.dist ?? 4, [x, y, z] = a.pos;
      return { pos: [x + Math.sin(yaw) * d, y + (c.height ?? 1.6), z + Math.cos(yaw) * d], look: [x, y + (c.lookHeight ?? 1.3), z], fov: c.fov || 45, dof: c.dof || 0 };
    }
    throw new Error('unsupported camera ' + JSON.stringify(c));
  };
  await A.load(shot, ctx);
  const c = shot.cam;
  if (c && c !== 'game') { if (c.native) A.nativeCamera(c.native, ctx); else { let fixed = null; A.camera(() => (c.follow === false ? (fixed ||= solve(c)) : solve(c)), ctx); } }
  const acts = [...(shot.actions || [])];
  const tick = (draw, h = dt) => {
    while (acts.length && (acts[0].t || 0) <= ctx.t) { const a = acts.shift(); A.actions[a.do](a.args || {}, ctx); }
    const ev = A.step(h, { speed: shot.speed || 1, draw }, ctx) || []; ctx.t += h; ctx.events.push(...ev); return ev;
  };
  let missed = false;
  if (shot.until) {
    const u = typeof shot.until === 'string' ? { test: new Function('ctx', 'T', 'g', `return (${shot.until})`) } : shot.until;
    let n = 0, hit = false;
    for (let i = 0; i < (u.max || 15) * 60 && !hit; i++) { const ev = tick(false); n += ev.filter(e => e === u.event).length; hit = u.test ? !!u.test(ctx, T, T.game) : n >= (u.count || 1); }
    missed = !hit;
  }
  for (let i = 0; i < Math.round((shot.at ?? 0.5) * 60); i++) tick(false);
  await A.settle?.(ctx);
  const t0 = performance.now(), frames = Math.max(1, shot.settle ?? 1);
  for (let i = 0; i < frames; i++) tick(true);
  const e = A.engine?.(ctx);
  // Temporal accumulation needs a few frames on the kit engine; the old renderer needs none.
  const grab = (kind, n) => (e?.capture ? e.capture(kind, { quality: 0.92, settle: n }) : A.gfx(ctx).canvas.toDataURL(kind, 0.92));
  const data = shot.hud ? null : await grab(type, settle);
  const frameMs = (performance.now() - t0) / frames;
  const cam = A.gfx(ctx).camera, dir = cam.getWorldDirection(cam.position.clone());
  const res = { data, frameMs, stats: A.stats(ctx), state: { ...A.state(ctx), ...(missed ? { missed: true } : {}) },
    cam: { pos: cam.position.toArray().map(v => +v.toFixed(2)), dir: dir.toArray().map(v => +v.toFixed(3)), fov: +cam.fov.toFixed(1) } };
  if (motion) {
    const { dur = 2, frames: n = 6, fps = 15, video } = shot.motion || {}, count = video ? Math.round(dur * fps) : n, gap = dur / count;
    res.motion = [];
    for (let i = 0; i < count; i++) {
      const steps = Math.max(1, Math.round(gap * 60));
      for (let j = 1; j < steps; j++) tick(false);
      tick(true); res.motion.push(await grab('image/jpeg', 2));
    }
  }
  return res;
}

// The fixed list plus any extra shots added during improvement loops.
export function shotList(file = path.join(HERE, 'shots.json')) {
  const list = readJson(file), extra = path.join(path.dirname(file), 'extra.json');
  if (path.basename(file) === 'shots.json' && fs.existsSync(extra)) list.shots = [...list.shots, ...readJson(extra).shots.map(s => ({ ...s, extra: true }))];
  return list;
}

// Browsers and loaded pages that can serve several captures.
export class Pool {
  constructor() { this.workers = []; this.srv = null; }
  async open() { this.srv ||= await serve(REPO, { '/__studio/game/': HERE }, 47000 + (parseInt(sha(REPO), 16) % 2000)); return this; }
  async close() { await Promise.all(this.workers.map(w => w.ctx?.close().catch(() => {}))); this.workers = []; this.srv?.close(); this.srv = null; }

  async page(w, s, o) {
    const touch = /phone|tablet/.test(s.device || ''), bsig = `${/gpu/.test(o.gfx) ? 'gpu' : 'gl'}|${touch}`;
    const url = `${this.srv.origin}/games/${o.game}/?trailer=1&q=${s.q}${o.gfx ? '&gfx=' + o.gfx : ''}${o.query ? '&' + o.query : ''}${s.query ? '&' + s.query : ''}`;
    const sig = `${url}|${s.dims}|${o.print}`;
    if (w.page && w.sig === sig && w.used < (o.reuse || 40)) return w.page;
    if (!w.ctx || w.bsig !== bsig) {
      await w.ctx?.close().catch(() => {});
      w.ctx = await launch({ slot: w.slot, gfx: o.gfx, width: s.dims[0], height: s.dims[1], touch }); w.bsig = bsig; w.page = null;
    }
    if (!w.page) {
      const p = w.page = w.ctx.pages()[0] || await w.ctx.newPage(); p.setDefaultTimeout(o.timeout || 600000);
      p.on('pageerror', e => w.errors.push(e.message));
      p.on('console', m => { if (m.type() === 'error') w.errors.push(m.text().slice(0, 500)); else if (m.type() === 'warning') w.warnings.push(m.text().slice(0, 300)); });
    }
    w.sig = null; w.used = 0;
    await w.page.setViewportSize({ width: s.dims[0], height: s.dims[1] });
    await w.page.goto(url);
    await w.page.waitForFunction(() => window.__TRAILER__ || document.body.dataset.screen === 'error');
    if (!await w.page.evaluate(() => !!window.__TRAILER__)) throw new Error('game failed to start: ' + [...w.errors, ...w.warnings].join('; '));
    w.sig = sig;
    return w.page;
  }
}

const bytes = d => Buffer.from(d.split(',')[1], 'base64');

// o: { out, root, list, dir, tier, size, gfx, query, format, only, tag, jobs, force, motion, settle, pool, log }
export async function capture(o) {
  const out = path.resolve(o.out), root = path.resolve(o.root || REPO), dir = o.dir || HERE, list = o.list || shotList();
  const tier = o.tier || 'high', size = o.size || '1280x720', gfx = o.gfx || '', format = o.format || 'jpg', log = o.log || console.log;
  const adapter = path.basename(list.adapter || 'adapter.mjs'), adapterSrc = fs.readFileSync(path.join(dir, adapter));
  fs.mkdirSync(out, { recursive: true });
  const commit = git(root, 'rev-parse', '--short=8', 'HEAD') || (fs.existsSync(path.join(root, 'REVISION')) ? fs.readFileSync(path.join(root, 'REVISION'), 'utf8') : ''), dirty = !!git(root, 'status', '--porcelain', '--', `games/${list.game}`);
  const print = sha(fingerprint(root, list.game), adapterSrc), settle = +(o.settle ?? 8);
  const mfile = path.join(out, 'manifest.json'), done = new Map(readJson(mfile, { shots: [] }).shots.map(s => [s.id, s]));
  const only = o.only || [], tags = o.tag ? [].concat(o.tag) : [];
  const shots = list.shots.filter(s => (!only.length || only.includes(s.id)) && (!tags.length || (s.tags || []).some(t => tags.includes(t))) && (!o.motion || s.motion)).map(s => {
    const r = { hud: false, at: 0.5, settle: 1, seed: 7, ...list.defaults, ...s };
    r.dims = r.size ? r.size.split('x').map(Number) : DEVICES[r.device] || size.split('x').map(Number);
    r.q = o.tier && !r.device ? tier : r.tier || tier;
    if (o.motion) r.hud = false;
    r.key = sha([r, print, gfx, format, o.query || '', !!o.motion, settle]);
    return r;
  });
  const save = () => { const m = { game: list.game, title: list.title, root, commit, dirty, print, tier, gfx: gfx || 'default', size, created: new Date().toISOString(), shots: list.shots.map(s => done.get(s.id)).filter(Boolean) }; fs.writeFileSync(mfile, JSON.stringify(m, null, 1)); return m; };
  // Group by page setup, then by place, so browsers reload and compile as little as possible.
  const queue = shots.filter(s => o.force || done.get(s.id)?.key !== s.key || !fs.existsSync(path.join(out, done.get(s.id).file)))
    .sort((a, b) => `${a.device || ''}${a.q}${a.dims}`.localeCompare(`${b.device || ''}${b.q}${b.dims}`));
  const failed = [];
  if (queue.length) {
    const pool = await (o.pool || new Pool()).open();
    pool.srv.state.root = root; pool.srv.state.mounts['/__studio/game/'] = dir;
    const cfg = { game: list.game, gfx, query: o.query, print, reuse: o.reuse };
    const n = Math.min(+(o.jobs || defaultJobs()), queue.length);
    while (pool.workers.length < n) pool.workers.push({ slot: pool.workers.length, errors: [], warnings: [] });
    await Promise.all(pool.workers.slice(0, n).map(async w => {
      for (let s; (s = queue.shift());) for (let attempt = 0; ; attempt++) {
        w.errors = []; w.warnings = []; const t0 = Date.now();
        try {
          const page = await pool.page(w, s, cfg); w.used++;
          const type = format === 'png' ? 'image/png' : 'image/jpeg', file = `${s.id}.${format}`;
          const r = await page.evaluate(inPage, { shot: s, adapter: `/__studio/game/${adapter}`, tier: s.q, gfx, type, settle, motion: !!o.motion });
          if (r.data) fs.writeFileSync(path.join(out, file), bytes(r.data));
          else await page.screenshot({ path: path.join(out, file), ...(format === 'png' ? {} : { quality: 92 }) });
          let motion;
          if (r.motion) {
            const md = path.join(out, `${s.id}.frames`); fs.rmSync(md, { recursive: true, force: true }); fs.mkdirSync(md);
            r.motion.forEach((d, i) => fs.writeFileSync(path.join(md, `${String(i).padStart(3, '0')}.jpg`), bytes(d)));
            motion = { dir: `${s.id}.frames`, frames: r.motion.length, dur: s.motion.dur || 2 };
            if (s.motion.video) {
              try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(s.motion.fps || 15), '-i', path.join(md, '%03d.jpg'), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', path.join(out, `${s.id}.mp4`)]); motion.video = `${s.id}.mp4`; }
              catch { log(`${s.id}: no ffmpeg, kept frames only`); }
            }
          }
          done.set(s.id, { id: s.id, label: s.label, tags: s.tags || [], scene: s.scene, file, key: s.key, tier: s.q, width: s.dims[0], height: s.dims[1], ms: Date.now() - t0, frameMs: Math.round(r.frameMs),
            cam: r.cam, stats: r.stats, state: r.state, ...(s.expect ? { expect: s.expect } : {}), ...(motion ? { motion } : {}), errors: w.errors, warnings: [...new Set(w.warnings)].slice(0, 5) });
          save();
          log(`${s.id.padEnd(18)} ${((Date.now() - t0) / 1000).toFixed(1)}s  ${r.state.set}/${r.state.look} ${r.state.kind} calls=${r.stats.calls} tris=${r.stats.tris}${r.state.missed ? ' MISSED' : ''}${w.errors.length ? ' ERR ' + w.errors[0] : ''}`);
          break;
        } catch (e) {
          const msg = e.message.split('\n')[0]; log(`${s.id}: ${msg}`); w.sig = null;
          if (/closed|crash/i.test(msg)) { await w.ctx?.close().catch(() => {}); w.ctx = null; }
          if (attempt >= 1) { failed.push({ id: s.id, error: msg }); break; }
        }
      }
    }));
    if (!o.pool) await pool.close();
  }
  return { ...save(), failed, taken: shots.map(s => s.id) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = args(undefined, ['force', 'motion', 'baseline']), file = path.resolve(a.shots || path.join(HERE, 'shots.json'));
  const r = await capture({ ...a, out: a._[0] || path.join(WORK, 'shots'), root: a.baseline ? baselineRoot() : a.root, list: shotList(file), dir: path.dirname(file),
    only: a.only?.split(','), tag: a.tag?.split(',') });
  process.exit(r.failed.length ? 1 : 0);
}
