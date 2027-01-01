import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1. Join a live crew and leave it; then, alone, an
// autopilot plays the whole heist and takes the next contract.
export const join_leave_and_pull_the_heist = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'paused') return [(u.runs === 1 ? c.quit : c.resume) || 'Wait'];
  if (u.screen === 'results') return [(u.runs === 2 ? c.next : c.again) || 'Wait'];
  if (u.runs === 1 && u.online) return [c.pause || 'Wait'];
  return ['Wait'];
});
const solo = (f: (u: typeof ui.current) => boolean) => ui.current.runs === 2 && ui.current.screen === 'play' && f(ui.current);
export const joins_a_live_crew = eventually(() => ui.current.online && ui.current.net.startsWith('LIVE')).within(25, 'seconds');
export const dreams_alone_afterwards = eventually(() => solo(u => u.net === 'SOLO' && u.front === 0)).within(40, 'seconds');
export const gathers_whispers_in_the_city = eventually(() => solo(u => (u.lvl === 0 && u.whispers >= 1) || u.front >= 1)).within(55, 'seconds');
export const sinks_into_the_hotel_at_triple_time = eventually(() => solo(u => u.lvl === 1 && u.dil === 3)).within(65, 'seconds');
export const gravity_turns = eventually(() => solo(u => (u.rolled & 0b110) !== 0)).within(70, 'seconds');
export const reaches_the_citadel = eventually(() => solo(u => u.lvl === 2 && u.dil === 9)).within(80, 'seconds');
export const banishes_the_shade = eventually(() => solo(u => u.boss === 2)).within(90, 'seconds');
export const wakes_with_results = eventually(() => ui.current.screen === 'results' && ui.current.won && ui.current.final >= 8000).within(105, 'seconds');
export const next_contract_starts_fresh = eventually(() => ui.current.runs >= 3 && ui.current.screen === 'play' && ui.current.front === 0 && ui.current.boss === 0 && ui.current.sed > 150).within(115, 'seconds');
export const citadel_is_drawn = eventually(() => solo(u => u.scene === 2)).within(85, 'seconds');
