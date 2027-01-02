// Review captures. node tests/shrek-2/potion/look.mjs <stage> "x,y,z,lx,ly,lz,fov;..." [--variant v] [--q high] [--out /tmp/look/name] [--cast a,b] [--at x,z,y,yaw] [--size 960x540]
// Or: look.mjs --batch file.json  with [{ stage, cams, variant, at, cast, eval }].
// Several cameras share one page load. Writes <out>-<i>.jpg and a contact sheet <out>.jpg.
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { open, args } from '../tools/browser.mjs';
const A = args(), [w, h] = (A.size || '960x540').split('x').map(Number);
const jobs = A.batch ? JSON.parse(readFileSync(A.batch, 'utf8')).map(j => ({ ...A, ...j })) : [{ ...A, stage: A._[0], cams: A._[1] || '' }];
const B = await open({ w, h, query: `trailer=1&q=${A.q || 'high'}` });
for (const J of jobs) {
  const out = J.out || `/tmp/look/${J.stage}${J.variant ? '-' + J.variant : ''}`; mkdirSync(dirname(out), { recursive: true });
  const t0 = Date.now();
  await B.page.evaluate(async A => {
    const T = window.__TRAILER__; await T.sandbox(A.stage, { variant: A.variant || '', cast: A.cast ?? 'shrek,donkey' });
    const g = T.app.g;
    if (A.at) { const [x, z, y = 0, yaw = 0] = String(A.at).split(',').map(Number); let i = 0; for (const a of g.actors.values()) { a.place([x + i * 1.8, y, z - i * 0.5], yaw); i++; } }
    if (A.eval) await new Function('g', 'V', 'T', `return (async()=>{${A.eval}})()`)(g, T.V, T);
    await T.settle();
  }, { ...J, _: null });
  console.log(J.stage, 'load', Date.now() - t0, 'ms');
  const files = [];
  for (const [i, c] of [].concat(J.cams).join(';').split(';').filter(Boolean).entries()) {
    const t1 = Date.now();
    const st = await B.page.evaluate(async c => { const T = window.__TRAILER__, v = c.split(',').map(Number); T.lens(() => ({ pos: v.slice(0, 3), look: v.slice(3, 6), fov: v[6] || 50, roll: 0, blur: 0 })); await T.step(0.25, 1); await T.step(1 / 30, 1); return T.state(); }, c);
    const f = `${out}-${i}.jpg`; await B.page.screenshot({ path: f, type: 'jpeg', quality: 88, timeout: 240000 }); files.push(f);
    console.log(f, Date.now() - t1, 'ms', `calls=${st.calls} tris=${st.tris}`, st.warnings?.join(';') || '', st.faults?.join(';') || '');
  }
  if (files.length > 1) try { execFileSync('python3', [new URL('./sheet.py', import.meta.url).pathname, out + '.jpg', ...files]); } catch (e) { console.log('no sheet'); }
}
await B.close();
process.exit(B.errors.length ? 1 : 0);
