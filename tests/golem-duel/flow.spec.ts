import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: a short win, then a short loss.
export const win_lose_and_return = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.settings) return [u.clicks['close-settings'] || 'Wait'];
  if (u.screen === 'menu') return [u.clicks.play || 'Wait'];
  if (u.screen === 'paused') return [u.clicks.resume || 'Wait'];
  if (u.screen === 'result') return [(u.runs < 2 ? u.clicks.again : u.clicks['to-menu']) || 'Wait'];
  return ['Wait'];
});
export const joins_live_ring = eventually(() => ui.current.live === 'live').within(20, 'seconds');
export const warden_enters_second_phase = eventually(() => ui.current.phase === 2).within(30, 'seconds');
export const victory_is_shown = eventually(() => ui.current.screen === 'result' && ui.current.outcome === 'won').within(45, 'seconds');
export const defeat_is_shown = eventually(() => ui.current.screen === 'result' && ui.current.outcome === 'lost').within(70, 'seconds');
export const returns_to_menu = eventually(() => ui.current.runs >= 2 && ui.current.screen === 'menu').within(85, 'seconds');
