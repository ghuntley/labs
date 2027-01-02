import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.live || !ui.current.hud || f(ui.current));
const story = (f: (u: U) => boolean) => playing(u => u.mode !== 'story' || f(u));
const war = (f: (u: U) => boolean) => playing(u => u.mode !== 'war' || f(u));
const PANEL: Record<string, string> = { title: 'title', chapters: 'chaptermenu', warmenu: 'warmenu', journal: 'journalmenu', paused: 'pausemenu', result: 'result' };
const TASKS = ['', 'talk', 'wait', 'until', 'go', 'collect', 'use', 'shoot', 'look', 'hook', 'fight', 'hold', 'work', 'ride', 'spin', 'away'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) &&
  u.hud === (u.screen === 'play' || u.screen === 'paused') && (!u.touch || u.screen === 'play'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const every_chapter_is_offered = ok(u => u.screen !== 'chapters' || u.chapters === 23);
export const journal_lists_records = ok(u => u.screen !== 'journal' || u.entries > 20);
export const one_choice_in_each_skirmish_group = ok(u => u.screen !== 'warmenu' || u.picked.every(n => n === 1));
export const settings_cover_voice_and_rendering = ok(u => u.dialog !== 'dlg-settings' || (u.voiceVol >= 0 && u.voiceVol <= 1 && u.relief));
export const score_is_whole_and_shown = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore === u.score);
export const gauges_stay_bounded = playing(u => u.hp >= 0 && u.hp <= 1000 && u.bars.every(v => v >= 0 && v <= 1));
export const play_has_an_objective = playing(u => u.goal.length > 0 && u.kicker.length > 0);
export const one_weapon_in_hand = playing(u => u.armed === (u.arms ? 1 : 0));
export const subtitles_have_words = playing(u => !u.sub || u.line.length > 0);
export const text_stays_at_the_edges = playing(u => u.stray.length === 0);
export const story_position_is_valid = story(u => u.ch >= 0 && u.ch < 23 && u.beat >= 0 && u.beat < 16 && ['play', 'end', 'dead'].includes(u.state) && TASKS.includes(u.task) &&
  u.kicker.startsWith(u.ch ? `Chapter ${u.ch} ` : 'Prologue') && !u.scorebar && !u.net);
export const progress_counter_is_sane = story(u => {
  if (!u.count) return true;
  const m = /^(\d+) \/ (\d+)$/.exec(u.count); return m ? +m[1] <= +m[2] : /^\d+s$/.test(u.count);
});
export const place_is_saved_while_playing = story(u => !u.save || u.loading || (u.save.ch === u.ch && u.save.beat === u.beat));
export const skirmish_score_is_bounded = war(u => u.scorebar && !u.boss && u.riders === 10 && u.s0 >= 0 && u.s0 <= 3 && u.s1 >= 0 && u.s1 <= 3 && /^\d+:\d\d$/.test(u.clock) && (u.loading || u.net.length > 0));
export const pause_menu_suits_the_mode = ok(u => u.screen !== 'paused' || (u.mode === 'story' ? u.storyOpts && !u.warOpts : u.warOpts && !u.storyOpts && u.board === 12));
export const result_reports_a_score = ok(u => u.screen !== 'result' || (Number.isInteger(u.final) && u.final >= 0 && u.final <= 99999 && u.rgo.length > 0 && (u.mode === 'story' ? u.rkicker.endsWith('complete') : /\d – \d$/.test(u.rkicker))));
export const continue_is_offered_after_progress = ok(u => u.screen !== 'title' || !u.save || !(u.save.ch || u.save.beat || u.save.done) || u.playLabel === 'Continue');
