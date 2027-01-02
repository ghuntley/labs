// Review renders for the quest sets and chapters, several per browser session.
//   node review.mjs set <id> [--variant v] [--look l] [--cams "x,y,z,lx,ly,lz;..."] [--cast shrek,donkey] [--at mark] [--setup file.js]
//   node review.mjs ch <chapter> [--beats 0,2] [--at 3,10] [--play] [--lines n | --pick line.1,act:aim,2/brawl] [--hud full] [--touch]
//   node review.mjs model <file> [names]
// Common: --q medium --size 960x540 --out /tmp/rev --sheet
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { args, serve, browser, page } from '../tools/lib.mjs';

const a = args(), [mode, id, extra] = a._, out = resolve(a.out || '/tmp/rev'); mkdirSync(out, { recursive: true });
const srv = await serve(0), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'medium'}`, { size: a.size || '960x540', verbose: a.v, touch: a.touch });
const files = []; let code = 0;
const snap = async name => {
  const info = await p.evaluate(async () => { const C = window.capture; await C.V.R.ready?.(); await C.step(1 / 30); await C.V.R.ready?.(); await C.step(1 / 60); return C.info(); });
  const f = join(out, name + '.jpg'); await p.screenshot({ path: f, quality: 85 }); files.push(f);
  console.log(`${f} calls=${info.stats?.calls} tris=${info.stats?.tris} t=${info.t?.toFixed(1)} ${info.line || info.act || info.task || ''}`);
  if (info.error || info.faults?.length || info.warnings?.length) { console.log(JSON.stringify({ e: info.error, f: info.faults, w: info.warnings })); code = 1; }
  return info;
};
try {
  await p.waitForFunction(() => window.capture?.ready || document.body.dataset.screen === 'error');
  if (mode === 'set') {
    const cams = await p.evaluate(async a => {
      const C = window.capture, cast = a.cast ? String(a.cast).split(',') : [];
      const t0 = performance.now();
      const base0 = '/games/shrek-the-third/story/quest/play/', Q = await import(base0 + 'lib.js'), T = await import(base0 + 'stage.js');
      const setup = a.setup ? new Function('g', 'Q', 'T', 'return (async () => {' + a.setup + '})()') : null;
      await C.stage({ set: a.id, stage: { variant: a.variant, look: a.look }, cast, run(g) {
        const M = g.setDef.marks, m = g.mark(a.mark || (M.center ? 'center' : 'start'));
        cast.forEach((c, i) => g.spawn('c' + i, c, [m[0] + (i - (cast.length - 1) / 2) * 1.8, m[1], m[2], m[3]]));
        if (a.ctl) g.addProp('ctl', { invisible: true, data: JSON.parse(a.ctl) });
        if (setup) g.bg(async () => { window.__cams = await setup(g, Q, T); });
      } });
      if (setup) { await C.seek(0.2, 0); if (window.__cams) return window.__cams; }
      console.log('load ms', Math.round(performance.now() - t0));
      const d = C.g.setDef, base = C.V && (await import('/games/shrek-the-third/core/registry.js')).SETS[a.id];
      if (a.cams) return String(a.cams).split(';').map(s => s.split(',').map(Number));
      return d.shots || base.shots || Object.values(d.marks).slice(0, 6).map(m => { const f = [Math.sin(m[3] || 0), Math.cos(m[3] || 0)]; return [m[0] - f[0] * 4, m[1] + 2.5, m[2] - f[1] * 4, m[0] + f[0] * 5, m[1] + 1.2, m[2] + f[1] * 5]; });
    }, { ...a, id, setup: a.setup ? readFileSync(a.setup, 'utf8') : undefined });
    await p.evaluate(t => window.capture.seek(t, 0.2), +a.seek || 0.5);
    for (const [i, c] of cams.entries()) { await p.evaluate(c => window.capture.g.cam.shot({ pos: c.slice(0, 3), look: c.slice(3, 6), fov: c[6] || 55, aperture: 0 }), c); await snap(`${a.name || id}${a.variant ? '-' + a.variant : ''}-${i}`); }
  } else if (mode === 'model') {
    const n = await p.evaluate(async ([file, only]) => {
      const C = window.capture, base = '/games/shrek-the-third/';
      const { SETS } = await import(base + 'core/registry.js'), K = await import(base + 'story/quest/kit/scene.js');
      let boxes = [];
      SETS.rev = { id: 'rev', look: 'day', bounds: [-200, -10, -200, 200, 80, 200], floor: 0, marks: { start: [0, 0, 0, 0] }, colliders: [], view: async () => ({ build: async ctx => {
        const S = new K.Scene(ctx); let x = 0, all, make = g => S.object(g);
        if (file.startsWith('hero/')) { const { heroes } = await import(base + 'story/quest/kit/hero.js'); all = new Map(); for (const f of file.slice(5).split(',')) { const H = await heroes(S, f); for (const k of H.pack.models.keys()) all.set(k, H); } make = (H, name) => H.object(name); }
        else all = await K.loadModels(ctx.R, file);
        S.geo.use('flagstone').box(400, 0.2, 400, 0, -0.2, 0);
        for (const [name, g] of all) { if (only && !only.split(',').includes(name)) continue; const ob = make(g, name), bb = new K.THREE.Box3().setFromObject(ob), w = bb.max.x - bb.min.x; S.add(ob, x - bb.min.x, -Math.min(0, bb.min.y), 0); bb.translate(ob.position); boxes.push([name, bb.min.toArray(), bb.max.toArray()]); x += w + 4; }
        return S.done({ ao: false });
      } }) };
      await C.stage({ set: 'rev' }); window.__boxes = boxes; return boxes.map(b => b[0]);
    }, [id, extra]);
    for (const [i, name] of n.entries()) {
      await p.evaluate(i => { const [, lo, hi] = window.__boxes[i], c = lo.map((v, k) => (v + hi[k]) / 2), r = Math.hypot(...lo.map((v, k) => hi[k] - v)) * 0.5 + 0.1; window.capture.g.cam.shot({ pos: [c[0] + r * 1.3, c[1] + r * 0.7, c[2] + r * 2], look: c, fov: 45, aperture: 0 }); }, i);
      await snap(`m-${name}`);
    }
  } else {
    const count = await p.evaluate(async id => (await (await import('/games/shrek-the-third/core/registry.js')).loadChapter(id)).beats.length, id);
    const beats = a.beats !== undefined ? String(a.beats).split(',').map(Number) : [...Array(count).keys()];
    const times = String(a.at || '2.5,9').split(',').map(Number);
    for (const bt of beats) {
      if (a.pick && String(a.pick).split(',').every(q => q.includes('/') && +q.split('/')[0] !== bt)) continue;
      await p.evaluate(([id, bt, hud]) => window.capture.load(id, { beat: bt, hud }), [id, bt, a.hud || 'full']);
      let now = 0;
      if (a.lines || a.pick) {
        // one picture per spoken line and per activity, in order
        const seen = [], pick = a.pick ? String(a.pick).split(',').filter(q => !q.includes('/') || +q.split('/')[0] === bt).map(q => q.split('/').pop()) : null; let k = 0, left = pick ? pick.length : 0;
        for (;;) {
          const tag = await p.evaluate(async ([bt, seen, every]) => {
            const C = window.capture, key = g => (g.ui.activity ? 'act:' + g.ui.activity.kind + ':' + g.ui.objective : g.play.enc ? 'brawl' : g.line ? g.line.id : null);
            await C.until(g => g.beat !== bt || (key(g) && !seen.includes(key(g))), 150);
            if (C.g.beat !== bt || !key(C.g) || seen.includes(key(C.g))) return null;
            const t = key(C.g); await C.seek(t.startsWith('act') || t === 'brawl' ? 2 : every, 0.3); return t;
          }, [bt, seen, 0.8]);
          if (!tag) break; seen.push(tag);
          const name = `${id}-${bt}-${String(++k).padStart(2, '0')}-${tag.replace(/[^a-z0-9.-]+/gi, '_').slice(0, 24)}`;
          if (pick) { if (pick.some(q => tag === q || (q.startsWith('act:') && tag.startsWith(q)))) { await snap(name); if (!--left) break; } }
          else if ((k - 1) % (+a.lines || 1) === 0) await snap(name);
        }
        continue;
      }
      if (!a.only) for (const t of times) { await p.evaluate(d => window.capture.seek(d, 0.3), t - now); now = t; const i = await snap(`${id}-${bt}-${t}`); if (i.beat !== bt) break; }
      if (a.play || a.only) {
        // step through successive interactive moments
        const n = +a.play > 1 ? +a.play : +a.only || 2;
        for (let k = 0; k < n; k++) {
          const ok = await p.evaluate(async ([bt, k, wait]) => {
            const C = window.capture, live = g => !g.cine && g.tasks.some(t => t.bot && t.kind !== 'choose');
            if (k) { const t0 = C.g.tasks.find(t => t.bot); await C.until(g => g.beat !== bt || !g.tasks.includes(t0), 120); }
            await C.until(g => g.beat !== bt || live(g) || g.ui.choices, 120); if (C.g.beat !== bt) return false; await C.seek(wait, 0.4); return C.g.beat === bt;
          }, [bt, k, +a.wait || 2.5]);
          if (!ok) break; await snap(`${id}-${bt}-p${k}`);
        }
      }
    }
  }
} catch (e) { console.error(e); code = 1; }
if (p.errors.length) code = 1;
await b.close(); srv.close();
if (a.sheet && files.length) {
  const cols = +a.sheet > 1 ? +a.sheet : files.length > 4 ? 3 : 2, w = +a.w || 640;
  const list = join(out, 'list.txt'); writeFileSync(list, files.map(f => `file '${f}'`).join('\n'));
  const [W, H] = (a.size || '960x540').split('x').map(Number), h = Math.round(w * H / W / 2) * 2;
  const sheet = join(out, `sheet-${(a.name || id).replace('/', '-')}.jpg`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${w}:${h},tile=${cols}x${Math.ceil(files.length / cols)}`, '-frames:v', '1', '-q:v', '3', sheet]);
  console.log(sheet);
}
process.exit(code);
