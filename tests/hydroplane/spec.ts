import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const explore_harbor = actions(() => {
  const u = ui.current;
  if (u.panel) return ['Wait'];
  if (u.screen === 'hud') return ['Wait', ...[87, 65, 68, 32, 81, 69, 82, 78, 27].map(code => ({ PressKey: { code } }))];
  const id = u.screen === 'title' ? 'play' : u.screen === 'paused' ? 'resume' : 'advance';
  return [u.clicks[id] ?? 'Wait'];
});
