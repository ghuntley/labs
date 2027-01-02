// Plays whole chapters in the browser and reports faults, console errors and the cost of each stage.
// node tests/shrek-2/tools/sweep.mjs [chapter[,chapter]|act:name|all] [--q low] [--size 480x270] [--every 3] [--full]
// By default dialogue and minigames are shortened; --full plays at normal length.
import { open, args } from './browser.mjs';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';

const A = args(), [w, h] = (A.size || '480x270').split('x').map(Number);
const ids = (A._.length ? A._ : ['all']).flatMap(x => x.split(',')).flatMap(x => (x === 'all' ? CHAPTERS.map(c => c.id) : x.startsWith('act:') ? CHAPTERS.filter(c => c.act === x.slice(4)).map(c => c.id) : [x]));
const B = await open({ w, h, query: `trailer=1&q=${A.q || 'low'}${A.full ? '' : '&quick'}`, quiet: true });
const noise = new Set();
B.page.on('console', m => { if (m.type() === 'warning') noise.add(m.text().replace(/0x[0-9a-f]+/g, '').slice(0, 200)); });
B.page.on('response', r => { if (r.status() >= 400) B.errors.push(`${r.status()} ${r.url()}`); });
const cost = {}; let bad = 0;
for (const id of ids) {
  const e0 = B.errors.length, t0 = Date.now();
  const r = await B.page.evaluate(async ([id, every]) => {
    const T = window.__TRAILER__; await T.load(id, 0, { hud: true });
    const g = T.app.g, seen = {}, f0 = T.V.faults.size; let t = 0, at = g.index, since = 0;
    while (g.state === 'play' && since < 900) {
      await T.skip(every, 0.1); t += every; since += every;
      if (g.index !== at) { at = g.index; since = 0; }
      const s = T.V.R.stats(), k = g.stageId + (g.variant ? ':' + g.variant : ''), c = (seen[k] ||= { calls: 0, tris: 0 });
      c.calls = Math.max(c.calls, s.calls); c.tris = Math.max(c.tris, s.tris);
    }
    const s = T.state();
    return { state: g.state, scene: s.id, t, seen, tex: s.textures, geo: s.geometries, probs: [...(s.warnings || []), ...s.faults.slice(f0), ...(s.error ? [s.error] : []), ...(g.state === 'done' ? [] : [`ended ${g.state} in ${s.id} ${g.failText || ''}`])] };
  }, [id, +(A.every || 3)]);
  const probs = [...r.probs, ...B.errors.slice(e0).map(e => e.slice(0, 300))];
  for (const [k, c] of Object.entries(r.seen)) { const o = (cost[k] ||= { calls: 0, tris: 0 }); o.calls = Math.max(o.calls, c.calls); o.tris = Math.max(o.tris, c.tris); }
  console.log(`${probs.length ? 'BAD' : 'ok '} ${id.padEnd(14)} ${String(r.t).padStart(4)}s game ${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s wall  tex ${r.tex} geo ${r.geo}`);
  for (const p of new Set(probs)) console.log('   ', p);
  bad += probs.length;
}
console.log('stage                    calls   ktris');
for (const [k, c] of Object.entries(cost).sort((a, b) => b[1].calls - a[1].calls)) console.log(`${k.padEnd(24)} ${String(c.calls).padStart(5)} ${String(Math.round(c.tris / 1000)).padStart(7)}`);
for (const n of noise) console.log('warning:', n);
await B.close(); process.exit(bad ? 1 : 0);
