import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// PressKey down/up together can't hold a pedal. Drive by the speedometer,
// not wall time; pause with the controls still down to test their release.
const hold = registerCustomAction('hold', async (_document, window, code: string) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true }));
});
export const drive_honk_pause_resume_and_stop = actions(() => {
  const u = ui.current, click = (name: string) => [u.clicks[name] ?? 'Wait'];
  if (!u.ready || u.modal) return ['Wait'];
  if (u.state === 'menu') {
    if (u.fuel < 100) return ['Wait'];
    if (!u.clicks.play) return [{ SetViewport: { width: 820, height: 820 } }];
    return click(u.reduced ? 'play' : 'reduce-motion');
  }
  if (u.state === 'paused') {
    if (u.speed === 0) return click('quit');
    return click(u.reduced && !u.systemReduced ? 'pausedMotion' : 'resume');
  }
  if (u.state !== 'play') return ['Wait'];
  if (u.fuel === 100 || u.gas) {
    if (!u.gas) return [hold('KeyW')];
    if (!u.horn) return [hold('KeyH')];
    return u.speed < 35 ? ['Wait'] : click('pause-btn');
  }
  if (!u.brake) return [hold('KeyS')];
  return u.speed === 0 ? click('pause-btn') : ['Wait'];
});
export const honk_during_acceleration = eventually(() => ui.current.reduced && ui.current.gas && ui.current.horn && ui.current.speed > 0).within(20, 'seconds');
export const pause_at_speed = eventually(() => ui.current.state === 'paused' && ui.current.speed >= 35).within(35, 'seconds');
export const brake_without_stale_throttle = eventually(() => ui.current.brake && !ui.current.gas && !ui.current.horn).within(45, 'seconds');
export const return_after_stopping = eventually(() => {
  const u = ui.current;
  return u.state === 'menu' && u.fuel < 100 && u.speed === 0 && u.reduced === u.systemReduced;
}).within(60, 'seconds');
