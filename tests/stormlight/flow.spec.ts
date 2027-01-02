import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&bot=1: choose Shallan, finish her first chapter in the
// live world, go on to the next then defend the Oathgate.
export const walk_a_chapter_and_hold_the_gate = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.panel) return [c['panel-close'] || 'Wait'];
  switch (u.screen) {
    case 'title': return [(u.runs ? c['m-arena'] : c['m-play']) || 'Wait'];
    case 'select': return [!u.runs && !u.hero.startsWith('Shallan') ? c['h-shallan'] || 'Wait' : c['s-go'] || 'Wait'];
    case 'intro': return [c['i-go'] || 'Wait'];
    case 'results': return [c['r-next'] || 'Wait'];
    case 'play': return [u.runs === 2 && u.live ? c['h-pause'] || 'Wait' : 'Wait'];
    case 'pause': return [c['p-quit'] || 'Wait'];
  }
  return ['Wait'];
});
export const joins_the_live_world = eventually(() => ui.current.net === 'live' && ui.current.ch === 'wok-003').within(40, 'seconds');
export const first_chapter_is_finished = eventually(() => ui.current.result === 'wok-003').within(80, 'seconds');
export const next_chapter_begins = eventually(() => ui.current.ch === 'wok-005' && ui.current.done === 1).within(95, 'seconds');
export const oathgate_waves_arrive = eventually(() => ui.current.ch === 'arena' && ui.current.wave >= 1 && ui.current.score > 0).within(118, 'seconds');
