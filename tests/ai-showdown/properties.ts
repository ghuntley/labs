import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const ludicrous_compute_listed_once = always(() => ui.current.listed);
export const stage_locked_and_buttons_tappable = always(() => !ui.current.ready || (ui.current.locked && ui.current.targets));
export const one_panel_per_screen = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  const want = ['title', 'result', 'perks', 'podium'].includes(u.screen) ? u.screen : '';
  return u.panels === want && u.pauseShown === (u.screen === 'play') && (u.screen !== 'paused' || !!u.modal);
});
export const arena_numbers_stay_in_range = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode === 'none') return true;
  return [u.a, u.b, u.total, u.load].every(n => Number.isInteger(n) && n >= 0) && u.target > 0 && u.load <= 30 &&
    u.round >= 0 && u.round <= 4 && u.x >= 0 && u.x <= 1200 && u.y >= 0 && u.y <= 700 && u.cleared <= 5;
});
export const solo_flow_is_consistent = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode !== 'solo') return true;
  if (u.crew !== 1 || u.perks !== u.round) return false;
  if (u.phase === 'count') return u.a === 0 && u.b === 0 && u.load === 0;
  if (u.screen === 'result') return u.phase === 'over' && u.shownTotal === u.total && u.stats === 6 && u.rounds > 0 && (!u.won || (u.a >= u.b && u.cleared > u.round));
  if (u.screen === 'perks') return u.offers === 3 && u.round < 4 && u.won;
  return u.screen === 'play' || u.screen === 'paused';
});
export const crew_is_bounded = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode !== 'coop') return true;
  return u.crew >= 1 && u.crew <= 4 && u.peers <= 3 && ['live', 'open', 'joining', 'offline'].includes(u.net) &&
    (u.screen !== 'podium' || (u.phase === 'over' && u.rows >= 1));
});
export const exactly_one_outfit = always(() => !ui.current.ready || ui.modal !== 'wardrobeMenu' || ui.current.picked === 1);
