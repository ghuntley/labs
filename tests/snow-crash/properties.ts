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
export const interface_matches_the_scene = playing(u => u.talk === (u.mode === 'talk' || u.mode === 'research' || u.coda) && u.puzzle === (u.mode === 'puzzle'));
export const leftover_lines_follow_a_won_action_scene = playing(u => !u.coda || (u.state === 'won' && u.mode !== 'talk' && u.mode !== 'research' && u.line.length > 0 && u.skip === 'Move on'));
export const wandering_follows_a_finished_walk = playing(u => !u.roam || (u.mode === 'explore' && u.prog === 100 && !u.coda && u.state !== 'lost'));
export const one_voiced_caption_at_a_time = playing(u => !u.voiced || !(u.sub && u.card));
export const spoken_line_is_a_line_number = playing(u => u.voice === '' || (Number.isInteger(Number(u.voice)) && Number(u.voice) >= 0));
export const races_are_not_narrated = playing(u => u.ch !== 0 || !u.voiced);
export const voice_volume_is_offered_in_settings = ok(u => u.dialog !== 'dlg-settings' || (u.volume !== null && Number(u.volume) >= 0 && Number(u.volume) <= 1));
export const depth_of_field_is_offered_in_settings = ok(u => u.dialog !== 'dlg-settings' || (u.dof !== null && Number(u.dof) >= 0 && Number(u.dof) <= 1));
export const quality_level_is_known = ok(u => ['min', 'low', 'medium', 'high', 'ultra'].includes(u.quality));
export const dialogue_has_text = playing(u => u.mode !== 'talk' || u.line.length > 0);
export const race_board_lists_the_player_once = playing(u => u.ch !== 0 || u.rows === 0 || (u.mine === 1 && u.rows <= 8));
export const results_only_after_the_scene = playing(u => !u.debrief || (u.won ? u.state === 'won' : u.state === 'lost' && u.stats === 0));
export const saved_progress_offers_continue = ok(u => !u.saving || u.screen !== 'title' || !u.mark || (u.label === 'Continue' && u.at === u.mark.at));
export const the_scene_in_play_is_saved = playing(u => !u.saving || u.ch === 0 || u.debrief || u.state !== 'play' || u.roam || u.mark?.at === `${u.ch}.${u.beat}`);
export const the_line_reached_is_saved = playing(u => !u.saving || u.mode !== 'talk' || u.state !== 'play' || !u.info || u.mark?.i === Number(u.info.split('/')[0]) - 1);
export const no_text_in_the_middle_of_play = playing(u => u.debrief || u.centred === 0);
export const sword_streaks_stay_on_their_blades = playing(u => u.stray < 0.01);
