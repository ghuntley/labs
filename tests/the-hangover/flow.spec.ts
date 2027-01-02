import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run with ?test&stay&cold&q=min&auto&quick: pick the first chapter, let the
// autopilot finish it, carry on into the second, quit and resume from the title.
export const finish_a_chapter_and_resume = actions(() => {
  const u = ui.current, c = u.c, go = (a: any) => [a || 'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.dialog) return go(u.close);
  switch (u.menu) {
    case 'title': return go(u.runs ? c.play : c.chapters);
    case 'chapters': return go(c.startChapter);
    case 'results': return go(u.runs > 2 ? null : c.next);
    case 'pause': return go(c.quit);
    case 'failed': return go(c.again);
  }
  if (u.screen === 'play' && u.runs === 2 && u.net === 'live') return go(c.pauseBtn);
  return ['Wait'];
});
export const joins_a_live_pack = eventually(() => ui.current.net === 'live').within(40, 'seconds');
export const first_chapter_is_finished = eventually(() => ui.current.menu === 'results' && ui.current.chapter === 'cold-open' && ui.current.done === 1 && ui.current.final >= 0).within(90, 'seconds');
export const second_chapter_follows = eventually(() => ui.current.screen === 'play' && ui.current.chapter === 'fitting').within(105, 'seconds');
export const title_offers_to_continue = eventually(() => ui.current.menu === 'title' && ui.current.done === 1 && ui.current.play.startsWith('Continue')).within(120, 'seconds');
export const continue_resumes_the_second_chapter = eventually(() => ui.current.runs === 3 && ui.current.screen === 'play' && ui.current.chapter === 'fitting').within(140, 'seconds');
