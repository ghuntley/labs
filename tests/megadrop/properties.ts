import { always } from '@antithesishq/bombadil';
import { game } from './cells.ts';

export const catalogues_list_mega_drop_first = always(() => game.current.listed);
export const playable_webgl_surface = always(() => !game.current.failed && (!game.current.active || game.current.surface));
export const mobile_targets_and_no_zoom = always(() => !game.current.active || game.current.zoom && game.current.sized);
export const one_game_phase_one_modal = always(() => {
  const g = game.current;
  return !g.active || (g.modalCount === Number(!!g.menu) && ['lip', 'plunge', 'air', 'lane', 'impact', 'result'].includes(g.phase || '') &&
    g.ready === (g.phase === 'lip') && g.ready !== g.riding && ['pov', 'chase'].includes(g.mode || ''));
});
export const bounded_seats_and_telemetry = always(() => {
  const g = game.current;
  return !g.active || (/^(solo|[1-8]\/8 live)$/.test(g.live) && g.rivals >= 0 && g.rivals <= 7 && [55, 65, 70, 85].includes(g.height) &&
    g.speed >= 0 && g.speed <= 180 && g.score >= 0 && g.score <= 90);
});
export const stationary_drop_in_reachable = always(() => {
  const g = game.current;
  return !g.active || !g.ready || g.speed === 0 && (!!g.menu || !!g.clicks.drop);
});
export const comfort_control_in_help_and_pause = always(() => {
  const g = game.current;
  return !g.active || g.motionControl === (g.menu === 'manual' || g.menu === 'paused') &&
    g.motionChecked === g.reduced && (!g.systemReduced || g.reduced);
});
export const steady_view_suppresses_lines_bob_and_roll = always(() => {
  const g = game.current;
  return !g.active || !g.reduced || !g.lines && (!g.gear || g.idleBob === 0 && g.roll === 0);
});
export const carve_stays_on_axis = always(() => !game.current.active || Math.abs(game.current.lean) <= 1);
export const queued_trick_hint_only_on_approach = always(() => {
  const g = game.current;
  return !g.active || !g.riding || !g.prompt.includes('queued') ||
    g.phase === 'plunge' && !g.gutter && !g.pump && /^(backflip|360 spin|grab)( \+ grab)? queued$/.test(g.prompt);
});
export const pump_on_the_track_only = always(() => !game.current.active || !game.current.pump || game.current.phase === 'plunge');
export const pause_and_resume = always(() => game.current.menu !== 'paused' || !!game.current.clicks.resume && !!game.current.clicks.retry);
export const tenpin_rack_and_regulation_boxes = always(() => {
  const g = game.current;
  return !g.active || g.rack === 10 && g.boxes === 3 && g.frame >= 1 && g.frame <= 3 &&
    g.ball >= 1 && g.ball <= (g.frame === 3 ? 3 : 2) && g.marks.length === 7 &&
    g.marks.every(m => /^[1-9XG/–]?$/.test(m ?? ''));
});
export const next_ball_has_correct_leave = always(() => {
  const g = game.current;
  if (!g.active || !g.ready) return true;
  const prev = g.marks[2 * (g.frame - 1) + g.ball - 2];
  const fresh = g.ball === 1 || prev === 'X' || prev === '/';
  return g.turn.includes(`frame ${g.frame} · ball ${g.ball}`) &&
    (fresh ? g.standing === 10 : g.objective.includes('spare attempt') && g.standing === 10 - (Number(prev) || 0));
});
export const gutter_takes_no_pins_and_locks_aim = always(() => {
  const g = game.current;
  return !g.active || (g.gutter ? g.cue === 'gutter ball' && g.prompt.includes('0 pins') && !g.aim && !g.pump :
    g.aim === ['plunge', 'air', 'lane'].includes(g.phase || ''));
});
export const points_and_stats_survive_impact = always(() => {
  const g = game.current;
  return g.menu !== 'result' || g.phase === 'result' && g.frame === 3 && g.recap && g.total === g.score && g.score === g.final && !!g.clicks.again &&
    ['peak speed', 'pins down', 'strikes / spares', 'style points'].every(label => g.stats.includes(label));
});
