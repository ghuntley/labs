import { actions, eventually } from '@antithesishq/bombadil';
import { game } from './cells.ts';
export * from './properties.ts';

export const plunge_smash_and_retry = actions(() => {
  const g = game.current, click = (id: string) => [g.clicks[id] || 'Wait'];
  if (!g.active) return ['Wait'];
  if (g.menu === 'result') return click('again');
  if (g.menu) return ['Wait'];
  if (g.ready) return click('drop');
  if (g.phase === 'plunge' && g.pump) return [{ PressKey: { code: 83 } }];
  if (g.phase === 'plunge' && g.mode === 'pov') return click('camera');
  if (g.phase === 'air' && !g.cue.includes('backflip')) return [{ PressKey: { code: 70 } }];
  if (g.phase === 'air' && !g.cue.includes('grab')) return [{ PressKey: { code: 69 } }];
  return ['Wait'];
});
export const joins_the_live_ramp = eventually(() => game.current.live.includes('live')).within(35, 'seconds');
export const sees_the_chase_view = eventually(() => game.current.mode === 'chase').within(45, 'seconds');
export const hits_terminal_speed = eventually(() => game.current.speed >= 100).within(55, 'seconds');
export const launches_off_kicker = eventually(() => game.current.phase === 'air').within(65, 'seconds');
export const crashes_into_cartons = eventually(() => game.current.phase === 'impact' && game.current.prompt.includes('boxes')).within(75, 'seconds');
export const completes_a_run = eventually(() => game.current.menu === 'result' && game.current.final > 0).within(85, 'seconds');
export const restarts_with_personal_best = eventually(() => game.current.ready && game.current.score > 0).within(100, 'seconds');
