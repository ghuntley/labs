import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run with ?demo=6: clear a floor, spend points, go deeper, visit camp, then descend with a live crew.
let stage = 0;
export const descend_build_and_team_up = actions(() => {
  const u = ui.current, c = u.clicks, go = (a: any) => [a || 'Wait'];
  if (u.dialog) return go(u.close);
  if (u.sheet) {
    if (u.free > 0 && c.node) return go(c.learn || c.node);
    return go(c.autoBuild || c.sheetClose);
  }
  switch (u.screen) {
    case 'title': return go(c.play);
    case 'create': return go(c.createGo);
    case 'paused': return go(c.resume);
    case 'dead': return go(c.respawn);
    case 'result':
      if (stage === 0) { if (c.resSheet) stage = 1; return go(c.resSheet); }
      if (stage === 1) return go(u.floor < 2 ? c.again : c.home);
      return go(c.home);
    case 'camp': stage = 2; return go(c.campCoop);
  }
  return ['Wait'];
});

export const descent_starts = eventually(() => ui.current.screen === 'play' && ui.current.mode === 'solo').within(30, 'seconds');
export const residents_are_evicted = eventually(() => ui.current.kills > 0).within(45, 'seconds');
export const floor_reaches_results = eventually(() => ui.current.screen === 'result').within(60, 'seconds');
export const points_get_spent = eventually(() => ui.current.sheet && ui.current.free === 0 && ui.current.attr === 0).within(70, 'seconds');
export const second_floor_is_reached = eventually(() => ui.current.screen === 'play' && ui.current.floor === 2).within(75, 'seconds');
export const camp_offers_the_next_floor = eventually(() => ui.current.screen === 'camp' && ui.current.campFloor === 3).within(95, 'seconds');
export const crew_goes_live = eventually(() => ui.current.mode === 'coop' && ui.current.live >= 1 && ui.current.crewRows >= 1).within(105, 'seconds');
export const crew_descends_together = eventually(() => ui.current.mode === 'coop' && ui.current.live >= 1 && ui.current.floor >= 4).within(118, 'seconds');
