// Drives live figures with the motion layer through every chapter with the autopilot.
//   node tests/shrek-the-third/motion/soak.mjs [chapter ...]
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CHAPTERS } from '../../../games/shrek-the-third/core/chapters.js';

const args = process.argv.slice(2);
if (args[0] !== '--one') {
  const todo = args.length ? [...args] : CHAPTERS.map(c => c.id); let bad = 0, total = 0, heroes = 0;
  const next = () => new Promise(res => {
    const id = todo.shift(); if (!id) return res();
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), '--one', id]); let out = '';
    p.stdout.on('data', d => (out += d)); p.stderr.on('data', d => (out += d));
    p.on('close', code => { process.stdout.write(out); const m = /frames=(\d+) hero=(\d+)/.exec(out); if (m) { total += +m[1]; heroes += +m[2]; } if (code) bad++; next().then(res); });
  });
  await Promise.all([next(), next(), next(), next()]);
  console.log(`${total} figure updates, ${heroes} on hero models, ${bad} chapters failed`); process.exit(bad ? 1 : 0);
}
const { autoplay } = await import('../../../games/shrek-the-third/core/headless.js');
const { guessLips } = await import('../../../games/shrek-the-third/audio/lips.js');
const H = await import('../beasts/harness.mjs'), { finite } = H;
const K = await (H.makeHeroCast || H.makeCast)(1);
if (H.makeHeroCast) await K.preload((await import('../../../games/shrek-the-third/beasts/hero/index.js')).heroLooks());
console.error = (...a) => errs.add(a.map(x => x?.stack?.split('\n').slice(0, 3).join(' ') || String(x)).join(' '));
const id = args[1], figs = new Map(), errs = new Set(), V = { figs, props: new Map() }; let n = 0, frames = 0, hero = 0;
const r = await autoplay(id, { quick: true, limit: 300, each(g) {
  if (n++ % 3) return;
  for (const [a, f] of figs) if (a.removed || g.actors.get(a.id) !== a || f.fig.costume !== a.costume) { f.fig.dispose(); figs.delete(a); }
  const ctx = { V, g, world: g.world, ground: (x, y, z) => g.world.ground(x, y, z)?.y ?? y, dist: 4, held: {} };
  for (const a of g.actors.values()) {
    if (!a.visible) continue;
    let f = figs.get(a);
    if (!f) { f = { fig: K.create(`${a.cast}:${a.costume}`, { seed: a.seed, hero: a === g.player, lod: a.data.lod, actor: a }) }; figs.set(a, f); if (f.fig.standIn) errs.add('stand-in ' + a.cast); }
    const fig = f.fig; fig.root.position.fromArray(a.pos); fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
    if (a.mount?.socket) { const h = figs.get(a.mount.on)?.fig.socket(a.mount.socket); if (h) h.getWorldPosition(fig.root.position); }
    if (a.speaking && !a.speaking.lips) guessLips(a.speaking); else if (a.speaking?.track?.guessed) guessLips(a.speaking);
    try {
      fig.update(0.1, a, ctx); frames++;
      if (fig.hero) { hero++; if (!fig.hero.body.skeleton.bones.every(b => Number.isFinite(b.position.x + b.quaternion.w))) errs.add(`nan bone ${a.cast} ${a.base}`); }
      if (!finite(fig)) errs.add(`nan ${a.cast} ${a.base} ${a.act?.clip}`);
    } catch (e) { errs.add(`${a.cast} ${a.base} ${a.act?.clip}: ${e.stack.split('\n').slice(0, 3).join(' ')}`); }
  }
  K.frame(g, 0.1, 0.1, V);
} });
console.log(`${id} ${r.state} frames=${frames} hero=${hero}${errs.size ? '\n' + [...errs].join('\n') : ''}`);
process.exit(errs.size ? 1 : 0);
