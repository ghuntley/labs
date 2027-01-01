import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const some = (...a: any[]) => { const l = a.filter(Boolean); return l.length ? l : ['Wait']; };
export const wander_the_plaza = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return some(u.close, key(27), 'Wait');
  switch (u.screen) {
    case 'title': return some(c.play, c.play, c.rush, c.rush, c.shifts, c.guide, c.hats, c.settings);
    case 'brief': return some(c.go, c.go, c.go, c['b-back']);
    case 'play': return [...[87, 65, 83, 68, 68, 32, 32, 82, 81, 71, 49, 50, 51, 52, 13, 37, 39].map(key), 'Wait', 'Wait', 'Wait', 'Wait', key(27)];
    case 'paused': return some(c.resume, c.resume, c.resume, c.restart, c['p-settings'], c['p-guide'], c.quit);
    default: return some(c.next, c.again, c.home);
  }
});
