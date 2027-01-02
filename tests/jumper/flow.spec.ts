import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: escape from home, pick up the first chapter near its end, finish it,
// carry on into the second, then leave for a Rescue Relay round.
export const escape_finish_a_chapter_and_rescue = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(u.runs ? c.relay : c.play)];
  if (u.screen === 'select') return [or(c.last)];
  if (u.screen === 'paused') return [or(u.scene === '2-1' ? c.quit : c.tochapters)];
  if (u.result) return [or(c.rgo)];
  if (u.scene === '1-2' || u.scene === '2-1') return [or(c.pause)];
  return ['Wait'];
});
export const joins_other_jumpers = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const first_escape_lands_in_the_library = eventually(() => ui.current.playing && ui.current.scene === '1-2' && ui.current.set === 'library').within(40, 'seconds');
export const chosen_scene_is_played = eventually(() => ui.current.scene === '1-5' && ui.current.jumps > 0).within(60, 'seconds');
export const first_chapter_is_completed = eventually(() => ui.current.result && ui.current.won && ui.current.scene === '1-7' && ui.current.final >= 500).within(90, 'seconds');
export const rescue_relay_begins = eventually(() => ui.current.scene === 'relay' && ui.current.sites && ui.current.jumps > 0).within(115, 'seconds');
