import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const poke_around_the_island = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.screen) return [u.entry || 'Wait'];
  if (u.modal) return [or(c['m-resume'] || c['m-close']), or(c['hint-more']), or(c['s-calm']), key(27)];
  if (u.screen === 'title') return [or(c['continue'] || c.play), or(c.play), or(c['t-settings'])];
  if (u.screen === 'end') return [or(c.again)];
  if (u.arena) return [key(49), key(27), 'Wait'];
  if (u.choosing) return [...u.options.map(o => or(u.option[o])), key(49)];
  if (u.busy) return [or(c.skip), key(32), key(32), key(190), 'Wait'];
  return [...u.scene, ...u.scene, ...u.items.map(i => or(u.item[i])), key(39), key(39), key(13), key(13), key(73), key(72), key(74), key(67), key(76), or(c['b-reveal']), or(c['b-map'])];
});
