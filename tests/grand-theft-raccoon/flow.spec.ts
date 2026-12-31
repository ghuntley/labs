import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// From a clean profile: opt out of bloom, plunder, steal the nearby board,
// trick, taunt, dismount, then pause and return to the title.
export const sidewalk_getaway = actions(() => {
  const u = ui.current,
    b = u.buttons;
  if (!u.ready) return ['Wait'];
  // Isolate this route: a concurrent explorer can otherwise take the same bin.
  if (u.modal && u.joining === 'true') return [b['set-crew'] || 'Wait'];
  if (u.modal) return [u.rides ? b.home || 'Wait' : (u.glow === 'true' ? b['set-glow'] : b.resume) || 'Wait'];
  if (u.screen === 'title') return [u.rides ? 'Wait' : (u.glow === 'true' ? b.settings : b.play) || 'Wait'];
  if (!u.tips) return [b.grab || { PressKey: { code: 69 } }];
  if (!u.rides) return [b.ride || { PressKey: { code: 70 } }];
  if (!u.hops) return [b.jump || { PressKey: { code: 32 } }];
  if (!u.horns) return [b.honk || { PressKey: { code: 72 } }];
  if (u.ride) return [b.ride || { PressKey: { code: 70 } }];
  return [b.pause || 'Wait'];
});
export const tip_and_take_the_board = eventually(
  () => ui.current.tips > 0 && ui.current.ride === 2 && ui.current.glow === 'false'
).within(50, 'seconds');
export const hop_taunt_and_dismount = eventually(
  () => ui.current.hops > 0 && ui.current.horns > 0 && ui.current.ride === 0
).within(82, 'seconds');
export const back_to_title = eventually(() => ui.current.rides > 0 && ui.current.screen === 'title').within(108, 'seconds');
