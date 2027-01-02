import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min: enlist, pause and resume mid-line, let the voices carry the
// briefing on, then skip ahead to the first drive and hear the crew.
let paused = false;
export const listen_pause_and_skip = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait'];
  if (u.screen === 'paused') { paused = true; return [c.resume || 'Wait']; }
  if (u.mode === 'talk') {
    if (!paused) return [u.voice === 'play' && c.storypause ? c.storypause : 'Wait'];
    return u.voiced >= 2 && u.save && u.save.line > 0 ? [c.skipb || 'Wait'] : ['Wait'];
  }
  return ['Wait'];
});
export const first_line_is_spoken = eventually(() => ui.current.voice === 'play' && ui.current.vpack === 'ready').within(30, 'seconds');
export const story_moves_on_by_itself = eventually(() => ui.current.voiced >= 2 && ui.current.line.startsWith('So the wars')).within(55, 'seconds');
export const crew_speaks_in_the_field = eventually(() => ui.current.mode === 'fight' && ui.current.voice === 'play' && ui.current.voiced >= 3).within(68, 'seconds');
