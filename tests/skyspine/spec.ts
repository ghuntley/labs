import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const ride_and_explore = actions(() => {
  const u = ui.current;
  if (u.modal || u.busy) return ['Wait'];
  if (u.view === 'hud') return ['Wait', ...[65, 68, 87, 83, 32, 67, 82, 27].map(code => ({ PressKey: { code } }))];
  const ids = u.view === 'title' ? ['play', 'help', 'ranking'] : u.view === 'paused' ? ['resume', 'endRun', 'restart'] : ['again', 'home'];
  return ['Wait', ...ids.map(id => u.clicks[id] ?? 'Wait')];
});
