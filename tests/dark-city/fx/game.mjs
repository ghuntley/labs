// Effects inside the real game, with the effects simulated along the way:
//   node tests/dark-city/fx/game.mjs out_dir spec ...
// spec: chapter:scene:beat:seconds[:shot]   The autopilot plays for `seconds`, then one frame is kept.
// `shot` is a shot name or x,y,z/x,y,z. Env: Q=medium SIZE=960x540 EVAL='js with A, g, fx in scope'
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';
const [out, ...specs] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const [w, h] = (process.env.SIZE || '960x540').split('x').map(Number);
const s = await serve(), b = await launch();
try {
  const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'medium'}`, { w, h });
  p.setDefaultTimeout(180000);
  await p.waitForFunction(() => window.__TRAILER__);
  let cur = '', curT = 0;
  for (const spec of specs) {
    const [ch, sc = 0, bt = 0, secs = 2, shot] = spec.split(':'), key = `${ch}:${sc}:${bt}`, t0 = Date.now();
    const again = key === cur && +secs >= curT, from = again ? curT : 0;
    cur = key; curT = +secs;
    try {
      const r = await p.evaluate(async ([ch, sc, bt, secs, shot, again, code]) => {
        const A = window.__TRAILER__, R = A.R;
        if (!again) {
          // come in from the beat before, so that what fires on entering this one is seen
          await A.scene(ch, +sc, { beat: Math.max(0, bt - 1), mute: true });
          const g = A.game, h = A.stage.handle; let kept = [];
          A.stage.handle = e => { if (g.bi >= +bt) kept.push(e); };
          try { for (let n = 0; n < 30 * 90 && g.bi < +bt && !g.leaving; n++) { if (g.line && !g.line.over) g.line.t = g.line.dur; A.skip(1 / 30); } } finally { A.stage.handle = h; }
          if (g.bi < +bt) { kept = []; await A.scene(ch, +sc, { beat: +bt, mute: true }); }
          A.stage.rig.key = ''; for (const e of kept) A.stage.handle(e);
        }
        if (shot) A.cam(shot.includes('/') ? (([pos, at]) => ({ pos, at, fov: 55, ap: 0 }))(shot.split('/').map(v => v.split(',').map(Number))) : { ...A.game.kit.shots[shot], to: undefined, ap: 0 });
        const real = R.render, n = Math.round(secs * 30); let note;
        if (!again) A.step(1 / 30);
        R.render = () => {};
        try {
          for (let i = 0; i < n; i++) { if (i < n - 120) A.skip(1 / 30); else A.step(1 / 30); }
          if (code) note = await (new Function('A', 'g', 'fx', `return (async () => { ${code} })()`))(A, A.game, A.stage.fx);
        } finally { R.render = real; }
        A.step(1 / 30); A.step(1 / 30);
        const S = A.stage.fx.stats();
        return { d: A.frame('image/jpeg', 0.88), info: `${A.game.setId} particles=${S.particles} debris=${S.debris} beams=${S.beams} auras=${S.auras} waters=${S.waters} ${note === undefined ? '' : JSON.stringify(note)}` };
      }, [ch, sc, bt, +secs - from, shot, again, process.env.EVAL]);
      fs.writeFileSync(`${out}/${spec.replace(/[:,/]/g, '_')}.jpg`, Buffer.from(r.d.split(',')[1], 'base64'));
      console.log(spec, `${Date.now() - t0}ms`, r.info);
    } catch (e) { console.log(spec, 'FAILED', e.message.split('\n')[0]); process.exitCode = 1; cur = ''; }
  }
  if (p.errors.length) process.exitCode = 1;
} finally { await b.close(); s.stop(); }
