import { actions, eventually } from '@antithesishq/bombadil';
import { key, ui } from './cells.ts';
export * from './properties.ts';

// Take a run all the way to a bail. Toggle effects before pushing and again
// in pause. A fresh retry must remain stationary without another push.
export const pop_land_pause_counter_and_retry = actions(() => {
  const u = ui.current;
  const click = (action: string) => [u.clicks[action] ?? 'Wait'];
  if (!u.ready || u.modal) return ['Wait'];
  if (u.title) return click('help');
  if (u.screen === 'help') return click(u.reduced === 'true' ? 'start' : 'motion');
  if (u.screen === 'paused') return click(u.reduced === 'true' ? 'motion' : 'resume');
  if (u.screen === 'summary') return click('start');
  if (u.runway && !u.best && (!u.speed || (u.needle > 72 && u.needle < 92))) return [key(38)];
  if (u.arrows && !u.grinding) return [key(37)];
  if (u.grinding) return u.reduced === 'true' ? click('pause') : [key(68)];
  return ['Wait'];
});
export const reduced_run_starts = eventually(() => ui.current.runway && ui.current.reduced === 'true').within(20, 'seconds');
export const landed_and_paused = eventually(() => ui.current.screen === 'paused').within(35, 'seconds');
export const taps_reach_the_balance_arrows = eventually(() => ui.current.grinding && ui.current.on === 1).within(45, 'seconds');
export const finish_records_distance = eventually(() => {
  const u = ui.current;
  return u.screen === 'summary' && u.best === u.distance && u.best > 0;
}).within(55, 'seconds');
export const retry_is_idle_and_keeps_the_preference = eventually(() => {
  const u = ui.current;
  return u.runway && u.best > 0 && !u.on && !u.speed && u.reduced === 'false';
}).within(65, 'seconds');
