import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min: start the story, let the voices carry it, pause and
// resume mid-line, then skip ahead to the first walk.
export const listen_pause_and_skip = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.sheet) return [c.close || 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  if (u.mode === 'say') {
    if (u.voiced < 2) return u.voice === 'play' && c.pauseb ? ['Wait', 'Wait', 'Wait', 'Wait', 'Wait', 'Wait', c.pauseb] : ['Wait'];
    return [c.skip || 'Wait'];
  }
  return ['Wait'];
});
export const first_line_is_spoken = eventually(() => ui.current.voice === 'play' && ui.current.vpack === 'ready').within(30, 'seconds');
export const story_moves_on_by_itself = eventually(() => ui.current.voiced >= 2 && ui.current.line.startsWith('Detective Barry')).within(50, 'seconds');
export const skipping_reaches_play_in_silence = eventually(() => ui.current.mode === 'explore' && ui.current.voice === 'idle').within(58, 'seconds');
