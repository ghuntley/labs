import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Take off in drone view but deliberately omit the grab. After the wipeout,
// retry from zero and use both beats, banking the first successful crossing.
export const miss_then_climb_and_bank = actions(() => {
  const u = ui.current, click = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (!u.rendered) return ['Wait'];
  if (u.modal === 'boards') {
    if (!u.publish) return click('publish');
    if (u.view === 'title') return click('close');
    if (!u.far) return click('far');
    return u.saved ? click('close') : ['Wait'];
  }
  if (u.view === 'title') return u.record ? ['Wait'] : click(u.publish ? 'play' : 'leaders');
  if (u.view === 'result') return click(u.saved || !u.bar ? 'again' : 'board');
  if (u.view === 'paused') return click(u.saved ? 'quit' : 'bank');
  if (u.saved || u.bar) return click('pause');
  if (u.live !== 'Live' || !u.controls) return ['Wait'];
  if (!u.result && u.camera !== 'drone') return click('camera');
  if (!u.result && u.state === 'reach') return ['Wait'];
  return u.ready ? click('left') : ['Wait'];
});
export const joins_a_live_world = eventually(() => ui.current.view === 'hud' && ui.current.live === 'Live').within(30, 'seconds');
export const drone_sees_a_deep_plunge = eventually(() => {
  const u = ui.current;
  return u.view === 'hud' && u.camera === 'drone' && u.state === 'fall' && u.drop > 30;
}).within(45, 'seconds');
export const miss_ends_in_wipeout = eventually(() => ui.current.view === 'result' && ui.current.wipeout).within(55, 'seconds');
export const retry_is_a_fresh_swing_at_zero = eventually(() => {
  const u = ui.current;
  return u.view === 'hud' && u.wipeout && u.state === 'swing' && !u.bar && !u.drop && u.grips.every(g => g === 100);
}).within(65, 'seconds');
export const banks_a_real_grab = eventually(() => ui.current.view === 'result' && ui.current.bar > 0).within(95, 'seconds');
export const confirms_the_score = eventually(() => ui.current.receipt === 'Result submitted' && ui.current.saved && ui.current.far).within(108, 'seconds');
export const menu_keeps_the_personal_best = eventually(() => ui.current.record).within(115, 'seconds');
