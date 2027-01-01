import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const or = (a: any) => a ?? 'Wait';
export const stand_watch = actions(() => {
  const u = ui.current, c = u.c;
  if (!u.ready) return ['Wait'];
  if (u.modal) return u.modal === 'pauseMenu' ? [or(c.resume), or(c.resume), key(27), or(c.restart), or(c.quit), or(c.pauseHelp), or(c.pauseSettings)] : [or(u.done), key(27), 'Wait'];
  switch (u.screen) {
    case 'title': return [or(c.play), or(c.play), or(c.solo), or(c.solo), or(c.help), or(c.book), or(c.settings)];
    case 'play': return [
      ...[87, 65, 68, 83, 69, 69, 50, 67, 32, 32, 82, 70, 71, 78].map(key),
      or(u.f.left), or(u.f.right), or(u.f.dugout), or(u.f.front), or(u.first), or(u.first), or(c.bFlare), or(c.bMask), or(c.bStance), or(c.bNotes),
      'Wait', 'Wait', 'Wait', 'Wait', key(27),
    ];
    case 'ending': return ['Wait', key(32)];
    case 'over': return [or(c.again), or(c.home), key(27), 'Wait'];
  }
  return ['Wait'];
});
