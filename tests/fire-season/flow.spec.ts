import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run with ?quick. Prepares the shire, fights, chases a suspect, finishes the summer and goes again.
export const a_whole_summer = actions(() => {
  const u = ui.current, c = u.c, m = u.map;
  const go = (a: any) => [a || 'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.screen === 'title') return go(c.play);
  if (u.modal === 'hr') return go(c.opt);
  if (u.modal === 'passed') return go(c.after);
  if (u.modal) return go(c.ok || c.goNow || c.next || c.again || c.resume);
  if (u.screen === 'chase') return ['Wait'];
  if (u.phase === 'prep') {
    if (u.day === 0) {
      if (!u.breaks) return go(u.tool === 'break' ? m.brk : c.brk);
      if (!u.graded) return go(u.tool === 'trail' ? m.trail : c.trail);
      if (!u.burns) return go(u.tool === 'burn' ? m.burn : c.burn);
      if (!u.fleet) return go(c.lease || c.air);
    }
    return go(c.go);
  }
  if (u.phase === 'fire') {
    if (u.alert) return go(c.alert);
    if (m.fire && !u.busy) return go(c.job || m.fire);
  }
  return ['Wait'];
});
export const joins_the_live_valley = eventually(() => ui.current.live).within(20, 'seconds');
export const prepares_the_shire = eventually(() => { const u = ui.current; return u.breaks > 0 && u.graded > 0 && u.burns > 0 && u.fleet > 0; }).within(40, 'seconds');
export const first_shift_pays_out = eventually(() => ui.current.modal === 'report' && ui.current.score > 0).within(60, 'seconds');
export const busts_a_suspect = eventually(() => ui.current.busts > 0).within(80, 'seconds');
export const finishes_the_summer = eventually(() => ui.current.modal === 'over' && ui.current.day === 4).within(110, 'seconds');
export const starts_another_summer = eventually(() => ui.current.runs > 1 && ui.current.day === 0 && ui.current.score === 0).within(118, 'seconds');
