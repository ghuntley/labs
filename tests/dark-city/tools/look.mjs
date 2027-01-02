// Screenshots of scenes: node tests/dark-city/tools/look.mjs out_dir chapter:scene:beat[:seconds] ...
// Env: Q=low SIZE=960x540 EVAL='js run before the shot'
import fs from 'node:fs';
import { launch, serve, open } from './browser.mjs';
const [out, ...specs] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const [w, h] = (process.env.SIZE || '960x540').split('x').map(Number);
const s = await serve(), b = await launch();
const p = await open(b, `${s.base}/games/dark-city/?q=${process.env.Q || 'low'}&solo`, { w, h });
await p.waitForFunction(() => window.DC, null, { timeout: 120000 });
for (const spec of specs) {
  const [ch, sc = 0, bt = 0, secs = 2] = spec.split(':');
  await p.evaluate(([ch, sc, bt]) => { const i = DC.CHAPTERS.findIndex(c => c.id === ch); if (ch === 'shift') DC.launchShift(); else DC.launch(i, +sc, +bt); }, [ch, sc, bt]);
  try { await p.waitForFunction(() => DC.screen === 'play', null, { timeout: 120000 }); } catch { console.log('timeout', spec); continue; }
  await p.evaluate(([secs, code]) => { const g = DC.game; for (let i = 0; i < secs * 30; i++) { const n = g.sceneN; if (g.leaving) break; g.update(1 / 30, window.BOT ? DC.botInput(g) : undefined); g.events.splice(0).forEach(e => DC.stage.handle(e)); if (i % 5 === 0) DC.stage.rig.update(g, 1 / 6, null); } DC.stage.fadeIn = 0; if (code) (0, eval)(code); }, [+secs, process.env.EVAL]);
  await p.waitForTimeout(+(process.env.WAIT || 700));
  await p.screenshot({ path: `${out}/${spec.replace(/:/g, '_')}.png` });
  console.log(spec, JSON.stringify(await p.evaluate(() => DC.R.stats?.())));
}
await b.close(); s.stop();
