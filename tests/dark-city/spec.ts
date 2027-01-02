import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_city = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-muted']), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c.shift), or(c['m-solo']), or(c['m-live']), or(c.book), or(c.settings), or(c.help)];
  if (u.screen === 'select') return [or(c.ch0), or(c.ch1), or(c.ch2), or(c.ch3), or(c.back)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.skipstep), or(c.skipstep), or(c.skipstep), or(c.restart), or(c.quit), or(c.tochapters), or(c.book2)];
  if (u.screen === 'ending') return [or(c.ehome)];
  if (u.screen === 'result') return [or(c.rgo), or(c.rgo), or(c.rquit)];
  if (u.choice) return [or(c.choice), or(c.choice2), key(49)];
  if (u.mode === 'talk') return [or(c.next), or(c.skip), or(c.skip), or(c.skip), key(27)];
  return [...[87, 87, 87, 65, 83, 68, 32, 69, 69, 70, 70, 71, 88, 90].map(key), 'Wait', 'Wait', key(27)];
});
