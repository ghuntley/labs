import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_story = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close), key(27), or(c.chapter), or(c['o-muted']), or(c['o-subs']), or(c['o-flow']), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.solo), or(c.solo), or(c.chapters), or(c.codex), or(c.settings), or(c.help)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.skipscene), or(c.skipscene), or(c.restart), or(c.quit)];
  if (u.screen === 'result') return [or(c.rgo), or(c.rgo), or(c.ralt), or(c.rquit)];
  if (u.phase === 'card') return [key(32), or(c.card)];
  if (u.phase === 'talk') return u.choices ? [or(c.choice), key(49), key(50)] : [or(c.next), or(c.next), or(c.skip), or(c.skip), or(c.replay), or(c.flow), key(32), key(27), 'Wait'];
  if (u.phase === 'puzzle') return [or(c.hint), or(c.hint), key(49), key(39), key(27)];
  return [...[87, 87, 87, 65, 83, 68, 74, 74, 75, 32, 16, 81, 69, 82].map(key), 'Wait', 'Wait', key(27)];
});
