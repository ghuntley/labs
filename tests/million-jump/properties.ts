import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const one_link_per_catalogue = always(() => ui.current.listed);
export const one_screen_and_one_skater = always(() => {
  const u = ui.current;
  return !u.ready || (u.view === (u.mode === 'play' ? 'hud' : u.mode) && !!u.style && u.styles === 4);
});
export const playable_webgl_and_touch_targets = always(() => {
  const u = ui.current;
  return !u.ready || (u.ok && u.locked && u.sized);
});
export const effects_respect_system_and_match_the_button = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  return u.fxButton === (u.mode !== 'play') && (u.effects === 'off'
    ? u.fxPressed === 'false'
    : !u.reduced && u.effects === 'on' && u.fxPressed === 'true');
});
export const airborne_charge_cues_match_the_ollie_ring = always(() => {
  const u = ui.current;
  if (!u.ready || !u.drive || !['ollie queued', 'ollie charged'].includes(u.tip)) return true;
  return u.phase === 'air' && u.score < 7 && u.cue === 'balanced' &&
    (u.tip === 'ollie queued' || u.charge === 100);
});
export const human_seats_and_clean_board = always(() => {
  const u = ui.current;
  return !u.ready || (/^(solo|[1-8] live)$/.test(u.live) && (!u.board || u.board === 'clean-v1'));
});
export const progress_matches_landings = always(() => {
  const u = ui.current;
  return (
    !u.ready ||
    !u.run ||
    (u.ticks === u.score &&
      u.score >= 0 &&
      u.score <= 8 &&
      (u.score === 8) === (u.phase === 'win') &&
      u.time >= 0 &&
      u.time < 20)
  );
});
export const streak_matches_clean_ticks_and_resets_on_saves = always(() => {
  const u = ui.current;
  if (!u.ready || u.view !== 'hud') return true;
  if (u.chain > u.score || (u.boost && (!u.drive || !u.chain))) return false;
  if (u.call === 'edge' && (u.grade !== 'edge save!' || u.chain)) return false;
  if ((u.call === 'perfect' || u.call === 'clean') && (!u.chain || u.grade !== `${u.call}!`)) return false;
  if (u.call === 'combo' && u.chain !== 8) return false;
  return u.streak === (u.call && u.chain > 1 ? `×${u.chain} streak!` : '');
});
export const immediate_retry_replaces_controls_on_wipeout_or_win = always(() => {
  const u = ui.current;
  return !u.ready || u.quick === (u.view === 'hud' && (u.phase === 'fall' || u.phase === 'win'));
});
export const controls_disarm_on_exit = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  const riding = u.mode === 'play' && (u.phase === 'roll' || u.phase === 'air');
  return riding === u.drive && (riding || !u.held) && u.charge >= 0 && u.charge <= 100;
});
export const pop_meter_tracks_supported_runout = always(() => {
  const u = ui.current;
  if (!u.ready || !u.drive) return true;
  if (!(0 <= u.start && u.start <= u.end && u.end <= 100 && 0 <= u.marker && u.marker <= 100)) return false;
  const inside = u.marker >= u.start - 0.01 && u.marker <= u.end + 0.01;
  if (u.phase === 'air') {
    // The safe band now covers over 90% of the carve range, centered on zero.
    return u.start > 0 && u.start < 5 && Math.abs(u.start + u.end - 100) < 0.01 &&
      (!u.hot || inside) && (u.cue !== 'balanced' || u.hot) && (u.cue !== 'ease off' || !u.hot);
  }
  const pop = u.cue === 'tap now!' || u.cue === 'release!';
  return u.hot === pop && (!pop || inside);
});
export const banks_warn_of_alternating_downhill_pull = always(() => {
  const u = ui.current;
  if (!u.drive) return true;
  if (u.phase === 'air') return !/[←→]/.test(u.cue) || (u.score <= 4 && u.tip === 'steer across');
  if (u.hot || u.score < 1 || u.score > 4) return !u.tip.includes('bank pulls');
  return u.tip === (u.score % 2 ? '← bank pulls left' : 'bank pulls right →');
});
export const only_eight_wins = always(() => {
  const u = ui.current;
  return (
    !u.ready ||
    u.view !== 'result' ||
    (u.finish.startsWith(`${u.score}/8`) &&
      (u.phase === 'win' ? u.result === 'stuck it!' : u.phase === 'fall' && u.result === 'wipeout!'))
  );
});
