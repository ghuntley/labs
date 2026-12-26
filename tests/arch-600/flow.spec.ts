import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Touch Events keep their starting targets when the thumbs slide. Switch
// pairs on the catch, not after a fixed delay on a software renderer.
const chord = registerCustomAction('chord', async (document, _window, keys: string) => {
  const move = !!document.querySelector('.pad.down');
  const touches = Array.from(keys, (key, i) => {
    const target = document.getElementById(move ? 'qp'[i] : key)!;
    const r = document.getElementById(key)!.getBoundingClientRect();
    return new Touch({ identifier: i, target, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
  });
  for (const t of touches) {
    t.target.dispatchEvent(new TouchEvent(move ? 'touchmove' : 'touchstart', {
      touches, changedTouches: touches, bubbles: true, cancelable: true,
    }));
  }
});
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
  if (u.view === 'paused') return click(!u.forceReduce ? 'motion' : u.saved ? 'quit' : 'bank');
  // On retry throw a dyno and tap chalk in the last half of the flight.
  if (u.saved) {
    if (!u.started && !u.keys) return [chord('qop')];
    if (u.state === 'reach' && u.marker >= 50 && !u.queued) return click('chalk');
    return u.bar ? click('pause') : ['Wait'];
  }
  if (u.bar >= 3) return click('pause');
  if (u.live !== 'Live' || u.state !== 'swing' || u.keys === 'qwop') return ['Wait'];
  if (!u.started) return [chord('qwop')];
  if (!u.bar && !u.keys && !u.prompt.endsWith('together')) return ['Wait'];
  return u.keys === u.lit ? ['Wait'] : [chord(u.lit)];
});
export const joins_a_live_world = eventually(() => ui.current.view === 'hud' && ui.current.live === 'Live').within(30, 'seconds');
export const drone_sees_the_rope_arrest = eventually(() => {
  const u = ui.current;
  return u.view === 'hud' && u.camera === 'drone' && u.state === 'rescue' && u.drop > 0;
}).within(45, 'seconds');
export const rescue_returns_to_the_same_swing = eventually(() => {
  const u = ui.current;
  return u.view === 'hud' && u.started && u.state === 'swing' && !u.bar && !u.drop && !u.keys &&
    u.next === '0' && u.accessible && u.grips.every(g => g >= 65);
}).within(65, 'seconds');
export const idle_after_rescue_shows_the_pair = eventually(() => ui.current.prompt === 'Hold Q + P together').within(75, 'seconds');
export const alternates_free_hands = eventually(() => ui.current.bar === 1 && ui.current.keys === 'wo').within(80, 'seconds');
export const banks_three_catches = eventually(() => ui.current.view === 'result' && ui.current.bar === 3 && !ui.current.wipeout).within(95, 'seconds');
export const confirms_the_score = eventually(() => ui.current.receipt === 'Result submitted' && ui.current.saved && ui.current.far).within(108, 'seconds');
export const retry_remembers_reduced_motion = eventually(() => {
  const u = ui.current;
  return u.view === 'hud' && u.bar === 0 && u.forceReduce && u.reduced && u.still;
}).within(115, 'seconds');
export const chalk_after_a_dyno_restores_the_new_free_hand = eventually(() => {
  const u = ui.current;
  return u.view === 'hud' && u.forceReduce && u.bar >= 2 && u.state === 'chalk' && u.prompt.startsWith('Right tape');
}).within(115, 'seconds');
export const menu_keeps_the_personal_best = eventually(() => ui.current.record).within(115, 'seconds');
