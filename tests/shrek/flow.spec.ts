import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&cap=6: finish the first chapter, go on to the second,
// skip a scene from the pause menu, quit and enter the tournament.
export const finish_a_chapter_then_brawl = actions(() => {
  const u = ui.current, c = u.clicks, go = (a: any) => [a || 'Wait'];
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return go(c.arena || u.close);
  if (u.screen === 'menu') return go(u.runs ? c.modes : c.play);
  if (u.screen === 'result') return go(u.ch === 'storybook' ? c.rnext : c.rquit);
  if (u.screen === 'paused') return go(u.scene === 0 && c.skipscene ? c.skipscene : c.quit);
  if (u.ch === 'mob') return go(c.pausebtn);
  return ['Wait'];
});
export const first_chapter_is_completed = eventually(() => ui.current.screen === 'result' && ui.current.kicker === 'Chapter 1 complete').within(60, 'seconds');
export const second_chapter_follows = eventually(() => ui.current.ch === 'mob' && ui.current.runs === 2).within(80, 'seconds');
export const tournament_begins = eventually(() => ui.current.ch === 'arena' && ui.current.vitals).within(110, 'seconds');
