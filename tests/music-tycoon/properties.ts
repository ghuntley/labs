import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const playing = () => ui.current.ready && ui.current.screen === 'play';
export const listed_once_in_catalogue = always(() => ui.current.listed);
export const stage_is_touch_locked = always(() => !ui.current.ready || ui.current.locked);
export const controls_are_finger_sized = always(() => !ui.current.ready || ui.current.small.length === 0);
export const page_never_scrolls_sideways = always(() => !ui.current.ready || !ui.current.overflow);
export const one_screen_at_a_time = always(() => !ui.current.ready || (ui.current.title === (ui.current.screen === 'title') && ui.current.hud === (ui.current.screen === 'play')));
export const dialog_matches_state = always(() => !ui.current.ready || ui.current.card === (ui.current.modal !== ''));
export const dialog_fits_the_viewport = always(() => !ui.current.ready || ui.current.cardFits);
export const no_broken_numbers_on_screen = always(() => !ui.current.ready || !ui.current.text);
export const career_values_stay_in_range = always(() => {
  const u = ui.current;
  return !playing() || (u.sane && u.fans >= 0 && u.muse >= 0 && u.tier >= 0 && u.tier <= 3 && u.crew >= 1 && u.crew <= 6 && Math.abs(u.cash) <= 1e9 && u.peers <= 5);
});
export const sessions_stay_in_range = always(() => !playing() || (ui.current.jobSane && ['', 'rec', 'gig', 'tour', 'rest'].includes(ui.current.job)));
export const focus_dialog_only_mid_session = always(() => ui.current.modal !== 'stage' || (ui.current.job === 'rec' && ['0', '1', '2'].includes(ui.current.stage)));
export const composer_only_when_idle = always(() => ui.current.modal !== 'compose' || ui.current.job === '');
export const four_critics_review_every_release = always(() => ui.current.modal !== 'review' || (ui.current.reviews === 4 && ui.current.releases > 0));
export const finale_only_after_retirement = always(() => ui.current.modal !== 'finale' || ui.current.over === 1);
