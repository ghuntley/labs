import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: join the live network, finish chapter 1, enter chapter 2,
// skip a scene from the pause menu, quit, then win a Street Run.
export const finish_a_chapter_then_race = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.race : c.play) || 'Wait'];
  if (u.screen === 'paused') return [(u.beat === 0 ? c.skipbeat : c.quit) || 'Wait'];
  if (u.debrief) return [(u.ch === 1 ? c.dgo : 'Wait') || 'Wait'];
  if (u.ch === 2 && u.prog > 5) return [c.pause || 'Wait'];
  return ['Wait'];
});
export const joins_the_live_network = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const first_chapter_is_complete = eventually(() => ui.current.debrief && ui.current.won && ui.current.kicker === 'Chapter 1 complete' && ui.current.final > 500).within(50, 'seconds');
export const skips_ahead_in_chapter_two = eventually(() => ui.current.ch === 2 && ui.current.beat === 1).within(75, 'seconds');
export const street_run_is_finished = eventually(() => ui.current.runs === 2 && ui.current.debrief && ui.current.won && ui.current.stats === 4 && ui.current.final > 0).within(90, 'seconds');
