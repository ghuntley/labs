import { always } from '@antithesishq/bombadil';
import { yard } from './cells.ts';

export const motion_controls_agree_and_zoom_is_locked = always(() => {
  const u = yard.current;
  return !u.screen || u.motionMatches && u.zoomLocked;
});
export const only_live_orders_show_a_correctly_priced_sheet = always(() => {
  const u = yard.current;
  return !u.screen || !u.sheet || u.screen === 'play' && u.priced && (!u.preview || /^Range [\d.]+ tiles/.test(u.plan));
});
export const cash_and_tinnies_never_go_negative = always(() => {
  const u = yard.current;
  return !u.screen || u.screen === 'menu' || Number.isInteger(u.cash) && u.cash >= 0 &&
    u.score >= 0 && u.score % 5 === 0 && u.lives <= 20 &&
    (u.screen === 'over' ? u.lives === 0 && u.result === u.score : u.lives > 0);
});
export const wave_button_only_accepts_one_legal_order = always(() => {
  const u = yard.current;
  return !u.screen || u.screen === 'menu' ||
    (u.gate === 'ready' && !u.locked && !u.label.includes('$-')) ||
    (u.gate === 'locked' && u.locked && u.wave > 0) ||
    (u.gate === 'open' && !u.locked && u.wave > 0) ||
    (u.gate === 'queued' && u.locked && u.label === 'Wave queued' && u.screen === 'play');
});
