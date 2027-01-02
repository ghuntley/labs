// Browser check of temporal antialiasing: history gathers, cuts reset it, upscaling, motion, effects and tier changes.
// node tests/shrek/gfx/temporal.mjs [set] [--out /tmp/temporal]
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

const av = process.argv.slice(2), oi = av.indexOf('--out'), out = oi >= 0 ? av.splice(oi, 2)[1] : null, set = av[0] || 'look-meadow';
const srv = await serve(0), browser = await launch(), page = await browser.newPage({ viewport: { width: 480, height: 270 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 800)); });
page.on('pageerror', e => errors.push(String(e.stack || e)));
await page.goto(`http://127.0.0.1:${srv.address().port}/games/shrek/?trailer=1&q=high`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });
const r = await page.evaluate(async ([set, keep]) => {
  const T = window.__TRAILER__, V = T.V, R = V.R, A = R.post.taa, shots = {}, res = {};
  const grab = n => { if (keep) shots[n] = R.canvas.toDataURL('image/jpeg', .9); };
  const mean = () => { const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d'); x.drawImage(R.canvas, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4 * 3); };
  await T.sandbox(set, { cast: 'shrek,donkey', auto: false });
  const g = T.app.g, p = g.player, c = [...p.pos]; g.control = 'none'; p.brain = () => true;
  let t = 0; T.each(() => { t += 1 / 60; p.pos[0] += .05; p.speed = 3; });
  T.lens(() => ({ pos: [c[0] + t, c[1] + 1.8, c[2] + 6], look: [c[0] + t, c[1] + 1.2, c[2]], fov: 50, blur: 0 }));
  g.fx('sparks', { pos: [c[0], c[1] + 1.5, c[2] + 1] });
  V.cuts = -1; await T.step(1 / 60, 1); res.first = A.age;
  await T.step(1 / 60, 6); res.age = A.age; res.moving = R.stats().taa?.moving; res.live = mean(); grab('live');
  res.info = !!R.taa && R.q.taa;
  await T.converge(4); res.still = mean(); grab('still');
  await T.skip(.2, .2); await T.step(1 / 60, 1); res.afterSkip = A.age;
  R.setUpscale(.6); await T.step(1 / 60, 4); res.inner = R.width; res.outer = R.canvas.width; res.up = mean(); grab('up'); R.setUpscale(0);
  R.setTier('medium'); await T.step(1 / 60, 2); res.medium = R.taa; res.mid = mean();
  R.setTier('high'); await T.step(1 / 60, 3); res.back = mean();
  return { res, shots };
}, [set, !!out]);
await browser.close(); srv.close();
if (out) { mkdirSync(out, { recursive: true }); for (const k in r.shots) writeFileSync(`${out}/${k}.jpg`, Buffer.from(r.shots[k].split(',')[1], 'base64')); }
console.log(JSON.stringify(r.res));
assert.deepEqual(errors, []);
const s = r.res, near = (a, b) => assert.ok(Math.abs(a - b) < 12, `${a} vs ${b}`);
assert.equal(s.first, 1); assert.equal(s.age, 7); assert.ok(s.moving > 0 && s.info);
assert.equal(s.afterSkip, 1); assert.ok(s.inner < s.outer); assert.equal(s.medium, null);
assert.ok(s.live > 5); near(s.live, s.still); near(s.live, s.up); near(s.live, s.back);
console.log('ok');
