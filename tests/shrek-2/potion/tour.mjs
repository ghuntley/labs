// Captures frames through autoplayed scenes.
// node tests/shrek-2/potion/tour.mjs <chapter> [--scene n,m] [--at 2,10,20] [--lines a.1,b.2] [--q medium] [--out /tmp/tour] [--hud]
// With --lines each capture is taken 0.8 s into that line (append +N for another delay).
// With --cuts [max] one capture is taken after every camera cut or new minigame.
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { open, args } from '../tools/browser.mjs';
const A = args(), [w, h] = (A.size || '640x360').split('x').map(Number), out = A.out || '/tmp/tour', ch = A._[0];
mkdirSync(out, { recursive: true });
const def = (await import(`../../../games/shrek-2/acts/potion/${ch}.js`)).default;
const scenes = A.scene !== undefined ? String(A.scene).split(',').map(s => (isNaN(s) ? def.scenes.findIndex(x => x.id === s) : +s)) : def.scenes.map((_, i) => i);
const B = await open({ w, h, query: `trailer=1&q=${A.q || 'medium'}`, touch: !!A.touch });
const files = [];
for (const i of scenes) {
  await B.page.evaluate(async ([ch, i, A]) => { const T = window.__TRAILER__; await T.load(ch, i, { hud: !!(A.hud || A.touch) }); if (A.touch) T.touch(true); }, [ch, i, A]);
  if (A.cuts) {
    for (let n = 0; n < (A.cuts === true ? 12 : +A.cuts); n++) {
      const st = await B.page.evaluate(async ([n, i]) => {
        const T = window.__TRAILER__, g = T.app.g, gone = () => g.index !== i || g.state !== 'play';
        if (n > 0) { const c = g.cam.cuts, s = g.cam.shotState, gm = g.ui.game; await T.until(g => gone() || (g.cam.cuts !== c && g.cam.shotState !== s) || (g.ui.game && g.ui.game !== gm), 7); }
        if (gone()) return null;
        const c = g.cam.cuts; await T.until(g => gone() || g.cam.cuts !== c, 0.7);
        for (let k = 0; k < 10 && g.post.fade > 0.3 && !gone(); k++) await T.until(() => false, 0.3);
        if (gone()) return null;
        await T.step(1 / 30, 2);
        return { ...T.state(), line: g.line?.id, tag: (g.line?.id || g.ui.game?.kind || (g.ui.timing ? 'timing' : g.cam.mode)) };
      }, [n, i]);
      if (!st) break;
      const f = `${out}/${ch}-${i}${def.scenes[i].id}-${String(n).padStart(2, '0')}-${st.tag}.jpg`; await B.page.screenshot({ path: f, type: 'jpeg', quality: 85, timeout: 240000 }); files.push(f);
      console.log(f, st.line || '', `calls=${st.calls} tris=${st.tris}`, [].concat(st.warnings || [], st.faults || []).join('; '), st.error || '');
    }
    continue;
  }
  const marks = A.lines ? String(A.lines).split(',') : String(A.at || '2,8,16,26').split(',');
  let now = 0;
  for (const m of marks) {
    const st = await B.page.evaluate(async ([m, now, byLine, i]) => {
      const T = window.__TRAILER__, g = T.app.g;
      if (byLine) {
        const [id, d = '0.8'] = m.split('+');
        const r = await T.until(g => g.line?.id === id || g.index !== i, 200); if (r < 0 || g.index !== i || g.state !== 'play') return null;
        await T.skip(+d, Math.min(+d, 0.3));
      } else await T.skip(+m - now, 0.3);
      if (g.index !== i || g.state !== 'play') return null;
      await T.step(1 / 30, 2); return { ...T.state(), line: g.line?.id };
    }, [m, now, !!A.lines, i]);
    if (!st) break; now = +m;
    const f = `${out}/${ch}-${def.scenes[i].id}-${m}.jpg`; await B.page.screenshot({ path: f, type: 'jpeg', quality: 85, timeout: 240000 }); files.push(f);
    console.log(f, st.line || '', `calls=${st.calls} tris=${st.tris}`, [].concat(st.warnings || [], st.faults || []).join('; '), st.error || '');
  }
}
if (files.length > 1) execFileSync('python3', [new URL('./sheet.py', import.meta.url).pathname, `${out}/${ch}.jpg`, ...files]);
await B.close(); process.exit(B.errors.length ? 1 : 0);
