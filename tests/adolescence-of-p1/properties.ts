import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.live || !ui.current.hud || f(ui.current));
const MODES = ['say', 'cue', 'walk', 'play', 'ask', 'failed', 'end', 'coop'];
const BOARDS = ['tumbler', 'trace', 'console', 'switch', 'lattice', 'beads'];
const GOALS = ['', 'walk', 'sneak', 'core', 'net', 'brawl', 'coop', ...BOARDS];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === (u.screen === 'title' ? 'title' : 'pausemenu')) &&
  u.hud === (u.screen !== 'title'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const no_board_over_the_menu = ok(u => u.screen !== 'title' || !u.board);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const every_chapter_is_offered = ok(u => u.dialog !== 'dlg-ch' || u.chapters === 38);
export const score_is_never_negative = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore >= 0);
export const progress_stays_bounded = playing(u => u.prog >= 0 && u.prog <= 100 && GOALS.includes(u.goalKind));
export const story_position_is_valid = playing(u => MODES.includes(u.mode) && u.sc >= 0 && u.sc < 16 &&
  (u.mode === 'coop' ? u.ch === -1 && u.chap.startsWith('The System') : u.ch >= 0 && u.ch < 38 && u.chap.startsWith(u.ch === 37 ? 'Epilogue' : `Chapter ${u.ch + 1} `)));
export const overlay_matches_mode = playing(u => {
  const want = ({ say: 'talk', ask: 'choice', failed: 'failed', end: 'endc' } as Record<string, string>)[u.mode];
  return want ? u.overlays.length === 1 && u.overlays[0] === want : u.overlays.length === 0;
});
export const dialogue_has_words = playing(u => (u.mode !== 'say' || u.line.length > 0) && (u.mode !== 'ask' || u.options >= 2));
export const play_has_an_objective = playing(u => !['play', 'walk', 'coop'].includes(u.mode) || (u.goal.length > 0 && u.goalKind.length > 0));
export const prompts_only_while_exploring = playing(u => !u.prompt || u.mode === 'walk');
export const progress_bar_only_in_challenges = playing(u => u.barShown === (u.mode === 'play' || u.mode === 'coop'));
export const boards_show_only_for_puzzles = playing(u => u.board === BOARDS.includes(u.goalKind));
export const suspicion_shows_on_the_map = playing(u => u.goalKind !== 'net' || u.mode !== 'play' || u.gauges > 0);
export const chapter_end_reports_its_score = playing(u => u.mode !== 'end' || (u.final === u.score && (u.endk === `Chapter ${u.ch + 1} complete` || u.ch === 37)));
export const coop_map_is_bounded = playing(u => u.mode !== 'coop' || (u.crew <= 8 && u.held >= 0 && u.held <= 24));
export const voice_state_is_valid = playing(u => u.mode === 'coop' || (['idle', 'play'].includes(u.voice) && u.voiced >= 0));
export const chapter_voices_load = playing(u => u.vpack !== 'failed');
export const subtitles_hide_only_behind_a_voice = playing(u => u.mode !== 'say' || !u.subHidden || u.vpack === 'ready' || u.vpack === 'loading');
export const voice_volume_is_offered = ok(u => u.dialog !== 'dlg-settings' || (u.voiceVol >= 0 && u.voiceVol <= 1));
export const no_voice_after_the_chapter = playing(u => u.mode !== 'end' || u.voice === 'idle');
export const place_is_saved_while_playing = playing(u => u.mode === 'coop' || !u.mark || (u.mark[0] >= 0 && u.mark[0] < 38 && u.mark[2] >= 0 && u.mark[2] < 256 && u.mark[3] >= 0 && u.mark[3] < 256 && (u.mode !== 'say' || u.loading || (u.mark[0] === u.ch && u.mark[1] === u.sc))));
export const text_stays_at_the_edges = playing(u => u.stray.length === 0);
