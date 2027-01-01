import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const kennel_life = actions(() => {
  const u = ui.current, c = u.c, some = (...a: any[]) => { const l = a.filter(Boolean); return l.length ? l : ['Wait']; };
  if (!u.ready) return ['Wait'];
  if (u.modal) return some(c.yes, c.yes, c.close, c.resume, key(27));
  if (u.screen === 'title') return some(c.cont, c.cont, c.start, c.how);
  if (u.screen === 'pick') return some(c.go, c.go, c.breed);
  if (u.windup) return [key(70), key(70), 'Wait'];
  return [...u.live, ...u.live, ...u.anyTab.slice(0, 30), ...some(c.fight, c.bark), key(32), key(32), key(49), key(51), key(56), key(82), key(66), key(69), key(81), key(72), key(65), 'Wait', 'Wait'];
});
