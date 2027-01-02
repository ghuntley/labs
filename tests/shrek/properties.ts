import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || ui.current.loading || !ui.current.state || f(ui.current));
const unit = (v: string | null, hi = 1) => v !== null && Number(v) >= 0 && Number(v) <= hi;

export const listed_once_in_catalog = always(() => ui.current.listed);
export const game_never_fails_to_start = always(() => ui.current.screen !== 'error');
export const scenes_never_crash = always(() => ui.current.state !== 'error');
export const one_screen_at_a_time = ok(u => (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === u.screen) && u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const the_book_holds_the_whole_film = ok(u => u.dialog !== 'd-book' || u.chapters === 27 || u.scenes > 0);
export const four_heroes_for_the_tournament = ok(u => u.dialog !== 'd-modes' || u.heroes === 4);
export const settings_offer_voice_shake_and_quality = ok(u => u.dialog !== 'd-opts' || (unit(u.voice) && unit(u.shake) && !!u.tier));
export const score_is_a_whole_number = playing(u => Number.isInteger(u.score) && u.score >= 0);
export const health_stays_bounded = playing(u => !u.vitals || (u.hp >= 0 && u.hp <= 100));
export const subtitles_have_words = playing(u => !u.sub || u.line.length > 0);
export const choices_offer_something = playing(u => !u.choosing || u.choices > 0);
export const no_text_in_the_middle_of_play = playing(u => u.centred === 0);
export const results_match_the_outcome = ok(u => u.screen !== 'result' || (u.kind === 'done' ? u.stats >= 4 : u.kind === 'failed' && u.stats === 0));
export const finished_chapters_earn_stars = ok(u => u.screen !== 'result' || !/^Chapter \d+ complete$/.test(u.kicker) || u.kind !== 'done' || /^★{1,3}☆{0,2}$/.test(u.stars) && u.stars.length === 3);
export const saved_progress_offers_continue = ok(u => !u.saving || u.screen !== 'menu' || !u.saved?.any || u.label === 'Continue');
export const the_scene_in_play_is_saved = playing(u => !u.saving || u.state !== 'play' || ['arena', 'trial', 'sandbox'].includes(u.ch) || u.saved?.sc === u.scene);
