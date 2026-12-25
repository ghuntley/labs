import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Let gravity carry the rider beyond the old finish. Kilometer checkpoints
// alone must never end the ride or publish; explicitly bank the partial split.
export const endless_descent_and_rematch = actions(() => {
  const u = ui.current, click = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (u.busy || !u.rendered || u.modal) return ['Wait'];
  if (u.view === 'title') return u.total ? ['Wait'] : click('play');
  if (u.view === 'result') return click('again');
  if (u.view === 'paused') return click(u.total ? 'quit' : 'endRun');
  if (u.total || u.meters >= 1350) return click('pause');
  if (u.meters < 9 && !u.airborne) return [u.clicks.tuck ?? { PressKey: { code: 32 } }];
  // Start early on a kicker, then layer a stunt over the still-running
  // rotation. Keep the short opening ollie free of risky rotations.
  if (u.airborne && u.meters >= 52 && u.meters < 325) {
    if (!u.combo && u.meters % 125 < 71) return [u.clicks.flip ?? { PressKey: { code: 70 } }];
    if (u.cue === 'backflip') return [u.clicks.trick ?? { PressKey: { code: 69 } }];
  }
  if (u.meters >= 108 && u.meters < 325 && u.camera === 'pov') return click('camera');
  if (u.meters >= 325 && u.camera === 'chase') return click('camera');
  return ['Wait'];
});
export const immediate_live_start = eventually(() => ui.current.view === 'hud' && ui.current.live.startsWith('live')).within(30, 'seconds');
export const chase_over_canyon = eventually(() => ui.current.camera === 'chase' && ui.current.course.startsWith('02 ·')).within(55, 'seconds');
export const turns_upside_down = eventually(() => !!ui.current.risk && ui.current.cue.includes('backflip')).within(45, 'seconds');
export const layers_a_stunt_over_a_flip = eventually(() => ui.current.airborne && ui.current.cue.includes('backflip + ') &&
  ui.current.combo.startsWith('×2')).within(45, 'seconds');
export const lands_a_combo = eventually(() => ui.current.view === 'hud' && !!ui.current.banked &&
  ui.current.combo.startsWith('×2') && ui.current.landing === 'boost').within(55, 'seconds');
export const big_air_feedback = eventually(() => ui.current.callout.includes('big air')).within(65, 'seconds');
export const kilometre_checkpoint = eventually(() => ui.current.view === 'hud' && ui.current.meters >= 1000 && ui.current.record).within(125, 'seconds');
export const still_riding_past_old_finish = eventually(() => ui.current.view === 'hud' && ui.current.camera === 'pov' && ui.current.meters > 1200).within(145, 'seconds');
export const banks_exact_distance_and_air = eventually(() => ui.current.view === 'result' && ui.current.air > 10 && ui.current.meters >= 1350 && ui.current.record).within(156, 'seconds');
export const second_run_started = eventually(() => ui.current.view === 'hud' && ui.current.record && ui.current.meters < 125).within(162, 'seconds');
export const returns_to_record = eventually(() => ui.current.view === 'title' && ui.current.record).within(170, 'seconds');
