import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: play from the rooftop into breakfast, sing through the end of the
// first chapter, carry on into London, then leave for a round of the We-System.
export const finish_a_chapter_and_join_the_network = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(u.runs ? c.coop : c.play)];
  if (u.screen === 'select') return [or(c.last)];
  if (u.screen === 'paused') return [or(c.quit)];
  if (u.result) return [or(u.kind === 'coop' ? c.rquit : c.rgo)];
  if (u.scene === '2-1' && u.points > 0) return [or(c.pause)];
  return ['Wait'];
});
export const joins_other_agents = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const reaches_breakfast = eventually(() => ui.current.scene === '1-2' && ui.current.set === 'roof').within(30, 'seconds');
export const sings_over_breakfast = eventually(() => ui.current.task === 'song' && ui.current.lanes).within(40, 'seconds');
export const first_chapter_is_completed = eventually(() => ui.current.result && ui.current.won && ui.current.scene === '1-2' && ui.current.final >= 500).within(70, 'seconds');
export const carries_on_into_london = eventually(() => ui.current.scene === '2-1' && ui.current.set === 'london').within(85, 'seconds');
export const the_network_begins = eventually(() => ui.current.scene === 'coop' && ui.current.task === 'coop' && ui.current.points > 0).within(115, 'seconds');
