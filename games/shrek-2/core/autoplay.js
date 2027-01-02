// Runs chapters without rendering. Used by tests and tools.
import { Game, flush } from './game.js';
import { STAGES, ACT_MODELS, loadChapter } from './registry.js';
import { EXTRA } from './extra.js';
import * as play from '../play/sim.js';
import { MOVE_INFO } from '../anim/info.js';

export const makeEnv = (o = {}) => ({ stages: STAGES, models: ACT_MODELS, play, moves: MOVE_INFO, extra: EXTRA, ...o });

export async function autoplay(id, o = {}) {
  const ch = typeof id === 'string' ? await loadChapter(id) : id;
  const g = new Game(makeEnv(o.env), { headless: true, auto: true, quiet: true, ...o });
  const said = new Set(), scenes = [], say = g.say.bind(g), dt = o.dt || 1 / 30;
  g.say = (l, p) => { said.add(typeof l === 'string' ? l : '(inline)'); return say(l, p); };
  await g.start(ch, o.scene || 0);
  let cur = g.index, t0 = 0;
  while (g.state === 'play' || (g.state === 'failed' && g.stats.fails <= (o.retries ?? 0))) {
    if (g.state === 'failed') { g.retry(); await flush(); }
    g.step(dt); await flush(); o.each?.(g);
    if (g.index !== cur || g.state === 'done') { scenes.push({ id: ch.scenes[cur].id, sec: +(g.clock - t0).toFixed(1) }); cur = g.index; t0 = g.clock; if (o.single) break; }
    if (g.clock - t0 > (o.limit ?? 900)) break;
  }
  return { id: ch.id, state: g.state, scene: ch.scenes[g.index]?.id, scenes, time: g.clock, warnings: g.warnings, error: g.error, reason: g.failText, said: [...said], stats: g.stats, game: g,
    stuck: g.state === 'play' ? { goal: g.ui.goal, tasks: g.tasks.map(t => t.kind), pos: g.player?.pos, stage: g.stageId } : null };
}
