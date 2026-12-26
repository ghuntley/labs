import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const ride_and_explore = actions(() => {
  const u = ui.current;
  if (u.modal && u.clicks.motion) return [u.clicks.motion, u.clicks.closeHelp ?? 'Wait', 'Wait'];
  if (u.modal || u.busy) return ['Wait'];
  if (u.view === 'hud') return ['Wait', ...u.drive.split(',').map(id => u.clicks[id] ?? 'Wait'),
    ...[65, 68, 37, 39, 87, 38, 32, 83, 40, 70, 69, 74, 16, 67, 82, 27].map(code => ({ PressKey: { code } }))];
  const ids = u.view === 'title' ? ['play', 'help', 'ranking'] : u.view === 'paused' ? ['resume', 'endRun', 'restart', 'pauseMotion'] : ['again', 'home'];
  return ['Wait', ...ids.map(id => u.clicks[id] ?? 'Wait')];
});
