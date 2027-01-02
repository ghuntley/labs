import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1, which starts at chapter 11: join the live OASIS, pause and
// leave; then play solo through an arcade game, a Flicksync, a journey and a fight,
// take a perk and continue into chapter 12.
export const join_leave_and_clear_the_first_gate = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.runs === 1) return [u.net.startsWith('Live') && u.modal !== 'game' ? { PressKey: { code: 27 } } : 'Wait'];
  if (u.ch > 11 && u.modal !== 'chapter') return ['Wait'];
  if (u.modal === 'chapter') return [u.perks[0] || c.cgo || 'Wait'];
  return ['Wait'];
});
export const joins_the_live_oasis = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const solo_run_starts = eventually(() => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.net === 'Solo').within(50, 'seconds');
export const arcade_game_is_played = eventually(() => ui.current.runs === 2 && ui.current.seen.includes('play')).within(60, 'seconds');
export const flicksync_question_is_asked = eventually(() => ui.current.runs === 2 && ui.current.seen.includes('quiz')).within(80, 'seconds');
export const travels_to_the_dream = eventually(() => ui.current.zone === 'dream').within(95, 'seconds');
export const chapter_is_completed = eventually(() => ui.current.modal === 'chapter' && ui.current.card === 11 && ui.current.kills > 0 && ui.current.score >= 110000).within(110, 'seconds');
export const next_chapter_begins = eventually(() => ui.current.ch === 12 && ui.current.zone === 'hideout' && ui.current.modal !== 'chapter' && ui.current.lvl >= 20).within(118, 'seconds');
