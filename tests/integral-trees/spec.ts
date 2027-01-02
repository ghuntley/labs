import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const or = (a: any) => a || 'Wait';
export const wander_the_ring = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || key(27), or(c['o-subs']), or(c['o-muted']), 'Wait'];
  switch (u.screen) {
    case 'title': return [or(c.play), or(c.play), or(c.chapters), or(c.skirmish), or(c.skirmish), or(c.settings), or(c.help), or(c.journal)];
    case 'chapters': return [or(c.ch0), or(c.ch1), or(c.back)];
    case 'warmenu': return [or(c.gosolo), or(c.golive), or(c.arena), or(c.back)];
    case 'journal': return [or(c.back)];
    case 'paused': return [or(c.resume), or(c.resume), or(c.skipbeat), or(c.skipbeat), or(c.retry), or(c.order), or(c.switch), or(c.settings2), or(c.quit)];
    case 'result': return [or(c.rgo), or(c.rquit)];
    case 'play': return [...[13, 13, 13, 70, 74, 74, 86, 75, 82, 84, 49, 50, 52, 37, 38].map(key), 'Wait', 'Wait', 'Wait', 'Wait', key(80)];
  }
  return ['Wait'];
});
