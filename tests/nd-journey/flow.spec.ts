import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run with ?quick=1. One real press hands over to a stand-in traveller who
// plays at speed: two legs of the journey, an endless drift, then a live seat.
const reveal = registerCustomAction('reveal', async (d, _w, id: string) => { d.getElementById(id)?.scrollIntoView({ block: 'center' }); });

export const travel_the_dimensions = actions(() => {
  const u = ui.current, c = u.c;
  const go = (a: any, id?: string) => [a ?? (id ? reveal(id) : 'Wait')];
  if (!u.ready) return ['Wait'];
  if (u.modal) return go(c.quit ?? u.close);
  switch (u.screen) {
    case 'title': return !u.online ? ['Wait'] : u.runs === 0 ? go(c.play) : u.runs === 2 ? go(c.endless) : u.runs === 3 ? go(c.race) : ['Wait'];
    case 'play':
      if (u.runs === 1 && u.rips === 0 && !u.charging && u.shifts === 0) return [{ PressKey: { code: 32 } }];
      if (u.mode === 'race' && (u.net === 'open' || u.net === 'live') && u.time >= 3) return [{ PressKey: { code: 27 } }];
      return ['Wait'];
    case 'results': return u.runs === 1 ? go(c.next, 'next') : go(c.home, 'home');
  }
  return ['Wait'];
});

export const a_rip_lifts_the_traveller = eventually(() => ui.current.rips >= 1 && ui.current.lift > 0).within(25, 'seconds');
export const shifting_crosses_into_another_slice = eventually(() => ui.current.shifts >= 2 && ui.current.prog > 20).within(35, 'seconds');
export const the_fridge_is_reached = eventually(() => ui.current.screen === 'results' && ui.current.leg === 0 && ui.current.goalsMet >= 2 && ui.current.unlocked === 1).within(45, 'seconds');
export const the_next_leg_has_five_dimensions = eventually(() => ui.current.screen === 'play' && ui.current.leg === 1 && ui.current.dims === 5 && ui.current.rows === 3).within(55, 'seconds');
export const the_drift_goes_deeper = eventually(() => ui.current.mode === 'drift' && ui.current.dims === 5).within(80, 'seconds');
export const the_drift_ends_and_is_recorded = eventually(() => ui.current.mode === 'drift' && ui.current.screen === 'results' && ui.current.best > 0 && ui.current.best === ui.current.final).within(95, 'seconds');
export const a_live_seat_is_taken = eventually(() => ui.current.mode === 'race' && (ui.current.net === 'open' || ui.current.net === 'live') && ui.current.standings >= 1).within(110, 'seconds');
