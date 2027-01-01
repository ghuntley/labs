import { actions, weighted } from '@antithesishq/bombadil';
import { defaultActions } from '@antithesishq/bombadil/browser/defaults';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults/properties';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const potter = actions(() => {
  const u = ui.current, c = u.clicks;
  const any = (...list: any[]) => { const l = list.filter(Boolean); return l.length ? l : ['Wait']; };
  if (!u.ready) return ['Wait'];
  if (u.screen === 'paused') return any(c.resume, c.resume, c.resume, c.back, c['go-settings'], c['go-help'], c['to-free'], c.quit);
  if (u.menu) return any(c.back, c.close);
  if (u.screen === 'title') return any(c.play, c.play, c.play, c.free, c.free, c['open-help'], c['open-settings']);
  if (u.screen === 'results') return any(c.again, c['res-home']);
  if (u.holding) return any(key(32), key(32), key(32), key(70), c.act, 'Wait', 'Wait', 'Wait', 'Wait', key(88));
  if (u.phase !== 'idle') return ['Wait', 'Wait', 'Wait', 'Wait', key(32)];
  return any(key(49), key(50), key(51), key(52), key(53), key(71), key(72), key(84), c['use-pad'], c['use-mug'], c['use-ball'], c.pause, 'Wait');
});
// Lean toward playing so the explorer gets past the menus.
export const potter_about = weighted([[6, potter], [1, defaultActions]]);
