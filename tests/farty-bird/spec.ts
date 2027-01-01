import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const flap_around = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.modal) return [u.done ?? u.c.resume ?? 'Wait', key(27)];
  if (u.screen === 'title') return [u.c.play ?? 'Wait', u.c.play ?? 'Wait', u.c.battle ?? 'Wait', u.c.wardrobe ?? 'Wait'];
  if (u.screen === 'ready' || u.screen === 'play') return [key(32), key(32), key(32), key(38), key(16), 'Wait', 'Wait'];
  if (u.screen === 'over') return [u.c.again ?? 'Wait', key(32), 'Wait'];
  return ['Wait'];
});
