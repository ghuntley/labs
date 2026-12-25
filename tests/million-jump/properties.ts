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
  if (u.phase === 'air') return u.start === 33 && u.end === 67;
  const pop = u.cue === 'tap now!' || u.cue === 'release!';
  return u.hot === pop && (!pop || (u.marker >= u.start - 0.01 && u.marker <= u.end + 0.01));
});
export const only_the_green_banks_prompt_a_crossover = always(() => {
  const u = ui.current;
  return !u.drive || !/[←→]/.test(u.tip + u.cue) || u.score === 2 || u.score === 3;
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
