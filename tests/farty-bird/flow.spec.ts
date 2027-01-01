import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Flies with real key events, taking advice from the game's autopilot.
const pilot = registerCustomAction('pilot', async (_d, w: any, gates: number) => {
  const world = w.farty.world, me = w.farty.me;
  if (world.__pilot) return;
  const key = (type: string) => w.dispatchEvent(new w.KeyboardEvent(type, { code: 'Space', bubbles: true, cancelable: true }));
  const proxy = Object.create(world);
  proxy.press = () => key('keydown');
  proxy.release = () => key('keyup');
  const bot = (world.__pilot = new w.farty.Bot(proxy, me, { greed: 1, seed: 3 }));
  const step = world.step.bind(world);
  world.step = (dt: number) => {
    if (me.gates < gates) bot.update(dt);
    else if (me.held) key('keyup');
    step(dt);
  };
});
// Skip most of a heat so the podium is reachable inside the time limit.
const hurry = registerCustomAction('hurry', async (_d, w: any) => {
  const h = w.farty.flock.heat;
  w.farty.flock.drop();
  w.farty.flock.stopped = true;
  if (h && h.elapsed < 50) h.t0 -= (56 - h.elapsed) * 1000;
});

const space = { PressKey: { code: 32 } };
export const fly_crash_retry_then_battle = actions(() => {
  const u = ui.current, c = u.c;
  if (!u.ready) return ['Wait'];
  if (u.width !== 390 && u.runs === 0 && u.screen === 'title') return [{ SetViewport: { width: 390, height: 844 } }];
  if (u.screen === 'title') return [(!u.online ? null : u.runs === 0 ? c.play : c.battle) ?? 'Wait'];
  if (u.screen === 'paused') return [c.resume ?? 'Wait'];
  if (u.mode === 'solo') {
    if (u.screen === 'ready') return [space];
    if (u.screen === 'play') {
      if (u.runs > 0) return ['Wait'];
      if (!u.piloted) return [pilot(4)];
      return ['Wait'];
    }
    if (u.screen === 'over') return [(u.runs === 1 ? c.again : c.home) ?? 'Wait'];
    return ['Wait'];
  }
  if (u.screen === 'podium') return ['Wait'];
  if (u.phase === 'fly' && !u.piloted) return [pilot(999)];
  if (u.phase === 'fly' && u.gates >= 2 && u.net !== 'offline') return [hurry()];
  return ['Wait'];
});

export const passes_gates_and_scores = eventually(() => ui.current.mode === 'solo' && ui.current.gates >= 3 && ui.current.score >= 30).within(30, 'seconds');
export const crash_banks_a_best = eventually(() => ui.current.screen === 'over' && ui.current.best > 0 && ui.current.final === ui.current.best).within(40, 'seconds');
export const retry_gives_a_fresh_flight = eventually(() => ui.current.runs === 1 && ui.current.screen === 'play' && ui.current.gates === 0).within(50, 'seconds');
export const joins_the_live_sky = eventually(() => ui.current.mode === 'battle' && ui.current.net === 'open' && ui.current.flock === 4).within(70, 'seconds');
export const reaches_the_podium = eventually(() => ui.current.screen === 'podium' && ui.current.rows === 4 && ui.current.runs === 3).within(100, 'seconds');
