// Fixed views of gameplay presentation: warnings, markers and course furniture.
//   node tests/shrek-the-third/play/show.mjs outdir [--q high] [--only regex] [--size 1280x720] [--hud]
import { mkdirSync, writeFileSync } from 'node:fs';
import { args, serve, browser, page } from '../tools/lib.mjs';
const a = args(), out = a._[0] || '/tmp/show'; mkdirSync(out, { recursive: true });
const SHOTS = ['warn', 'warn-dusk', 'lob', 'zone', 'sneak', 'gallop', 'gate', 'flight', 'woods', 'slide', 'sky', 'joust'];
const srv = await serve(), b = await browser(), p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'high'}`, { size: a.size || '1280x720' });
await p.waitForFunction(() => window.capture?.ready);
let bad = 0;
for (const id of SHOTS) {
  if (a.only && !new RegExp(a.only).test(id)) continue;
  const r = await p.evaluate(async ([id, hud]) => {
    const C = window.capture, o = { hud: hud ? 'full' : 'none', plain: true }; C.V.faults.length = 0;
    const stage = (run, variant, auto = false) => C.stage({ set: 'p-glade', stage: { variant }, cast: ['shrek', 'pirate:burly', 'tree:plain', 'knight:royal', 'witch', 'cyclops', 'evilqueen'], run, auto, ...o });
    const lens = (g, pos, look, fov = 55) => g.cam.drive(c => { c.pos = pos; c.look = look; c.fov = fov; }, { reframe: false });
    const tele = (g, list) => {
      const h = g.hero('shrek', [0, 0, 0, 0], { kit: 'ogre' }); h.hpFloor = 50;
      list.forEach(([type, at, shape, u], i) => {
        const f = g.play.spawnFoe({ type, at, id: 'f' + i }); f.place(at, Math.atan2(-at[0], -at[2]));
        const x = f.f.arch.atk.find(q => q.shape === shape) || f.f.arch.atk[0];
        g.play.windup(f, h, x); f.f.wind = 1000; f.f.t = 1000 * u; f.f.tgt = h; f.f.mark = [0, 0, 0];
      });
      return h;
    };
    const real = { woods: ['poisoned-apple', 0, 4], slide: ['triplets', 3, 4], sky: ['invasion', 0, 3.5], joust: ['worcestershire', 2, 4], sneak: ['dressing-room', 1, 3] }[id];
    if (real) { await C.load(real[0], { ...o, beat: real[1] }); await C.until(g => !!g.ui.activity, 120); await C.seek(real[2], 1.2); }
    else if (id === 'gallop' || id === 'flight') { await C.load(id, o); await C.seek(id === 'gallop' ? 4.2 : 6, 1.2); }
    else if (id === 'gate') { await C.load('gallop', o); await C.seek(3, 0.5); await C.until(g => g.ui.activity.marks.some(m => !m.done && !m.bad && !m.coin && m.d - g.ui.activity.d < 9), 10); await C.seek(0.1, 0.1); }
    else if (id.startsWith('warn')) {
      await stage(g => { tele(g, [['brute', [-2.2, 0, 2.2], 'arc', 0.6], ['guard', [3.5, 0, 3], 'line', 0.75], ['tree', [0, 0, 8], 'line', 0.4], ['brute', [-6, 0, -1], 'ring', 0.85]]); lens(g, [0, 6.5, -9], [0, 0, 2.5]); }, id === 'warn-dusk' ? 'dusk' : undefined);
      await C.seek(1.5, 1);
    } else if (id === 'lob') {
      await stage(g => { const h = tele(g, [['witch', [-7, 0, 6], 'lob', 0.5]]); const f = g.actor('f0');
        for (const [i, k] of ['magic', 'fire', 'rock'].entries()) g.play.zones.push({ kind: 'lob', from: f.at(0, 1.5, 0.4), pos: [i * 4 - 4, 0, 1], r: 2.2, t: 0.1 * i, dur: 3, dmg: 1, by: f, shot: k });
        lens(g, [0, 5, -10], [0, 2, 2]); });
      await C.seek(1.6, 1.2);
    } else if (id === 'zone') {
      await stage(g => { g.hero('shrek', [0, 0, -2, 0], { kit: 'ogre' }); g.game('defend', { at: [0, 0, 0], dur: 30, foes: [{ type: 'pirate', at: 's0' }] }); lens(g, [0, 7, -12], [0, 0, 1]); }, undefined, true);
      await C.seek(2, 1);
    }
    for (let i = 0; i < 3; i++) await C.step(1 / 30);
    const s = document.getElementById('scene'), c = document.createElement('canvas'); c.width = s.width; c.height = s.height; if (!hud) await C.grab(c);
    const i = C.info(); return { img: hud ? '' : c.toDataURL('image/jpeg', 0.9), stats: i.stats, faults: i.faults, err: i.error, warn: i.warnings };
  }, [id, !!a.hud]);
  if (a.hud) await p.screenshot({ path: `${out}/${id}.jpg`, quality: 85 }); else writeFileSync(`${out}/${id}.jpg`, Buffer.from(r.img.split(',')[1], 'base64'));
  if (r.faults.length || r.err) bad++;
  console.log(id, r.stats?.calls, r.stats?.tris, r.faults.join('; '), r.err || '', r.warn.join('; '));
}
await b.close(); srv.close(); process.exit(bad || p.errors.length ? 1 : 0);
