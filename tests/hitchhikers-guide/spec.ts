import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const hitch_around_the_galaxy = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-muted']), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c['m-solo']), or(c['m-live']), or(c.journal), or(c.settings), or(c.help)];
  if (u.screen === 'select') return [or(c.chapter), or(c.pub), or(c.pub), or(c.scene), or(c.back)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.restart), or(c.skipscene), or(c.skipgame), or(c.quit), or(c.tochapters), or(c.journal2)];
  if (u.screen === 'ending') return [or(c.ehome)];
  if (u.result) return [or(c.rgo), or(c.rgo), or(c.ralt), or(c.rquit)];
  if (u.talk) return [or(c.choice || c.next), or(c.choice || c.next), or(c.skiptalk), or(c.autobtn), key(27)];
  if (u.quiz) return [or(c.answer), or(c.answer), key(49), key(50), 'Wait', key(27)];
  if (u.fold) return [or(c.item), or(c.foldhelp), key(68), key(65), key(49), key(50), key(72), key(32), 'Wait', key(27)];
  return [...[68, 32, 32, 87, 87, 65, 83, 69, 81, 71, 49, 72].map(key), or(c.prompt), 'Wait', 'Wait', 'Wait', key(27)];
});
