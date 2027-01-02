// Loads chapters and runs them without a screen.
import { Game } from './game.js';
import { T } from './tuning.js';

export const flush = () => new Promise(r => (typeof setImmediate === 'function' ? setImmediate(r) : setTimeout(r, 0)));

// Gather every set and activity the modules provide.
export function gather(mods) {
  const sets = {}, models = {};
  for (const m of mods) { Object.assign(sets, m.sets || {}); Object.assign(models, m.models || {}); }
  return { sets, models };
}

// Play a chapter on autopilot. Resolves with the finished game.
export async function autoplay(ch, o = {}) {
  const g = new Game(ch, { auto: true, quick: true, strict: true, ...o });
  const limit = o.limit || 1500, dt = o.dt || 1 / 30;
  g.start(o.scene || 0); await flush();
  let n = 0, sceneT = 0, last = g.sceneI; const times = [];
  while (!g.done && g.time < limit && n < limit * 40) {
    if (o.stopAt !== undefined && g.sceneI > o.stopAt) break;
    g.step(dt, o.input?.(g) || {}); n++; sceneT += dt;
    if (g.events.length || n % 4 === 0) { if (o.onEvent) for (const e of g.events) o.onEvent(e, g); g.events.length = 0; await flush(); }
    if (g.sceneI !== last) { times.push(sceneT); sceneT = 0; last = g.sceneI; }
    if (g.stats.fails > (o.maxFails ?? 3)) break;
    if (sceneT > (o.sceneLimit || 400)) break;
  }
  times.push(sceneT); g.times = times;
  return g;
}
export { T };
