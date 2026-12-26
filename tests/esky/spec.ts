import { actions } from '@antithesishq/bombadil';
import { yard } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const try_yard_shortcuts = actions(() => {
  const u = yard.current;
  if (u.screen !== 'play') return ['Wait'];
  return [u.grass ?? 'Wait', 'Wait', ...[49, 50, 51, 52, 85, 83, 32, 70, 27].map(code => ({ PressKey: { code } }))];
});
