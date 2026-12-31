import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';
export const play_in_the_street = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.screen !== 'play') return [u.buttons.play || u.buttons.resume || 'Wait'];
  return [...[69, 70, 72, 32, 87, 65, 83, 68, 27].map((code) => ({ PressKey: { code } })), 'Wait'];
});
