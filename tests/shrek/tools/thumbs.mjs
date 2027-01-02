// Renders the chapter pictures for the menu into games/shrek/assets/app/thumbs/.
// node tests/shrek/tools/thumbs.mjs [chapter[,chapter]|realm|all|menu] [--q high] [--out dir] [--try]
// `menu` (also part of `all`) renders the still pictures behind the title from app/backdrop.js.
// Moments come from thumbs.json: { chapter: { scene, at | line, cam: [x,y,z,lx,ly,lz,fov], frame: [actor, kind, opts] } }.
// --try writes several candidates per chapter to /tmp/thumbs instead.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve } from './serve.mjs';
import { launch } from './browser.mjs';
import { CHAPTERS } from '../../../games/shrek/engine/chapters.js';
import { loadChapter } from '../../../games/shrek/engine/registry.js';
import { autoplay } from '../../../games/shrek/engine/autoplay.js';
import { backdropChapter } from '../../../games/shrek/app/backdrop.js';

const A = {}, av = process.argv.slice(2), sel = av[0] && !av[0].startsWith('--') ? av[0] : 'all';
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] !== undefined && !av[i + 1].startsWith('--') ? av[++i] : true;
const list = resolve(import.meta.dirname, 'thumbs.json'), PICK = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : {};
const out = A.out || (A.try ? '/tmp/thumbs' : resolve(import.meta.dirname, '../../../games/shrek/assets/app/thumbs'));
mkdirSync(out, { recursive: true });

// Moments worth a picture: several characters in view, close enough, nothing fading.
async function candidates(ch) {
  const C = []; let n = 0, t0 = 0, idx = -1;
  await autoplay(ch, { dt: 1 / 20, limit: 600, each(g) {
    if (g.index !== idx) { idx = g.index; t0 = g.clock; }
    if (n++ % 10 || g.post.fade > 0.05 || g.cam.blendNow || g.clock - t0 < 1.5) return;
    let s = 0, seen = 0;
    for (const a of g.actors.values()) {
      if (!a.visible) continue; const k = g.cam.spread(a, g.cam.pos, g.cam.look, g.cam.fov); if (k > 0.8) continue;
      const d = Math.hypot(a.eye[0] - g.cam.pos[0], a.eye[1] - g.cam.pos[1], a.eye[2] - g.cam.pos[2]), size = a.headSize / (d * Math.tan(g.cam.fov / 114.6) * 2);
      const face = (Math.sin(a.yaw) * (g.cam.pos[0] - a.pos[0]) + Math.cos(a.yaw) * (g.cam.pos[2] - a.pos[2])) / d;
      if (size < 0.03) continue; seen++;
      s += Math.min(1, size * 8) * (face > 0 ? 1 : 0.3) * (/shrek|donkey|fiona|dragon|farquaad/.test(a.who) ? 1.5 : 0.6) * (a.act ? 1.3 : 1);
    }
    if (seen) C.push({ scene: g.index, at: +(g.clock - t0).toFixed(1), s: s * (seen > 1 ? 1.3 : 1) * (g.sys.fight ? 1.4 : 1) });
  } });
  C.sort((a, b) => b.s - a.s); const pick = [];
  for (const c of C) if (!pick.some(p => p.scene === c.scene && Math.abs(p.at - c.at) < 15) && pick.filter(p => p.scene === c.scene).length < 2) { pick.push(c); if (pick.length === 6) break; }
  return pick.length ? pick : [{ scene: 0, at: 3 }];
}

const srv = await serve(0), browser = await launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/games/shrek/?trailer=1&q=${A.q || (A.try ? 'low' : 'high')}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 240000 });
for (const c of CHAPTERS.filter(c => sel === 'all' || c.realm === sel || sel.split(',').includes(c.id))) {
  const ch = await loadChapter(c.id), shots = A.try || !PICK[c.id] ? (await candidates(ch)).slice(0, A.try ? 6 : 1) : [PICK[c.id]];
  for (const S of shots) {
    const data = await page.evaluate(async ([id, S, w]) => {
      const T = window.__TRAILER__; await T.load(id, S.scene || 0, { bars: false }); const g = T.app.g;
      if (S.line) { await T.until(g => g.line?.id === S.line, 300); await T.skip(S.after ?? 0.8, 0.6); } else await T.skip(S.at || 2, 0.8);
      g.post.fade = 0; g.post.flash = 0;
      if (S.cam) T.camera(S.cam.slice(0, 3), S.cam.slice(3, 6), S.cam[6] || 45, { blur: 0.2 });
      if (S.frame) { g.cam.frame(S.frame[0], S.frame[1], S.frame[2] || {}); g.cam.cuts++; }
      await T.settle(); T.V.cuts = -1; await T.step(1 / 60, 3); await T.converge();
      const cv = document.createElement('canvas'); cv.width = w; cv.height = w * 9 / 16; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high';
      x.drawImage(T.V.R.renderer.domElement, 0, 0, cv.width, cv.height);
      return cv.toDataURL(w > 400 ? 'image/webp' : 'image/jpeg', 0.8);
    }, [c.id, S, A.try ? 384 : 480]);
    writeFileSync(`${out}/${A.try ? `${c.id}_${S.scene}_${S.at}.jpg` : `${c.id}.webp`}`, Buffer.from(data.split(',')[1], 'base64'));
    console.log(c.id, JSON.stringify(S));
  }
}
if ((sel === 'all' || sel === 'menu') && !A.try && backdropChapter()) for (const [name, width, height] of [['menu', 1600, 900], ['menu-tall', 720, 1280]]) {
  await page.setViewportSize({ width, height }); await page.waitForTimeout(300);
  const data = await page.evaluate(async () => {
    const T = window.__TRAILER__, { backdropChapter } = await import('/games/shrek/app/backdrop.js');
    await T.load(backdropChapter(), 0, { auto: false, bars: false }); await T.skip(2, 1.5);
    await T.settle(); T.V.cuts = -1; await T.step(1 / 60, 6); await T.converge();
    return T.V.R.renderer.domElement.toDataURL('image/webp', 0.82);
  });
  writeFileSync(`${out}/${name}.webp`, Buffer.from(data.split(',')[1], 'base64')); console.log(name);
}
await browser.close(); srv.close(); process.exit(0);
