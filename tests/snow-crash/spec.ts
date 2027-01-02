import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_story = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c.chapter11), or(c.chapter3), or(c['o-muted']), or(c['o-after']), or(c.hear), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.race), or(c.chapters), or(c.chapters), or(c.settings), or(c.help), or(c.library), or(c.online)];
  if (u.screen === 'play') {
    if (u.debrief) return [or(c.dgo), or(c.dgo), or(c.dquit)];
    if (u.talk) return [key(32), key(32), or(c.line), or(c.choice), or(c.skip), or(c.auto), key(27)];
    return [...[32, 32, 69, 69, 70, 65, 68, 87, 87, 83, 16, 37, 39, 49].map(key), 'Wait', 'Wait', 'Wait', key(27)];
  }
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.skipbeat), or(c.skipbeat), or(c.restart), or(c.quit), or(c.settings2)];
  return ['Wait'];
});
