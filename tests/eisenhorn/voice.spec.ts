import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?ch=x01: the opening scene plays itself through, spoken line by line.
export const listen_to_the_scene = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.screen === 'card') return [c.cgo || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  if (u.voiced >= 3 && c.skip) return [c.skip];
  return ['Wait'];
});
export const narration_is_spoken = eventually(() => ui.current.voice === '0.pre0' && ui.current.replay).within(30, 'seconds');
export const scenes_continue_by_themselves = eventually(() => ui.current.voiced >= 2 && ui.current.voice === '0.pre2').within(60, 'seconds');
export const skipping_silences_the_voice = eventually(() => ui.current.voiced >= 3 && ui.current.beat === 1).within(90, 'seconds');
