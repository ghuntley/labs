import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_pilgrimage = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-muted']), or(c['o-subs']), or(c['o-auto']), or(c.hear), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c['m-solo']), or(c['m-live']), or(c.journal), or(c.settings), or(c.help)];
  if (u.screen === 'select') return [or(c.chapter), or(c.fight), or(c.fight), or(c.scene), or(c.back)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.restart), or(c.skipscene), or(c.quit), or(c.tochapters), or(c.journal2)];
  if (u.screen === 'ending') return [or(c.ehome)];
  if (u.result) return [or(c.rgo), or(c.rgo), or(c.ralt), or(c.rquit)];
  if (u.talk) return [or(c.choice || c.next), or(c.choice || c.next), or(c.skiptalk), or(c.more), or(c.autotalk), 'Wait', 'Wait', key(27)];
  return [...[68, 70, 74, 75, 32, 32, 87, 65, 83, 69, 81, 71, 90].map(key), or(c.prompt), 'Wait', 'Wait', 'Wait', key(27)];
});
