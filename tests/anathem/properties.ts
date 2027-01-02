import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const on = (mode: string, f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.playing || ui.current.screen !== 'play' || ui.current.mode !== mode || f(ui.current));
const PHASES = ['intro', 'study', 'brief', 'praxis', 'choose', 'dialog', 'outro', 'done'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === (u.screen === 'title' ? 'title' : 'pausemenu')) && u.hud === (u.screen !== 'title'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const only_the_journal_opens_over_play = ok(u => u.screen !== 'play' || !u.dialog || u.dialog === 'dlg-codex');
export const every_chapter_is_offered = ok(u => u.dialog !== 'dlg-chapters' || u.chapters === 61);
export const insight_stays_bounded = ok(u => !u.playing || !u.hud || (u.ins >= 0 && u.ins <= 3 && u.pips === u.ins && u.powers === (u.f ? 2 : 1)));
export const chapter_state_is_valid = on('chapter', u => PHASES.includes(u.ph) && u.ch >= 0 && u.ch < 61 && u.read >= 0 && u.read <= u.n && u.n >= 4 && u.title.length > 0);
export const score_never_negative = on('chapter', u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score + 1);
export const study_precedes_everything_else = on('chapter', u => ['intro', 'study'].includes(u.ph) || u.read === u.n);
export const no_tendency_before_the_turn = on('chapter', u => u.ch >= 33 || u.f === 0);
export const reader_only_while_studying = on('chapter', u => !u.reader || (u.ph === 'study' && u.rtext.length > 20));
export const cards_match_the_phase = on('chapter', u => !u.card || ['intro', 'brief', 'choose', 'outro', 'done'].includes(u.ph));
export const board_only_in_praxis = on('chapter', u => !u.board || u.ph === 'praxis');
export const questions_offer_three_answers = on('chapter', u => u.ph !== 'dialog' || !u.ask || (u.options === 3 && u.correct === (u.answered ? 1 : 0) && u.why === u.answered));
export const result_only_at_the_end = on('chapter', u => (u.ph === 'done') === (u.result >= 0) && (u.ph !== 'done' || (u.result === u.score && u.grade >= 1 && u.grade <= 3)));
export const arena_state_is_valid = on('arena', u => ['gather', 'study', 'ask', 'reveal', 'result'].includes(u.ph) && u.players >= 1 && u.players <= 8 && u.rows === u.players && (u.f === 1 || u.f === 2) && u.score >= 0);
export const arena_questions_only_in_dialog = on('arena', u => !u.ask || u.ph === 'ask' || u.ph === 'reveal');
export const silence_on_the_title = ok(u => u.screen !== 'title' || !u.voice);
export const subtitles_carry_a_spoken_line = ok(u => !u.hud || !u.subs || (u.subtext.length > 0 && u.subsInside && u.lit === 0));
export const one_passage_is_lit_at_a_time = ok(u => u.lit <= 1);
export const voices_belong_to_this_chapter = on('chapter', u => !/^c\d+\.[eiobsl]/.test(u.voice) || u.voice.startsWith(`c${u.ch}.`));
export const unfinished_chapter_is_saved = on('chapter', u => u.auto || u.ph === 'intro' || u.ph === 'done' || (u.ph === 'study' && u.read === 0) || u.saved === `${u.ch}:${u.read}`);
export const finished_chapter_leaves_no_checkpoint = on('chapter', u => u.ph !== 'done' || u.saved === '');
export const saved_place_is_offered_on_the_title = ok(u => u.screen !== 'title' || !u.saved || u.play.startsWith('Continue'));
export const words_keep_to_the_edges = ok(u => u.screen !== 'play' || !u.playing || u.astray === '');
export const quality_is_a_known_tier = ok(u => ['min', 'low', 'medium', 'high', 'ultra'].includes(u.quality));
export const depth_of_field_setting_is_shown_truly = ok(u => u.dialog !== 'dlg-settings' || (u.lens >= 0 && u.lens <= 1));
