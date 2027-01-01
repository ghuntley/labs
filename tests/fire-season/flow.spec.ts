import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const run_a_full_season = actions(() => {
  const u = ui.current;
  if (!u.screen) return ['Wait'];
  if (u.width !== 390) return [{ SetViewport: { width: 390, height: 844 } }];
  if (u.menu) return [u.clicks.back || 'Wait'];
  if (u.title) return [u.clicks.play || 'Wait'];
  if (u.hr) return [u.hrChoice || 'Wait'];
  if (u.over) return [u.clicks.retry || 'Wait'];
  if (u.phase === 'prep') return [u.breakTool || 'Wait', u.map || 'Wait', u.clicks.lease || 'Wait', u.clicks.season || 'Wait'];
  if (u.phase === 'season') return [u.map || 'Wait', { PressKey: { code: 52 } }, 'Wait'];
  if (u.phase === 'chase') return [{ PressKey: { code: 87 } }, { PressKey: { code: 68 } }, 'Wait'];
  return ['Wait'];
});
export const district_starts = eventually(() => ui.current.screen === 'play' && ui.current.ready).within(15, 'seconds');
export const season_can_begin = eventually(() => ui.current.phase === 'season' || ui.current.phase === 'chase' || ui.current.over).within(
  25,
  'seconds'
);
export const season_reaches_the_wrap = eventually(() => ui.current.over && ui.current.score >= 0).within(110, 'seconds');
export const retry_returns_to_prep = eventually(() => ui.current.screen === 'play' && ui.current.phase === 'prep').within(
  120,
  'seconds'
);
