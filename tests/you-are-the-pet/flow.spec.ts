import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run with ?quick=1: six-second days and a twelve-second shared round.
const pilot = registerCustomAction('pilot', async (_d, w: any) => { w.pet.world.god = true; w.pet.auto(true); });
const faint = registerCustomAction('faint', async (_d, w: any) => { w.pet.world.god = false; w.pet.end(false); });

export const live_a_whole_life = actions(() => {
  const u = ui.current, c = u.c;
  const go = (a: any) => [a ?? 'Wait'];
  if (!u.ready) return ['Wait'];
  switch (u.screen) {
    case 'title': return go(u.online && u.runs === 0 ? c.play : null);
    case 'card': return go(c.go);
    case 'evolve': return go(u.choice);
    case 'over': return go(c.retry);
    case 'paused': return go(c.resume);
    case 'ending': return go(c.endParty);
    case 'podium': return go(c.leave);
    case 'play':
      if (u.mode === 'solo' && u.day === 2 && u.retries === 0) return u.hearts > 0 ? [faint()] : ['Wait'];
      if (!u.piloted) return [pilot()];
      return ['Wait'];
  }
  return ['Wait'];
});

export const human_answers_the_beep = eventually(() => ui.current.mode === 'solo' && ['arrive', 'choose', 'press', 'watch'].includes(ui.current.owner)).within(20, 'seconds');
export const surviving_offers_a_mutation = eventually(() => ui.current.screen === 'evolve' && ui.current.choices === 3 && ui.current.score > 0).within(30, 'seconds');
export const fainting_shows_the_cause = eventually(() => ui.current.screen === 'over' && ui.current.day === 2).within(45, 'seconds');
export const grows_up_after_five_days = eventually(() => ui.current.screen === 'ending' && ui.current.wins === 1 && ui.current.muts === 4 && ui.current.best === ui.current.final && ui.current.best > 0).within(90, 'seconds');
export const joins_the_shared_room = eventually(() => ui.current.mode === 'party' && ui.current.net === 'open' && ui.current.pets === 4).within(100, 'seconds');
export const reaches_the_podium = eventually(() => ui.current.screen === 'podium' && ui.current.rows === 4).within(118, 'seconds');
