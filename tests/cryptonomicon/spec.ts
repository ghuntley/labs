import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const or = (a: any) => a || 'Wait';
export const read_and_play = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || key(27), or(c['o-muted']), ...u.chapters, ...u.chapters, ...u.filters.slice(0, 3), ...u.journalPlay.slice(0, 1), or(c['o-subs']), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.ops), or(c.ops), or(c.dig), or(c.settings), or(c.help)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.retry), or(c.skipm), or(c.restart), or(c.quit), or(c.settings2)];
  if (u.screen !== 'play') return ['Wait'];
  if (u.card) return [or(c.cgo), or(c.cgo), or(c.cgo), or(c.cnext), or(c.cnext), or(c.cretry), or(c.cskip), or(c.cquit)];
  if (u.talk) return [or(c.tnext), or(c.tnext), key(69), or(c.tback), ...u.choices, key(78), or(c.treplay), ...u.lineClicks.slice(0, 2), 'Wait'];
  if (u.desk) return [...u.deskButtons, ...u.deskButtons, or(c.dhint), or(c.dhint), or(c.dskip), ...[49, 50, 51, 32, 13, 37, 38, 39, 40, 69].map(key), 'Wait'];
  if (u.mode === 'explore') return [or(c.guide), or(c.guide), or(c.prompt), key(71), key(69), key(87), key(65), key(88), 'Wait', 'Wait', 'Wait', or(c.journalbtn), key(27)];
  return [...[70, 70, 70, 32, 81, 69, 69, 65, 68, 87, 87, 83, 67, 82, 84, 88, 90].map(key), or(c.prompt), 'Wait', 'Wait', key(27)];
});
