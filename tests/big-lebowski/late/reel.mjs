// Contact sheets of a chapter: loads each scene once and captures every camera cut and game.
//   node tests/big-lebowski/late/reel.mjs <chapter> [scene,...] [--out dir] [--q medium] [--size 640x360] [--max 24] [--every 6] [--hud]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { open } from '../tools/shot.mjs';
import { chapterIndex } from '../../../games/big-lebowski/js/core/chapters.js';
import { loadChapter, loadLayout } from '../../../games/big-lebowski/js/core/load.js';
import { Director } from '../../../games/big-lebowski/js/core/director.js';
import { playOut } from '../../../games/big-lebowski/js/core/pilot.js';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
const q = opt('q', 'medium'), [w, h] = opt('size', '640x360').split('x').map(Number), max = +opt('max', 24), every = +opt('every', 7), cols = +opt('cols', 4);
const hi = args.indexOf('--hud'), hud = hi >= 0; if (hud) args.splice(hi, 1);
const out = opt('out', `/tmp/reel/${args[0]}`), ch = args[0];
const C = await loadChapter(chapterIndex(ch));
const scenes = args[1] ? args[1].split(',').map(s => (isNaN(+s) ? C.scenes.findIndex(x => x.id === s) : +s)) : C.scenes.map((_, i) => i);
fs.mkdirSync(out, { recursive: true });
const { page, errors, close } = await open({ w, h, q });
for (const s of scenes) {
  const id = C.scenes[s].id, files = [];
  const len = playOut(new Director(C, s, await loadLayout(C.scenes[s].set)), { pace: 1.6 }).time, gap = Math.max(1.2, len / max * 0.8);
  await page.evaluate(async ([ch, s, hud]) => {
    const T = window.__TRAILER__; await T.scene(ch, s, { hud, warm: 0.1 });
    const { pilot } = await import('./js/core/pilot.js');
    T.script = g => pilot(g, { pace: 1.6 });
    window.__R = { cam: -1, shot: null, game: null, last: -99, n: 0 };
  }, [ch, s, hud]);
  for (let i = 0; i < max; i++) {
    const st = await page.evaluate(async ([every, gap]) => {
      const T = window.__TRAILER__, g = T.game, R = window.__R, S = T.stage;
      // dry steps leave the particles standing still
      const skip = sec => { for (let n = Math.round(sec * 10); n > 0; n--) { T.skip(0.1); T.view.fx.update(0.1); } };
      for (let k = 0; k < 30 * 120 && g.mode === 'play'; k++) {
        skip(0.1);
        const cut = g.camN !== R.cam || (S.shot && S.shot !== R.shot), gm = g.game && g.game !== R.game;
        if (gm || (cut && g.time - R.last > gap && g.fadeV < 0.5) || g.time - R.last > Math.max(every, gap * 1.5)) {
          if (gm) skip(g.game.kind === 'press' ? 0.3 : 2.2); else skip(0.6);
          Object.assign(R, { cam: g.camN, shot: S.shot, game: g.game || R.game, last: g.time });
          T.step(); T.step(); return T.state();
        }
      }
      return null;
    }, [every, gap]);
    if (!st) break;
    const f = `${out}/${id}-${String(i).padStart(2, '0')}.jpg`; await page.screenshot({ path: f, type: 'jpeg', quality: 80 }); files.push(f);
    console.log(f, st.t.toFixed(1), st.marks[st.mark] || '', st.game || st.ctl || '', (st.line || '').slice(0, 50));
  }
  if (files.length > 1) execFileSync(process.env.PY || '/tmp/bl/env/bin/python', ['-c', `
import sys
from PIL import Image, ImageDraw
o, c, fs = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
ims = [Image.open(f) for f in fs]; W = 400; H = round(W * ims[0].height / ims[0].width)
S = Image.new('RGB', (W * c, H * ((len(ims) + c - 1) // c)))
for i, im in enumerate(ims):
    im = im.resize((W, H)); ImageDraw.Draw(im).text((6, 4), str(i), fill='yellow'); S.paste(im, (i % c * W, i // c * H))
S.save(o, quality=85)`, `${out}/${id}.jpg`, String(cols), ...files]);
}
await close();
process.exit(errors.length ? 1 : 0);
