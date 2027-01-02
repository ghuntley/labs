// One contact sheet of chosen moments across scenes.
// node tests/shrek-2/potion/beats.mjs out.jpg 'diary/0:restless.3,t12,g:wiggle+1' 'ambush/2:?g.actor("puss").move+0.5' [--q low] [--size 480x270] [--cols 4] [--info] [--eval js]
// Moments: a line id, tN (seconds into the scene), g:kind (a minigame, fight or choice) or ?expr over g. +N waits N more seconds.
// Moments in one scene are taken in the order given.
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, basename } from 'node:path';
import { open, args } from '../tools/browser.mjs';

const A = args(), [out, ...jobs] = A._, [w, h] = (A.size || '480x270').split('x').map(Number);
const dir = `/tmp/beats/${basename(out, '.jpg')}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); mkdirSync(dirname(out), { recursive: true });
const B = await open({ w, h, touch: !!A.touch, query: `trailer=1&q=${A.q || 'low'}` });
const files = []; let bad = 0, n = 0;
for (const job of jobs) {
  const m = /^([^/]+)\/(\d+):(.+)$/.exec(job), ch = m[1], i = +m[2];
  await B.page.evaluate(async ([ch, i, hud]) => { await window.__TRAILER__.load(ch, i, { hud }); }, [ch, i, !!(A.hud || A.touch)]);
  for (const beat of m[3].split(/,(?![^(]*\))/)) {
    const k = /^(.+?)(?:\+([\d.]+))?$/.exec(beat), what = k[1], wait = k[2] !== undefined ? +k[2] : 0.8;
    const cond = what[0] === '?' ? what.slice(1) : /^t[\d.]+$/.test(what) ? `g.clock>=${what.slice(1)}` : what.startsWith('g:') ? `((g.ui.game?.kind||(g.play.fight&&'fight')||(g.ui.choices&&'choose')||(g.ui.timing&&'timing'))===${JSON.stringify(what.slice(2))}||(${JSON.stringify(what.slice(2))}==='*'&&(g.ui.game||g.play.fight)))` : `g.line?.id===${JSON.stringify(what)}`;
    const st = await B.page.evaluate(async ([i, cond, wait, ev]) => {
      const T = window.__TRAILER__, g = T.app.g, gone = () => g.index !== i || g.state !== 'play', f = new Function('g', `return (${cond})`);
      const r = await T.until(() => gone() || f(g), 400); if (r < 0 || gone()) return null;
      await T.until(gone, Math.max(0, wait - 0.3)); if (gone()) return null;
      await T.skip(Math.min(0.3, Math.max(wait, 0.05)), 0.3); if (gone()) return null;
      let out; if (ev) { out = await new Function('g', 'V', 'T', `return (async()=>{${ev}})()`)(g, T.V, T); await T.settle(); }
      await T.step(1 / 30, 1);
      const r1 = p => p.map(v => +v.toFixed(2)).join(',');
      return { ...T.state(), out, info: `cam ${g.cam.mode}/${g.cam.shotState?.kind || ''} ${r1(g.cam.pos)} > ${r1(g.cam.look)} fov ${Math.round(g.cam.fov)} | ` + [...g.actors.values()].filter(a => a.visible && Math.hypot(a.pos[0] - g.cam.look[0], a.pos[2] - g.cam.look[2]) < 8).slice(0, 8).map(a => `${a.id}[${r1(a.pos)} y${a.yaw.toFixed(1)} ${a.pose}${a.move ? '+' + a.move.name : ''}]`).join(' ') };
    }, [i, cond, wait, A.eval]);
    if (!st) { console.log('missed', ch, i, beat); continue; }
    const f = `${dir}/${String(n++).padStart(2, '0')}-${ch}${i}-${what.replace(/[^\w.]+/g, '_').slice(0, 24)}${k[2] ? '+' + k[2] : ''}.jpg`;
    await B.page.screenshot({ path: f, type: 'jpeg', quality: 82, timeout: 240000 }); files.push(f);
    if (A.info) console.log(f.split('/').pop(), st.info);
    if (st.out !== undefined) console.log(JSON.stringify(st.out));
    const probs = [].concat(st.warnings || [], st.faults || [], st.error || []);
    if (probs.length) { bad++; console.log(f, probs.join('; ').slice(0, 400)); }
  }
}
await B.close();
if (files.length) { execFileSync('python3', [new URL('../ball/sheet.py', import.meta.url).pathname, out, String(A.cols || Math.min(4, files.length)), String(A.w || Math.min(w, 480)), ...files]); console.log(out); }
process.exit(bad ? 1 : 0);
