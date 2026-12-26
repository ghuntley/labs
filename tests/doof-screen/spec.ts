import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const explore_stage_and_shed = actions(() => {
  const u = ui.current;
  if (u.dialog || !u.screen) return ['Wait'];
  if (u.screen === 'hud') return ['Wait', u.clicks[u.preview ?? `m${u.target}`] ?? 'Wait',
    ...[65,68,37,39,49,50,51,52,27].map(code => ({ PressKey: { code } }))];
  const choices = Object.values(u.clicks);
  return choices.length ? choices : ['Wait'];
});
