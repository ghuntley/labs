// Stills for judging act 3 sets and staging.
//   node tests/dark-city/act3/look.mjs out chapter:scene[:beat] view ...
// view:  name=x,y,z>x,y,z[,fov]   a free camera
//        @shot                    a shot of the set
//        @*                       every shot of the set
//        t=3                      the game's own camera after 3 more seconds
//        lines[=n]                one still per spoken line from here on (n at most)
//        flow[=n]                 one still for every shot the bot passes through (n at most)
//        js:...                   run code with A and g in scope
// Env: Q=medium SIZE=800x450 FRAMES=4 BOT=1
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const [out, where, ...views] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const [ch, sc, bt = '0'] = where.split(':');
const [w, h] = (process.env.SIZE || '800x450').split('x').map(Number);
const s = await serve(), b = await launch();
const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'medium'}`, { w, h });
p.setDefaultTimeout(600000);
await p.waitForFunction(() => window.__TRAILER__, null, { timeout: 60000 });
const t0 = Date.now();
await p.evaluate(async ([ch, sc, bt, bot]) => {
  const A = window.__TRAILER__;
  await A.scene(ch, /^\d+$/.test(sc) ? +sc : sc, { ...(/^\d+$/.test(bt) ? { beat: +bt } : { to: bt.replace(/\+/g, ' ') }), mute: true, idle: !bot });
}, [ch, sc, bt, !!process.env.BOT]);
console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's');
let n = 0;
const save = (name, d) => fs.writeFileSync(`${out}/${String(n++).padStart(2, '0')}_${name}.jpg`, Buffer.from(d.split(',')[1], 'base64'));
const frames = +(process.env.FRAMES || 4);
for (const v of views) {
  try {
    const r = await p.evaluate(async ([v, frames]) => {
      const A = window.__TRAILER__, g = A.game, res = [];
      const snap = name => { A.stage.rig.key = ''; for (let i = 0; i < frames; i++) A.step(1 / 30); res.push({ name, d: A.frame('image/jpeg', 0.88), st: A.R.stats?.() }); };
      const adv = secs => { for (let i = 0; i < secs * 30; i++) { A.skip(1 / 30); for (const hk of A.stage.hooks) hk.update?.(1 / 30, A.stage.time); } };
      if (v.startsWith('js:')) { const o = await (new Function('A', 'g', `return (async () => { ${v.slice(3)} })()`))(A, g); return { res, o }; }
      if (v.startsWith('t=')) { A.cam(null); adv(+v.slice(2)); snap('t' + v.slice(2)); }
      else if (v.startsWith('lines')) {
        A.cam(null); A.idle = false; const max = +(v.split('=')[1] || 40); let seen = null, c = 0;
        for (let i = 0; i < 30 * 600 && c < max && !g.leaving; i++) {
          if (g.line && g.line !== seen && !g.line.over) { seen = g.line; adv(Math.min(1.2, g.line.dur * 0.6)); snap(`${g.bi}_${seen.l.who}_${seen.l.text.slice(0, 24).replace(/\W+/g, '_')}`); c++; if (g.line) g.line.t = g.line.dur; }
          A.skip(1 / 30);
        }
        A.idle = true;
      } else if (v.startsWith('flow')) {
        const { botInput } = await import('/games/dark-city/js/core/game.js');
        A.script = g => { const i = botInput(g); if (g.line || g.task?.sub) { i.useP = false; i.tuneP = false; } i.next = false; i.skip = false; return i; };
        A.cam(null); const max = +(v.split('=')[1] || 40); let seen = null, c = 0, held = 0;
        for (let i = 0; i < 30 * 900 && c < max && !g.leaving; i++) {
          const sh = g.cam.shot;
          if (sh && sh !== seen) {
            seen = sh; held = 0;
            for (const a of g.actors.values()) A.stage.syncActor(a, 0);
            for (let w = 0; w < 100 && [...A.stage.figs.values()].some(r => !r.fig); w++) await new Promise(r => setTimeout(r, 50));
            for (const a of g.actors.values()) A.stage.syncActor(a, 0.02);
            adv(0.7);
            if (g.cam.shot === seen && !g.vision) { snap(`${g.bi}_${(g.line?.l.text || g.task?.b.k || '').slice(0, 20).replace(/\W+/g, '_')}`); c++; }
          }
          held += 1 / 30;
          if (g.line && !g.line.over && g.line.t > 0.1 && (held > 0.3 || g.vision)) g.line.t = Math.max(g.line.t, g.line.dur - 0.02);
          A.skip(1 / 30);
        }
        A.script = null; A.idle = true;
      } else if (v[0] === '@') {
        for (const k of v === '@*' ? Object.keys(g.kit.shots) : [v.slice(1)]) { const sh = g.kit.shots[k]; A.cam((dt, g, rig) => rig.authored(g, sh, (sh.dur || 0) * 0.5)); snap(k); }
      } else {
        const [name, spec] = v.split('='), [a, c] = spec.split('>').map(q => q.split(',').map(Number));
        A.cam(() => ({ pos: a, at: c.slice(0, 3), fov: c[3] || 55, ap: 0 })); snap(name);
      }
      return { res };
    }, [v, frames]);
    if (r.o !== undefined) console.log(JSON.stringify(r.o));
    for (const x of r.res) { save(x.name, x.d); console.log(x.name, 'calls', x.st?.calls, 'tris', x.st?.tris); }
  } catch (e) { console.log('FAILED', v, e.message.split('\n')[0]); }
}
await b.close(); s.stop();
