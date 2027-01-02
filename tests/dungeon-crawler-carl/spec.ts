import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const crawl_around = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-auto']), or(c.unlockall), ...u.chapters, 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.play), or(c.chapters), or(c.settings), or(c.help)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.skipstep), or(c.skipstep), or(c.restart), or(c.quit), or(c.settings2)];
  switch (u.mode) {
    case 'talk': return [key(32), key(32), or(c.talkbox), or(c.skip), key(88)];
    case 'ask': return [...u.choices, key(49)];
    case 'boxes': return [or(c.openbox), or(c.openbox), or(c.openall)];
    case 'craft': return [key(32), key(32), 'Wait'];
    case 'menu': return [...u.tabs, ...u.items, or(c.menuclose)];
    case 'dead': return [or(c.retry), or(c.deadquit)];
    case 'end': return [or(c.next), or(c.endquit)];
  }
  return [...[74, 74, 75, 70, 32, 69, 69, 87, 65, 83, 68, 72, 81, 82, 84, 71, 86, 49, 50].map(key), or(c.prompt), or(c['btn-menu']), 'Wait', 'Wait', key(27)];
});
