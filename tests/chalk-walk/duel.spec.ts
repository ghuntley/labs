// Use the local one-cut opponent (rival.mjs) on an otherwise empty street.
import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const collect_a_find_and_repair_the_cut = actions(() => {
  const u = ui.current;
  if (!u.competitive || u.scores[0] > 0) return ['Wait'];
  if (u.width !== 390) return [{ SetViewport: { width: 390, height: 844 } }];
  if (u.events.length === 1 && u.events[0] === 'start') return [u.loot || 'Wait'];
  return [{ PressKey: { code: 32 } }];
});
export const finds_a_bucket = eventually(() => ui.current.events.includes('bucket')).within(15, 'seconds');
export const rival_interrupts_the_run = eventually(() => ui.current.events.includes('cut')).within(25, 'seconds');
export const repair_banks_a_push = eventually(() => {
  const u = ui.current;
  return u.events.includes('push') && u.scores[0] === 1 && u.scores[1] === 0;
}).within(35, 'seconds');
