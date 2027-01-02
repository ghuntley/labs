import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: play through the first chapter, carry on to the second,
// choose the game room from the chapter list, then leave for a Battle Room skirmish.
export const classroom_game_room_and_skirmish = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(u.runs ? c.skirmish : c.play)];
  if (u.screen === 'select') return [or(c.arcade || c.chapter)];
  if (u.screen === 'paused') return [or(u.scene === 4 ? c.tochapters : c.quit)];
  if (u.result) return [or(c.rgo)];
  if (u.scene === 4 || u.scene === 19) return [or(c.pause)];
  return ['Wait'];
});
export const joins_battle_school = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const holds_on_in_the_clinic = eventually(() => ui.current.scene === 1 && ui.current.mode === 'hold').within(40, 'seconds');
export const first_chapter_is_completed = eventually(() => ui.current.result && ui.current.won && ui.current.scene === 3 && ui.current.final >= 1000).within(70, 'seconds');
export const arcade_chosen_from_chapters_is_won = eventually(() => ui.current.scene === 19 && ui.current.name === 'The war of desks').within(100, 'seconds');
export const skirmish_starts_in_the_battle_room = eventually(() => ui.current.name === 'Battle Room skirmish' && ui.current.mode === 'battle' && ui.current.net.startsWith('Live')).within(115, 'seconds');
