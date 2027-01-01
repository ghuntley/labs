import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Plays a whole shortened season on ?quick=1, then throws the next shift away and retries it.
const key = (code: number) => ({ PressKey: { code } });

export const play_a_season_then_fail_and_retry = actions(() => {
  const u = ui.current, c = u.clicks, won = u.runs > 1;
  if (!u.screen) return ['Wait'];
  if (u.screen === 'title') return [c.play || 'Wait'];
  if (u.overlay) return [key(27)];
  if (u.screen === 'pause') return [c.resume || 'Wait'];
  if (u.screen === 'clear') return [u.perk || key(49)];
  if (u.screen === 'end') return [c.again || 'Wait'];
  if (u.fix) return [key(13)];
  if (!won && u.judged === 2 && u.shift === 0 && u.width !== 390) return [{ SetViewport: { width: 390, height: 844 } }];
  if (!u.answer) return ['Wait'];
  const file = (u.answer === 'file') !== won;
  return [key(file ? 39 : 37)];
});

export const first_calls_score = eventually(() => ui.current.score > 0 && ui.current.streak > 0).within(20, 'seconds');
export const takes_a_live_seat = eventually(() => ui.current.seated).within(20, 'seconds');
export const perks_carry_into_later_shifts = eventually(() => ui.current.shift >= 2).within(45, 'seconds');
export const season_is_won = eventually(() => ui.current.screen === 'end' && ui.current.phase === 'won').within(80, 'seconds');
export const losing_offers_a_retry = eventually(() => ui.current.screen === 'end' && ui.current.phase === 'lost').within(110, 'seconds');
