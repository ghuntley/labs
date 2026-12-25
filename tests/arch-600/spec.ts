import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const try_all_bindings = actions(() => {
  const u = ui.current;
  if (u.modal || !u.rendered) return ['Wait'];
  if (u.view === 'hud') return ['Wait', u.clicks[u.next === '1' ? 'right' : 'left'] ?? 'Wait',
    ...[65, 68, 74, 76, 37, 39, 87, 38, 32, 67, 16, 83, 86, 27].map(code => ({ PressKey: { code } }))];
  return ['Wait', ...['play', 'how', 'leaders', 'resume', 'bank', 'again', 'home'].map(id => u.clicks[id] ?? 'Wait')];
});
