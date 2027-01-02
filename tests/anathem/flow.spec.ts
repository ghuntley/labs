import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&ch=34: play the turning-point chapter online, carry on
// into the next as an Incanter, then finish an offline round in the Periklyne.
export const choose_a_side_and_enter_the_arena = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog === 'dlg-side') return [c.offline && !u.offline ? c.offline : c['side-rhetor'] || 'Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.arena : c.play) || 'Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.mode === 'chapter' && u.ph === 'done') return [(u.ch === 33 ? c.dnext : c.dquit) || 'Wait'];
  return ['Wait'];
});
export const joins_the_road = eventually(() => ui.current.mode === 'chapter' && ui.current.net.startsWith('Live')).within(30, 'seconds');
export const reaches_the_choice = eventually(() => ui.current.ch === 33 && ui.current.f === 2).within(50, 'seconds');
export const first_chapter_is_won = eventually(() => ui.current.ch === 33 && ui.current.ph === 'done' && ui.current.result > 300).within(60, 'seconds');
export const next_chapter_keeps_the_tendency = eventually(() => ui.current.ch === 34 && ui.current.ph === 'study' && ui.current.f === 2 && ui.current.powers === 2).within(75, 'seconds');
export const progress_is_recorded = eventually(() => ui.current.screen === 'title' && ui.current.cleared === 2 && ui.current.play.startsWith('Continue')).within(100, 'seconds');
export const arena_round_finishes = eventually(() => ui.current.mode === 'arena' && ui.current.f === 1 && !ui.current.live && ui.current.result > 300).within(170, 'seconds');
export const the_story_is_spoken = eventually(() => ui.current.voiced >= 5).within(60, 'seconds');
