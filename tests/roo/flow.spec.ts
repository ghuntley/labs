import { actions, eventually } from '@antithesishq/bombadil';
import { key, ui } from './cells.ts';
export * from './properties.ts';

// Pause once, turn off effects, then play through an actual fight and rematch.
export const bout = actions(() => {
  const u = ui.current;
  if (!u.ready || u.modal) return ['Wait'];
  if (u.state === 'menu') return [u.start ?? key(13)];
  if (u.state === 'result') return [u.again ?? 'Wait'];
  if (!u.reduced) return [u.paused ? u.reduce ?? 'Wait' : key(80)];
  if (u.paused) return [key(80)];
  if (u.result) return ['Wait'];
  if (u.warning.includes('MASH')) return [key(76)];
  if (u.timer === 60) return [key(65)];
  if (u.rush && u.bars[1] < 60) return [key(50)];
  return [key(75), key(75), key(74)];
});
export const reduced_fight_starts = eventually(() => ui.current.reduced && ui.current.state === 'fight' && !ui.current.paused).within(20, 'seconds');
export const slips_then_punches = eventually(() => ui.current.active.includes('dodgeL')).within(25, 'seconds');
export const gloves_and_stamina_respond = eventually(() => {
  const u = ui.current;
  return (u.active.includes('jab') || u.active.includes('hook')) && u.bars[1] < 100;
}).within(35, 'seconds');
export const reaches_rematch = eventually(() => ui.current.state === 'fight' && !!ui.current.result && ui.current.bars[0] === 100 && ui.current.bars[2] === 100).within(110, 'seconds');
