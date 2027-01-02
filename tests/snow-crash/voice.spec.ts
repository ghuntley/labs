import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?autoplay&q=min&ch=48&b=2 (leftover lines after a puzzle) and
// ?autoplay&q=min&ch=53 (a cleared place stays open while its lines play).
// Each is followed by a ride that is narrated while it is played.
export const listen_through_a_scene = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.screen === 'paused') return [u.roam && u.heard >= 3 ? c.skipbeat || 'Wait' : c.resume || 'Wait'];
  // sound needs a gesture before it can start
  if (!u.voiced) return [c.pause || 'Wait'];
  if (u.coda && u.heard >= 3) return [c.skip || 'Wait'];
  if (u.roam && u.heard >= 3) return [c.pause || 'Wait'];
  return ['Wait'];
});
export const a_line_is_spoken = eventually(() => ui.current.voice !== '' && ui.current.heard > 0).within(40, 'seconds');
export const leftover_lines_are_spoken_after_the_action = eventually(() => (ui.current.coda || ui.current.roam) && ui.current.voice !== '').within(60, 'seconds');
export const the_next_scene_is_narrated_in_play = eventually(() => ['drive', 'boat'].includes(ui.current.mode) && !ui.current.coda && ui.current.voice !== '' && (ui.current.sub || ui.current.card)).within(100, 'seconds');
