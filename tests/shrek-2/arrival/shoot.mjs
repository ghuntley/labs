// Batch captures for review.  node tests/shrek-2/arrival/shoot.mjs plan.json|'{...}' [--q high] [--size 1280x720] [--out /tmp/s]
// plan: [{ name, stage, variant, cast, ch, scene, at, until, cam:[x,y,z,lx,ly,lz,fov], eval, hud, view }]
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { open, args } from '../tools/browser.mjs';
const A = args(), plan = [].concat(JSON.parse(existsSync(A._[0]) ? readFileSync(A._[0], 'utf8') : A._[0]));
const [w, h] = (A.size || '960x540').split('x').map(Number), out = A.out || '/tmp/s'; mkdirSync(out, { recursive: true });
const B = await open({ w, h, touch: !!A.touch, query: `trailer=1&q=${A.q || 'medium'}` });
let cur = '';
for (const p of plan) {
  const key = JSON.stringify([p.stage, p.variant, p.cast, p.ch, p.scene, p.view, p.hud, p.setup]);
  const t0 = Date.now();
  try {
    if (key !== cur || p.reload) {
      cur = key;
      await B.page.evaluate(async ({ p, touch }) => {
        const T = window.__TRAILER__;
        if (p.view) {
          const { STAGES } = await import('/games/shrek-2/core/registry.js');
          STAGES[p.stage] = { ...STAGES[p.stage], ...(p.def || {}), view: () => import(p.view) };
        }
        if (p.stage) await T.sandbox(p.stage, { variant: p.variant || '', cast: p.cast ?? 'shrek', hud: !!p.hud });
        else {
          let i = p.scene || 0;
          if (typeof i === 'string') { const { loadChapter } = await import('/games/shrek-2/core/registry.js'); i = (await loadChapter(p.ch)).scenes.findIndex(s => s.id === p.scene); if (i < 0) throw new Error('no scene ' + p.scene); }
          await T.load(p.ch, i, { hud: !!p.hud || touch, auto: !p.manual });
        }
        if (touch) T.touch(true);
        if (p.setup) { await new Function('g', 'V', 'T', `return (async()=>{${p.setup}})()`)(T.app.g, T.V, T); await T.step(1 / 60, 1, true); await T.settle(); }
      }, { p, touch: !!A.touch });
    }
    await B.page.evaluate(async p => {
      const T = window.__TRAILER__, g = T.app.g;
      if (p.until) await T.until(new Function('g', `return (${p.until})`), p.max || 200);
      if (p.at) await T.skip(p.at, Math.min(p.at, p.warm ?? 0.3));
      if (p.eval) { await new Function('g', 'V', 'T', `return (async()=>{${p.eval}})()`)(g, T.V, T); await T.step(1 / 60, 1, true); await T.settle(); }
      if (p.cam) T.camera(p.cam.slice(0, 3), p.cam.slice(3, 6), p.cam[6] || 55, { dur: 0.001, blur: 0 });
      await T.step(1 / 60, 2);
    }, p);
    await B.page.screenshot({ path: `${out}/${p.name}.jpg`, type: 'jpeg', quality: 85, timeout: 240000 });
    const st = await B.page.evaluate(() => window.__TRAILER__.state());
    console.log(p.name, `${Date.now() - t0}ms`, st.stage, st.id, `calls=${st.calls} tris=${st.tris}`, st.warnings?.length ? st.warnings : '', st.faults?.length ? st.faults : '', st.error || '');
  } catch (e) { console.log(p.name, 'FAILED', e.message); cur = ''; }
}
await B.close();
