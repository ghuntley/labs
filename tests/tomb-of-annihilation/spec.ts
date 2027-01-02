import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_chult = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-muted']), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c.newgame), or(c['m-solo']), or(c['m-live']), or(c.settings), or(c.help)];
  if (u.screen === 'select') return [or(c.chapter), or(c.chapgo), or(c.site), or(c.site), or(c.back)];
  if (u.screen === 'create') return [or(c.cgo), or(c.cgo), or(c.tab), or(c.pick), or(c.crandom), or(c.cback)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.skipnow), or(c.quit), or(c.tochapters)];
  if (u.screen === 'ending') return [or(c.ehome)];
  if (u.card) return [or(c.cgo2), or(c.cgo2), or(c.calt1)];
  if (u.sheet) return [or(c.travel || c.dest || c.camptalk || c.item), or(c.item), or(c.tab), or(c.sheetclose), or(c.sheetclose)];
  if (u.talk) return [or(c.choice || c.next), or(c.choice || c.skiptalk), or(c.choice || c.skiptalk), or(c.autobtn), key(27)];
  if (u.fight) return [or(c['f-auto']), or(c['f-fast']), or(c['f-end']), or(c.ab), key(39), key(13), 'Wait', key(27)];
  if (u.board) return [or(c.cell), or(c.cell), or(c['p-hint']), or(c['p-skip'])];
  if (u.head) return [key(65), key(68), key(32), 'Wait', key(27)];
  return [...[68, 32, 87, 87, 65, 83, 69, 81, 77, 74].map(key), or(c.prompt || c.target || c.mate), or(c.target || c.mate), or(c['b-map']), or(c['b-camp']), or(c['b-party']), or(c.leave), 'Wait', key(27)];
});
