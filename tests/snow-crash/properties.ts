import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.playing || !ui.current.hud || ui.current.loading || f(ui.current));
const MODES = ['drive', 'skate', 'boat', 'fly', 'explore', 'hound', 'duel', 'shoot', 'talk', 'research', 'puzzle'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === (u.screen === 'title' ? 'title' : 'pausemenu') && u.hud === (u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const chapter_list_holds_the_whole_book = ok(u => u.dialog !== 'dlg-chapters' || u.chapters === 71);
export const score_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const health_and_meters_stay_bounded = playing(u => u.hp >= 0 && u.hp <= 100 && u.prog >= 0 && u.prog <= 100 && u.meters.every(m => m >= 0 && m <= 100));
export const scene_is_identified = playing(u => MODES.includes(u.mode) && u.objective.length > 0 &&
  (u.ch === 0 ? u.chap.startsWith('Street Run') : u.ch >= 1 && u.ch <= 71 && u.chap.startsWith(`${u.ch}.${u.beat + 1} · `)));
export const interface_matches_the_scene = playing(u => u.talk === (u.mode === 'talk' || u.mode === 'research') && u.puzzle === (u.mode === 'puzzle'));
export const dialogue_has_text = playing(u => u.mode !== 'talk' || u.line.length > 0);
export const race_board_lists_the_player_once = playing(u => u.ch !== 0 || u.rows === 0 || (u.mine === 1 && u.rows <= 8));
export const results_only_after_the_scene = playing(u => !u.debrief || (u.won ? u.state === 'won' : u.state === 'lost' && u.stats === 0));
