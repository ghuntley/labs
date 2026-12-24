import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const explore_valley = actions(() => {
  const u = ui.current;
  if (u.busy || u.guide || u.panel) return ['Wait'];
  if (u.view === 'hud') return ['Wait', ...[69, 67, 81, 32, 82, 87, 65, 27].map((code) => ({ PressKey: { code } }))];
  const id = u.view === 'title' ? 'play' : u.view === 'cinema' ? 'skip' : u.view === 'paused' ? 'resume' : 'deadReplay';
  return [u.clicks[id] ?? 'Wait'];
});
