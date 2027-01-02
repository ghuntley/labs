import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const live = (f: (u: U) => boolean) => always(() => ui.current.screen !== 'play' || !ui.current.ch || f(ui.current));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const game_never_fails_to_start = always(() => ui.current.screen !== 'error');
export const one_surface_at_a_time = ok(u => !u.loading && u.menu === (u.screen !== 'play') && u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const every_menu_has_a_heading_and_a_way_on = ok(u => !u.menu || (u.heading.length > 0 && u.buttons > 0));
export const chapter_list_shows_the_whole_film = ok(u => u.screen !== 'chapters' || (u.cards === 25 && u.now === 1));
export const one_hero_is_chosen = ok(u => u.screen !== 'together' || u.heroes === 1);
export const no_scene_breaks = ok(u => u.heading !== 'Something went sideways' && u.heading !== 'That page is stuck');
export const stars_stay_in_range = ok(u => !u.done || (u.stars >= 1 && u.stars <= 3));
export const score_is_never_negative = live(u => Number.isFinite(u.score) && u.score >= 0 && u.shownScore >= 0 && u.shownScore <= u.score);
export const health_stays_in_range = live(u => u.hp >= -1 && u.hp <= 101);
export const scene_index_is_bounded = live(u => u.beat >= 0 && u.beat < 32);
export const subtitles_have_words = live(u => !u.sub || u.line.length > 0);
export const choices_offer_options = live(u => !u.choices || u.options > 0);
export const cutscenes_hide_prompts = live(u => u.ctrl !== 'cine' || !u.prompt);
export const at_most_five_companions = live(u => u.peers <= 5 && u.seen <= 5);
export const words_keep_to_the_edges = live(u => u.centred === 0);
export const scenery_and_cast_draw_without_faults = live(u => u.faults === 0);
export const lips_move_within_range = live(u => u.lips >= 0 && u.lips <= 100);
