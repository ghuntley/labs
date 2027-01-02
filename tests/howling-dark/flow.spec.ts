import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&ch=3: walk Arslan, bargain with Samir, carry on into the
// tea house ambush, then pause and pick the brawl of chapter five from the list.
export const arslan_teahouse_and_chosen_battle = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'select') return [or(c.fight)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.result) return u.runs < 2 ? [or(c.rgo)] : u.runs === 2 ? [or(c.rquit)] : ['Wait'];
  return ['Wait'];
});
const done = (n: number) => ui.current.result && ui.current.won && ui.current.chapter === n && ui.current.final >= 500;
export const joins_the_live_company = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const arslan_is_crossed = eventually(() => done(3) && ui.current.mode === 'debate').within(50, 'seconds');
export const the_ambush_is_survived = eventually(() => done(4) && ui.current.mode === 'fight').within(80, 'seconds');
export const chosen_chapter_reaches_battle = eventually(() => ui.current.runs === 3 && ui.current.chapter === 5 && ui.current.step >= 2).within(115, 'seconds');
