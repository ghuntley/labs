import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const play = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.playing || !ui.current.hud || ui.current.loading || ui.current.screen !== 'play' || f(ui.current));
const BOX: Record<string, string> = { talk: 'talk', choose: 'ask', quiz: 'ask', chapter: 'card', game: 'arcade', panel: 'panel' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === (u.screen === 'title' ? 'title' : 'pausemenu')) &&
  u.hud === (u.screen !== 'title'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const health_stays_bounded = play(u => u.hp >= 0 && u.hp <= u.maxhp && u.shownHp.replaceAll(',', '') === `${u.hp} / ${u.maxhp}`);
export const level_and_wallet_are_valid = play(u => u.lvl >= 1 && u.lvl <= 99 && u.shownLvl === u.lvl && u.cr >= 0 && u.score >= 0);
export const story_position_is_valid = play(u => u.ch >= 0 && u.ch <= 40 && u.done >= u.ch && u.done <= 40 && u.st >= 0 && u.st < 40 && u.quest.length > 0);
export const hero_stays_in_the_world = play(u => Number.isFinite(u.x) && Number.isFinite(u.z) && Math.abs(u.x) < 700 && Math.abs(u.z) < 700);
export const one_overlay_matches_the_modal = play(u => (u.modal ? u.open.length === 1 && u.open[0] === BOX[u.modal] : u.open.length === 0));
export const dialogue_always_has_a_line = play(u => u.modal !== 'talk' || (u.line.length > 0 && u.who.length > 0));
export const questions_always_have_answers = play(u => !(u.modal === 'choose' || u.modal === 'quiz') || (u.ask.length > 0 && u.opts >= 2));
export const chapter_card_follows_completion = play(u => u.modal !== 'chapter' || (u.card >= 0 && u.card < u.done));
export const visits_are_labelled_and_skip_ahead = play(u => (u.visit ? u.ch > 0 && (u.chapterTag.startsWith('Visit') || u.chapterTag === 'Free roam') : !u.chapterTag.startsWith('Visit')));
export const pause_menu_never_promises_to_save_a_visit = ok(u => u.screen !== 'paused' || (u.visit ? u.quitLabel === 'Leave visit' && u.pauseNote.includes('untouched') : u.quitLabel === 'Save and quit'));
export const panels_are_never_empty = play(u => u.modal !== 'panel' || u.panelRows > 0);
export const arcade_phase_is_known = play(u => u.modal !== 'game' || ['intro', 'play', 'end'].includes(u.phase));
export const peers_fit_one_instance = play(u => u.peers <= 7);
export const text_stays_out_of_the_middle = play(u => u.centred.length === 0);
