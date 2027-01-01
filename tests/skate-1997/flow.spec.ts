import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1. An autopilot finishes the first story online, joins a
// street event, then the player quits and skates a short timed session twice.
export const story_event_and_sessions = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.session : c.play) || 'Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.screen === 'results') return [(u.runs < 3 ? c.again : 'Wait') || 'Wait'];
  if (u.screen === 'play' && u.done >= 1 && !u.session) {
    if (u.event === 'play') return [c.pause || 'Wait'];
    if (u.event === 'gather' && c.joinbtn) return [c.joinbtn];
  }
  return ['Wait'];
});
export const joins_the_live_city = eventually(() => ui.current.online).within(25, 'seconds');
export const first_story_starts = eventually(() => ui.current.mission === 'tape').within(25, 'seconds');
export const tricks_score_points = eventually(() => ui.current.tricks > 0 && ui.current.score > 0).within(45, 'seconds');
export const story_is_filed_and_paid = eventually(() => ui.current.done === 1 && ui.current.cash >= 150).within(60, 'seconds');
export const street_event_runs = eventually(() => ui.current.event === 'play').within(80, 'seconds');
export const session_ends_with_results = eventually(() => ui.current.screen === 'results' && ui.current.final > 0).within(105, 'seconds');
export const going_again_starts_fresh = eventually(() => ui.current.runs >= 3 && ui.current.screen === 'play' && ui.current.session && ui.current.score === 0).within(115, 'seconds');
