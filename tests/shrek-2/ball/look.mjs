// Photographs a stage from several cameras in one session.
// node tests/shrek-2/ball/look.mjs <stage> "name:x,y,z,lx,ly,lz,fov" ... [--q medium] [--size 960x540] [--out /tmp/look] [--eval js] [--cast a,b]
// A camera may carry its own setup after '|': "name:x,y,z,lx,ly,lz,fov|g.prop('rig').data.show=1"
import { mkdirSync } from 'node:fs';
import { open, args } from '../tools/browser.mjs';
const A = args(), [stage, ...cams] = A._, [w, h] = (A.size || '960x540').split('x').map(Number), out = A.out || '/tmp/look';
mkdirSync(out, { recursive: true });
const B = await open({ w, h, quiet: true, query: `trailer=1&q=${A.q || 'medium'}` });
const seen = new Set();
B.page.on('console', m => { const t = m.text(); if (!/error|warning/.test(m.type()) || /useProgram|too many errors/.test(t) || seen.has(t.slice(0, 200))) return; seen.add(t.slice(0, 200)); console.log(`[${m.type()}]`, t.slice(0, 1500)); });
const t0 = Date.now();
await B.page.evaluate(async ([stage, cast, ev, variant]) => {
  const T = window.__TRAILER__; await T.sandbox(stage, { cast: cast || 'shrek,fiona', variant: variant || '' });
  if (ev) { await new Function('g', 'V', 'T', `return (async()=>{${ev}})()`)(T.app.g, T.V, T); }
  await T.step(1 / 30, 2, true); await T.settle();
}, [stage, A.cast, A.eval, A.variant]);
console.log('load', Date.now() - t0, 'ms');
for (const c of cams) {
  const i = c.indexOf('|'), head = i < 0 ? c : c.slice(0, i), ev = i < 0 ? '' : c.slice(i + 1), [name, nums] = head.split(':'), v = nums.split(',').map(Number);
  const st = await B.page.evaluate(async ([v, ev]) => {
    const T = window.__TRAILER__, g = T.app.g;
    if (ev) { await new Function('g', 'V', 'T', `return (async()=>{${ev}})()`)(g, T.V, T); g.gen++; }
    T.lens(() => ({ pos: v.slice(0, 3), look: v.slice(3, 6), fov: v[6] || 55, blur: 0, roll: 0 }));
    await T.step(1 / 30, 3, true); await T.settle(); T.V.cuts = -1; T.draw(); T.draw();
    return T.state();
  }, [v, ev]);
  await B.page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 85, timeout: 240000 });
  console.log(name, st.calls, 'calls', st.tris, 'tris', [...st.warnings, ...st.faults].join('; '));
}
await B.close();
