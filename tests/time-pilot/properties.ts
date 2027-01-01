import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const ok = (f: (u: typeof ui.current) => boolean) => always(() => !ui.current.ready || f(ui.current));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const exactly_one_screen_matches_state = ok(u =>
  u.screen === 'play' ? u.panels.length === 0 && u.hud : u.panels.length === 1 && u.panels[0] === u.screen && u.hud === (u.screen !== 'title'));
export const sky_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const score_is_whole_hundreds_and_display_never_leads = ok(u =>
  u.screen === 'title' || (Number.isInteger(u.score) && u.score >= 0 && u.score % 100 === 0 && u.shownScore <= u.score));
export const lives_match_icons_and_stay_bounded = ok(u => u.screen === 'title' || (u.lives >= 0 && u.lives <= 9 && u.icons === u.lives));
export const era_is_one_of_five = ok(u => u.screen === 'title' || ([1910, 1940, 1970, 1982, 2001].includes(u.era) && u.eraText === u.era));
export const phase_and_progress_are_valid = ok(u =>
  u.screen === 'title' || (['intro', 'wave', 'warning', 'boss', 'clear', 'warp'].includes(u.phase) && u.progress >= 0 && u.progress <= 100));
export const roster_only_in_a_squadron = ok(u => u.screen !== 'play' || (u.pilots >= 1 && u.pilots <= 4 && (u.coop ? u.roster === u.peers + 1 : u.roster === 0 && u.peers === 0)));
export const results_show_final_score = ok(u => u.screen !== 'over' || (u.final === u.score && u.stats === 6));
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
