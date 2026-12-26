import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// First roll, pause to reduce effects, resume, pull low, spiral, land and retry.
export const full_drop = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.state === 'menu') return [u.play];
  if (u.state === 'paused') return [u.reduced ? u.resume : u.reduce];
  if (u.state === 'results') return [u.again];
  if (u.landed) return ['Wait'];
  if (u.ramp) return [u.pull];
  if (u.chute === 'CHUTE') {
    if (!u.reduced) return [u.chain.includes('BARREL ROLL') ? u.pause : u.trick];
    if (u.altitude < 950) return [u.pull];
    return ['Wait', u.swat];
  }
  if (u.chute === 'FLARE' && !u.chain.includes('CANOPY SPIRAL')) return [u.trick];
  return ['Wait'];
});
export const pauses_after_rolling = eventually(() => ui.current.state === 'paused' && ui.current.chain.includes('BARREL ROLL')).within(25, 'seconds');
export const can_spiral_under_canopy = eventually(() => ui.current.reduced && ui.current.chain.includes('CANOPY SPIRAL')).within(100, 'seconds');
export const banks_and_retries_on_a_clear_ramp = eventually(() => {
  const u = ui.current;
  return u.landed && u.result > 0 && u.state === 'playing' && u.ramp && !u.chain && u.reduced;
}).within(115, 'seconds');
