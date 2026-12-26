import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const play_lanes_and_change_effects = actions(() => {
  const u = ui.current;
  if (u.dialog) return ['Wait'];
  if (u.state === 'play') return ['Wait', ...u.pads.filter(Boolean), ...[68, 70, 74, 75, 37, 40, 38, 39, 80].map(code => ({ PressKey: { code } }))];
  return [u.first ?? 'Wait', u.motion ?? 'Wait', u.resume ?? 'Wait', u.again ?? 'Wait'];
});
