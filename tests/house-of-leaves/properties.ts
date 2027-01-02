import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
// the HUD is only refreshed while playing
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || !ui.current.playing || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', paused: 'pausemenu', results: 'results' };
const STATES = ['move', 'strike', 'dodge', 'flash', 'call', 'throw', 'hurt', 'use', 'down', 'getup', 'aim'];

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (PANEL[u.screen] ? u.panels.length === 1 && u.panels[0] === PANEL[u.screen] : u.panels.length === 0) &&
  u.hud === ['play', 'paused'].includes(u.screen));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const quality_and_voice_settings_are_valid = ok(u =>
  ['min', 'low', 'medium', 'high', 'ultra'].includes(u.quality) && (u.dialog !== 'dlg-settings' || (u.tiers === 6 && u.volume >= 0 && u.volume <= 1)));
export const depth_of_field_setting_is_valid = ok(u => u.dialog !== 'dlg-settings' || (u.dof >= 0 && u.dof <= 1));
export const contents_lists_every_chapter_once = ok(u => u.dialog !== 'dlg-contents' || (u.rows === 30 && u.current === 1 && u.scenes >= 1 && u.scenes <= 8));
export const journal_plays_one_voice_at_a_time = ok(u => u.hearing <= 1);
export const vitals_stay_bounded = playing(u =>
  u.hp >= 0 && u.hp <= u.maxhp && u.maxhp >= 100 && u.maxhp <= 200 && u.flares >= 0 && u.flares <= 7 && u.charge >= 0 && u.charge <= 100 && STATES.includes(u.st));
export const score_and_pages_are_shown = playing(u => u.score >= 0 && u.shownScore === u.score && u.pages <= u.ofPages);
export const place_and_goal_are_named = playing(u => /^(0|[IVX]+|Ex|A[1-5])\.\d$/.test(u.scene) && u.ch >= 0 && u.ch < 30 && u.step >= 0 && !!u.who && !!u.goal);
export const spoken_lines_have_text = playing(u => (!u.line || !!u.lineText) && (!u.voice || !!u.said) && (u.said !== 'line' || u.line) && (!['page', 'ask'].includes(u.said) || !u.line) && (!u.quick || (!u.voice && u.heard === 0)));
export const middle_of_the_view_stays_clear_of_text = playing(u => u.middle === 0 && u.marks === '');
export const set_pieces_show_their_instruments = playing(u =>
  (u.piece === 'rhythm') === u.rhythm && (u.piece === 'frame') === u.finder && (u.piece !== 'frame' || u.st === 'aim') &&
  (!['measure', 'sneak'].includes(u.piece) || u.gauge) && (!u.gauge || ['measure', 'sneak', 'seek'].includes(u.piece)));
export const choices_offer_options = playing(u => !u.choice || (u.opts >= 2 && u.opts <= 4));
export const company_and_link_are_shown = playing(u => u.peers <= 3 && u.online === u.net.startsWith('EXPEDITION') && (u.online || u.peers === 0));
export const results_show_score_and_one_gift = ok(u =>
  u.screen !== 'results' || (u.final >= 500 && u.finalCh >= 0 && u.finalCh < 30 && u.stats === 4 && u.perks <= 3 && u.taken <= 1));
