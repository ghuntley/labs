import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against the plain page. Hear the opening, pause, replay a line from the
// journal, then move on through the contents.
export const listen_and_replay = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog === 'dlg-journal') return [(u.heard < 3 ? c.hear : u.hearing ? 'Wait' : u.close) || 'Wait'];
  if (u.dialog === 'dlg-contents') return [c.tocgo2 || 'Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [c.solo || 'Wait'];
  if (u.screen === 'paused') return [(u.heard < 3 ? c.journal2 : c.contents2) || 'Wait'];
  if (u.screen === 'play' && u.heard === 2 && u.runs === 1) return [c.pause || 'Wait'];
  if (u.screen === 'play' && u.heard >= 1 && u.heard < 2) return [{ PressKey: { code: 69 } }, 'Wait'];
  return ['Wait'];
});
export const johnny_speaks_with_subtitles = eventually(() => ui.current.voice === 'Johnny' && ui.current.line && ui.current.heard >= 1).within(30, 'seconds');
export const the_next_line_follows = eventually(() => ui.current.heard >= 2).within(45, 'seconds');
export const journal_replays_a_line = eventually(() => ui.current.hearing === 1).within(60, 'seconds');
export const another_visit_is_voiced_too = eventually(() => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.heard >= 4 && !!ui.current.voice).within(85, 'seconds');
