import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_story = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-muted']), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c.run), or(c['m-solo']), or(c['m-live']), or(c.journal), or(c.settings), or(c.help)];
  if (u.screen === 'select') return [or(c.ch3), or(c.ch5), or(c.ch12), or(c.ch12), or(c.back)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.skipstep), or(c.skipstep), or(c.skipstep), or(c.restart), or(c.quit), or(c.tochapters), or(c.journal2)];
  if (u.screen === 'ending') return [or(c.ehome)];
  if (u.result) return [or(c.rgo), or(c.rgo), or(c.ralt), or(c.rquit)];
  if (u.card) return [or(c.card)];
  if (u.doc) return [or(c.docclose)];
  if (u.talk) return [or(c.choice || c.next), or(c.choice2 || c.next), or(c.skiptalk), or(c.skiptalk), key(27)];
  return [...[87, 87, 65, 83, 68, 32, 32, 69, 81, 67, 71, 90].map(key), or(c.prompt), 'Wait', 'Wait', key(27)];
});
