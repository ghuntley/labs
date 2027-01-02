// Screenshots of every gameplay system. node tests/shrek-the-third/play/review.mjs [out] [WxH] [list]
import { mkdirSync } from 'node:fs';
import { serve, browser, page } from '../tools/lib.mjs';
const out = process.argv[2] || '/tmp/review', size = process.argv[3] || '960x540';
const list = (process.argv[4] || 'fight:3,boss:3,rhythm:3,balance:3,aim:0.9,steer:3,ride:3,fly:3,tug:1,mash:0.8,sequence:0.8,catch:3,sneak:1,juggle:4,defend:5').split(',');
mkdirSync(out, { recursive: true });
const s = await serve(0, { '/__t/': new URL('..', import.meta.url).pathname }), b = await browser();
const p = await page(b, s.url + '?trailer=1&q=low', { size, timeout: 180000 });
await p.waitForFunction(() => window.capture?.ready);
for (const e of list) {
  const [k, t] = e.split(':');
  const info = await p.evaluate(async ([k, t]) => {
    const C = window.capture, fight = k === 'fight' || k === 'boss';
    const ch = fight ? { id: k, sets: ['meadow'], cast: [], beats: [{ id: k, set: 'meadow', async run(g) { g.hero('shrek', 'center', { kit: 'ogre' }); g.brawl({ text: 'Fight', foes: k === 'boss' ? [{ type: 'boss_cyclops', at: 'a' }, { type: 'witch', at: 'b' }] : [{ type: 'pirate', at: ['a', 'b'], n: 3 }, { type: 'brute', at: 'c' }] }); await g.until(() => false); } }] } : (await import('/__t/tools/fixture.mjs')).fixture([k]);
    await C.load(ch, { hud: 'full', auto: !fight }); await C.seek(t, 1);
    if (fight) await C.until(g => g.play.enemies.some(f => f.f.tele && f.f.tele.u > 0.6), 10);
    await C.step(1 / 30); return C.info();
  }, [k, +t]);
  if (info.error || info.faults.length) console.log(k, info.error, info.faults);
  await p.screenshot({ path: `${out}/${k}.jpg`, quality: 80 });
}
await b.close(); s.close(); process.exit(p.errors.length ? 1 : 0);
