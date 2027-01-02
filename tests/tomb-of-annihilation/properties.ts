import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const live = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.hud || !ui.current.mode || ui.current.mode === 'load' || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', select: 'select', create: 'create', paused: 'pausemenu', ending: 'ending' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u => (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) && u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const one_company_is_chosen = ok(u => u.screen !== 'title' || u.company === 1);
export const chapter_select_lists_every_chapter = ok(u => u.screen !== 'select' || (u.chapters === 8 && u.picked === 1 && u.sites > 0));
export const the_hero_being_made_is_described = ok(u => u.screen !== 'create' || u.summary.length > 0);
export const campaign_numbers_stay_in_range = live(u => u.lvl >= 1 && u.lvl <= 11 && u.gold >= 0 && u.day >= 1 && u.cubes >= 0 && u.cubes <= 9);
export const place_is_named_with_a_goal = live(u => u.site.length > 0 && u.name.length > 0 && (u.goal.length > 0 || u.name === 'On the road'));
export const dialogue_has_words_or_choices = live(u => !u.talk || u.line.length > 0 || u.choices > 0);
export const panels_match_the_kind_of_play = live(u => u.fight === (u.mode === 'fight') && u.sheet === (u.mode === 'menu') && (!(u.board || u.head) || u.mode === 'trial') && !(u.board && u.head) && (!u.talk || u.mode === 'talk'));
export const results_belong_to_battles_and_challenges = live(u => !u.card || (['won', 'lost'].includes(u.card) ? u.mode === 'fight' : u.mode === 'trial'));
export const at_most_six_expeditions = live(u => u.peers >= 0 && u.peers <= 5);
export const words_keep_to_the_edges = live(u => u.centred === 0);
