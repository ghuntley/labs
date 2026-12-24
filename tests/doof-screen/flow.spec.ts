import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Score the opening call, then overcorrect hard enough to lose the rig.
// Buy a real upgrade from the payout. No fixture, URL flags or debug input.
export const play_to_the_next_set = actions(() => {
  const u = ui.current;
  const click = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (u.screen === 'title') return click('play');
  if (u.screen === 'paused') return click('resume');
  if (u.screen === 'hud') {
    if (!u.mates) return click('m' + u.target);
    if (!u.levels[0]) return click('right');
    if (u.tilt > 65) return click('left');
    if (u.tilt < 35) return click('right');
    return u.hint.startsWith('Tap ') ? click('m' + u.target) : ['Wait'];
  }
  if (u.screen === 'result') return click(u.levels[0] ? 'replay' : 'upgrade');
  if (u.screen === 'shed') return click(u.levels[0] ? 'again' : 'pole');
  return ['Wait'];
});
export const answered_a_call = eventually(() => ui.current.screen === 'hud' && ui.current.mates > 0).within(20, 'seconds');
export const balanced_right = eventually(() => ui.current.screen === 'hud' && ui.current.tilt > 55).within(30, 'seconds');
export const earned_a_payout = eventually(() => ui.current.screen === 'result' && ui.current.credits >= 30).within(80, 'seconds');
export const upgraded_in_the_shed = eventually(() => ui.current.screen === 'shed' && ui.current.levels[0] === 1).within(90, 'seconds');
export const replayed_a_better_rig = eventually(() => ui.current.screen === 'hud' && ui.current.levels[0] === 1 && ui.current.mates > 0).within(105, 'seconds');
