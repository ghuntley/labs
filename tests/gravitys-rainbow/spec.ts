import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_anywhere = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-muted']), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c.coop), or(c['m-solo']), or(c['m-live']), or(c.journal), or(c.settings), or(c.help)];
  if (u.screen === 'select') return [or(c.chapter), or(c.scene), or(c.scene), or(c.last), or(c.back)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.restart), or(c.skipscene), or(c.skiptask), or(c.quit), or(c.tochapters), or(c.journal2)];
  if (u.screen === 'ending') return [or(c.ehome)];
  if (u.result) return [or(c.rgo), or(c.rgo), or(c.ralt), or(c.rquit)];
  if (u.talk) return [or(c.choice || c.next), or(c.choice || c.next), or(c.skiptalk), or(c.skiptalk), or(c.autobtn), key(27)];
  return [...[68, 68, 32, 32, 87, 65, 83, 69, 69, 81, 71, 67, 49, 50].map(key), or(c['p-act']), or(c['p-alt']), or(c['p-dash']), or(c.clue), or(c.lane), 'Wait', 'Wait', 'Wait', key(27)];
});
