// Stills for judging act2 sets and staging. One scene load, many views.
//   node tests/dark-city/act2/shoot.mjs out_dir 'council:0:0:2' view ... [-- 'other:1:0:1' view ...]
// scene  chapter:scene[:beat[:seconds]]   beat may be an index or a kind; add +bot to let the autopilot play
// view   -                      the game's own camera
//        name                   a shot of the set
//        x,y,z/x,y,z[/fov]      a free camera
//        +N                     advance N seconds, then shoot (~N advances without shooting)
//        *N                     play N seconds with effects running, then shoot
//        @text                  advance until a line containing text (+ for spaces)
//        >js                    run js with A, g, S in scope
//        label=view             names the file
// Env: Q=medium SIZE=800x450 FRAMES=4
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const [out, ...args] = process.argv.slice(2);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const [w, h] = (process.env.SIZE || '800x450').split('x').map(Number);
const groups = [[]]; for (const a of args) { if (a === '--') groups.push([]); else groups[groups.length - 1].push(a); }
const s = await serve(), b = await launch();
let n = 0;
try {
  const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'medium'}`, { w, h });
  p.setDefaultTimeout(300000);
  await p.waitForFunction(() => window.__TRAILER__);
  for (const [spec, ...views] of groups) {
    if (!spec) continue;
    const t0 = Date.now();
    try {
      await p.evaluate(async spec => {
        const A = window.__TRAILER__, bot = spec.includes('+bot'), [ch, si, bt = '0', secs = '1'] = spec.replace('+bot', '').split(':');
        await A.scene(ch, /^\d+$/.test(si) ? +si : si, { ...(/^\d+$/.test(bt) ? { beat: +bt } : { to: bt }), mute: true, idle: !bot });
        for (let i = 0; i < +secs * 10; i++) A.skip(0.1);
      }, spec);
      console.log(spec, `loaded ${((Date.now() - t0) / 1000).toFixed(1)}s`);
      for (const view of views.length ? views : ['-']) {
        const r = await p.evaluate(async ([view, frames]) => {
          const A = window.__TRAILER__, g = A.game, S = A.stage.act2;
          let v = view, label = view;
          const m = /^([\w.-]+)=(.*)$/s.exec(v); if (m) { label = m[1]; v = m[2]; }
          const adv = secs => { for (let i = 0; i < secs * 10; i++) { A.skip(0.1); if (i % 3 === 0) { A.stage.time += 0.3; A.stage.syncThings(0.3); for (const hk of A.stage.hooks) hk.update?.(0.3, A.stage.time); } } };
          if (v[0] === '>') { const res = await (new Function('A', 'g', 'S', `return (async () => { ${v.slice(1)} })()`))(A, g, S); return { log: res === undefined ? '' : JSON.stringify(res) }; }
          if (v[0] === '+') { adv(+v.slice(1)); v = '-'; }
          if (v[0] === '*') { for (let i = 0; i < +v.slice(1) * 15; i++) A.step(1 / 15); v = '-'; }
          if (v[0] === '~') { adv(+v.slice(1)); return { log: '' }; }
          if (v[0] === '@') { const q = v.slice(1).replace(/\+/g, ' '); for (let i = 0; i < 3000 && !g.leaving && !g.line?.l.text.toLowerCase().includes(q.toLowerCase()); i++) { if (g.line && !g.line.over) g.line.t = g.line.dur; const was = A.idle; A.idle = false; A.skip(0.05); A.idle = was; } adv(0.8); v = '-'; }
          if (v === '-') A.cam(null);
          else if (v.includes('/')) { const [pos, at, fov] = v.split('/'); A.cam({ pos: pos.split(',').map(Number), at: at.split(',').map(Number), fov: +(fov || 50), ap: 0 }); }
          else { const sh = g.kit.shots[v]; if (!sh) throw new Error('no shot ' + v); A.cam((dt, g, rig) => rig.authored(g, sh, (sh.dur || 0) * 0.5)); }
          for (let i = 0; i < frames; i++) A.step(1 / 30);
          const st = A.state();
          return { label, d: A.frame('image/jpeg', 0.9), info: `${st.beat} ${st.task} ${st.line.slice(0, 50)}`, stats: A.R.stats?.() };
        }, [view, +(process.env.FRAMES || 4)]);
        if (r.log !== undefined) { if (r.log) console.log(' ', r.log); continue; }
        const name = `${String(n++).padStart(2, '0')}_${r.label.replace(/[^\w.-]+/g, '_').slice(0, 40)}`;
        fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(r.d.split(',')[1], 'base64'));
        console.log(' ', name, r.info, r.stats ? `${r.stats.calls} calls ${Math.round(r.stats.tris / 1000)}k tris ${r.stats.lights ?? ''} lights` : '');
      }
    } catch (e) { console.log('FAILED', spec, e.message.split('\n').slice(0, 3).join(' ')); }
  }
} finally { await b.close(); s.stop(); }
