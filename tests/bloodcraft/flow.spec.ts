import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const enter_hearthmere_and_act = actions(() => {
  const u = ui.current;
  if (!u.screen) return ['Wait'];
  if (u.screen === 'title') return [u.play || 'Wait'];
  if (u.paused) return [u.clicks.resume || 'Wait'];
  return [
    { PressKey: { code: 87 } },
    { PressKey: { code: 9 } },
    u.clicks.ab0 || { PressKey: { code: 49 } },
    u.clicks.use || { PressKey: { code: 69 } },
    'Wait',
  ];
});
export const title_yields_to_play = eventually(() => ui.current.screen === 'play' && ui.current.ready).within(20, 'seconds');
export const hero_keeps_a_living_pool = eventually(() => ui.current.screen === 'play' && ui.current.hp > 0).within(25, 'seconds');
