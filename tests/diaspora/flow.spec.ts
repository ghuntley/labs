import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&scene=1-chase: chase Blanca's tag, trace the asteroid to finish the first
// chapter, carry on to the second, choose the wheel from the chapter list, then join the Long Pursuit.
export const chase_asteroid_wheel_and_pursuit = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.expedition)];
  if (u.screen === 'select') return [or(u.runs > 3 ? c.back : c.wheel || c.chapter)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.result) return [or(u.scene === 24 ? c.rquit : c.rgo)];
  if (u.scene === 8) return [or(c.pause)];
  return ['Wait'];
});
export const joins_the_shared_trail = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const chase_leads_to_the_asteroid = eventually(() => ui.current.playing && ui.current.scene === 7 && ui.current.mode === 'fly').within(40, 'seconds');
export const first_chapter_is_completed = eventually(() => ui.current.result && ui.current.won && ui.current.scene === 7 && ui.current.final >= 1000).within(60, 'seconds');
export const wheel_chosen_from_chapters_is_orbited = eventually(() => ui.current.scene === 24 && ui.current.mode === 'orbit' && ui.current.meter).within(80, 'seconds');
export const long_pursuit_begins = eventually(() => ui.current.scene === 127 && ui.current.mode === 'pursuit' && ui.current.score > 0).within(100, 'seconds');
