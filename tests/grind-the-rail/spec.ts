import { actions } from '@antithesishq/bombadil';
import { key, ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const push_nudge_pause_and_retry = actions(() => {
  const u = ui.current;
  if (!u.ready || u.modal) return ['Wait'];
  const codes = u.playing ? [37, 39, 65, 68, 38, 32, 27, 82] : [13, 27, 38, 87];
  return ['Wait', ...codes.map(key), ...Object.values(u.clicks)];
});
