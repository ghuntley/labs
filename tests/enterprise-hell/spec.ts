import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const or = (a: any) => a ?? 'Wait';
export const office_life = actions(() => {
  const u = ui.current, c = u.c;
  if (!u.ready) return ['Wait'];
  if (u.sheet) return [or(c.resume ?? c.sheetClose), or(c.resume ?? c.sheetClose), key(27), or(c.quit)];
  if (u.modal) return [or(u.opt), or(u.opt), key(49), key(50), key(51), or(u.lastOpt)];
  switch (u.screen) {
    case 'title': return [or(c.play), or(c.play), or(c.continue ?? c.play), or(c.howBtn)];
    case 'setup': return [or(c.begin), or(c.begin), or(u.start3), or(u.dept2)];
    case 'intro': return [or(c.clockIn)];
    case 'night': return [or(c.nextDay), or(c.nextDay), or(c.nightQuit)];
    case 'over': return [or(c.again), or(c.toTitle)];
    case 'play':
      if (u.mode === 'meet') return [key(69), key(69), key(50), key(52), or(u.stance), 'Wait', 'Wait'];
      if (u.mode === 'work') return [key(69), key(69), key(32), 'Wait', key(88)];
      return [key(71), key(71), key(71), or(c.goal), key(69), key(69), key(87), key(83), key(16), key(81), key(90), 'Wait', 'Wait', 'Wait', or(u.nav[u.clock % 4])];
  }
  return ['Wait'];
});
