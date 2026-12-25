import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const ride_and_explore = actions(() => {
  const u = ui.current;
  if (!u.loaded) return ['Wait'];
  if (u.modal) return [u.clicks.closeHelp ?? u.clicks.closeBoard ?? 'Wait'];
  if (u.view === 'title') return [u.clicks.play, u.clicks.help, u.clicks.ranking, 'Wait'].filter(Boolean);
  if (u.view === 'hud') return ['Wait', ...[65,68,37,39,87,38,32,83,40,70,69,74,16,67,82,27].map(code => ({ PressKey: { code } }))];
  return [u.clicks.again ?? u.clicks.resume ?? 'Wait'];
});
