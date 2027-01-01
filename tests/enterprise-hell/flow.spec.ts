import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run with ?quick=1&seed=5. Plays the opening by hand, tours the planners,
// then lets the autopilot finish the career while dialogs on promotions are clicked.
const pilot = registerCustomAction('pilot', async (_d, w: any) => { w.eh.auto(true, 6); w.eh.holdFor = 'promoted'; });
const toured = registerCustomAction('toured', async (_d, w: any) => { w.eh.seenPanels = (w.eh.seenPanels ?? 0) + 1; w.eh.ui.closePanel(); });

export const climb_the_ladder = actions(() => {
  const u = ui.current, c = u.c, go = (a: any) => [a ?? 'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.sheet) return [u.panel === 'pause' ? (c.resume ?? 'Wait') : toured()];
  switch (u.screen) {
    case 'title': return go(u.online ? c.play : null);
    case 'setup': return go(c.begin);
    case 'intro': return go(c.clockIn);
    case 'night': return go(c.nextDay);
    case 'over': return go(c.again);
    case 'play':
      if (u.modal) return u.piloted && u.dialog !== 'promoted' ? ['Wait'] : go(u.opt);
      if (!u.read) return u.walking ? ['Wait'] : go(c.goal);
      if (u.seen < 4 && !u.piloted) return go(u.nav[u.seen]);
      if (!u.piloted) return [pilot()];
      return ['Wait'];
  }
  return ['Wait'];
});

const seen = (f: (u: typeof ui.current) => boolean, s: number) => eventually(() => f(ui.current)).within(s, 'seconds');
export const reads_the_wiki = seen(u => u.dialog === 'wiki' && u.options >= 3, 25);
export const tours_the_planners = seen(u => u.seen === 4, 40);
export const joins_the_shared_office = seen(u => u.net === 'open' || u.net === 'live', 40);
export const attends_a_meeting = seen(u => u.attended > 0, 60);
export const ships_and_gets_promoted = seen(u => u.shipped > 0 && u.promos > 0, 70);
export const reaches_the_review = seen(u => u.screen === 'over' && u.final > 0 && u.best === u.final, 110);
export const starts_over = seen(u => u.runs > 0 && u.screen === 'setup', 118);
