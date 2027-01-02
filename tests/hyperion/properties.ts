import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const live = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.playing || !ui.current.hud || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', select: 'select', paused: 'pausemenu', ending: 'ending' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u => (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) && u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const scenes_are_lit_and_graded = live(u => ['pbr', 'hdri', 'aces', 'fog', 'ao', 'contact', 'bounce', 'rim'].every(f => u.fx.includes(f)));
export const effects_follow_the_quality_tier = live(u => (u.quality === 'min') === !u.fx.includes('bloom') && (u.quality === 'min') === !u.fx.includes('dof') && (!u.fx.includes('gi') || !['min', 'low'].includes(u.quality)));
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const one_company_is_chosen = ok(u => u.screen !== 'title' || u.company === 1);
export const chapter_select_lists_every_chapter = ok(u => u.screen !== 'select' || (u.chapters === 12 && u.picked === 1 && u.scenes > 0));
export const progress_stays_within_the_book = ok(u => u.cleared >= 0 && u.cleared <= 96);
export const score_display_never_leads = live(u => Number.isInteger(u.score) && u.score >= 0 && u.score <= 20000 && u.shownScore <= u.score);
export const health_and_progress_stay_bounded = live(u => u.hp >= 0 && u.hp <= 100 && u.shownHp === u.hp && u.progress >= 0 && u.progress <= 100);
export const scene_is_named_with_a_goal = live(u => u.scene >= 0 && u.scene < 96 && u.name.length > 0 && u.goal.length > 0);
export const words_stay_at_the_edges_of_play = live(u => u.middle === 0);
export const dialogue_always_has_words = live(u => !u.talk || u.line.length > 0);
export const result_only_after_the_scene = live(u => !u.result || ((u.state === 'done' || u.state === 'failed') && u.won === (u.state === 'done')));
export const at_most_seven_pilgrims = live(u => u.peers >= 0 && u.peers <= 6);
export const voice_state_is_known = live(u => ['on', 'done', 'off'].includes(u.voice) && (u.voice === 'off') === (u.clip === ''));
export const unvoiced_lines_keep_subtitles = live(u => u.voice === 'on' || (u.subs === '1' && !u.hushed));
export const questions_are_never_hidden = live(u => !u.talk || !u.asking || (!u.hushed && u.who.length > 0));
// The framed speaker's face stays in the upper part of the view, above the words.
export const speakers_are_framed_above_their_words = live(u => u.face === -1 || (u.state === 'talk' && u.face >= 8 && u.face <= 50));
export const feelings_end_with_the_line = live(u => u.state === 'talk' || u.mode !== 'talk' || u.mood === '');
export const voice_volume_stays_in_range = ok(u => u.volume >= 0 && u.volume <= 1);
