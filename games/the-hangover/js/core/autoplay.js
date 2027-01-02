// Plays a chapter without a screen. Used by tests and tools.
import { Game, tick } from './game.js';
import { PLACES, loadChapter } from './registry.js';
import * as play from '../play/index.js';
import { CLIP_INFO } from '../people/clips.js';
import { CREATURE_CLIPS } from '../props/clips.js';

const CLIPS = { ...CLIP_INFO, ...CREATURE_CLIPS };
// js/play may also export knack(g, actor, id) to replace the default knack outside set pieces.
export const makeHost = (o = {}) => ({ places: PLACES, games: play.GAMES, knack: play.knack, clips: CLIPS, ...o });

export async function autoplay(id, o = {}) {
  const ch = typeof id === 'string' ? await loadChapter(id) : id;
  const g = new Game(makeHost(o.host), { headless: true, auto: true, quiet: true, ...o });
  const said = new Set(), heard = { sound: new Set(), effect: new Set(), music: new Set(), loop: new Set(), hum: new Set(), ambience: new Set(), look: new Set() };
  const say = g.say.bind(g); g.say = (l, p) => { said.add(l); return say(l, p); };
  g.spy = e => { const s = heard[e.type === 'loop' && e.o?.audio ? 'hum' : e.type]; if (s) s.add(e.name ?? e.id); o.spy?.(e, g); };
  await g.start(ch, o.scene || 0);
  const scenes = [], dt = o.dt || 1 / 30, limit = o.limit ?? 900;
  let cur = g.index, t0 = 0;
  while (g.state === 'play' || (g.state === 'failed' && g.stats.fails <= (o.retries ?? 0))) {
    if (g.state === 'failed') { g.retry(); await tick(); }
    g.step(dt); await tick(); o.each?.(g);
    if (g.index !== cur || g.state === 'done') { scenes.push({ id: ch.scenes[cur].id, sec: +(g.clock - t0).toFixed(1) }); cur = g.index; t0 = g.clock; if (o.single) break; }
    if (g.clock - t0 > limit) break;
  }
  return {
    id: ch.id, state: g.state, scene: ch.scenes[g.index]?.id, scenes, time: g.clock, warnings: g.warnings, error: g.error, why: g.why, said: [...said], heard, stats: g.stats, game: g,
    stuck: g.state === 'play' ? { goal: g.ui.goal, jobs: g.jobs.map(j => j.kind), game: g.ui.game?.kind, pos: g.me?.pos, place: g.placeId } : null,
  };
}
