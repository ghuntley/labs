import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.playing || !ui.current.hud || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', paused: 'pausemenu', results: 'results' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
// The task log opens straight from play (no panel) or over the pause menu.
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' || (u.screen === 'paused' && u.dialog === 'dlg-log' && u.panels.length === 0) ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) &&
  u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const text_keeps_to_the_edges = playing(u => u.central === 0);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const chapter_list_is_complete = ok(u => u.dialog !== 'dlg-chapters' || (u.chapters === 36 && u.open >= 1 && u.open >= u.graded));
export const progress_stays_inside_the_chapter = playing(u => u.ch >= 0 && u.ch < 36 && u.step >= 0 && u.step <= u.steps);
export const score_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.score <= 200000 && u.shownScore <= u.score);
export const chassis_and_records_stay_bounded = playing(u => u.hp >= 0 && u.hp <= 100 && u.recs >= 0 && u.recs <= 4 && u.shownRecs.includes(`${u.recs}/4`));
export const one_kind_of_attention_at_a_time = playing(u =>
  u.ask === (u.mode === 'ask') && u.down === (u.mode === 'down') && u.chore === (u.mode === 'chore') &&
  (u.mode !== 'talk' || u.sub) && !(u.ask && u.sub) && (!u.prompt || u.mode === 'free'));
export const subtitles_and_questions_have_text = playing(u => (!u.sub || u.line.length > 0) && (!u.ask || (u.question.length > 0 && u.opts > 0)));
export const rota_matches_its_roster = playing(u => !u.netState || (u.aid >= 0 && u.aid <= 100 && u.rows === u.others && u.others <= 5 && (u.netState !== 'off' || u.others === 2)));
export const results_show_a_grade = ok(u => u.screen !== 'results' || (/^[SABCD]$/.test(u.grade) && u.final >= 0 && u.stats >= 2));
