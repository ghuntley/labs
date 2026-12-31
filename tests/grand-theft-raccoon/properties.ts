import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export const both_catalogues_offer_the_game = always(() => ui.current.listed);
export const renderer_stays_live = always(
  () => !ui.current.error && (!ui.current.ready || (ui.current.graphics && ui.current.locked))
);
export const one_view_and_no_stuck_thumbs = always(() => {
  const u = ui.current;
  return (
    !u.ready ||
    (u.pads && u.modal === (u.screen === 'paused') && (u.modal ? !u.held : u.view === (u.screen === 'play' ? 'hud' : 'title')))
  );
});
export const bounded_district_and_crew = always(() => {
  const u = ui.current;
  return u.screen !== 'play' || (u.chunks === 25 && u.crew >= 1 && u.crew <= 6 && u.lives >= 1 && u.lives <= 3 && !!u.location);
});
export const paw_alarm_and_heist_in_sync = always(() => {
  const u = ui.current;
  return u.screen !== 'play' || (u.level === u.marks && u.level <= 5 && u.stage >= 0 && u.stage <= 3 && !!u.task);
});
export const valid_wallet_and_ride = always(() => {
  const u = ui.current;
  return u.cash >= 0 && u.hot >= 0 && u.snacks >= 0 && u.combo >= 0 && u.combo <= 8 && u.ride >= 0 && u.ride <= 4;
});
