import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || ui.current.loading || !ui.current.seen || f(ui.current));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === (u.screen === 'title' ? 'title' : 'pausemenu')) &&
  u.hud === (u.screen !== 'title'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const one_filter_is_selected = ok(u => !['dlg-chapters', 'dlg-ops'].includes(u.dialog) || u.pressed === 1);
export const panels_match_the_mode = playing(u =>
  u.talk === (u.mode === 'talk') && !(u.card && u.desk) && (!u.desk || (u.mode === 'mission' && ['desk', 'tunnel'].includes(u.view))) &&
  (u.mode !== 'mission' || !['desk', 'tunnel'].includes(u.view) || u.desk || u.card));
export const place_in_the_book_is_valid = playing(u => !u.inChapter || (u.ch >= 0 && u.ch < 104 && u.step >= 0 && u.step <= u.steps && (u.step < u.steps || u.mode === 'done')));
export const reading_matches_the_step = playing(u => !u.talk || (u.talkStep === u.step && u.talkTitle.length > 0 && /^p\. \d+$/.test(u.talkPage)));
export const score_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const mission_state_is_bounded = playing(u => !u.active || (u.prog >= 0 && u.prog <= 1 && ['play', 'won', 'lost'].includes(u.status) && u.hp <= 100 && u.kind.includes(':')));
export const desk_missions_have_content = playing(u => !u.desk || (u.deskTitle.length > 0 && u.deskKids > 0));
export const world_missions_have_an_objective = playing(u => !u.active || u.desk || u.card || u.objective.length > 0);
export const cards_match_their_outcome = playing(u => !u.card || (u.cardButtons > 0 && u.cardScore >= 0 &&
  (u.cardKind !== 'won' || (u.stars >= 1 && u.stars <= 3 && u.cardScore >= 100)) &&
  (u.cardKind !== 'chapter' || (u.mode === 'done' && u.stars >= 0 && u.stars <= 3 && u.cleared > 0)) &&
  (u.cardKind !== 'brief' || u.mode === 'brief')));
export const companions_stay_bounded = playing(u => u.peers >= 0 && u.peers <= 7 && u.near <= 7 && u.intel >= 0 && u.intel <= 5 && u.banked <= 8);
export const one_voice_at_a_time = ok(u => u.nowLines <= 1 && (u.screen !== 'title' || u.loading || !u.voice));
export const spoken_line_matches_its_subtitle = playing(u => !u.talk || !u.nowWho || (u.nowWho === u.voice && u.speaker === (u.nowWho === 'narr' ? 'Narrator' : u.nowName)));
export const passages_have_text = playing(u => !u.talk || u.talkTitle === 'A question' || u.lines > 0);
export const captions_are_never_empty = ok(u => !u.subs || u.subsText.length > 0);
export const saved_place_is_valid = ok(u => u.savedCh >= 0 && u.savedCh < 104 && u.savedStep >= 0 && u.savedStep < 64);
export const title_offers_to_continue = ok(u => u.screen !== 'title' || u.loading || (u.savedCh === 0 && u.savedStep === 0) || u.play.startsWith('Continue'));
export const place_is_saved_as_you_read = playing(u => !u.talk || (u.savedCh === u.ch && u.savedStep >= u.step && u.savedStep < u.steps));
export const text_stays_at_the_edges = playing(u => u.astray.length === 0);
export const cards_dock_at_an_edge = playing(u => u.docked);
export const world_markers_carry_no_text = ok(u => u.markers === '');
export const touch_extras_match_the_mode = playing(u => u.kit.every(k => (k === 'kping' ? u.mode === 'dig' : k === 'kwind' ? u.mode === 'mission' && u.intel > 0 : ['mission', 'dig'].includes(u.mode))));
export const every_shader_compiles = ok(u => u.shaders === 'ok');
export const passes_match_the_quality_tier = ok(u => ['min', 'low', 'medium', 'high', 'ultra'].includes(u.quality) &&
  (u.quality === 'min' ? u.passes === 'direct' : ['ao', 'contact', 'vol', 'dof', 'bloom'].every(p => u.passes.split(' ').includes(p))));
export const depth_of_field_setting_is_bounded = ok(u => u.dof >= 0 && u.dof <= 1);
export const every_character_loads = playing(u => u.lost === 0);
export const one_face_speaks_at_a_time = playing(u => u.mouths <= 1);
export const lens_stays_sane = playing(u => !u.fov || (u.fov >= 25 && u.fov <= 100));
export const exposure_is_metered = ok(u => u.quality === 'min' || u.passes.includes('meter'));
export const light_is_baked_above_the_lowest_tier = ok(u => u.quality === 'min' ? !u.passes.includes('field') : u.passes.includes('field'));
