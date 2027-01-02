import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min&nolock: begin the story, listen, pause and resume mid-line,
// let the voices carry on by themselves, then skip ahead.
export const listen_pause_and_skip = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  if (u.screen !== 'play') return ['Wait'];
  if (u.line.startsWith('Around a dying star')) return u.voice === 'play' && c.pause ? ['Wait', 'Wait', 'Wait', 'Wait', 'Wait', 'Wait', 'Wait', 'Wait', c.pause] : ['Wait'];
  if (u.line.startsWith('Five hundred years') || !u.line) return ['Wait'];
  return [{ PressKey: { code: 13 } }, 'Wait'];
});
export const first_line_is_spoken = eventually(() => ui.current.voice === 'play' && ui.current.sub && ui.current.line.startsWith('Around a dying star')).within(30, 'seconds');
export const story_moves_on_by_itself = eventually(() => ui.current.voice === 'play' && ui.current.line.startsWith('Five hundred years')).within(50, 'seconds');
export const later_lines_are_spoken = eventually(() => ui.current.voice === 'play' && ui.current.line.startsWith('Ponds drift')).within(65, 'seconds');
