import { actions, eventually, always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&scene=15.7&q=min: a conversation in the car and a game of
// hoops close episode 15, and the story carries on into the last episode.
export const talk_shoot_and_carry_on = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'paused') return [or(c.resume)];
  if (u.result) return [or(c.rgo)];
  return ['Wait'];
});
export const hoops_is_the_only_trial_here = always(() => !ui.current.rite || ui.current.result || ui.current.scene !== '15.8' || ui.current.riteLabel === 'Hoops');
export const the_court_is_reached = eventually(() => ui.current.scene === '15.8').within(40, 'seconds');
export const hoops_are_shot = eventually(() => ui.current.rite && ui.current.riteLabel === 'Hoops').within(55, 'seconds');
export const the_fifteenth_episode_ends = eventually(() => ui.current.result && ui.current.won && ui.current.scene === '15.8').within(85, 'seconds');
export const the_last_episode_begins = eventually(() => ui.current.scene === '16.1').within(110, 'seconds');
