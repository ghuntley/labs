// Effects inside the real game, as stills or strips of motion.
//   node tests/dark-city/fx/reel.mjs out_dir [--only regex] [--tag t] [--q medium] [--size 960x540] [--strip] [--keep] [--list file.mjs] [--eval js]
// Shots live in shots.mjs. Each has the fields of ../bench/seek.mjs and may add:
//   cam     a camera for A.cam, or (g, A) => camera
//   input   (g, t) => input, replacing the autopilot once the trigger is reached
//   stage   (C) => {} run after `pre` seconds (default 0.5) of play; C = { A, g, fx, R, THREE, me, fig, at, fwd, side, cam, look }
//   origin  [x, y, z, yaw] frame for C.at instead of the player's
//   hold    freeze the game while the staged effect plays
//   each    (C, t, dt) => {} run every step
//   wait    JS expression over g: play on live until it holds, so that effects of the next beat are kept
//   strip   times at which frames are kept with --strip
//   note    (C) => value printed with the result
import fs from 'node:fs';
import path from 'node:path';
import { launch, serve, open } from '../tools/browser.mjs';

const [out, ...av] = process.argv.slice(2), O = {};
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) O[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
const file = path.resolve(O.list || new URL('./shots.mjs', import.meta.url).pathname);
const { SHOTS } = await import(file);
let list = SHOTS;
if (O.only) list = list.filter(s => new RegExp(O.only).test(s.id));
if (O.tag) list = list.filter(s => O.tag.split(',').some(x => (s.tags || []).includes(x)));
if (O.keep) list = list.filter(s => !fs.existsSync(`${out}/${s.id}.jpg`));
const [w, h] = (O.size || '960x540').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const url = '/' + path.relative(new URL('../../../', import.meta.url).pathname, file);

const srv = await serve(), browser = await launch();
let page, logs = [], n = 0, bad = 0;
const fresh = async () => {
  await page?.close().catch(() => {});
  page = await open(browser, `${srv.base}/games/dark-city/?trailer=1&q=${O.q || 'medium'}${O.args ? '&' + O.args : ''}`, { w, h });
  page.setDefaultTimeout(600000);
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 1500)); });
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.waitForFunction(() => window.__TRAILER__);
};
await fresh();
for (const s of list) {
  if (n++ && n % 25 === 0) await fresh();
  const t0 = Date.now(); logs = [];
  try {
    const r = await page.evaluate(async ([url, id, O]) => {
      const A = window.__TRAILER__, R = A.R;
      const s = (await import(url)).SHOTS.find(x => x.id === id);
      const { locate, trigger, drive, LIMIT } = await import('/tests/dark-city/bench/seek.mjs');
      const { botInput } = await import('/games/dark-city/js/core/game.js');
      const { si, beat } = locate(A.STORY[s.ch], s), cond = trigger(s), dt = 1 / 30;
      let lost = false;
      await A.scene(s.ch, si, { beat, mute: true, seed: s.seed || 7, setup: g => {
        for (let t = 0; cond && !cond(g); t += dt) { if (g.leaving || t > LIMIT) { lost = true; break; } g.update(dt, drive(botInput, g, true)); g.events.length = 0; }
      } });
      if (lost) throw new Error('never reached');
      const g = A.game, fx = A.stage.fx;
      let T = 0;
      A.script = g => (s.input ? s.input(g, T) : drive(botInput, g, false, s.idle));
      const run = code => new Function('A', 'g', 'fx', `return (async () => { ${code} })()`)(A, g, fx);
      if (O.eval) await run(O.eval);
      const at = s.at ?? 1.5;
      if (s.wait) { const w = new Function('g', `return !!(${s.wait});`); for (let i = 0; !w(g) && i < 600; i++) A.advance(dt, dt); }
      if (s.stage) A.advance(s.pre ?? 0.5, dt);
      else { const warm = Math.min(at, s.warm ?? 2.5); if (at > warm) A.skip(at - warm); T = at - warm; }
      const me = g.me, p = s.origin ? s.origin.slice(0, 3) : me ? me.p.slice() : [0, 0, 0], yaw = s.origin ? s.origin[3] || 0 : me?.yaw || 0, fwd = [Math.sin(yaw), 0, Math.cos(yaw)], side = [Math.cos(yaw), 0, -Math.sin(yaw)];
      const C = { A, g, fx, R, THREE: R.THREE, me, p, fwd, side, st: {},
        fig: id => A.stage.figs.get(id === 'me' ? me.id : id)?.fig,
        // a point `f` ahead of the player, `u` up and `r` to the side
        at: (f = 0, u = 0, r = 0) => [p[0] + fwd[0] * f + side[0] * r, p[1] + u, p[2] + fwd[2] * f + side[2] * r],
        look: (pos, at, fov = 50) => A.cam({ pos, at, fov, ap: 0 }) };
      const cam = typeof s.cam === 'function' ? s.cam(g, A, C) : s.cam;
      if (cam) A.cam(cam);
      if (s.stage) { A.advance(dt, dt); await s.stage(C); }
      if (s.hold) { const up = g.update; g.update = () => {}; C.free = () => (g.update = up); }
      const times = O.strip && s.strip ? s.strip : [at];
      const frames = []; let now = s.stage ? 0 : T;
      const adv = to => { const draw = R.render; R.render = () => {}; try { while (now < to - 1e-4) { s.each?.(C, now, dt); A.step(dt); now += dt; T += dt; } } finally { R.render = draw; } };
      for (const t of times) {
        adv(t); await R.ready?.(); A.settle(O.settle ? +O.settle : undefined);
        frames.push(A.frame('image/jpeg', 0.9));
      }
      const st = R.stats?.() || {}, F = fx.stats();
      return { frames, times, info: { set: g.setId, calls: st.calls, tris: st.tris, parts: F.particles, debris: F.debris, beams: F.beams, auras: F.auras, grab: F.grab.color && F.grab.depth, note: s.note?.(C) } };
    }, [url, s.id, O]);
    r.frames.forEach((d, i) => fs.writeFileSync(`${out}/${s.id}${r.frames.length > 1 ? '_' + i : ''}.jpg`, Buffer.from(d.split(',')[1], 'base64')));
    if (r.frames.length > 1) fs.copyFileSync(`${out}/${s.id}_${Math.min(r.frames.length - 1, 1)}.jpg`, `${out}/${s.id}.jpg`);
    const row = { id: s.id, ms: Date.now() - t0, ...r.info, logs: [...new Set(logs)].slice(0, 4) };
    fs.appendFileSync(`${out}/log.jsonl`, JSON.stringify(row) + '\n');
    console.log(JSON.stringify(row));
  } catch (e) { bad++; console.log('FAIL', s.id, String(e.message).slice(0, 400), logs.slice(0, 3).join(' ')); await fresh(); }
}
await browser.close(); srv.stop();
process.exit(bad ? 1 : 0);
