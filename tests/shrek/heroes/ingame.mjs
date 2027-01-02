// Portraits of characters inside a real set, lit by the game renderer.
// node tests/shrek/heroes/ingame.mjs "shrek,shrek/roar,fiona:ogre/sad/0.5,farquaad//0.4/body" --out /tmp/a.jpg
// Each cell is who[/face[/yaw[/body|face[/zoom]]]]. Options: --set wilds-meadow --light meadow_day --at 0,-14 --turn 0 --size 400x400 --cols 4 --q high
// --wip dir serves scratch models from dir in place of the built ones with the same name.
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { dirname, basename, resolve } from 'node:path';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

const [list = 'shrek', ...rest] = process.argv.slice(2), A = { list };
for (let i = 0; i < rest.length; i += 2) A[rest[i].slice(2)] = rest[i + 1];
const [width, height] = (A.size || '400x400').split('x').map(Number);
const srv = await serve(0), browser = await launch(), page = await browser.newPage({ viewport: { width, height } });
let errors = 0;
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.stack || e); });
page.on('console', m => { if (m.type() === 'error') { errors++; console.log('[error]', m.text().slice(0, 800)); } });
if (A.wip) await page.route(/\/(assets\/(heroes|beasts|folk)|wip)\//, r => {
  const f = resolve(A.wip, basename(new URL(r.request().url()).pathname));
  return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: f.endsWith('.webp') ? 'image/webp' : 'model/gltf-binary' }) : r.continue();
});
await page.goto(`http://127.0.0.1:${srv.address().port}/games/shrek/?trailer=1&q=${A.q || 'high'}${A.light ? '&light=' + A.light : ''}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });
const cells = list.split(',').map(c => { const [who, face, yaw, mode, zoom] = c.split('/'); return { who, face: face || 'neutral', yaw: +(yaw || A.yaw || 0.3), mode: mode || A.mode || 'face', zoom: +(zoom || 1) }; });
await page.evaluate(async ({ A, cells }) => {
  const T = window.__TRAILER__, ids = [...new Set(cells.map(c => c.who))];
  await T.sandbox(A.set || 'wilds-meadow', { cast: ids.join(','), auto: false, bars: false, hud: false });
  const g = T.app.g, [x, z] = (A.at || '0,-14').split(',').map(Number), all = [...g.actors.values()];
  window.P = { all, x, z };
  all.forEach((a, i) => { a.solid = false; a.brain = () => true; a.data.calm = true; a.place([x + 60 + i * 10, 0, z], 0); });
  await T.skip(0.5); await T.settle();
}, { A, cells });
const shots = [];
for (const [i, c] of cells.entries()) {
  await page.evaluate(async ({ A, c, i }) => {
    const T = window.__TRAILER__, { all, x, z } = window.P, [id, look] = c.who.split(':'), turn = +(A.turn || 0);
    const a = all.find(a => a.who === id && (!look || a.costume === look));
    for (const o of all) if (o !== a && o.pos[0] === x) o.place([x + 60 + all.indexOf(o) * 10, 0, z], 0);
    if (a.pos[0] !== x) a.place([x, 0, z], turn);
    a.emote(c.face); await T.skip(i ? 0.8 : 1.2);
    const fig = T.V.figure(a), M = fig?.meta || {}, e = a.eye, yaw = turn + c.yaw, fov = 30;
    let at, d;
    if (c.mode === 'body') { at = [a.pos[0], a.pos[1] + a.h * 0.52, a.pos[2]]; d = a.h * 2.3 * (M.span ? 1.3 : 1); }
    else { const r = M.faceR || a.headSize * 0.6; at = [e[0], e[1] - r * 0.15, e[2]]; d = r * 5; }
    d *= c.zoom; T.camera([at[0] + Math.sin(yaw) * d, at[1] + d * 0.05, at[2] + Math.cos(yaw) * d], at, fov, { blur: 0.3 });
    a.look(null); await T.settle(); await T.step(1 / 60, +(A.frames || 3));
  }, { A, c, i });
  shots.push({ label: `${c.who} ${c.face}`, url: 'data:image/png;base64,' + (await page.screenshot({ timeout: 240000 })).toString('base64') });
}
const out = A.out || '/tmp/ingame.jpg'; mkdirSync(dirname(out), { recursive: true });
const url = await page.evaluate(async ({ shots, cols, width, height, type }) => {
  cols = Math.min(cols, shots.length); const cv = document.createElement('canvas'); cv.width = cols * width; cv.height = Math.ceil(shots.length / cols) * height;
  const x = cv.getContext('2d'); x.font = '13px sans-serif';
  for (const [i, s] of shots.entries()) {
    const im = new Image(); im.src = s.url; await im.decode(); const X = (i % cols) * width, Y = Math.floor(i / cols) * height;
    x.drawImage(im, X, Y); x.fillStyle = '#000a'; x.fillRect(X, Y, x.measureText(s.label).width + 8, 18); x.fillStyle = '#fff'; x.fillText(s.label, X + 4, Y + 13);
  }
  return cv.toDataURL(type, 0.9);
}, { shots, cols: +(A.cols || 4), width, height, type: out.endsWith('.png') ? 'image/png' : 'image/jpeg' });
writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log(out);
const st = await page.evaluate(() => window.__TRAILER__.state()); if (st.faults?.length || st.error) console.log(JSON.stringify(st));
await browser.close(); srv.close(); process.exit(errors ? 1 : 0);
