import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const pop_to_the_last_heart_and_retry = actions(() => {
  const u = ui.current,
    c = u.clicks;
  if (!u.screen || !u.live) return ['Wait'];
  if (u.width !== 390) return [{ SetViewport: { width: 390, height: 844 } }];
  if (u.menu) return [(u.reduced ? c.back : c.reduced) || 'Wait'];
  if (u.over) return [(u.reduced ? c.retry : c.settings) || 'Wait'];
  if (!u.ready || u.reduced) return ['Wait'];
  return [{ PressKey: { code: 13 } }];
});
export const solo_starts_live = eventually(() => ui.current.live && ui.current.players === 1).within(15, 'seconds');
export const first_chain_pays_out = eventually(() => ui.current.score >= 150 && ui.current.shots > 0).within(
  20,
  'seconds'
);
export const reaches_the_retry_panel = eventually(() => ui.current.over && ui.current.lives === 0).within(
  45,
  'seconds'
);
export const retry_restores_hearts_and_keeps_settings = eventually(() => {
  const u = ui.current;
  return u.reduced && u.ready && u.shots === 0 && u.score === 0 && u.lives === 5;
}).within(60, 'seconds');
