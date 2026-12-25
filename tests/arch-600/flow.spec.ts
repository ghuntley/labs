import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Try the wrong hand in drone view. Once the rope returns us to zero,
// tap once in gold and wait for auto-grab before banking the first bar.
export const rescue_then_climb_and_bank = actions(() => {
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
  if (u.live !== 'Live' || u.state !== 'swing') return ['Wait'];
  if (u.camera !== 'drone') return click('camera');
  if (!u.started) return click('right');
  return u.ready ? click('left') : ['Wait'];
});
export const joins_a_live_world = eventually(() => ui.current.view === 'hud' && ui.current.live === 'Live').within(30, 'seconds');
export const drone_sees_the_rope_arrest = eventually(() => {
  const u = ui.current;
  return u.view === 'hud' && u.camera === 'drone' && u.state === 'rescue' && u.drop > 0;
}).within(45, 'seconds');
export const rescue_returns_to_the_same_swing = eventually(() => {
  const u = ui.current;
  return u.view === 'hud' && u.started && u.state === 'swing' && !u.bar && !u.drop && u.next === '0' && u.accessible;
}).within(65, 'seconds');
export const banks_an_auto_grab = eventually(() => ui.current.view === 'result' && ui.current.bar === 1 && !ui.current.wipeout).within(95, 'seconds');
export const confirms_the_score = eventually(() => ui.current.receipt === 'Result submitted' && ui.current.saved && ui.current.far).within(108, 'seconds');
export const menu_keeps_the_personal_best = eventually(() => ui.current.record).within(115, 'seconds');
