import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.hud || f(ui.current));
const KINDS = ['talk', 'field', 'calc', 'build', 'proc', 'drive', 'scan', 'code', 'fly'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === (u.screen === 'title' ? 'title' : 'pausemenu')) &&
  u.hud === (u.screen !== 'title'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const graphics_settings_stay_valid = ok(u => ['min', 'low', 'medium', 'high', 'ultra'].includes(u.quality) && u.dof >= 0 && u.dof <= 1);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const every_chapter_is_offered = ok(u => u.dialog !== 'dlg-chapters' || u.chapterCount === 26);
export const scene_is_identified = playing(u => KINDS.includes(u.kind) && u.ch >= 1 && u.ch <= 26 && u.beat.startsWith(u.ch + '.') && u.title.length > 0 && u.where.length > 0);
export const score_is_bounded_and_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.score <= 9999 && (u.shownScore <= u.score || u.score === 0));
export const gauges_stay_in_range = playing(u => u.gauge >= 0 && u.gauge <= 100 && u.prog >= 0 && u.prog <= 100);
export const cards_and_play_exclude_each_other = playing(u => (u.phase === 'play' ? !u.card : u.phase === 'card' ? u.card && u.cardTitle.length > 0 : true));
export const no_hud_text_in_the_middle = playing(u => u.centred === 0 && u.labelled === 0);
export const panels_and_cards_hug_an_edge = playing(u => u.adrift === 0);
export const panel_scenes_have_a_panel = playing(u => u.phase !== 'play' || ['field', 'drive'].includes(u.kind) || u.panes > 0);
export const silence_on_the_title = ok(u => u.screen !== 'title' || u.voice === '');
export const voice_belongs_to_this_scene = playing(u => u.voice === '' || u.phase === 'loading' || u.dialog === 'dlg-log' || u.screen === 'paused' || u.voice === 'finale' || u.voice === u.ch + '/s' || u.voice.startsWith(u.beat + '/'));
export const highlight_follows_the_voice = playing(u => u.sayingIds.every(id => id === u.voice));
export const spoken_lines_name_a_speaker = playing(u => (u.voice === '') === (u.speaker === ''));
export const dialogue_shows_what_is_spoken = playing(u => u.phase !== 'play' || u.kind !== 'talk' || u.dialog === 'dlg-log' || u.voice === '' || u.line === '' || u.line === u.voice);
export const voiced_subtitles_have_text = playing(u => !u.subVoiced || u.phase !== 'play' || u.voice === '' || u.sub.length > 0 || !['field', 'drive', 'proc'].includes(u.kind));
