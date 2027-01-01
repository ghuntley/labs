import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const or = (a: any) => a ?? 'Wait';
export const wander_hyperspace = actions(() => {
  const u = ui.current, c = u.c;
  if (!u.ready) return ['Wait'];
  if (u.modal) return u.modal === 'pauseMenu' ? [or(c.resume), or(c.resume), key(27), or(c.restart), or(c.unstick), or(c.quit), or(c.pauseHelp), or(c.pauseSettings)] : [or(u.close), or(u.close), key(27), 'Wait'];
  switch (u.screen) {
    case 'title': return [or(c.play), or(c.play), or(c.play), or(c.race), or(c.endless), or(c.legsBtn), or(c.help), or(c.who), or(c.settings)];
    case 'play': return [...[87, 65, 68, 68, 83, 32, 32, 69, 69, 81, 82, 70, 49, 50].map(key), or(c.bRip), or(c.bPlus), or(c.bMinus), or(u.axis), 'Wait', 'Wait', 'Wait', 'Wait', 'Wait', key(27)];
    case 'results': return [or(c.next), or(c.next), or(c.again), or(c.home), 'Wait'];
  }
  return ['Wait'];
});
