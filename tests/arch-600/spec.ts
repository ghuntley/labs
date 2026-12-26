import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const try_all_bindings = actions(() => {
  const u = ui.current;
  if (u.modal || !u.rendered) return ['Wait'];
  if (u.view === 'hud') return ['Wait', ...['q', 'w', 'o', 'p', 'look', 'camera'].map(id => u.clicks[id] ?? 'Wait'),
    ...[81, 87, 79, 80, 82, 77, 83, 40, 86, 27].map(code => ({ PressKey: { code } }))];
  return ['Wait', ...['play', 'how', 'leaders', 'motion', 'resume', 'bank', 'again', 'home'].map(id => u.clicks[id] ?? 'Wait')];
});
