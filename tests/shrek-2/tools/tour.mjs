// Contact sheets of whole chapters, for reviewing staging.
// node tests/shrek-2/tools/tour.mjs <chapter[,chapter]|act> [--scene n,m] [--every 1] [--max 12] [--q low] [--size 480x270] [--out /tmp/tour] [--hud] [--touch]
// Takes a frame on spoken lines (every nth), in each minigame or fight, and after long silences.
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { open, args } from './browser.mjs';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { loadChapter } from '../../../games/shrek-2/core/registry.js';

const A = args(), [w, h] = (A.size || '480x270').split('x').map(Number), out = A.out || '/tmp/tour', every = +(A.every || 1), max = +(A.max || 12);
mkdirSync(out, { recursive: true });
const ids = A._.flatMap(x => x.split(',')).flatMap(x => (CHAPTERS.some(c => c.act === x && x !== 'arrival' && x !== 'potion') || x.startsWith('act:') ? CHAPTERS.filter(c => c.act === x.replace('act:', '')).map(c => c.id) : [x]));
const B = await open({ w, h, touch: !!A.touch, query: `trailer=1&q=${A.q || 'low'}` });
let bad = 0;
for (const id of ids) {
  const ch = await loadChapter(id), files = [];
  const scenes = A.scene !== undefined ? String(A.scene).split(',').map(Number) : ch.scenes.map((_, i) => i);
  for (const i of scenes) {
    await B.page.evaluate(async ([id, i, hud, touch]) => { const T = window.__TRAILER__; await T.load(id, i, { hud }); if (touch) T.touch(true); window.__seen = { n: 0, lines: new Set(), games: new Set(), last: 0 }; }, [id, i, !!(A.hud || A.touch), !!A.touch]);
    for (let n = 0; n < max; n++) {
      const st = await B.page.evaluate(async ([i, every, gap]) => {
        const T = window.__TRAILER__, g = T.app.g, S = window.__seen, gone = () => g.index !== i || g.state !== 'play'; let tag = null, wait = 0.7;
        await T.until(() => {
          if (gone()) return true;
          const L = g.line, G = g.ui.game || g.play.fight || g.ui.timing || g.ui.choices;
          if (L?.id && !S.lines.has(L.id)) { S.lines.add(L.id); if (g.cine && S.n++ % every === 0) { tag = L.id; wait = Math.min(0.8, L.dur / 2); return true; } }
          if (G && !S.games.has(G) && !g.ui.timing) { S.games.add(G); tag = G.kind || (g.ui.choices ? 'choose' : 'fight'); wait = g.ui.choices ? 0.3 : 2.5; return true; }
          if (g.clock - S.last > gap && g.post.fade < 0.3) { tag = 't' + Math.round(g.clock); wait = 0.1; return true; }
          return false;
        }, 300);
        if (gone() || !tag) return null;
        await T.until(gone, wait); if (gone()) return null;
        S.last = g.clock; await T.skip(0.3, 0.3); if (gone()) return null;
        await T.step(1 / 30, 1); return { ...T.state(), tag };
      }, [i, every, +(A.gap || 12)]);
      if (!st) break;
      const f = `${out}/${id}-${String(i).padStart(2, '0')}-${String(n).padStart(2, '0')}-${st.tag}.jpg`;
      await B.page.screenshot({ path: f, type: 'jpeg', quality: 80, timeout: 240000 }); files.push(f);
      const probs = [].concat(st.warnings || [], st.faults || [], st.error || []);
      if (probs.length) { bad++; console.log(f, probs.join('; ')); }
    }
  }
  for (let k = 0; k * 20 < files.length; k++) execFileSync('python3', [new URL('../ball/sheet.py', import.meta.url).pathname, `${out}/sheet-${id}-${k}.jpg`, '4', '480', ...files.slice(k * 20, k * 20 + 20)]);
  console.log(id, files.length, 'frames');
}
await B.close(); process.exit(bad || B.errors.length ? 1 : 0);
