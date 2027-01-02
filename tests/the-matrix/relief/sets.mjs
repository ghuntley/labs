// Before-and-after close-ups of real sets.
//   node tests/the-matrix/relief/sets.mjs dojo,hotel --q high --out /tmp/relief-sets [--kinds graze,edge,wear,base,sss] [--mat brick]
//   --views file.json   reuse viewpoints ({set: [{kind, pos, look, fov}]}); found ones are written to <out>/views.json
//                       {set: {kinds, mat, per, far, high, setup, add: [views]}} searches with options of its own
//   --only pom|finish|cut|sss   compare one feature
//   --pick 5   try that many viewpoints per kind and keep the clearest
//   --list     print what each material got; --dry skips the pictures
//   --far 30 --high 8   look for cut edges that far from and above the anchors
//   --setup 'js'  runs in the page after each set loads, with g and V
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from '../tools/serve.mjs';
import { launch } from './shoot.mjs';

const A = {}; const av = process.argv.slice(2), list = [];
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else list.push(...av[i].split(','));
const [width, height] = (A.size || '960x540').split('x').map(Number), out = A.out || '/tmp/relief-sets';
mkdirSync(out, { recursive: true });
const given = A.views ? JSON.parse(readFileSync(A.views, 'utf8')) : {};
const file = join(out, 'views.json'), found = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const keys = A.only ? [A.only] : ['pom', 'finish'];
const srv = await serve(0), browser = await launch();
let page, n = 0, bad = 0;
async function open() {
  await page?.close();
  page = await browser.newPage({ viewport: { width, height } }); page.setDefaultTimeout(300000);
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' || /^relief/.test(t)) { bad++; console.log(`[${m.type()}]`, t.slice(0, 2500)); } });
  page.on('pageerror', e => { bad++; console.log('[pageerror]', e.stack || e); });
  await page.route('**/tests/the-matrix/relief/views.js', rt => rt.fulfill({ contentType: 'text/javascript', body: readFileSync(new URL('./views.js', import.meta.url), 'utf8') }));
  await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?trailer=1&q=${A.q || 'high'}${A.args ? '&' + A.args : ''}`);
  await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });
}
if (!list.length) list.push(...Object.keys(given));
for (const item of list) {
  const [id, variant = ''] = item.split(':');
  if (n++ % 4 === 0) await open();
  try {
    const r = await page.evaluate(async ([id, variant, views, o]) => {
      const T = window.__TRAILER__, R = T.V.R; await T.sandbox(id, { variant, cast: '' });
      if (views && !Array.isArray(views)) { Object.assign(o, views); views = null; }
      if (o.setup) await new Function('g', 'V', 'T', `return (async()=>{${o.setup}})()`)(T.app.g, T.V, T);
      await T.skip(0.3); await R.ext.settle();
      const { findViews } = await import('/tests/the-matrix/relief/views.js');
      let list = views || findViews(T, o);
      if (o.pick && !views) {
        const W = 384, H = 216, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
        // Each kind of view is judged on the feature it is meant to show.
        const shows = { graze: ['pom', 6], edge: ['cut', 0.4], wear: ['finish', 3], base: ['finish', 5], sss: ['sss', 6] };
        const grab = (k, on) => { R.ext.live[k] = on; T.draw(); x.drawImage(R.canvas, 0, 0, W, H); return x.getImageData(0, 0, W, H).data; };
        const best = {};
        for (const v of list) {
          T.lens(() => ({ pos: v.pos, look: v.look, fov: v.fov, aperture: 0 })); await T.step(1 / 60, 2, true);
          const [k, full] = o.only ? [o.only, 4] : shows[v.kind] || ['pom', 6];
          const a = grab(k, 0), b = grab(k, 1); let l = 0, d = 0;
          for (let i = 0; i < a.length; i += 4) { l += b[i + 1]; d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); }
          l /= W * H; d /= W * H * 3;
          v.score = +(Math.min(d / full, 1.5) * 5 + Math.min(l, 90) / 12 - Math.max(0, l - 200) / 10).toFixed(2);
          if (!best[v.kind] || v.score > best[v.kind].score) best[v.kind] = v;
        }
        list = Object.values(best);
      }
      if (o.add) list = [...o.add, ...list];
      let mats = null;
      if (o.list) {
        const seen = new Map();
        T.V.root.traverse(n => { if (!n.isMesh) return; for (const m of [].concat(n.material)) { if (!m?.isMeshStandardMaterial || seen.has(m)) continue; const p = R.ext.info(m), f = R.ext.finish(m), g = R.ext.geometry(n); seen.set(m, `${m.name || n.name || '?'}: ${p ? `pom ${p.depth.toFixed(3)}${g?.clipping ? ' cut' : ''} ` : ''}${f ? `${f.kind} ${[f.imperfect, f.weather, f.wear, f.sss].map(v => v.toFixed(2)).join('/')}` : 'no finish'}`); } });
        mats = [...new Set(seen.values())];
      }
      return { stats: R.ext.stats(), r: R.stats(), views: list, mats };
    }, [id, variant, given[item] || null, { kinds: A.kinds?.split(','), mat: A.mat, per: +(A.pick || A.per || 1), pick: !!A.pick, list: !!A.list, only: A.only, setup: A.setup, far: +(A.far || 0), high: +(A.high || 0), seed: +(A.seed || 7) }]);
    found[item] = r.views; writeFileSync(file, JSON.stringify(found, null, 1));
    console.log(item, JSON.stringify(r.stats), 'load', r.r.loadMs, 'programs', r.r.programs);
    if (r.mats) console.log('  ' + r.mats.join('\n  '));
    if (A.dry) continue;
    for (const [i, v] of r.views.entries()) {
      const tag = `${item.replace(':', '_')}-${v.kind}${A.per || given[item]?.per || r.views.filter(w => w.kind === v.kind).length > 1 ? i : ''}`;
      for (const [mode, on] of [['off', 0], ['on', 1]]) {
        const url = await page.evaluate(async ([v, keys, on]) => {
          const T = window.__TRAILER__, R = T.V.R;
          for (const k of keys) R.ext.live[k] = on;
          if (!on) { T.lens(() => ({ pos: v.pos, look: v.look, fov: v.fov || 50, aperture: 0 })); await T.step(1 / 60, 4, true); }
          // Hold time still so only the feature differs between the two pictures.
          for (let i = 0; i < 2; i++) T.draw();
          return R.canvas.toDataURL('image/jpeg', 0.92);
        }, [v, keys, on]);
        writeFileSync(join(out, `${tag}-${mode}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      }
      console.log(' ', tag, v.name || '', JSON.stringify(v.pos), JSON.stringify(v.look));
    }
  } catch (e) { bad++; console.log('FAIL', item, e.message.slice(0, 500)); }
}
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
