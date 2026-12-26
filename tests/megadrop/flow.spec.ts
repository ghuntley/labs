import { actions, eventually } from '@antithesishq/bombadil';
import { game } from './cells.ts';
export * from './properties.ts';

export const bowl_three_frames_and_retry = actions(() => {
  const g = game.current, click = (id: string) => [g.clicks[id] || 'Wait'];
  if (!g.active) return ['Wait'];
  if (g.menu === 'result') return click('again');
  if (g.menu === 'manual') return click(g.reduced ? 'close' : 'motion');
  if (g.menu) return ['Wait'];
  if (g.ready) return click(g.reduced ? 'drop' : 'help');
  if (g.phase === 'plunge' && g.pump) return [{ PressKey: { code: 83 } }];
  if (g.phase === 'plunge' && g.mode === 'pov') return click('camera');
  if (g.phase === 'plunge' && g.prompt.includes('on takeoff')) return [{ PressKey: { code: 70 } }];
  if (g.phase === 'air' && !g.cue.includes('backflip')) return [{ PressKey: { code: 70 } }];
  if (g.phase === 'air' && !g.cue.includes('grab')) return [{ PressKey: { code: 69 } }];
  return ['Wait'];
});
export const joins_the_live_ramp = eventually(() => game.current.live.includes('live')).within(35, 'seconds');
export const rides_with_reduced_motion = eventually(() => game.current.riding && game.current.reduced).within(40, 'seconds');
export const sees_the_chase_view = eventually(() => game.current.mode === 'chase').within(45, 'seconds');
export const hits_terminal_speed = eventually(() => game.current.speed >= 100).within(55, 'seconds');
export const sees_queued_rotation = eventually(() => game.current.prompt.includes('backflip queued')).within(60, 'seconds');
export const launches_off_kicker = eventually(() => game.current.phase === 'air').within(65, 'seconds');
export const reaches_the_pin_deck = eventually(() => game.current.phase === 'impact' && game.current.standing < 10).within(70, 'seconds');
export const combines_flip_and_grab = eventually(() => game.current.cue.includes('backflip') && game.current.cue.includes('grab')).within(80, 'seconds');
export const reaches_frame_two = eventually(() => game.current.frame === 2).within(85, 'seconds');
export const completes_a_series = eventually(() => game.current.menu === 'result' && game.current.final > 0).within(150, 'seconds');
export const restarts_with_personal_best = eventually(() => game.current.ready && game.current.frame === 1 && game.current.best > 0 && game.current.score === 0).within(165, 'seconds');
