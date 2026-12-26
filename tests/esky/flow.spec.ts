import { actions, eventually } from '@antithesishq/bombadil';
import { yard } from './cells.ts';
export * from './properties.ts';

// The middle of the lawn is buildable in either orientation. Pay for a
// flinger, upgrade, sell, buy spray, pause and play through a real defeat.
export const stock_and_restock = actions(() => {
  const u = yard.current;
  const click = (name: string) => [u.click[name] ?? 'Wait'];
  if (u.screen === 'menu') return click(u.motion === 'full' ? 'motion' : 'play');
  if (u.screen === 'paused') return click(u.motion === 'reduced' ? 'motion' : 'resume');
  if (u.screen === 'over') return click('again');
  if (u.screen !== 'play') return ['Wait'];
  if (!u.wave) {
    if (u.cash === 100 && u.motion === 'full') return ['Wait']; // fresh retry
    if (u.cash === 100 || u.cash === 71) {
      if (!u.sheet) return [u.grass ?? 'Wait'];
      if (u.cash === 71) return click('spray');
      return [{ PressKey: { code: u.focused === 'thong' ? 13 : 9 } }];
    }
    if (u.cash === 60) return click('up');
    if (u.cash === 5) return click('sell');
    if (u.motion === 'reduced') return click('pause-btn');
    if (!u.fast) return click('speed');
  }
  return u.locked ? ['Wait'] : click('send');
});
export const preview_before_spending = eventually(() => yard.current.preview && yard.current.plan.startsWith('Range 2.4')).within(15, 'seconds');
export const upgrade_and_sell_refund = eventually(() => yard.current.cash === 71 && !yard.current.sheet).within(20, 'seconds');
export const paused_with_spray = eventually(() => yard.current.screen === 'paused' && yard.current.cash === 11).within(25, 'seconds');
export const early_order_confirmed = eventually(() => yard.current.gate === 'queued').within(40, 'seconds');
export const consecutive_waves = eventually(() => yard.current.fast && yard.current.wave >= 2).within(40, 'seconds');
export const out_of_tinnies = eventually(() => yard.current.screen === 'over').within(80, 'seconds');
export const retry_clears_speed_and_orders = eventually(() => {
  const u = yard.current;
  return u.screen === 'play' && u.motion === 'full' && u.lives === 20 && !u.fast && !u.wave && u.gate === 'ready' && u.cash === 100 && !u.sheet;
}).within(90, 'seconds');
