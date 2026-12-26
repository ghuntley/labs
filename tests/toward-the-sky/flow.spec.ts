import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const pump_fly_correct_and_retry = actions(() => {
  const u = ui.current;
  const press = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.guide) return press(u.reduced ? 'close-guide' : 'reduce-motion');
  if (u.screen === 'title') return press(u.reduced ? 'btn-play' : 'btn-help');
  if (u.screen === 'workshop') return press('btn-go-pad');
  if (u.results) return press('btn-res-pad');
  if (u.water && !u.peak) return press(u.psi < 77 ? 'btn-pump' : 'btn-launch');
  if (u.flight && u.focus !== 'btn-steer-l') return press(u.warp === '1×' ? 'btn-speed' : 'btn-steer-l');
  return ['Wait'];
});
// Allow for software WebGL on CI: rendering a busy yard can be slower than
// the simulator's catch-up cap. Exact input deadlines are checked in Node.
export const reaches_green_without_popping = eventually(() => ui.current.green && ui.current.psi === 77).within(35, 'seconds');
export const tries_warp = eventually(() => ui.current.warp === '5×').within(55, 'seconds');
export const correction_exits_warp = eventually(() => ui.current.focus === 'btn-steer-l' &&
  ui.current.warp === '1×' && ui.current.reduced).within(65, 'seconds');
export const retry_starts_empty_and_neutral = eventually(() => {
  const u = ui.current;
  return u.water && u.peak > 0 && u.psi === 0 && !u.held && !u.canLaunch && u.reduced;
}).within(95, 'seconds');
