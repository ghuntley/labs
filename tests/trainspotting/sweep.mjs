// Plays chapters the way less obliging players do: other answers, every optional errand,
// mashing buttons, losing and skipping games, and starting cold from any scene.
//   node tests/trainspotting/sweep.mjs [chapter|act ...]
import { mod, Director, autopilot, layoutsFor, GAMES } from './harness.mjs';
const { walkTo } = await mod('core/director.js');
const { mulberry } = await mod('core/world.js');

export const WAYS = {
  second: { pick: (c, n) => 1 % c.list.length, extras: true },
  last: { pick: c => c.list.length - 1, extras: true, skip: true, back: true },
  clumsy: { pick: (c, n) => n % c.list.length, mash: 6, lose: 'retry' },
  quitter: { pick: c => c.fallback, mash: 3, lose: 'pass', idle: true },
};

function camera(d) {
  const C = d.camState; let r = null;
  if (C.mode === 'fn') r = C.fn(1 / 30);
  else if (C.mode === 'shot') r = { pos: C.pos, at: C.at, fov: C.fov };
  if (!r) return;
  for (const p of [r.pos, r.at]) { const q = d.point(p); if (!Number.isFinite(q.x + q.y + q.z)) throw new Error(`camera ${C.mode} has a bad point`); }
  if (r.fov !== undefined && !(r.fov > 1 && r.fov < 150)) throw new Error(`camera fov ${r.fov}`);
}

export async function sweep(ch, way, { from = 0, only = false, dt = 1 / 30, limit = 1200, seed = 11 } = {}) {
  const W = WAYS[way], rand = mulberry(seed), layouts = await layoutsFor(ch), seen = new Set(), tried = new Set();
  let n = 0, t = 0, t0 = 0, first = true, mash = {};
  const d = new Director(ch, { load: (s, go) => { if (first || !only) { first = false; t0 = t; go(); } }, on: (e, x) => { if (e === 'game') seen.add(x.name); } }, { games: GAMES, layouts, seed });
  const where = () => `${ch.id}/${d.sc.id} [${way}] game=${d.game?.name} goal="${d.goalText}"`;
  try {
    d.start(from);
    for (let i = 0; d.mode === 'play' || d.mode === 'fail'; i++) {
      if (d.mode === 'fail') { if (W.lose === 'pass' || d.fails > 1) d.pass(); else d.retry(); continue; }
      let inp = autopilot(d);
      if (d.choice) inp = { pick: W.pick(d.choice, n++) };
      else if (d.talk && W.skip && d.talk.t > 0.1) { d.skipTalk(); inp = {}; }
      else if (d.game && !d.talk && W.mash) {
        const G = d.game, key = `${d.si}:${G.name}:${G.o.goal}`;
        if (G.tries === 0 && !tried.has(key)) {
          if (G.t < W.mash) {
            if (W.idle) inp = {};
            else { if (i % 8 === 0) mash = { x: Math.round(rand() * 2 - 1), y: Math.round(rand() * 2 - 1), held: rand() < 0.5, altHeld: rand() < 0.3, run: rand() < 0.3 }; inp = { ...mash, act: rand() < 0.1, alt: rand() < 0.05, up: rand() < 0.05, dx: (rand() - 0.5) * 0.1, dy: (rand() - 0.5) * 0.1, touch: true }; }
          } else { tried.add(key); if (!G.busy && !(G.outro >= 0)) { G.lose('swept'); inp = {}; } }
        }
      } else if (W.extras && d.roam && !d.roam.busy && !d.talk && d.useItem) {
        const it = (W.back ? d.open().reverse() : d.open()).find(o => (o.opt || W.back) && !o.mark && !o.swept);
        if (it) {
          it.sweptT = (it.sweptT || 0) + dt;
          if (it.sweptT > 25) { it.swept = true; d.me.place(d.w.free(it.p)); d.useItem(it); inp = {}; }
          else if (d.focus === it) inp = { act: true }; else inp = { ...walkTo(d, it.p), run: true };
        }
      }
      d.update(dt, inp); t += dt;
      if (d.mode === 'play' && i % 10 === 0) {
        camera(d);
        for (const id in d.cast) { const a = d.cast[id]; if (!Number.isFinite(a.x + a.y + a.z + a.ry + a.dy + a.tilt + a.roll)) throw new Error(`${id} has a bad position`); }
        for (const id in d.props) { const p = d.props[id]; if (!Number.isFinite(p.x + p.y + p.z + p.ry + p.rx + p.rz + p.s)) throw new Error(`prop ${p.model} has a bad position`); }
        for (const id in d.meters) if (!Number.isFinite(d.meters[id].v)) throw new Error(`meter ${id} is not a number`);
        if (d.clock !== null && !Number.isFinite(d.clock)) throw new Error('clock is not a number');
        if (d.counter && !Number.isFinite(d.counter.n + d.counter.of)) throw new Error('counter is not a number');
      }
      if (t - t0 > limit) throw new Error(`did not finish in ${limit}s`);
    }
  } catch (e) { e.message = `${where()}: ${e.message}`; throw e; }
  return { d, sec: t, games: seen };
}

if (process.argv[1]?.endsWith('sweep.mjs')) {
  const { CHAPTERS } = await mod('campaign.js'), want = process.argv.slice(2); let bad = 0;
  for (const C of CHAPTERS) {
    if (want.length && !want.includes(C.id) && !want.includes(C.act)) continue;
    const ch = (await C.load()).default, used = new Set();
    for (const way in WAYS) try { const r = await sweep(ch, way); for (const u of r.d.used) used.add(u); } catch (e) { bad++; console.log('FAIL', e.stack.split('\n').slice(0, 4).join('\n')); }
    for (let i = 1; i < ch.scenes.length; i++) try { await sweep(ch, 'second', { from: i, only: true }); } catch (e) { bad++; console.log('FAIL cold start', e.stack.split('\n').slice(0, 4).join('\n')); }
    const never = Object.values(ch.lines).flat().filter(l => !used.has(l.id));
    console.log(`${C.id}: ${never.length} lines unreached ${never.slice(0, 12).map(l => l.id).join(' ')}`);
  }
  process.exit(bad ? 1 : 0);
}
