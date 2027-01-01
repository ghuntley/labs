import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const listed_once_in_catalog = always(() => ui.current.listed);
export const stage_locked_and_buttons_tappable = always(() => !ui.current.ready || (ui.current.locked && ui.current.targets));
export const one_screen_at_a_time = always(() => {
  const u = ui.current; if (!u.ready) return true;
  const want = { title: 'title', setup: 'setup', intro: 'card', night: 'card', over: 'card', play: 'hud', paused: 'hud' }[u.screen];
  return u.visible === want;
});
export const exactly_one_background_and_department = always(() => ui.current.screen !== 'setup' || ui.current.picked === 2);
export const career_state_in_range = always(() => {
  const u = ui.current; if (!u.ready || !u.inRun) return true;
  return Number.isInteger(u.score) && u.score >= 0 && u.score <= 200000 && u.day >= 1 && u.day <= 10 && u.rank >= 0 && u.rank <= 5 &&
    u.energy >= 0 && u.energy <= 100 && u.standing >= 0 && u.standing <= 100 && u.floor >= 0 && u.floor <= 6 && u.x >= 0 && u.x <= 2000 &&
    u.clock >= 0 && u.clock <= 500 && u.tasks <= 3 && u.peers <= 5;
});
export const every_dialog_has_a_way_forward = always(() => { const u = ui.current; return !u.modal || (u.options > 0 && u.enabled > 0); });
export const promotion_offers_three_perks = always(() => ui.current.dialog !== 'promoted' || !ui.current.modal || ui.current.options === 3);
export const dialogs_only_during_play = always(() => !ui.current.modal || ['play', 'paused'].includes(ui.current.screen));
export const open_panels_have_content = always(() => !ui.current.sheet || ui.current.sheetFill > 0);
export const pause_shows_the_menu = always(() => ui.current.screen !== 'paused' || ui.current.sheet);
export const results_are_recorded = always(() => ui.current.screen !== 'over' || (ui.current.runs > 0 && ui.current.final >= 0));
