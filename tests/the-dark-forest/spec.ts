import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_crisis_era = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-subs']), or(c.listen), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.battle), or(c.chapters), or(c.chapters), or(c.survey), or(c['m-solo']), or(c['m-live']), or(c.journal), or(c.settings), or(c.help)];
  if (u.screen === 'select') return [or(c.chapter), or(c.other), or(c.chapgo), or(c.scene), or(c.back)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.restart), or(c.skipscene), or(c.skipscene), or(c.quit), or(c.tochapters), or(c.journal2)];
  if (u.screen === 'ending') return [or(c.ehome)];
  if (u.result) return [or(c.rgo), or(c.rgo), or(c.ralt), or(c.rquit), or(c.listen)];
  if (u.state === 'talk') return [or(c.choice || c.next), or(c.choice || c.next), or(c.skiptalk), key(49), key(27)];
  return [...[87, 65, 83, 68, 69, 69, 32, 67, 88, 37, 39, 49].map(key), or(c.prompt), or(c.card), or(c.skiptalk), 'Wait', 'Wait', key(27)];
});
