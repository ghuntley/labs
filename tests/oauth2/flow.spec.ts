// Run on ?quick=1: one errand per shift, a 24 s rush, and an autopilot that
// walks but leaves scope picking in shifts to this driver.
import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const work_two_shifts_then_rush = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || key(27)];
  switch (u.screen) {
    case 'title': return [(u.stars >= 2 && !u.best ? c.rush : c.play) || 'Wait'];
    case 'brief': return [c.go || 'Wait'];
    case 'paused': return [c.resume || 'Wait'];
    case 'play':
      if (u.mode === 'shift' && u.phase === 'draft') return [u.todo ? key(48 + Number(u.todo[0])) : key(32)];
      return ['Wait'];
    case 'results':
      if (u.mode === 'shift' && (u.shift === '1' || u.best > 0)) return [c.next || 'Wait'];
      return [c.home || 'Wait'];
  }
  return ['Wait'];
});

export const carries_a_code_home = eventually(() => ui.current.phase === 'back' || ui.current.phase === 'swap' || ui.current.jobs > 0).within(25, 'seconds');
export const first_shift_is_won = eventually(() => ui.current.screen === 'results' && ui.current.shift === '1' && ui.current.won && ui.current.earned === 3).within(40, 'seconds');
export const picks_scopes_by_hand = eventually(() => ui.current.shift === '2' && ui.current.phase === 'draft' && ui.current.picked > 0).within(50, 'seconds');
export const second_shift_is_won = eventually(() => ui.current.screen === 'results' && ui.current.shift === '2' && ui.current.won && ui.current.final > 0).within(70, 'seconds');
export const joins_the_live_plaza = eventually(() => ui.current.mode === 'rush' && (ui.current.net === 'open' || ui.current.net === 'live')).within(85, 'seconds');
export const rush_ends_with_standings = eventually(() => ui.current.screen === 'results' && ui.current.mode === 'rush' && ui.current.rows >= 2 && ui.current.best > 0).within(110, 'seconds');
