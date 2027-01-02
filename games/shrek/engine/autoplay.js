// Plays a chapter headless with the autopilot.
import { Game, settle } from './game.js';
import { SETS, MODELS, loadChapter } from './registry.js';
import * as play from '../play/sim.js';
import { CLIP_INFO } from '../anim/info.js';
import barks from '../play/lines/barks.js';

export const makeEnv = (o = {}) => ({ sets: SETS, models: MODELS, play, clips: CLIP_INFO, barks, ...o });

export async function autoplay(id, o = {}) {
  const ch = typeof id === 'string' ? await loadChapter(id) : id;
  const g = new Game(makeEnv(o.env), { headless: true, auto: true, quiet: true, ...o });
  const scenes = [], said = new Set(), say = g.say.bind(g);
  g.say = (l, p) => { said.add(typeof l === 'string' ? l : '(inline)'); return say(l, p); };
  o.before?.(g);
  await g.start(ch, o.scene || 0);
  let cur = g.index, t0 = 0; const dt = o.dt || 1 / 30;
  while (g.state === 'play' || (g.state === 'failed' && g.stats.falls <= (o.retries || 0))) {
    if (g.state === 'failed') { g.retry(); await settle(); }
    g.step(dt); await settle(); o.each?.(g);
    if (g.index !== cur || g.state === 'done') { scenes.push({ id: ch.scenes[cur].id, sec: +(g.clock - t0).toFixed(1) }); cur = g.index; t0 = g.clock; if (o.single) break; }
    if (g.clock - t0 > (o.limit || 900)) break;
  }
  return { id: ch.id, state: g.state, scene: ch.scenes[g.index]?.id, scenes, time: g.clock, warnings: g.warnings, error: g.error, why: g.why, said: [...said], stats: g.stats, g,
    stuck: g.state === 'play' ? { goal: g.ui.goal, jobs: g.jobs.map(j => j.kind), pos: g.player?.pos, set: g.setId } : null };
}
