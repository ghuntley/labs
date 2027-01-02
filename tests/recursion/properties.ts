import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.live || !ui.current.hud || ui.current.mode === 'load' || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', paused: 'pausemenu', result: 'result' };
const ASKING = ['deduce', 'sort'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === PANEL[u.screen]) && u.hud === (u.screen === 'play'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_sheet_over_live_play = ok(u => u.screen !== 'play' || (!u.sheet && !u.dialog));
export const every_chapter_is_offered = ok(u => u.sheet !== 'chapters' || u.chapters === 23);
export const voice_volume_is_offered = ok(u => u.sheet !== 'settings' || (u.voiceVol >= 0 && u.voiceVol <= 1));
export const score_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const story_position_is_valid = playing(u => ['say', 'choose', 'explore', 'game', 'case'].includes(u.mode) && u.sc >= 0 && u.sc < 32 &&
  (u.mode === 'case' ? u.ch === 0 && u.chap === 'Echoes' : u.ch >= 1 && u.ch <= 23 && u.chap.startsWith(`${u.ch}. `)));
export const transitions_clear_the_controls = always(() => !ui.current.ready || ui.current.mode !== 'load' || !(ui.current.sub || ui.current.ask || ui.current.skip || ui.current.prompt || ui.current.gauge));
export const dialogue_has_words_and_a_way_on = playing(u => (u.mode !== 'say' || (u.sub && u.line.length > 0)) && (u.mode === 'say' ? u.skip : !u.skip || u.mode === 'game'));
export const questions_offer_answers = playing(u => (u.mode !== 'choose' || u.ask) && (!u.ask || (u.options >= 2 && u.options <= 4)) &&
  (!u.ask || u.mode === 'choose' || u.mode === 'case' || ASKING.includes(u.kind)));
export const play_has_an_objective = playing(u => u.goalShown === ['explore', 'game', 'case'].includes(u.mode) && (!u.goalShown || u.goal.length > 0));
export const prompts_only_while_exploring = playing(u => (!u.prompt && !u.echoBtn) || u.mode === 'explore' || u.mode === 'case');
export const gauges_match_the_challenge = playing(u => (!u.gauge || u.kind === 'hold') && (!u.meter || u.mode === 'case' || (u.mode === 'game' && !ASKING.includes(u.kind))) && u.prog >= 0 && u.prog <= 100);
export const case_has_company = playing(u => u.mode !== 'case' || (u.crew <= 8 && u.prog <= 3));
export const chapter_end_reports_its_score = ok(u => u.screen !== 'result' || (u.final >= 0 && u.final <= u.score && (u.resk === `Chapter ${u.ch} complete` || u.ch === 23)));
export const voice_state_is_valid = playing(u => ['idle', 'wait', 'play'].includes(u.voice) && u.voiced >= 0);
export const chapter_voices_load = playing(u => u.vpack !== 'failed');
export const subtitles_hide_only_behind_a_voice = playing(u => !u.sub || !u.subHidden || u.vpack === 'ready');
export const place_is_saved_while_playing = playing(u => u.mode === 'case' || !u.mark || (u.mark[0] >= 0 && u.mark[0] <= 23 && u.mark[3] >= 0 && u.mark[3] < 256 && (u.mode !== 'say' || u.loading || u.mark[0] === u.ch)));
export const text_stays_at_the_edges = playing(u => u.stray.length === 0);
