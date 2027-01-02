// Capture effects as the staged chapters use them. Each job waits for an effect to start, then shoots.
//   node tests/spaceballs/fx/scenes.mjs [--only zap,plaid] [--q high] [--out /tmp/fxs] [--size 960x540] [--jobs file.json]
import '../tools/fresh.mjs';
import { mkdirSync, readFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../gfx/browser.mjs';

const A = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
const [w, h] = (A.size || '960x540').split('x').map(Number), out = A.out || '/tmp/fxs';
mkdirSync(out, { recursive: true });
const J = (name, ch, scene, wait, at = 0.2, cam) => ({ name, ch, scene, wait, at, cam });
let jobs = A.jobs ? JSON.parse(readFileSync(A.jobs, 'utf8')) : [
  J('zap', 'arrival', 3, 'zap', '0.1,0.3'), J('steam', 'arrival', 3, 'steam', 0.6), J('beam', 'beam', 1, 'beamOut', '0.4,0.9'), J('electric', 'beam', 0, 'electric', 1.5),
  J('cannon', 'gunners', 0, 'laser', 0.08), J('tractor', 'jam', 0, 'tractor', 1.5), J('jam', 'jam', 2, 'splat', '0.2,0.6'), J('drip', 'jam', 3, 'drip', 1.2), J('stars', 'jam', 3, 'stars', 0.6),
  J('warpOut', 'ludicrous', 1, 'warpOut', '0.2,0.45'), J('warp', 'ludicrous', 2, 'fx:warp', '1.5,4'), J('plaid', 'ludicrous', 2, 'fx:plaid', '0.6,1.8'), J('warpIn', 'ludicrous', 4, 'warpIn', 0.15),
  J('crash', 'crash', 0, 'sand', '0.4,1.2'), J('campfire', 'campfire', 1, 'embers', 1.5), J('zzz', 'campfire', 0, 'zzz', 0.9), J('siren', 'campfire', 2, 'siren', 0.5),
  J('temple', 'temple', 1, 'steam', 1.2), J('eyes', 'temple', 1, 'explode', 0.3), J('flamer', 'temple', 2, 'flamer', 0.8), J('lift', 'training', 1, 'schwartzGold', 3),
  J('transform', 'kidnap', 2, 'appear', 0.4), J('firefight', 'breakout', 0, 'laser', 0.06), J('vortex', 'metamorphosis', 2, 'vortex', '1.5,4'), J('reverse', 'reverse', 1, 'schwartzGold', 3),
  J('clash', 'duel', 0, 'clang', 0.06), J('alarm', 'countdown', 0, 'alarmLight', 2.5), J('maid', 'countdown', 3, 'explode', '0.5,2,3'), J('appear', 'fortune', 1, 'appear', '0.5,2'),
  J('head', 'fortune', 3, 'sand', 1), J('hearts', 'finale', 2, 'hearts', 1), J('confetti', 'finale', 2, 'confettiFall', 1.8), J('trail', 'finale', 2, 'trail', 2),
];
if (A.only) { const o = A.only.split(','); jobs = jobs.filter(j => o.includes(j.name)); }

const srv = await serve(0), port = srv.address().port, b = await launch();
let bad = 0; const shots = [];
try {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|WebGL/.test(m.text()))) { if (m.type() === 'error') bad++; console.log(m.type().toUpperCase(), m.text().slice(0, 1500)); } });
  await p.goto(`http://127.0.0.1:${port}/games/spaceballs/?capture=1&q=${A.q || 'high'}`);
  await p.waitForFunction('window.__CAP__', null, { timeout: 90000 });
  await p.evaluate(() => {
    const V = window.__CAP__.V, X = V.fx, play = X.play.bind(X), up = X.update.bind(X); X.strict = true;
    X.play = e => { if (e.name === window.__want) window.__seen = true; play(e); };
    X.update = (dt, g) => { up(dt, g); if (window.__skip) for (const f of V.R.flashes || []) f.life -= dt; };
  });
  for (const j of jobs) {
    const t0 = Date.now();
    await p.evaluate(async j => { window.__want = j.wait; window.__seen = false; await window.__CAP__.open({ ch: j.ch, scene: j.scene }); }, j);
    const cond = j.wait.startsWith('fx:') ? `(g.props.get('fx')?.st.${j.wait.slice(3)} > 0)` : `(window.__seen || [...g.emitters.values()].some(e => e.name === '${j.wait}'))`;
    const waited = await p.evaluate(async ([c, cam]) => { const C = window.__CAP__; window.__skip = true; const f = new Function('g', `return (${c});`); const t = await C.seek(f, 300); if (cam) C.cam(cam); await C.ready(); window.__skip = false; return t; }, [cond, j.cam]);
    if (waited < 0) { console.log(`${j.name}: never saw ${j.wait}`); continue; }
    let now = 0; const times = String(j.at).split(',').map(Number);
    for (const t of times) {
      const r = await p.evaluate(async d => { const C = window.__CAP__; window.__skip = true; if (d > 0) await C.skip(d); window.__skip = false; await C.step(1 / 60, 1); return C.info(); }, Math.max(0, t - now)); now = t;
      const f = `${out}/${j.name}${times.length > 1 ? '-' + t : ''}.jpg`;
      await p.screenshot({ path: f, type: 'jpeg', quality: 88 }); shots.push(f);
      if (r.errors.length || r.viewErrors) bad++;
      console.log(f, r.set, r.errors.join(';'), `${Date.now() - t0}ms`);
    }
  }
  for (let i = 0; i < shots.length; i += 12) {
    const part = shots.slice(i, i + 12), q = await b.newPage({ viewport: { width: 1600, height: 300 * Math.ceil(part.length / 3) } });
    await q.setContent(`<body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(3,533px)">${part.map(f => `<div style="position:relative;height:300px"><img width=533 height=300 src="data:image/jpeg;base64,${readFileSync(f).toString('base64')}"><b style="position:absolute;left:0;top:0;font:13px sans-serif;color:#ff0;background:#000a;padding:1px 4px">${f.split('/').pop().slice(0, -4)}</b></div>`).join('')}`);
    await q.screenshot({ path: `${out}/_sheet${i / 12}.jpg`, type: 'jpeg', quality: 88 }); await q.close();
  }
} finally { await b.close(); srv.close(); }
process.exit(bad ? 1 : 0);
