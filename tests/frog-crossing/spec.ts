import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const hop_around = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait', key(27), 'Wait'];
  if (u.screen === 'title') return [u.buttons.play || 'Wait', u.buttons.play || 'Wait', key(13)];
  if (u.screen === 'over') return [u.buttons.again || 'Wait', key(82), 'Wait'];
  if (u.screen === 'paused') return [u.buttons.resume || 'Wait', key(27)];
  // Mostly forward, with leaps, licks and the odd pause.
  return [...[38, 38, 38, 38, 87, 37, 39, 40, 32, 32, 69, 69, 81].map(key), key(27), 'Wait'];
});
