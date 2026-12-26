import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Try the green pad in the count-in and as the first Stomp note arrives.
// Pause on a hit, then let the crowd throw us out and retry.
export const play_a_set = actions(() => {
  const u = ui.current;
  if (u.state === 'menu') return [(u.fx === 'on' ? u.motion : u.first) ?? 'Wait'];
  if (u.state === 'paused') return [u.resume ?? 'Wait'];
  if (u.state === 'results') return [u.again ?? 'Wait'];
  if (u.state !== 'play' || u.result) return ['Wait'];
  if (u.calls[0]?.text && ['perfect', 'good'].includes(u.calls[0].grade ?? '')) return [u.score && u.pause ? u.pause : 'Wait'];
  if (!u.score && (!u.calls[0]?.text || u.progress > 4)) return [u.pads[0] ?? 'Wait'];
  return ['Wait'];
});
export const off_beat_press_is_answered_with_fx_off = eventually(() => ui.current.fx === 'off' &&
  ui.current.calls[0]?.text === 'OFF BEAT').within(10, 'seconds');
export const scored_then_paused = eventually(() => ui.current.state === 'paused' && ui.current.score > 0).within(20, 'seconds');
export const booed_off_with_score_intact = eventually(() => ui.current.state === 'results' &&
  ui.current.result === 'Booed off stage' && ui.current.resultPoints > 0).within(35, 'seconds');
export const fresh_song_after_failure = eventually(() => ui.current.state === 'play' && !!ui.current.result &&
  !ui.current.score && !ui.current.combo && ui.current.calls.every(c => !c.text)).within(40, 'seconds');
