import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// A real descent on gravity, then an instant rematch, pause and menu.
export const run_both_cameras_and_rematch = actions(() => {
  const u = ui.current, click = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (u.busy || !u.rendered) return ['Wait'];
  if (u.view === 'title') return u.record ? ['Wait'] : click('play');
  if (u.view === 'result') return click('again');
  if (u.view === 'paused') return click('quit');
  if (u.record) return click('pause');
  if (u.meters < 1140 && u.meters > 820 && u.camera === 'pov') return click('camera');
  if (u.meters <= 820 && u.camera === 'chase') return click('camera');
  return ['Wait'];
});
export const immediate_live_start = eventually(() => ui.current.view === 'hud' && ui.current.live.startsWith('live')).within(30, 'seconds');
export const takes_chase_cam_into_the_berms = eventually(() => ui.current.camera === 'chase' && ui.current.course === 'cliffside berms').within(55, 'seconds');
export const threads_the_flock_in_pov = eventually(() => ui.current.camera === 'pov' && ui.current.course === 'sheep gauntlet').within(120, 'seconds');
export const finishes_with_air_and_a_record = eventually(() => ui.current.view === 'result' && ui.current.air > 1 && ui.current.record).within(145, 'seconds');
export const second_run_started = eventually(() => ui.current.view === 'hud' && ui.current.record && ui.current.meters > 950).within(158, 'seconds');
export const returns_to_record = eventually(() => ui.current.view === 'title' && ui.current.record).within(170, 'seconds');
