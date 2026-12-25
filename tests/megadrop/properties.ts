import { always } from '@antithesishq/bombadil';
import { game } from './cells.ts';

export const catalogues_list_mega_drop_first = always(() => game.current.listed);
export const playable_webgl_surface = always(() => !game.current.failed && (!game.current.active || game.current.surface));
export const mobile_targets_and_no_zoom = always(() => !game.current.active || game.current.zoom && game.current.sized);
export const one_game_phase_one_modal = always(() => {
  const g = game.current;
  return !g.active || (g.modalCount === Number(!!g.menu) && ['lip', 'plunge', 'air', 'impact', 'result'].includes(g.phase || '') &&
    g.ready === (g.phase === 'lip') && g.ready !== g.riding && ['pov', 'chase'].includes(g.mode || ''));
});
export const bounded_seats_and_telemetry = always(() => {
  const g = game.current;
  return !g.active || (/^(solo|[1-8]\/8 live)$/.test(g.live) && g.rivals >= 0 && g.rivals <= 7 && [55, 65, 70, 85].includes(g.height) &&
    g.speed >= 0 && g.speed <= 180 && g.score >= 0 && g.score <= 100000);
});
export const stationary_drop_in_reachable = always(() => {
  const g = game.current;
  return !g.active || !g.ready || g.speed === 0 && (!!g.menu || !!g.clicks.drop);
});
export const pump_on_the_track_only = always(() => !game.current.active || !game.current.pump || game.current.phase === 'plunge');
export const pause_and_resume = always(() => game.current.menu !== 'paused' || !!game.current.clicks.resume && !!game.current.clicks.retry);
export const points_and_stats_survive_impact = always(() => {
  const g = game.current;
  return g.menu !== 'result' || g.phase === 'result' && g.score === g.final && g.final > 0 && !!g.clicks.again &&
    ['peak speed', 'trick combo', 'boxes smashed', 'air height'].every(label => g.stats.includes(label));
});
