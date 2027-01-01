import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick&auto&online: run out of airtime, retry, play the whole
// season through every perk to an ending, then join the live press room,
// fall back to stand-ins and reach the standings.
const cut = registerCustomAction('cutToAds', async (_d, w: any) => {
  const d = w.gq.d;
  if (!d || d.over) return;
  if (d.phase === 'intro') d.begin();
  d.phase = 'play'; d.pin = null; d.hp = Math.max(1, d.hp); d.air = 0.001; d.ex = null;
});
const unplug = registerCustomAction('unplug', async (_d, w: any) => {
  const p = w.gq.press, from = w.gq.seat;
  p.drop(); p.stopped = true; p.goLocal(from);
});

export const lose_retry_finish_season_then_go_live = actions(() => {
  const u = ui.current, c = u.c, or = (a: any) => a ?? 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.screen === 'paused') return [or(c.resume)];
  if (u.modal) return [or(u.done)];
  switch (u.screen) {
    case 'title': return [!u.online ? 'Wait' : or(u.endings ? c.live : c.play)];
    case 'result': return [or(u.endings ? c.home : c.next)];
    case 'perks': return [or(u.perk)];
    case 'finale': return [or(u.ask)];
    case 'ending': return [or(c.endNext)];
    case 'podium': return ['Wait'];
  }
  if (u.mode === 'solo' && u.rounds === 0) return [u.phase === 'over' ? 'Wait' : cut()];
  if (u.mode === 'live' && u.hosted) return [unplug()];
  return ['Wait'];
});

export const running_out_of_air_offers_a_retry = eventually(() => ui.current.screen === 'result' && !ui.current.won && ui.current.total === 0).within(25, 'seconds');
export const retry_pins_the_first_frank = eventually(() => ui.current.screen === 'result' && ui.current.won && ui.current.cleared === 1 && ui.current.total > 0).within(45, 'seconds');
export const a_perk_carries_into_episode_two = eventually(() => ui.current.screen === 'play' && ui.current.round === 1 && ui.current.perks === 1).within(50, 'seconds');
export const the_season_reaches_an_ending = eventually(() => ui.current.screen === 'result' && ui.current.shows === 1 && ui.current.endings === 1).within(95, 'seconds');
export const joins_the_live_press_room = eventually(() => ui.current.mode === 'live' && ui.current.hosted && ui.current.crew === 3).within(105, 'seconds');
export const press_room_reaches_standings = eventually(() => ui.current.screen === 'podium' && ui.current.rows === 3).within(118, 'seconds');
