import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const hop_until_the_score_moves = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.screen === 'title') return [u.play || 'Wait'];
  if (u.screen === 'result') return [u.again || 'Wait'];
  if (u.screen === 'paused') return [u.resume || u.pause || 'Wait'];
  if (u.score < 10) return [{ PressKey: { code: 38 } }, 'Wait'];
  return [u.pause || 'Wait'];
});
export const starts_a_crossing = eventually(() => ui.current.screen === 'play' || ui.current.screen === 'paused').within(12, 'seconds');
export const earns_a_first_score = eventually(() => ui.current.score > 0).within(40, 'seconds');
export const pause_opens_from_play = eventually(() => ui.current.screen === 'paused' || ui.current.screen === 'result').within(55, 'seconds');
export const resumes_after_pause = eventually(() => ui.current.screen === 'play' && ui.current.score > 0).within(70, 'seconds');
