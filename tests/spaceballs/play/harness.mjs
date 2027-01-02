// Runs one activity headless.
import { Game } from '../../../games/spaceballs/js/core/game.js';
import { flush } from '../../../games/spaceballs/js/core/run.js';
import { plays } from '../../../games/spaceballs/js/play/index.js';
import { arena, demoChapter } from '../../../games/spaceballs/js/play/demo.js';
import { sets } from '../../../games/spaceballs/js/sets/index.js';
import { models } from '../../../games/spaceballs/js/fleet/index.js';

export const SETS = { ...sets, arena };

// Start a game whose only scene runs fn(g).
export async function stage(fn, o = {}) {
  const ch = o.ch || { id: 't', scenes: [{ id: 's', set: o.set || 'arena', run: fn }] };
  const g = new Game(ch, { sets: { ...SETS, ...(o.sets || {}) }, models, plays, auto: false, quick: false, strict: true, seed: 1, ...o.game });
  g.log = []; g.start(0); await flush();
  g.tick = async (secs = 1 / 60, input = {}, dt = o.dt || 1 / 60) => {
    const n = Math.max(1, Math.round(secs / dt));
    for (let i = 0; i < n && !g.done; i++) {
      g.step(dt, typeof input === 'function' ? input(g, i) : input);
      if (g.events.length) { for (const e of g.events) { g.log.push(e); o.onEvent?.(e, g); } g.events.length = 0; await flush(); }
      else if (i % 10 === 0) await flush();
      if (o.stop?.(g)) break;
    }
    await flush(); return g;
  };
  g.s = () => g.activity?.s;
  return g;
}

// Play an activity to its end. Returns { g, r, s, t, events }.
export async function run(id, o = {}, opt = {}) {
  const out = { events: [] };
  const on = new Proxy({}, { get: (_, k) => (g, s) => { out.events.push(k); o.on?.[k]?.(g, s); } });
  const g = await stage(async g => {
    if ((opt.set || 'arena') !== 'space' && opt.hero !== null) g.hero(opt.hero || 'starr', opt.at || 'start');
    await opt.pre?.(g);
    const p = g.play(id, { ...o, on }); out.s = g.activity?.s; out.r = await p; out.t = g.time;
  }, { ...opt, game: { auto: true, quick: true, ...(opt.game || {}) }, stop: g => out.r !== undefined || g.stats.fails > 0 });
  await g.tick(opt.limit || 200, opt.input || {});
  out.g = g; return out;
}

export async function demo(key, game = {}, opt = {}) {
  let r, s;
  const g = await stage(null, { ch: demoChapter(key), ...opt, game: { auto: true, quick: true, ...game }, onEvent: (e, g) => { if (e.type === 'play') { if (e.on) s = g.activity.s; else r = e.r; } opt.onEvent?.(e, g); }, stop: g => r !== undefined || g.stats.fails > 0 });
  await g.tick(opt.limit || 200);
  return { g, r, s, t: g.time };
}
