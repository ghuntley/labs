// Reviews temporal antialiasing in motion.
//   node tests/dark-city/gfx/motion.mjs out [--only regex] [--q medium] [--size 960x540] [--args x=1]
// For each shot writes <id>-still-off/on, <id>-move-0..2 (camera circling), <id>-move-ref (the same moment
// converged) and <id>-walk-0..2, and prints frame-to-frame flicker of a held camera with and without TAA
// and the error of a moving frame against its converged twin.
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const [out, ...av] = process.argv.slice(2), O = {};
for (let i = 0; i < av.length; i += 2) O[av[i].slice(2)] = av[i + 1];
const list = JSON.parse(fs.readFileSync(new URL('../bench/shots.json', import.meta.url), 'utf8')).filter(s => new RegExp(O.only || '^(01-room|04-street|09-door|25-canal)$').test(s.id));
const [w, h] = (O.size || '960x540').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const srv = await serve(), b = await launch();
const p = await open(b, `${srv.base}/games/dark-city/?trailer=1&q=${O.q || 'medium'}${O.args ? '&' + O.args : ''}`, { w, h });
p.setDefaultTimeout(600000);
await p.waitForFunction(() => window.__TRAILER__);
for (const s of list) {
  const r = await p.evaluate(async s => {
    const A = window.__TRAILER__, R = A.R;
    const { locate, trigger, drive, LIMIT } = await import('/tests/dark-city/bench/seek.mjs');
    const { botInput } = await import('/games/dark-city/js/core/game.js');
    const { si, beat } = locate(A.STORY[s.ch], s), cond = trigger(s), dt = 1 / 30;
    await A.scene(s.ch, si, { beat, mute: true, seed: 7, bars: false, setup: g => { for (let t = 0; cond && !cond(g) && !g.leaving && t < LIMIT; t += dt) { g.update(dt, drive(botInput, g, true)); g.events.length = 0; } } });
    A.script = g => drive(botInput, g, false, s.idle);
    A.advance(1, dt); await R.ready();
    R.tune.on.grain = false; R.tune.on.adapt = false;
    const pics = {}, shot = n => { pics[n] = A.frame('image/jpeg', 0.92); };
    const c = document.createElement('canvas'); c.width = 480; c.height = 270; const x = c.getContext('2d', { willReadFrequently: true });
    const px = () => { x.drawImage(R.renderer.domElement, 0, 0, 480, 270); return x.getImageData(0, 0, 480, 270).data; };
    const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return d / (a.length / 4 * 3); };
    const run = n => { for (let i = 0; i < n; i++) A.step(dt); };
    // walking
    run(8); for (let i = 0; i < 3; i++) { run(3); shot('walk-' + i); }
    const movers = R.post.taa?.vel.count;
    A.script = () => ({});
    const rig = A.stage.rig, p0 = rig.pos.slice(), at = rig.at.slice(), fov = rig.fov, dx = p0[0] - at[0], dz = p0[2] - at[2];
    let ang = 0, rate = 0;
    A.cam(d => { ang += d * rate; const co = Math.cos(ang), sn = Math.sin(ang); return { pos: [at[0] + dx * co - dz * sn, p0[1], at[2] + dx * sn + dz * co], at, fov, ap: 0 }; });
    run(6);
    const flick = () => { let a = px(), d = 0; for (let i = 0; i < 6; i++) { A.step(1 / 60); const q = px(); d += diff(a, q); a = q; } return +(d / 6).toFixed(3); };
    R.tune.on.taa = false; run(2); const off = flick(); shot('still-off');
    R.tune.on.taa = true; run(16); const on = flick(); shot('still-on');
    const blur = R.tune.on.blur; R.tune.on.blur = false;
    rate = 0.5; run(8); for (let i = 0; i < 3; i++) { run(2); shot('move-' + i); }
    const m = px(); rate = 0; A.settle(12); const ref = px(); shot('move-ref');
    R.tune.on.taa = false; A.settle(1); const raw = px(); R.tune.on.taa = true;
    R.tune.on.blur = blur; rate = 1.2; run(6); shot('blur');
    return { pics, stat: { id: s.id, movers, flickOff: off, flickOn: on, moveErr: +diff(m, ref).toFixed(2), rawErr: +diff(raw, ref).toFixed(2) } };
  }, s);
  for (const k in r.pics) fs.writeFileSync(`${out}/${s.id}-${k}.jpg`, Buffer.from(r.pics[k].split(',')[1], 'base64'));
  console.log(JSON.stringify(r.stat));
}
await b.close(); srv.stop();
