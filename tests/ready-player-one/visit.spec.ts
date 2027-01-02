import { actions, always, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against a fresh profile: open every chapter, visit a later one, skip an
// objective, leave, and find the campaign still at the prologue.
export const visit_a_later_chapter_and_come_back = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.showAll || u.goVisit || u.close || 'Wait'];
  if (u.screen === 'title') return [u.runs ? 'Wait' : c.chapters || 'Wait'];
  if (u.screen === 'paused') return [(u.st < 1 && c.skipstep) || c.quit || 'Wait'];
  return [{ PressKey: { code: 27 } }];
});
export const visit_starts_in_a_later_chapter = eventually(() => ui.current.visit && ui.current.screen === 'play' && ui.current.ch > 0).within(30, 'seconds');
export const visit_moves_on = eventually(() => ui.current.visit && ui.current.st >= 1).within(45, 'seconds');
export const visit_returns_to_the_title = eventually(() => ui.current.runs === 1 && ui.current.screen === 'title').within(55, 'seconds');
export const visits_leave_the_campaign_alone = always(() => ui.current.screen !== 'title' || ui.current.playLabel === 'Enter the OASIS');
