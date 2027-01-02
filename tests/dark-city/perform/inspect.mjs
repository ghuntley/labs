// Close looks at posed bodies in the game, for judging contact.
//   node tests/dark-city/perform/inspect.mjs out_dir list.json [--q medium] [--size 640x480] [--off] [--only regex]
// list: [{ id, ch, scene, beat, who, pose, a, d, h, ly, at }]  `who` is an actor id; with `pose` the scene is played until that pose is held.
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const [out, file, ...av] = process.argv.slice(2), O = {};
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) O[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
let list = JSON.parse(fs.readFileSync(file, 'utf8'));
if (O.only) list = list.filter(s => new RegExp(O.only).test(s.id));
const [w, h] = (O.size || '640x480').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const srv = await serve(), b = await launch();
const page = await open(b, `${srv.base}/games/dark-city/?trailer=1&q=${O.q || 'medium'}`, { w, h });
page.setDefaultTimeout(300000); await page.waitForFunction(() => window.__TRAILER__);
for (const s of list) {
  try {
    const r = await page.evaluate(async ([s, off]) => {
      const A = window.__TRAILER__;
      const { TUNE } = await import('/games/dark-city/js/perform/tuning.js');
      const { measure } = await import('/tests/dark-city/perform/measure.mjs');
      if (off) { TUNE.autoFit = 0; TUNE.footLock = 0; }
      await A.scene(s.ch, s.scene, { beat: s.beat || 0, mute: true });
      const g = A.game, who = () => (s.who === 'me' ? g.me : g.actors.get(s.who));
      if (s.pose) {
        A.hurry = true;
        for (let i = 0; i < 600 && !(who()?.show && who().pose === s.pose && who().speed < 0.1); i++) { if (g.line && g.line.t > 0.3) g.line.t = g.line.dur; A.advance(0.2, 0.1); }
        A.hurry = false;
      }
      A.advance(0.3, 0.1);
      const a = who(), W = A.stage.perform.surfaces(), d = s.d ?? 2.4, hh = s.h ?? 1.3, ly = s.ly ?? 0.8;
      let ang = s.a;
      if (ang == null) { // the first clear view
        const P = W.patch(a.p[0], a.p[1] + 1, a.p[2], d + 0.5, 1.6, d + 0.5); let best = -1;
        for (const c of [1.1, -1.1, 0.7, -0.7, 1.5, -1.5, 0.35, -0.35, 2.2, -2.2]) {
          const y = a.yaw + c, dx = Math.sin(y) * d, dy = hh - ly, dz = Math.cos(y) * d, L = Math.hypot(dx, dy, dz);
          let clear = L;
          for (const o of [-0.25, 0, 0.25]) { const hit = P.ray(a.p[0], a.p[1] + ly + o, a.p[2], dx / L, dy / L, dz / L, L + 0.2); if (hit && hit.t > 0.5) clear = Math.min(clear, hit.t); }
          for (const o of g.actors.values()) if (o !== a && o.show) { const ox = o.p[0] - a.p[0], oz = o.p[2] - a.p[2], t = (ox * dx + oz * dz) / d; if (t > 0.2 && t < d && Math.abs((ox * dz - oz * dx) / d) < 0.5) clear = Math.min(clear, t); }
          if (clear > best + 0.05) { best = clear; ang = c; }
          if (clear >= L) break;
        }
      }
      A.cam({ on: s.who, a: ang, d, h: hh, ly, fov: s.fov ?? 40, ap: 0 });
      A.advance(s.at ?? 1.4, 1 / 20);
      await A.R.ready?.();
      A.settle(s.settle ?? 3);
      const f = A.stage.figs.get(a.id)?.fig;
      const m = f ? measure(f, W.patch(a.p[0], a.p[1] + 0.9, a.p[2], 1.3, 1.5, 1.3)) : {};
      return { d: A.frame('image/jpeg', 0.88), m: { pose: a.pose, ...m, fit: f?.fitReport?.() } };
    }, [s, !!O.off]);
    fs.writeFileSync(`${out}/${s.id}.jpg`, Buffer.from(r.d.split(',')[1], 'base64'));
    console.log(s.id, JSON.stringify(r.m));
  } catch (e) { console.log('FAIL', s.id, e.message.slice(0, 300)); }
}
await b.close(); srv.stop();
