import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1. Join a live expedition and leave it; then, alone, an
// autopilot finishes the introduction, takes a gift and goes on to chapter I.
export const join_leave_and_read_on = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'paused') return [(u.runs === 1 ? c.quit : c.resume) || 'Wait'];
  if (u.screen === 'results') return [(u.taken ? c.next : c.perk) || 'Wait'];
  if (u.runs === 1 && u.online) return [c.pause || 'Wait'];
  return ['Wait'];
});
const solo = (f: (u: typeof ui.current) => boolean) => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.playing && f(ui.current);
export const joins_a_live_expedition = eventually(() => ui.current.online && ui.current.net.startsWith('EXPEDITION')).within(25, 'seconds');
export const reads_alone_afterwards = eventually(() => solo(u => u.net === 'ALONE' && u.who === 'Johnny')).within(40, 'seconds');
export const reaches_the_last_door = eventually(() => solo(u => u.scene === '0.1' && u.score > 0)).within(60, 'seconds');
export const loses_whole_hours = eventually(() => solo(u => u.scene === '0.2')).within(80, 'seconds');
export const finishes_the_introduction = eventually(() => ui.current.screen === 'results' && ui.current.finalCh === 0 && ui.current.perks === 3).within(100, 'seconds');
export const takes_a_gift = eventually(() => ui.current.taken === 1).within(105, 'seconds');
export const opens_the_film_as_navidson = eventually(() => ui.current.runs === 3 && ui.current.screen === 'play' && ui.current.scene === 'I.0' && ui.current.who === 'Navidson').within(115, 'seconds');
export const hears_a_staged_conversation = eventually(() => ui.current.met.includes('talk')).within(60, 'seconds');
export const measures_and_works_in_rhythm = eventually(() => ui.current.met.includes('measure') && ui.current.met.includes('rhythm')).within(100, 'seconds');
