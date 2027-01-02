import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?fixture&auto&quick&save&q=min: play a chapter through every kind of
// interaction, finish it, carry on into the next, then go home to a saved place.
export const follow_the_story = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [u.savedAt.startsWith('2.') ? 'Wait' : c.play || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  if (u.screen === 'result') return [u.ch === 'honeymoon' ? c.tomenu || 'Wait' : c.next || c.retry || 'Wait'];
  return ['Wait'];
});
export const joins_the_live_party = eventually(() => ui.current.net === 'live').within(30, 'seconds');
export const reaches_the_second_scene = eventually(() => ui.current.at === '0.1').within(40, 'seconds');
export const finishes_the_chapter = eventually(() => ui.current.screen === 'result' && ui.current.kind === 'won' && ui.current.final > 500 && ui.current.stars >= 2).within(60, 'seconds');
export const continues_into_the_next = eventually(() => ui.current.ch === 'honeymoon' && ui.current.screen === 'play').within(75, 'seconds');
export const returns_to_a_saved_place = eventually(() => ui.current.screen === 'title' && ui.current.savedAt === '2.0').within(100, 'seconds');
