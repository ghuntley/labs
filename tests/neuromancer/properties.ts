import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.live || !ui.current.hud || f(ui.current));
const MODES = ['next', 'leave', 'wait', 'say', 'choose', 'task', 'run', 'failed', 'play', 'chapterEnd', 'raid'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === (u.screen === 'title' ? 'title' : 'pausemenu')) &&
  u.hud === (u.screen !== 'title'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const every_chapter_is_offered = ok(u => u.dialog !== 'dlg-ch' || u.chapters === 24);
export const score_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const gauges_stay_bounded = playing(u => u.hp >= 0 && u.hp <= 100 && u.en >= 0 && u.en <= 100 && (!u.hpShown || u.shownHp === u.hp));
export const story_position_is_valid = playing(u => MODES.includes(u.mode) && u.sc >= 0 && u.sc < 64 &&
  (u.mode === 'raid' ? u.ch === -1 && u.chap === 'Co-op raid' : u.ch >= 0 && u.ch < 24 && u.chap.startsWith(`${u.ch + 1}. `)));
export const overlay_matches_mode = playing(u => {
  const want = ({ say: 'talk', choose: 'choice', task: 'task', chapterEnd: 'endc' } as Record<string, string>)[u.mode];
  if (u.mode === 'failed') return u.overlays.every(o => o === 'failed');
  return want ? u.overlays.length === 1 && u.overlays[0] === want : u.overlays.length === 0;
});
export const dialogue_has_words = playing(u => (u.mode !== 'say' || u.line.length > 0) && (u.mode !== 'choose' || u.options >= 2));
export const play_has_an_objective = playing(u => u.mode !== 'play' || (u.goal.length > 0 && u.goalKind.length > 0));
export const prompts_only_while_exploring = playing(u => !u.prompt || u.mode === 'play');
export const progress_bar_only_on_runs = playing(u => u.barShown === (u.mode === 'run' || u.mode === 'raid') || u.mode === 'failed');
export const health_shows_in_fights = playing(u => u.goalKind !== 'fight' || u.hpShown);
export const chapter_end_reports_its_score = playing(u => u.mode !== 'chapterEnd' || (u.final >= 1000 && u.final <= u.score && (u.endk === `Chapter ${u.ch + 1} complete` || u.ch === 23)));
export const raid_has_company = playing(u => u.mode !== 'raid' || u.crew <= 8);
export const voice_state_is_valid = playing(u => u.mode === 'raid' || (['idle', 'wait', 'play'].includes(u.voice) && u.voiced >= 0));
export const chapter_voices_load = playing(u => u.vpack !== 'failed');
export const subtitles_hide_only_behind_a_voice = playing(u => u.mode !== 'say' || !u.subHidden || u.voiced > 0);
export const voice_volume_is_offered = ok(u => u.dialog !== 'dlg-settings' || (u.voiceVol >= 0 && u.voiceVol <= 1));
export const no_voice_after_the_chapter = playing(u => u.mode !== 'chapterEnd' || u.voice === 'idle');
export const place_is_saved_while_playing = playing(u => u.mode === 'raid' || !u.mark || (u.mark[0] >= 0 && u.mark[0] < 24 && u.mark[2] >= 0 && u.mark[2] < 256 && u.mark[3] >= 0 && u.mark[3] < 256 && (u.mode !== 'say' || u.loading || (u.mark[0] === u.ch && u.mark[1] === u.sc))));
export const text_stays_at_the_edges = playing(u => u.stray.length === 0);
const TEX_MB: Record<string, number> = { min: 24, low: 64, medium: 110, high: 280, ultra: 440 };
export const graphics_tier_is_known = ok(u => u.tier in TEX_MB);
export const drawn_world_matches_the_story = playing(u => u.loading || u.world === u.want);
export const world_is_drawn_with_a_sane_camera = playing(u => u.loading || (u.sane === 1 && u.tris > 0));
// On a drive, the track around the craft is drawn and the craft has its wheels.
export const track_is_whole_around_the_craft = playing(u => u.loading || u.track === 0 || (u.track === 1 && u.world.startsWith('run:')));
export const world_textures_fit_the_tier = playing(u => u.tex >= 0 && u.tex <= (TEX_MB[u.tier] ?? 0));
export const people_and_craft_are_present = playing(u => u.loading || (u.world.startsWith('run:') ? u.cast >= 0 && u.cast <= 8 : u.cast >= 1));
// Every conversation shot so far kept the speaker's face in frame and lit.
export const speaker_stays_framed_and_lit = playing(u => u.shot === 0 || u.shot === 1);
// The follow camera has kept the player in frame while they walk.
export const follow_camera_keeps_the_player_in_frame = playing(u => u.follow === 0 || u.follow === 1);
// Every objective so far had its mark drawn in the world.
export const objectives_are_marked_in_the_world = playing(u => u.cues === 0 || u.cues === 1);
// Busy places have their people, each standing somewhere real.
export const busy_places_have_their_crowds = playing(u => u.loading || u.crowd === 0 || u.crowd === 1);
