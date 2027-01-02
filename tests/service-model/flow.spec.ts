import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: join the live rota and leave; go offline, finish the
// first two chapters; then open every chapter and pick the fourth.
export const join_leave_and_serve = actions(() => {
  const u = ui.current, c = u.clicks, or = (k: string) => c[k] || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog === 'dlg-chapters') return [u.open < 36 ? or('unlock') : or('fourth')];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [u.runs === 0 ? or('play') : u.live ? or('mode') : u.runs === 1 ? or('play') : or('chapters')];
  if (u.screen === 'paused') return [or('quit')];
  if (u.screen === 'results') return [u.finished === 0 ? or('next') : u.finished === 1 ? or('home') : 'Wait'];
  if (u.runs === 1 && u.netState === 'live') return [or('pause')];
  return ['Wait'];
});
export const joins_the_live_rota = eventually(() => ui.current.netState === 'live' && ui.current.net.startsWith('Live')).within(30, 'seconds');
export const staff_keep_company_offline = eventually(() => ui.current.runs === 2 && ui.current.net === 'Household staff' && ui.current.others === 2).within(40, 'seconds');
export const tasks_earn_points = eventually(() => ui.current.runs === 2 && ui.current.tasks > 0 && ui.current.score > 0).within(50, 'seconds');
export const first_chapter_is_graded = eventually(() => ui.current.screen === 'results' && ui.current.finished === 0 && ui.current.final > 0).within(60, 'seconds');
export const second_chapter_follows = eventually(() => ui.current.screen === 'play' && ui.current.ch === 1 && ui.current.playing).within(70, 'seconds');
export const second_chapter_is_graded = eventually(() => ui.current.screen === 'results' && ui.current.finished === 1).within(85, 'seconds');
export const grades_appear_in_the_chapter_list = eventually(() => ui.current.dialog === 'dlg-chapters' && ui.current.graded === 2).within(95, 'seconds');
export const any_chapter_can_be_chosen = eventually(() => ui.current.screen === 'play' && ui.current.ch === 3 && ui.current.playing).within(105, 'seconds');
