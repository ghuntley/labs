// Fixed views of the title scene and the tournament glade.
//   node tests/shrek-the-third/play/glade.mjs outdir [--q high] [--only regex] [--size 1280x720]
import { mkdirSync, writeFileSync } from 'node:fs';
import { args, serve, browser, page } from '../tools/lib.mjs';
const a = args(), out = a._[0] || '/tmp/glade'; mkdirSync(out, { recursive: true });
const SHOTS = [['title', 'title', 2], ['skirmish', 'skirmish', 6], ['gauntlet', 'gauntlet', 6], ['gallop', 'gallop', 5], ['flight', 'flight', 6],
  ['north', 'skirmish', 1, [[0, 3, 8], [0, 4, -30], 55]], ['east', 'skirmish', 1, [[-6, 2.5, 4], [25, 3, -6], 55]], ['high', 'skirmish', 1, [[18, 16, 26], [0, 0, -4], 55]], ['dusk', 'gauntlet', 1, [[8, 2.2, 10], [-20, 3, -14], 55]]];
const srv = await serve(), b = await browser(), p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'high'}`, { size: a.size || '1280x720' });
await p.waitForFunction(() => window.capture?.ready);
for (const [id, ch, t, lens] of SHOTS) {
  if (a.only && !new RegExp(a.only).test(id)) continue;
  const r = await p.evaluate(async ([ch, t, lens]) => {
    const C = window.capture;
    await C.load(ch === 'title' ? (await import('./app/title.js')).default() : ch, { hud: 'none', plain: true, auto: ch !== 'title' });
    if (lens) C.g.cam.drive(c => { [c.pos, c.look, c.fov] = lens; }, { reframe: false });
    await C.seek(t, 1); for (let i = 0; i < 3; i++) await C.step(1 / 30);
    const s = document.getElementById('scene'), c = document.createElement('canvas'); c.width = s.width; c.height = s.height; await C.grab(c);
    const i = C.info(); return { img: c.toDataURL('image/jpeg', 0.9), stats: i.stats, faults: i.faults, err: i.error };
  }, [ch, t, lens]);
  writeFileSync(`${out}/${id}.jpg`, Buffer.from(r.img.split(',')[1], 'base64'));
  console.log(id, r.stats?.calls, r.stats?.tris, r.faults.join('; '), r.err || '');
}
await b.close(); srv.close();
