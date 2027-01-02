import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&keep=1: play episode 2 live (low gravity, keep or skip,
// two trials and a conversation), leave partway through and resume, finish the
// episode, then fly through the suburbs and carry on.
export const bounce_sift_resume_and_fly = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(u.runs === 0 ? c.chapters : c.play)];
  if (u.screen === 'select') return u.runs === 0 ? [or(c.first || c.chapter)] : [or(c.flight || c.other)];
  if (u.screen === 'paused') return [or(u.runs === 2 ? c.quit : c.tochapters)];
  if (u.result) return [or(u.scene === '2.4' ? c.rquit : c.rgo)];
  if (u.scene === '2.2' && u.runs === 2 && u.mode === 'sift') return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_feednet = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const the_lounge_is_cleared = eventually(() => ui.current.scene === '2.2').within(40, 'seconds');
export const the_interlude_is_resumed = eventually(() => ui.current.scene === '2.2' && ui.current.runs === 3 && ui.current.banner === 'Resuming').within(55, 'seconds');
export const the_interlude_ends = eventually(() => ui.current.scene === '2.3').within(75, 'seconds');
export const the_episode_is_finished = eventually(() => ui.current.result && ui.current.won && ui.current.scene === '2.4' && ui.current.final >= 500).within(95, 'seconds');
export const a_flight_from_the_episode_list_arrives = eventually(() => ui.current.scene === '6.3').within(118, 'seconds');
