import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.hud || !ui.current.ch || f(ui.current));
const PANEL: Record<string, string> = { talk: 'talk', ask: 'ask', boxes: 'boxes', craft: 'craft', menu: 'cmenu', dead: 'dead', end: 'end' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === (u.screen === 'title' ? 'title' : 'pausemenu')) && u.hud === (u.screen !== 'title'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const title_has_one_difficulty_and_mode = ok(u => u.screen !== 'title' || u.picked === 2);
export const only_the_current_panel_is_open = playing(u => u.open.length <= 1 && u.open.every(p => p === PANEL[u.mode]) && (!['talk', 'ask', 'boxes', 'craft', 'menu'].includes(u.mode) || u.open.length === 1));
export const vitals_stay_bounded_and_match = playing(u => u.hp >= 0 && u.hp <= u.max && u.mana >= 0 && u.mana <= u.maxmana && u.shownHp === `${u.hp} / ${u.max}` && u.shownLvl === String(u.lvl));
export const progress_counters_are_sane = playing(u => u.ch >= 1 && u.ch <= 48 && u.beat >= 0 && u.lvl >= 1 && u.lvl < 40 && [u.score, u.gold, u.kills].every(v => Number.isInteger(v) && v >= 0) && u.hype >= 0 && u.hype <= 100);
export const dialogue_always_has_text = playing(u => u.mode !== 'talk' || u.line.trim().length > 0);
export const choices_are_offered = playing(u => u.mode !== 'ask' || u.choiceN >= 2);
export const objective_is_shown_in_play = playing(u => u.mode !== 'play' || !u.kind || (u.goalShown && u.goal.length > 0) || u.kind === 'talk');
export const menu_shows_one_tab = playing(u => u.mode !== 'menu' || (u.tabsOn === 1 && u.tab.length > 0));
export const hotbar_matches_abilities = playing(u => u.slots === u.shownSlots && u.slots <= 14);
export const crowd_stays_bounded = playing(u => u.foes <= 24 && u.peers <= 8 && u.roster <= 5);
export const results_follow_a_finished_chapter = playing(u => !u.open.includes('end') || (u.endCh === u.ch && u.final > 0 && u.stats === 6));
export const autosave_stays_inside_the_story = ok(u => u.savedCh >= 0 && u.savedCh <= 48 && u.savedBeat >= 0 && u.savedBeat < 64 && (u.savedCh > 0 || u.savedBeat === 0));
export const autosave_follows_the_chapter_in_play = playing(u => !u.savedCh || u.mode === 'end' || u.loading || (u.savedCh === u.ch && u.savedBeat <= u.beat));
export const title_offers_to_continue_saved_progress = ok(u => u.screen !== 'title' || u.loading ||
  (u.savedCh ? /Continue|Replay/.test(u.playLabel) && u.playSub.startsWith(`Chapter ${u.savedCh} `) : u.playLabel === 'Enter the dungeon'));
export const no_text_in_the_middle_of_play = playing(u => u.loading || u.midText === '');
export const dialogue_sits_on_the_bottom_edge = playing(u => u.mode !== 'talk' || u.talkLow);
