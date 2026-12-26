import { actions } from '@antithesishq/bombadil';
import { key, ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const raid_controls = actions(() => {
  const u = ui.current;
  if (u.modal) return ['Wait'];
  if (u.hud) return [
    'Wait', u.clicks.dash ?? { SetViewport: { width: 390, height: 844 } },
    u.clicks.toss ?? key(81), u.clicks.rummage ?? key(69), ...[65, 68, 87, 83, 32, 70, 27].map(key),
  ];
  return [u.clicks.play ?? u.clicks.motion ?? u.clicks.resume ?? 'Wait', 'Wait'];
});
