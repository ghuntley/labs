// Runs a chapter without rendering, driven by the autopilot. Used by tests and tools.
import { Game, flush } from './game.js';
import { SETS, MODELS, loadChapter } from './registry.js';
import * as combat from '../combat/sim.js';
import { CLIP_META } from '../anim/meta.js';

export const makeEnv = (o = {}) => ({ sets: SETS, models: MODELS, combat, clips: CLIP_META, ...o });

export async function autoplay(id, o = {}) {
  const ch = typeof id === 'string' ? await loadChapter(id) : id;
  const g = new Game(makeEnv(o.env), { headless: true, auto: true, quiet: true, ...o });
  const beats = [], said = new Set(), limit = o.limit ?? 900;
  const say = g.say.bind(g); g.say = (l, p) => { said.add(typeof l === 'string' ? l : '(inline)'); return say(l, p); };
  await g.start(ch, o.beat || 0);
  let cur = g.beat, t0 = 0; const dt = o.dt || 1 / 30;
  while (g.state === 'play' || (g.state === 'failed' && g.stats.deaths <= (o.retries ?? 0))) {
    if (g.state === 'failed') { g.retry(); await flush(); }
    g.step(dt); await flush(); o.each?.(g);
    if (g.beat !== cur || g.state === 'done') { beats.push({ id: ch.beats[cur].id, sec: +(g.realTime - t0).toFixed(1) }); cur = g.beat; t0 = g.realTime; if (o.single) break; }
    if (g.realTime - t0 > limit) break;
  }
  return { id: ch.id, state: g.state, beat: ch.beats[g.beat]?.id, beats, time: g.realTime, warnings: g.errors, error: g.error, reason: g.failReason, said: [...said], stats: g.stats, game: g,
    stuck: g.state === 'play' ? { objective: g.ui.objective, tasks: g.tasks.map(t => t.kind), pos: g.player?.pos, set: g.setId } : null };
}
