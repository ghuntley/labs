import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const catalogues_link_to_skyspine_once = always(() => ui.current.listed);
export const one_view_and_one_drop_in = always(() => {
  const u = ui.current;
  return !u.screen || (u.view === (u.screen === 'play' ? 'hud' : u.screen) && !u.error && u.buttons === 1 &&
    u.play === (u.busy ? 'loading…' : 'play') && (u.view !== 'title' || u.modal || !!u.clicks.play));
});
export const reachable_touch_targets_and_locked_game = always(() => !ui.current.screen || (ui.current.sized && ui.current.locked));
export const valid_race_telemetry = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || (u.rendered && !!u.clicks.camera && !!u.clicks.pause && ['pov', 'chase'].includes(u.camera || '') &&
    u.speed >= 0 && u.speed <= 108 && u.meters >= 0 && u.meters <= 1200 && !!u.course && u.rank >= 1 && u.rank <= u.field &&
    u.field >= 4 && u.field <= 8 && u.dots === u.field && /^(ai pacers|live · (1 racer|[2-8] racers))$/.test(u.live));
});
export const can_resume_or_restart = always(() => ui.current.view !== 'paused' ||
  !!(ui.current.clicks.resume && ui.current.clicks.restart && ui.current.clicks.quit));
export const complete_run_can_rematch = always(() => {
  const u = ui.current;
  return u.view !== 'result' || (/^\d+:\d\d\.\d\d$/.test(u.total) && u.points >= 0 && u.air >= 0 && u.peak > 0 && u.peak <= 108 &&
    (u.modal || !!(u.clicks.again && u.clicks.home)));
});
export const only_course_boards = always(() => !ui.current.boards.length || ui.current.boards.join() === 'time-v1,score-v1');
