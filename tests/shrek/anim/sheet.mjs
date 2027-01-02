// Contact sheet of clips on one character.
// node tests/shrek/anim/sheet.mjs --who shrek --clips idle,walk,roar --out /tmp/sheet.png [--n 4] [--yaw 0.6] [--held sword] [--q low]
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';
const A = {}, av = process.argv.slice(2);
for (let i = 0; i < av.length; i += 2) A[av[i].slice(2)] = av[i + 1];
const who = A.who || 'shrek', clips = (A.clips || 'idle,walk,run,talk,sit,roar,punch,knockdown').split(','), n = +(A.n || 4), cell = +(A.cell || 200);
const srv = await serve(0), browser = await launch(), page = await browser.newPage({ viewport: { width: cell, height: cell } });
page.on('pageerror', e => console.log('[pageerror]', e.stack || e));
page.on('console', m => { if (m.type() === 'error') console.log(m.text().slice(0, 400)); });
await page.goto(`http://127.0.0.1:${srv.address().port}/games/shrek/?trailer=1&q=${A.q || 'low'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });
const url = await page.evaluate(async ({ who, clips, n, cell, yaw, held }) => {
  const T = window.__TRAILER__; await T.sandbox('glade', { cast: who, auto: false });
  const g = T.app.g, V = T.V; g.control = 'none'; g.player.remove(); g.player = null;
  const out = document.createElement('canvas'); out.width = n * cell; out.height = clips.length * cell; const x = out.getContext('2d');
  const src = V.R.renderer.domElement;
  for (const [r, name] of clips.entries()) {
    const a = g.add(who, [0, 0, 0, 0], { id: 'subject', data: { calm: true } }); if (held) a.hold(held);
    const m = g.clip(name), h = a.h, moving = /^(walk|run|sneak|strut|stomp|tiptoe|carry_walk|balance|trudge|limp|reel|scamper|skip|march)$/.test(name);
    a.brain = () => true;
    if (m.loop) { a.pose(name); if (moving) a.speed = (name === 'run' ? 4.5 : 1.6) * a.pace; }
    if (name === 'talk') { a.pose('idle'); a.line = { text: 'Well now, what have we here?', mood: 'excited', power: 0.9, t: 0, dur: 9 }; }
    await T.step(1 / 30, 20, true);
    if (!m.loop) a.play(name, { hold: true });
    T.camera([Math.sin(yaw) * h * 2.4, h * 0.8, Math.cos(yaw) * h * 2.4], [0, h * 0.55, 0], 22);
    let t = 0;
    for (let i = 0; i < n; i++) {
      const at = m.loop ? (i / n) * Math.min(m.dur, 3) : (n === 1 ? m.hit : (0.1 + 0.85 * i / (n - 1)) * m.dur);
      const k = Math.round((at - t) * 30); if (k > 0) await T.step(1 / 30, k, true); t += k / 30;
      await T.step(1 / 60, 1);
      x.drawImage(src, i * cell, r * cell, cell, cell);
    }
    x.fillStyle = '#fff'; x.font = '14px sans-serif'; x.fillText(name, 6, r * cell + 16);
    a.remove();
  }
  return out.toDataURL('image/png');
}, { who, clips, n, cell, yaw: +(A.yaw ?? 0.6), held: A.held });
(await import('node:fs')).writeFileSync(A.out || '/tmp/sheet.png', Buffer.from(url.split(',')[1], 'base64'));
await browser.close(); srv.close(); process.exit(0);
