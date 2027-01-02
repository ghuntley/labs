import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.live || !ui.current.hud || f(ui.current));
const MODES = ['wait', 'talk', 'choose', 'task', 'walk', 'fight', 'fly', 'down', 'end'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === (u.screen === 'title' ? 'title' : 'pausemenu')) &&
  u.hud === (u.screen !== 'title'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const every_chapter_is_offered = ok(u => u.dialog !== 'dlg-ch' || u.chapters === 22);
export const score_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const health_and_ammo_stay_bounded = playing(u => u.hp >= 0 && u.hp <= 100 && u.ammo >= 0 && u.ammo <= 60 && u.foes >= 0 && u.foes <= 20 && (!u.hpShown || u.shownHp === u.hp));
export const story_position_is_valid = playing(u => MODES.includes(u.mode) && u.sc >= 0 && u.sc < 8 &&
  (u.goalKind === 'sweep' ? u.ch === 0 : u.ch >= 1 && u.ch <= 22 && u.chap.startsWith(`${u.ch}. `)));
export const overlay_matches_mode = playing(u => {
  const want = ({ talk: 'talk', choose: 'choice', task: 'task', end: 'endc' } as Record<string, string>)[u.mode];
  if (u.mode === 'down') return u.overlays.every(o => o === 'failed');
  return want ? u.overlays.length === 1 && u.overlays[0] === want : u.overlays.length === 0;
});
export const dialogue_has_words = playing(u => (u.mode !== 'talk' || u.line.length > 0) && (u.mode !== 'choose' || u.options >= 2));
export const play_has_an_objective = playing(u => !['walk', 'fight', 'fly', 'task'].includes(u.mode) || (u.goal.length > 0 && u.goalKind.length > 0));
export const prompts_only_while_exploring = playing(u => !u.prompt || u.mode === 'walk');
export const progress_bar_only_in_flight = playing(u => u.barShown === (u.mode === 'fly'));
export const fights_show_health_and_arms = playing(u => (u.mode !== 'fight' || (u.hpShown && u.armsShown)) && (!u.armsShown || u.goalKind === 'fight' || u.goalKind === 'sweep'));
export const apparatus_only_during_tests = playing(u => !u.vk || u.goalKind === 'test');
export const chapter_end_reports_its_score = playing(u => u.mode !== 'end' || (u.final >= 500 && u.final === u.score && (u.endk === `Chapter ${u.ch} complete` || u.ch === 22)));
export const sweep_has_company = playing(u => u.crew <= 6);
export const voice_state_is_valid = playing(u => ['idle', 'wait', 'play'].includes(u.voice) && u.voiced >= 0);
export const chapter_voices_load = playing(u => u.vpack !== 'failed');
export const subtitles_hide_only_behind_a_voice = playing(u => u.mode !== 'talk' || !u.subHidden || u.voiced > 0 || u.voice === 'wait');
export const voice_volume_is_offered = ok(u => u.dialog !== 'dlg-settings' || (u.voiceVol >= 0 && u.voiceVol <= 1));
export const no_voice_after_the_chapter = playing(u => u.mode !== 'end' || u.voice === 'idle');
export const place_is_saved_while_playing = playing(u => u.goalKind === 'sweep' || !u.mark || (u.mark[0] >= 1 && u.mark[0] <= 22 && u.mark[2] >= 0 && u.mark[2] < 512 && (u.mode !== 'talk' || u.loading || (u.mark[0] === u.ch && u.mark[1] >= u.sc))));
export const text_stays_at_the_edges = playing(u => u.stray.length === 0);
export const fallen_bodies_stay_whole_and_near = playing(u => u.fallen >= 0 && u.fallen <= 40 && u.astray === 0);
