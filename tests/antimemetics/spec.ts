import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_division = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-muted']), or(c.tab), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c['m-solo']), or(c['m-live']), or(c.journal), or(c.settings), or(c.help)];
  if (u.screen === 'select') return [or(c.chapter), or(c.chase), or(c.chase), or(c.scene), or(c.back)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.skipbeat), or(c.skipbeat), or(c.restart), or(c.skipscene), or(c.quit), or(c.tochapters), or(c.journal2)];
  if (u.screen === 'ending') return [or(c.ehome)];
  if (u.result) return [or(c.rgo), or(c.rgo), or(c.rquit)];
  if (u.talk) return [or(c.next), or(c.skiptalk), or(c.skiptalk), key(32), key(27)];
  if (u.ask) return [or(c.choice), or(c.choice), key(49), key(50), 'Wait'];
  if (c.digit) return [c.digit, key(50), key(52), key(51), key(27)];
  return [...[87, 65, 83, 68, 69, 69, 81, 70, 88, 49, 32].map(key), or(c.prompt || c.spot || c.qtebtn), or(c.prompt || c.spot || c.qtebtn), or(c.jot || c.dose), 'Wait', key(27), key(27)];
});
