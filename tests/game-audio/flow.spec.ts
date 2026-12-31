// Run on each of lantern-pop, grand-theft-raccoon and raccoon-sudoku.
import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const mute_start_rotate_and_restore = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.width !== 844) {
    if (u.width !== 390) return [{ SetViewport: { width: 390, height: 844 } }];
    if (!u.muted) return [u.toggle ?? 'Wait'];
    if (u.music) return [u.track ?? 'Wait'];
    if (u.screen === 'title') return [u.start ?? 'Wait'];
    return [{ SetViewport: { width: 844, height: 390 } }];
  }
  if (u.muted) return [u.toggle ?? 'Wait'];
  if (u.lantern && !u.music) return [u.track ?? 'Wait'];
  return ['Wait'];
});
export const can_play_muted = eventually(() => {
  const u = ui.current;
  return u.screen === 'play' && u.muted && !u.music;
}).within(25, 'seconds');
export const unmute_and_restart_music_in_landscape = eventually(() => {
  const u = ui.current;
  return u.screen === 'play' && u.width === 844 && !u.muted && (!u.lantern || u.playing);
}).within(40, 'seconds');
