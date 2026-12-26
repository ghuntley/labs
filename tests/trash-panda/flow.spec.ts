import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// The first roll from spawn ends against the pizza bin. Use real cooldowns,
// leave with unbanked loot, then check that only the setting survived.
export const raid_and_restart = actions(() => {
  const u = ui.current;
  if (!u.mode || u.modal) return ['Wait'];
  if (u.width > 600) return [{ SetViewport: { width: 390, height: 844 } }];
  if (u.mode === 'title') return [u.clicks.play ?? 'Wait'];
  if (u.mode === 'paused') {
    if (!u.reduced) return [u.clicks.motion ?? 'Wait'];
    return [(u.cans === 1 ? u.clicks.quit : u.clicks.resume) ?? 'Wait'];
  }
  if (!u.hud || (!u.load && u.heading)) return ['Wait'];
  if (!u.load) return [u.prying ? 'Wait' : (u.reachable ? u.clicks.rummage : u.clicks.dash) ?? 'Wait'];
  if (!u.heading || u.cans === 1) return [u.clicks.pause ?? 'Wait'];
  return [u.clicks.toss ?? 'Wait'];
});
export const roll_into_a_pry = eventually(() => ui.current.hud && ui.current.prying).within(12, 'seconds');
export const pizza_in_pouch_at_pause = eventually(() => ui.current.mode === 'paused' && ui.current.load === 1).within(17, 'seconds');
export const two_tosses_after_resume = eventually(() => {
  const u = ui.current;
  return u.hud && u.reduced && u.cans === 1 && u.load === 1;
}).within(24, 'seconds');
export const fresh_raid_without_stale_actions = eventually(() => {
  const u = ui.current;
  return u.hud && u.heading === 'Raid paused' && u.reduced && !u.load && u.cans === 3 && !u.dashCooling && !u.held;
}).within(32, 'seconds');
