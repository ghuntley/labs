import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const drift_through_time = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-muted']), or(c['o-assist']), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c.coop), or(c['m-solo']), or(c['m-live']), or(c.settings), or(c.help)];
  if (u.screen === 'select') return [or(c.chapter), or(c.whyme), or(c.moment), or(c.chapgo), or(c.back)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.skiptask), or(c.skiptask), or(c.skipmoment), or(c.restart), or(c.log), or(c.quit), or(c.tochapters)];
  if (u.screen === 'ending') return [or(c.ehome), or(c.echapters)];
  if (u.screen !== 'play') return ['Wait'];
  if (u.result) return [or(c.rgo), or(c.rgo), or(c.rquit)];
  if (u.choices) return [or(c.choice), key(49), key(50), key(27)];
  if (u.sub) return [or(c.next), key(32), key(32), key(32), 'Wait', key(27)];
  return [...[87, 65, 83, 68, 32, 32, 69, 81, 90, 67, 84].map(key), or(c.prompt), or(c.unstuck), or(c.emote), 'Wait', 'Wait', key(27)];
});
