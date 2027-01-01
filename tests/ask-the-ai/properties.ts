import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const great_question_listed_once = always(() => ui.current.listed);
export const stage_locked_and_buttons_tappable = always(() => !ui.current.ready || (ui.current.locked && ui.current.targets));
export const one_panel_per_screen = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  const want = ['title', 'result', 'perks', 'finale', 'ending', 'podium'].includes(u.screen) ? u.screen : '';
  return u.panels === want && u.pauseShown === (u.screen === 'play') && (u.screen !== 'paused' || !!u.modal);
});
// Airtime tops out at 99s solo and 100s live, or 114s with two Overtime perks in the finale.
export const interview_numbers_stay_in_range = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode === 'none') return true;
  return [u.hp, u.air, u.score, u.streak, u.hits, u.misses, u.total, u.heat].every(n => Number.isInteger(n) && n >= 0) &&
    u.hp <= 100 && u.heat <= 100 && u.air <= 114 && u.round <= 4 && u.cleared <= 5 && u.endings <= 4 && u.clips <= 16;
});
export const controls_stay_on_screen = always(() => !ui.current.ready || ui.current.screen !== 'play' || ui.current.inside);
export const solo_season_is_consistent = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode !== 'solo') return true;
  if (u.crew !== 1 || u.perks !== u.round) return false;
  if (u.phase === 'intro' && (u.hp !== 100 || u.hits !== 0)) return false;
  if (u.phase === 'pin' && u.hp !== 0) return false;
  switch (u.screen) {
    case 'result': return u.phase === 'over' && u.shownTotal === u.total && u.rounds > 0 &&
      (u.won ? u.hp === 0 && u.cleared > u.round : u.hp > 0 && u.why > 10);
    case 'perks': return u.offers === 3 && u.round < 4 && u.won;
    case 'finale': return u.round === 4 && u.shows >= 1 && u.asks >= 3;
    case 'ending': return u.round === 4 && u.endings >= 1;
    default: return u.screen === 'play' || u.screen === 'paused';
  }
});
export const press_room_is_bounded = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode !== 'live') return true;
  return u.crew >= 1 && u.crew <= 4 && u.peers <= 3 && ['live', 'open', 'joining', 'offline'].includes(u.net) &&
    (u.screen === 'podium' ? u.phase === 'over' && u.rows >= 1 : u.screen === 'play' || u.screen === 'paused');
});
export const exactly_one_outfit = always(() => !ui.current.ready || ui.modal !== 'fileMenu' || !ui.grid || ui.picked === 1);
