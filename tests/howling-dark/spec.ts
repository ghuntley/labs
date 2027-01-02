import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_dark = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-muted']), or(c['o-subs']), or(c.listen), or(c.learn), or(c.art), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c['m-solo']), or(c['m-live']), or(c.journal), or(c.settings), or(c.help), or(c.sheet), or(c.arena)];
  if (u.screen === 'select') return [or(c.act), or(c.fight), or(c.fight), or(c.chapter), or(c.back)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.restart), or(c.skipscene), or(c.quit), or(c.tochapters), or(c.journal2), or(c.sheet2)];
  if (u.screen === 'ending') return [or(c.ehome)];
  if (u.result) return [or(c.rgo), or(c.rgo), or(c.ralt), or(c.rquit), or(c.rsheet)];
  if (u.talk) return [or(c.choice || c.next), or(c.choice || c.next), or(c.skiptalk), or(c.auto), or(c.insight), key(27)];
  if (u.board) return [or(c.cell), or(c.cell), ...[37, 38, 39, 40, 69, 75].map(key), key(27)];
  return [...[68, 70, 74, 75, 32, 32, 87, 65, 83, 69, 81, 71, 86, 90].map(key), or(c.prompt), or(c.sheetbtn), 'Wait', 'Wait', 'Wait', key(27)];
});
