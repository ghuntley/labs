// Runs every scene through the real stage, custom drawing and all, drawing now and then.
//   node tests/trainspotting/scenes.mjs [chapter|act ...] [--q low]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const args = process.argv.slice(2), qi = args.indexOf('--q'), q = qi < 0 ? 'low' : args.splice(qi, 2)[1];
const exe = [process.env.CHROME, '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
const srv = await serve(0), b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await b.newPage({ viewport: { width: 256, height: 144 } }); page.setDefaultTimeout(600000);
let at = 'boot', bad = 0; const seen = new Set();
const err = m => { const k = at + m.slice(0, 80); if (seen.has(k)) return; seen.add(k); bad++; console.log(`ERR ${at}: ${m.slice(0, 500)}`); };
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall|GL Driver|swiftshader|Automatic fallback|status of 404/i.test(m.text())) err(m.text()); });
page.on('pageerror', e => err(e.stack || e.message));
page.on('response', r => { if (r.status() >= 400 && !/realtime|favicon/.test(r.url())) err(`HTTP ${r.status()} ${r.url()}`); });
await page.goto(`http://localhost:${srv.address().port}/games/trainspotting/?trailer=1&q=${q}&size=256x144`);
await page.waitForFunction(() => window.trailer?.ready);
const list = await page.evaluate(async want => { const out = []; for (const c of trailer.api.CHAPTERS) if (!want.length || want.includes(c.id) || want.includes(c.act)) (await c.load()).default.scenes.forEach((s, i) => out.push([c.id, i, s.id])); return out; }, args);
for (const [c, i, id] of list) {
  at = `${c}/${id}`;
  const r = await page.evaluate(async ([c, i]) => {
    const A = trailer.api, g = await trailer.load(c, i, { skip: 0 }), V = A.view, gl = V.r.getContext(), notes = [];
    trailer.script = g => g.talk ? { act: g.talk.t > 0.8 } : A.autopilot(g);
    let n = 0, drawn = 0, dark = 0, last = -9;
    while (g.mode === 'play' && n < 20 * 600) {
      const draw = g.time - last > 6 && g.fadeV < 0.1 && n > 10; trailer.dry = !draw; trailer.frame(1 / 20); n++;
      if (!Number.isFinite(V.cam.position.x + V.cam.position.y + V.cam.position.z + V.cam.fov)) { notes.push('camera is not finite'); break; }
      if (draw) { last = g.time; drawn++; const px = new Uint8Array(256 * 144 * 4); gl.readPixels(0, 0, 256, 144, gl.RGBA, gl.UNSIGNED_BYTE, px); let s = 0; for (let k = 0; k < px.length; k += 64) s += px[k] + px[k + 1] + px[k + 2]; if (s / (px.length / 64) / 3 < 5) dark++; }
      for (const id in A.stage.props) { const m = A.stage.props[id].m; if (m.children[0]?.geometry?.type === 'BoxGeometry') notes.push('stand-in prop ' + m.name); }
    }
    trailer.dry = false;
    if (g.mode === 'play' && n >= 12000) notes.push('never ended');
    if (drawn > 1 && dark === drawn) notes.push('every frame is black');
    return [...new Set(notes)];
  }, [c, i]).catch(e => [e.message]);
  for (const m of r) err(m);
}
await b.close(); srv.close();
console.log(bad ? `${bad} problems` : `scenes: all ${list.length} scenes stage without errors OK`);
process.exit(bad ? 1 : 0);
