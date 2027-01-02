import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.hud || f(ui.current));
const MODE: Record<string, string> = { talk: 'talk', choose: 'choices', explore: 'explore', vk: 'vk', trial: 'trial', doc: 'sheetcard', card: 'titlecard' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const game_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === (u.screen === 'title' ? 'title' : 'pausemenu')) &&
  u.hud === (u.screen !== 'title'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const all_chapters_are_offered = ok(u => u.dialog !== 'dlg-chapters' || u.chapters === 22);
export const sheet_stays_in_bounds = playing(u =>
  Number.isInteger(u.cash) && u.cash >= 0 && u.xp >= 0 && u.level >= 1 && u.level <= 10 && Math.abs(u.emp) <= 20 && u.pts >= 0 && u.chapter >= 0 && u.chapter <= 22);
export const hud_matches_the_sheet = playing(u => u.chapter === 0 ? u.chap === 'Flying Wedge' && /pts$/.test(u.shownCash)
  : u.chap.startsWith(`${u.chapter} · `) && Number(u.shownCash.replace(/[$,]/g, '')) === u.cash);
export const one_activity_at_a_time = playing(u => {
  const main = u.open.filter(o => ['talk', 'choices', 'explore', 'vk', 'trial'].includes(o));
  return main.length <= 1 && (!MODE[u.mode] || u.open.includes(MODE[u.mode]) || u.mode === 'vk');
});
export const subtitles_hide_direction_tags = playing(u => !/\[[a-z]+\]|undefined|\[object/.test(u.spoken));
export const every_line_has_text = playing(u => !u.open.includes('talk') || u.line.length > 0);
export const every_choice_has_a_way_forward = playing(u => !u.open.includes('choices') || u.nOpts > 0);
export const interview_state_is_valid = playing(u => !u.open.includes('vk') ||
  (u.pat >= 0 && u.pat <= 20 && u.log <= 16 && (!u.phase || ['ask', 'read', 'dodge', 'done'].includes(u.phase)) && (u.live || u.phase !== 'read' || !u.verdict)));
export const checkpoint_stays_in_budget = playing(u => !u.open.includes('vk') || !u.live || (u.log <= 6 && u.pat === 6 - u.log && u.peers <= 5));
export const text_stays_out_of_the_middle = playing(u => u.centred.length === 0);
export const a_layout_is_chosen = ok(u => ['wide', 'short', 'tall'].includes(u.layout));
