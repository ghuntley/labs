// Stills of one scene from several cameras, loading the set once.
//   node tests/dark-city/act1/shots.mjs out_dir chapter:scene[:beat] view ...
// view: a shot name | * (every shot) | name=x,y,z>x,y,z[,fov[,roll]] | @secs (the game's own camera after secs)
//       | !js (runs with A and g in scope) | ~secs (advances) | >line (plays on until that text is spoken)
// Env: Q=medium SIZE=960x540 FRAMES=4 BOT=1 PRE=prefix HIDE=1 (no figures)
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const [out, spec, ...views] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const [w, h] = (process.env.SIZE || '960x540').split('x').map(Number);
const [ch, sc, beat] = spec.split(':');
const s = await serve(), b = await launch();
const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'medium'}`, { w, h });
p.setDefaultTimeout(240000);
await p.waitForFunction(() => window.__TRAILER__);
const t0 = Date.now();
const names = await p.evaluate(async ([ch, sc, beat, bot, hide]) => {
  const A = window.__TRAILER__;
  await A.scene(ch, /^\d+$/.test(sc) ? +sc : sc, { ...(/^\d+$/.test(beat || '') ? { beat: +beat } : { to: beat || undefined }), mute: true, idle: !bot });
  A.skip(0.5);
  if (hide) A.each = g => { for (const a of g.actors.values()) a.show = false; };
  return Object.keys(A.game.kit.shots);
}, [ch, sc, beat, !!process.env.BOT, !!process.env.HIDE]);
console.log(`loaded in ${((Date.now() - t0) / 1000).toFixed(1)}s; shots: ${names.join(' ')}`);
let i = 0;
for (const v of views.flatMap(v => (v === '*' ? names : [v]))) {
  const r = await p.evaluate(async ([v0, frames]) => {
    const A = window.__TRAILER__, g = A.game; let v = v0;
    const run = secs => { for (let n = 0; n < secs * 30; n++) A.skip(1 / 30); };
    if (v[0] === '!') { const res = await new Function('A', 'g', `return (async () => { ${v.slice(1)} })()`)(A, g); return { log: res === undefined ? '' : JSON.stringify(res) }; }
    if (v[0] === '~') { run(+v.slice(1)); return { log: '' }; }
    if (v[0] === '>') { for (let n = 0; n < 4000 && !g.leaving && !g.line?.l.text.includes(v.slice(1)); n++) { if (g.line && g.line.t > 0.4) g.line.t = g.line.dur; A.skip(1 / 30); } run(0.6); v = '@0'; }
    let name = v;
    if (v[0] === '@') { A.cam(null); run(+v.slice(1)); name = 'cam' + v.slice(1); }
    else if (v.includes('>')) {
      const [n, rest] = v.includes('=') ? v.split('=') : ['v', v], [a, c] = rest.split('>').map(q => q.split(',').map(Number));
      name = n; A.cam({ pos: a, at: c.slice(0, 3), fov: c[3] || 55, roll: c[4] || 0, ap: 0 });
    } else {
      const sh = g.kit.shots[v]; if (!sh) return { log: 'no shot ' + v };
      A.cam((dt, g, rig) => rig.authored(g, sh, (sh.dur || 4) * 0.5));
    }
    A.stage.rig.key = '';
    for (let n = 0; n < frames; n++) A.step(1 / 30);
    return { name, d: A.frame('image/jpeg', 0.9), st: A.R.stats?.() };
  }, [v, +(process.env.FRAMES || 4)]).catch(e => ({ log: 'FAILED ' + v + ' ' + e.message.split('\n')[0] }));
  if (r.log) console.log(r.log);
  if (!r.d) continue;
  const f = `${out}/${process.env.PRE || ''}${String(i++).padStart(2, '0')}_${r.name}.jpg`;
  fs.writeFileSync(f, Buffer.from(r.d.split(',')[1], 'base64'));
  console.log(f, r.st ? `${r.st.calls} calls ${Math.round(r.st.tris / 1000)}k tris ${r.st.lights ?? ''} lights` : '');
}
await b.close(); s.stop();
