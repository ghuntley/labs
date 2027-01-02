// Feeds the real fx events of autoplayed chapters through fx, headless, and reports errors and peaks.
//   node tests/the-matrix/fx/replay.mjs <chapter|act|all> [--q 0.5]
import { makeEnv } from '../../../games/the-matrix/core/headless.js';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { makeFx } from './harness.mjs';

const sel = process.argv[2] || 'all', qi = process.argv.indexOf('--q'), k = qi > 0 ? +process.argv[qi + 1] : 0.5;
const ids = CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.act === sel).map(c => c.id); if (!ids.length) ids.push(sel);
let bad = 0;
for (const id of ids) {
  const { fx, camera, THREE, R } = await makeFx({ q: { particles: k, debris: k } });
  const ems = new Map(), counts = {}, peak = {}, errs = new Map(), objs = new Map(); let n = 0, ms = 0, worst = 0;
  const guard = (what, f) => { try { f(); } catch (e) { if (!errs.has(what)) errs.set(what, e.stack.split('\n').slice(0, 4).join('\n')); } };
  const g = new Game(makeEnv(), { headless: true, auto: true, quiet: true, quick: true }); g.keepEvents = true;
  await g.start(await loadChapter(id), 0);
  const each = g => {
    const t0 = performance.now();
    camera.position.fromArray(g.cam.pos); camera.lookAt(...g.cam.look); camera.updateMatrixWorld();
    fx.ctx.camPos = [...g.cam.pos]; fx.ctx.g = g;
    for (const e of g.drain()) guard(`${e.type} ${e.name || ''}`, () => {
      if (e.type === 'stage') { for (const h of ems.values()) h.stop(true); ems.clear(); fx.setWorld(g.world, g.setDef); for (const o of objs.values()) o.removeFromParent(); objs.clear(); for (const x of g.emitters.values()) ems.set(x.id, fx.emit(x.name, x.o)); }
      else if (e.type === 'beatReset') fx.clear();
      else if (e.type === 'fx') { counts[e.name] = (counts[e.name] || 0) + 1; fx.spawn(e.name, e.o); }
      else if (e.type === 'emit') { counts['emit:' + e.name] = (counts['emit:' + e.name] || 0) + 1; ems.get(e.id)?.stop(); ems.set(e.id, fx.emit(e.name, e.o)); }
      else if (e.type === 'emitSet') ems.get(e.id)?.set(e.o);
      else if (e.type === 'emitStop') { ems.get(e.id)?.stop(); ems.delete(e.id); }
      else if (e.type === 'break') { const p = e.prop, m = new THREE.Mesh(new THREE.BoxGeometry(...p.size.map(v => Math.max(v, 0.02))), new THREE.MeshStandardMaterial()); m.position.set(p.pos[0], p.pos[1] + p.size[1] / 2, p.pos[2]); m.rotation.set(...p.rot); R.scene.add(m); objs.set(p.id, m); counts.break = (counts.break || 0) + 1; fx.shatter(m, { surface: p.mat, dir: e.dir, point: e.point, force: e.force }); }
    });
    guard('frame', () => { if (g.combat) fx.bullets(g.combat.bullets, g); fx.update(g.dt ?? 1 / 30, 1 / 30, camera); });
    const d = performance.now() - t0; ms += d; worst = Math.max(worst, d);
    if (++n % 15 === 0) for (const [s, v] of Object.entries(fx.stats())) if (typeof v === 'number') peak[s] = Math.max(peak[s] || 0, v);
  };
  let beat = g.beat, t0 = 0;
  while (g.state === 'play' && g.realTime - t0 < 300) { g.step(1 / 30); await flush(); each(g); if (g.beat !== beat) { beat = g.beat; t0 = g.realTime; } }
  console.log(`${errs.size ? 'FAIL' : 'ok  '} ${id} avg ${(ms / Math.max(1, n)).toFixed(2)} ms worst ${worst.toFixed(0)} ms`);
  console.log('  peak', JSON.stringify(peak)); console.log('  used', JSON.stringify(counts));
  for (const [w, s] of errs) { bad++; console.log(`  ${w}: ${s}`); }
  fx.dispose();
}
process.exit(bad ? 1 : 0);
