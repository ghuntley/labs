// Screenshots through the deterministic capture hook.
//   node tools/shot.mjs <chapter> [--beat n] [--at 2,5,9] [--until "g.ui.activity"] [--out /tmp/shots] [--size 1280x720] [--q high] [--hud clean|full|none] [--skip]
//   node tools/shot.mjs --set <id> [--variant v] [--look l] [--cam x,y,z,lx,ly,lz] [--marks] [--cast shrek,donkey]
//   node tools/shot.mjs --cast shrek,fiona:royal [--clip wave] [--base cheer] [--face grin] [--frame medium] [--held sword] [--fx mud] [--angle 0.4]
//   node tools/shot.mjs --fx explosion | --emit fire
//   node tools/shot.mjs --script ./my-scene.mjs     (module exporting async default(C, page) or { set, cast, run(g), shots:[{t, cam}] })
import { mkdirSync } from 'node:fs';
import { basename, dirname, resolve, join } from 'node:path';
import { args, serve, browser, page } from './lib.mjs';

const a = args(), out = resolve(a.out || '/tmp/shots'); mkdirSync(out, { recursive: true });
const mounts = a.script ? { '/__s/': dirname(resolve(a.script)) } : {};
const srv = await serve(0, mounts), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'high'}${a.args ? '&' + a.args : ''}`, { size: a.size, verbose: a.v, touch: a.touch });
let code = 0;
try {
  await p.waitForFunction(() => window.capture?.ready || document.body.dataset.screen === 'error');
  if (!(await p.evaluate(() => !!window.capture))) throw new Error('capture did not start');
  const times = String(a.at ?? (a.fx ? '0.1,0.3,0.6' : '1.5')).split(',').map(Number);
  const name = a.name || a._[0] || a.set || (a.cast && String(a.cast).split(',')[0].replace(':', '-')) || a.fx || a.emit || (a.script && basename(a.script).replace(/\.\w+$/, '')) || 'shot';
  const snap = async tag => { await p.evaluate(() => window.capture.settle?.()); const f = join(out, `${name}-${tag}.${a.png ? 'png' : 'jpg'}`); await p.screenshot({ path: f, ...(a.png ? {} : { quality: 88 }) }); console.log(f); };
  let shots = times.map(t => ({ t }));
  if (a.script) {
    const r = await p.evaluate(async u => { const m = await import(u); window.__m = m; if (typeof m.default === 'function') { await m.default(window.capture); return { custom: true }; } const s = m.default; await window.capture.stage(s); return { shots: s.shots?.map(({ run, ...r }) => r) }; }, `/__s/${basename(a.script)}`);
    if (r.custom) shots = []; else if (r.shots) shots = r.shots;
  } else if (a._[0]) {
    const info = await p.evaluate(([id, o]) => window.capture.load(id, o), [a._[0], { beat: +a.beat || 0, hud: a.hud || 'clean', skip: !!a.skip, seed: +a.seed || 1 }]);
    console.log('beats:', info.beats.map((x, i) => `${i}:${x}`).join(' '));
    if (a.until) console.log(JSON.stringify(await p.evaluate(u => window.capture.until(u), a.until)));
  } else {
    const r = await p.evaluate(async a => {
      const C = window.capture, cast = a.cast ? String(a.cast).split(',') : [], set = a.set || 'meadow';
      const cam = a.cam && String(a.cam).split(',').map(Number);
      await C.stage({ set, stage: { variant: a.variant, look: a.look }, cast, hud: a.hud || 'none', run(g) {
        const M = g.setDef.marks || {}, o = g.where(a.mark || (M.center ? 'center' : M.start ? 'start' : [0, 0, 0])).pos;
        const gap = +a.gap || 2.2, acts = cast.map((c, i) => g.spawn('c' + i, c, [o[0] + (i - (cast.length - 1) / 2) * gap, o[1], o[2], +a.yaw || 0], { base: a.base, face: a.face, held: a.held }));
        for (const x of acts) { if (a.fx && a.cast) x.effect(a.fx, 1); if (a.clip) { x.anim(a.clip, { hold: true }); } if (a.walk) { x.mode = 'fixed'; x.ctrl = () => true; x.speed = +a.walk; x.moveDir = [0, 0, 1]; } if (a.talk) { x.speaking = { t: 0, dur: 99 }; g.every(dt => { x.speaking.t += dt; }); } }
        if (cam) g.cam.shot({ pos: cam.slice(0, 3), look: cam.slice(3, 6), fov: +a.fov || 50, aperture: +a.aperture || 0 });
        else if (acts.length === 1) g.cam.frame(acts[0], a.frame || 'full', { angle: a.angle !== undefined ? +a.angle : 0.4, push: 0, aperture: a.aperture !== undefined ? +a.aperture : undefined });
        else if (acts.length) g.cam.frameAll(acts, { yaw: +a.angle || 0, up: 0.1 });
        else g.cam.shot({ pos: [o[0] + 4, o[1] + 2.5, o[2] - 8], look: [o[0], o[1] + 1.5, o[2]], fov: 55, aperture: 0 });
        const at = [o[0], o[1] + (+a.up || 0), o[2]];
        if (a.fx && !a.cast) g.fx(a.fx, { pos: at, scale: +a.scale || 1, dir: [1, 0, 0], to: [at[0] + 5, at[1] + 1, at[2]] });
        if (a.emit) g.emit(a.emit, { pos: at, scale: +a.scale || 1, size: [6, 3, 6], to: [at[0] + 5, at[1] + 1, at[2]] });
      } });
      return a.marks ? Object.keys(C.g.setDef.marks || {}) : null;
    }, a);
    if (r) shots = r.map(m => ({ t: 0.5, mark: m }));
  }
  let now = 0;
  for (const [i, s] of shots.entries()) {
    await p.evaluate(async ([s, now]) => {
      const C = window.capture, g = C.g;
      if (s.mark) { const m = g.mark(s.mark), f = [Math.sin(m[3]), Math.cos(m[3])]; g.cam.shot({ pos: [m[0] - f[0] * 3, m[1] + 2, m[2] - f[1] * 3], look: [m[0] + f[0] * 5, m[1] + 1.2, m[2] + f[1] * 5], fov: 60, aperture: 0 }); }
      if (s.cam) g.cam.shot({ pos: s.cam.slice(0, 3), look: s.cam.slice(3, 6), fov: s.fov || 50, aperture: s.aperture || 0 });
      const src = window.__m?.default?.shots?.[s.i]; if (src?.run) await src.run(g, C);
      const d = s.mark || s.cam ? (s.t ?? 0.3) : Math.max(0, s.t - now);
      if (d > 0.04) await C.seek(d - 1 / 30, 3);
      await C.step(1 / 30);
    }, [{ ...s, i }, now]);
    now = s.t ?? now; await snap(s.name || s.mark || (s.cam ? i : `${s.t}s`));
  }
  if (shots.length) { const i = await p.evaluate(() => window.capture.info()); console.log(JSON.stringify(i)); if (i.error || i.faults.length) code = 1; }
} catch (e) { console.error(e); code = 1; }
if (p.errors.length) code = 1;
await b.close(); srv.close(); process.exit(code);
