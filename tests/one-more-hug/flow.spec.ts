import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

const space = registerCustomAction('holdOrRelease', async (d, _w, down: boolean) => {
  d.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'Space', bubbles: true }));
});
export const pat_hug_tuck_then_stay_still = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.screen === 'title') return [u.play ?? 'Wait'];
  if (u.screen === 'result') {
    if (u.target === 20 && u.total !== 20) return [u.retry ?? 'Wait'];
    return [u.next ?? u.retry ?? 'Wait'];
  }
  if (u.onBeat && (u.cue === 'pat' || u.cue === 'tuck')) return [u.pad ?? 'Wait'];
  if (u.onBeat && u.cue === 'hug' && !u.held) return [space(true)];
  if (u.cue === 'release' && u.held && u.onBeat) return [space(false)];
  return ['Wait'];
});
export const joins_the_night_shift = eventually(() => ui.current.live.endsWith('live')).within(20, 'seconds');
export const holds_a_hug = eventually(() => ui.current.held && ui.current.prompt === 'Keep holding…').within(45, 'seconds');
export const reaches_the_quiet_beat = eventually(() => ui.current.prompt === 'Shhh… don’t tap').within(65, 'seconds');
export const scores_a_whole_night = eventually(() => ui.current.screen === 'result' && ui.current.total === 20).within(105, 'seconds');
export const unlocks_a_song = eventually(() => ui.current.screen === 'result' && ui.current.unlock.startsWith('Unlocked:') && !!ui.current.next).within(105, 'seconds');
export const tries_another_night = eventually(() => ui.current.screen === 'play' && ui.current.target > 20 && ui.current.stars === 0).within(115, 'seconds');
