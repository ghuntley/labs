import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || ui.current.loading || !ui.current.live || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', paused: 'pausemenu', result: 'result', app: 'app' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (PANEL[u.screen] ? u.panels.length === 1 && u.panels[0] === PANEL[u.screen] : u.panels.length === 0) && u.hud === (u.screen !== 'title' && u.screen !== 'app'));
export const overlay_matches_state = ok(u => u.launcher === (u.overlay === 'launcher') && u.modal === (u.overlay === 'modal'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_broken_numbers = ok(u => !u.garbage);
export const seals_and_points_agree = ok(u => u.seals >= 0 && u.seals <= 50 && u.shownSeals === `◆ ${u.seals}/50` && u.points >= u.seals * 110 && u.points <= 50 * 10 + u.seals * 200);
export const an_open_app_has_content = ok(u => (u.screen === 'app') === !!u.app && (!u.app || (u.appKids > 0 && u.appTitle.length > 0)));
export const the_hub_is_the_temple = ok(u => u.screen !== 'hub' || u.loading || (u.prog === 'hub' && u.title === 'The Temple'));
export const a_game_is_named = playing(u => !!u.prog && u.prog !== 'hub' && u.title.length > 0);
export const score_and_progress_stay_bounded = playing(u => Number.isFinite(u.score) && u.score >= 0 && u.progress >= -1e-6 && u.progress <= 1 + 1e-6 && ['play', 'won', 'lost'].includes(u.state));
export const health_stays_bounded = playing(u => u.hp >= 0 && u.hp <= u.maxhp);
export const result_matches_outcome = ok(u => u.screen !== 'result' || (u.won ? u.stars >= 1 && u.stars <= 3 && u.seals >= 1 && u.state === 'won' : u.stars === 0 && u.state === 'lost'));
export const launcher_lists_every_program = ok(u => !u.launcher || (u.cats === 1 && u.tiles <= 50 && (u.filtered || u.tiles === 50)));
export const network_badge_is_valid = ok(u => /^(Solo|Offline|Joining…|Live · [1-8])$/.test(u.net) && u.peers <= 7);
export const subtitles_only_accompany_speech = ok(u => !u.subs || (!!u.voice && u.subText.trim().length > 0 && !u.subText.startsWith('@')));
export const the_title_screen_is_quiet = ok(u => u.screen !== 'title' || u.modal || !u.voice);
export const the_library_offers_narration = ok(u => u.app !== 'library' || /^(▶ Listen|■ Stop)$/.test(u.listen));
export const continue_names_a_program = ok(u => !u.carry || /^Continue: .+/.test(u.carry));
export const text_stays_at_the_edges = ok(u => !u.stray);
export const only_the_chosen_hymn_is_sung = ok(u => !u.sung || (u.app === 'jukebox' && u.sung === u.hymn && u.singing === 'true'));
export const one_oracle_word_is_lit_at_a_time = ok(u => u.lit <= 1 && (!u.lit || u.answer === 'words'));
export const every_scene_has_image_light = ok(u => u.loading || (u.gfx.lit === 'hdri' && /^(min|low|medium|high|ultra)$/.test(u.gfx.tier)));
export const the_temple_is_dressed = ok(u => u.loading || u.screen !== 'hub' || (u.gfx.theme === 'temple' && u.gfx.clutter > 0 && u.gfx.decals > 0));
export const effects_respect_quality_and_settings = ok(u => u.loading || (
  u.gfx.dof >= 0 && u.gfx.dof <= 1 && (u.gfx.tier !== 'min' || (!u.gfx.fx && !u.gfx.relief)) && (!/dof/.test(u.gfx.fx) || /medium|high|ultra/.test(u.gfx.tier))));
