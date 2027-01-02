import { always, next } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || f(ui.current));
const SCREEN: Record<string, string> = { title: 'title', paused: 'pausemenu', result: 'result' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const game_never_fails_to_start = always(() => ui.current.screen !== 'error');
export const no_scene_crashes = ok(u => u.screen !== 'result' || u.kind !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === SCREEN[u.screen]) &&
  u.hud === (u.screen === 'play' || u.screen === 'paused') && u.pause === (u.screen === 'play'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const menu_buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = playing(u => !u.dialog);
export const score_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const health_stays_bounded = playing(u => u.hp >= -1 && u.hp <= 100);
export const text_stays_at_the_edges = playing(u => u.stray.length === 0);
export const subtitles_always_have_words = playing(u => u.sub === null || u.sub.trim().length > 0);
export const choices_come_with_options = playing(u => u.mode !== 'choose' || u.choices > 0);
export const title_offers_to_continue_saved_progress = ok(u => u.screen !== 'title' || (u.savedAt ? u.playLabel.startsWith('Continue') : u.playLabel.startsWith('Once upon a time')));
export const checkpoint_follows_the_scene = playing(u => !u.at || Number(u.at.split('.')[1]) === u.scene);
export const every_act_lists_chapters = ok(u => u.dialog !== 'dlg-chapters' || u.chapters >= 9);
export const quitting_keeps_the_place = always(() => {
  const u = ui.current;
  if (u.screen !== 'paused' || !u.at) return true;
  return next(() => ui.current.screen !== 'title' || ui.current.savedAt === u.at);
});
export const results_offer_a_way_on = ok(u => u.screen !== 'result' || (u.title.length > 0 && u.final >= 0 &&
  (u.kind === 'won' ? u.actions.includes('next') || u.actions.includes('retry') : u.actions.includes('retry'))));
export const stars_match_the_rating = ok(u => u.screen !== 'result' || (u.stars >= 0 && u.stars <= 3 && u.lit === u.stars));
