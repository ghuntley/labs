import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const roam_the_city = actions(() => {
  const u = ui.current, b = u.buttons;
  if (!u.ready) return ['Wait'];
  if (u.screen === 'title') return [b.play || 'Wait', b.play || 'Wait', key(13)];
  if (u.screen !== 'play') return [b.close || 'Wait', key(27), 'Wait'];
  // Honk, hop in and out, swing, dodge, tune the radio, shout, and sometimes pause.
  return [...[72, 72, 70, 69, 74, 74, 81, 32, 82, 66, 86, 84, 49, 87, 65].map(key), key(77), key(27), 'Wait', 'Wait'];
});
