import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const play_a_short_solo_round = actions(() => {
  const u = ui.current;
  if (!u.screen) return ['Wait'];
  if (u.screen === 'title') return [u.title || 'Wait'];
  if (u.screen === 'opts') return [u.back || 'Wait'];
  if (u.screen === 'over') return [u.again || 'Wait'];
  if (u.screen === 'play')
    return [{ PressKey: { code: 39 } }, { PressKey: { code: 32 } }, { PressKey: { code: 40 } }, 'Wait'];
  return ['Wait'];
});
export const solo_starts_a_fight = eventually(() => ui.current.screen === 'play' && ui.current.players >= 2).within(
  12,
  'seconds',
);
export const round_counter_stays_live = eventually(() => ui.current.round >= 1 && ui.current.alive >= 1).within(
  20,
  'seconds',
);
