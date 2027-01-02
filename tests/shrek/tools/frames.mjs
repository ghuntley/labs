// Contact sheet of conversation framings between two characters.
// node tests/shrek/tools/frames.mjs --a shrek --b donkey [--gap 2.5] [--pose sit] [--out /tmp/frames.jpg] [--q low] [--set glade]
import { writeFileSync } from 'node:fs';
import { serve } from './serve.mjs';
import { launch } from './browser.mjs';
const A = {}, av = process.argv.slice(2);
for (let i = 0; i < av.length; i += 2) A[av[i].slice(2)] = av[i + 1];
const W = 480, H = 270, srv = await serve(0), browser = await launch(), page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('pageerror', e => console.log('[pageerror]', e.stack || e));
await page.goto(`http://127.0.0.1:${srv.address().port}/games/shrek/?trailer=1&q=${A.q || 'low'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });
const url = await page.evaluate(async ({ A, W, H }) => {
  const T = window.__TRAILER__; await T.sandbox(A.set || 'glade', { cast: `${A.a},${A.b}`, auto: false });
  const g = T.app.g, [a, b] = [...g.actors.values()], gap = +(A.gap || 2.5);
  g.control = 'none'; a.brain = b.brain = () => true; a.data.calm = b.data.calm = true;
  const z0 = +(A.z || 0); a.place([0, 0, z0, 0]); b.place([0, 0, z0 + gap, Math.PI]); a.look(b); b.look(a);
  if (A.pose) { a.pose(A.pose); b.pose(A.pose2 || A.pose); }
  const kinds = (A.kinds || 'close,medium,full,over,two,low').split(',');
  const out = document.createElement('canvas'); out.width = W * 3; out.height = H * Math.ceil(kinds.length * 2 / 3); const x = out.getContext('2d');
  await T.step(1 / 30, 15, true); let i = 0;
  for (const k of kinds) for (const [s, o] of [[a, b], [b, a]]) {
    g.cam.frame(s, k, { with: o, axis: [1, 0, 0] }); await T.step(1 / 30, 3, true); await T.step(1 / 60, 1); await T.converge();
    const X = (i % 3) * W, Y = Math.floor(i / 3) * H; i++;
    x.drawImage(T.V.R.renderer.domElement, X, Y, W, H); x.fillStyle = '#ff0'; x.font = '14px sans-serif'; x.fillText(`${s.who} ${k}`, X + 6, Y + 16);
  }
  return out.toDataURL('image/jpeg', 0.85);
}, { A, W, H });
writeFileSync(A.out || '/tmp/frames.jpg', Buffer.from(url.split(',')[1], 'base64'));
await browser.close(); srv.close(); process.exit(0);
