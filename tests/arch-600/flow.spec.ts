import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// No random pausing. Publish a real partial crossing, check the live board,
// start fresh, then discard that new run without overwriting the best.
export const climb_bank_and_rematch = actions(() => {
  const u = ui.current, click = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (!u.rendered) return ['Wait'];
  if (u.modal === 'boards') {
    if (!u.publish) return click('publish');
    if (u.view === 'title') return click('close');
    if (!u.far) return click('far');
    return u.saved ? click('close') : ['Wait'];
  }
  if (u.view === 'title') return u.record ? ['Wait'] : click(u.publish ? 'play' : 'leaders');
  if (u.view === 'result') return click(u.saved ? 'again' : 'board');
  if (u.view === 'paused') return click(u.result ? 'quit' : 'bank');
  if (u.result) return click('pause');
  if (u.bar >= 18) return click('pause');
  if (u.bar >= 5 && u.camera === 'pov') return click('camera');
  if (u.state === 'chalk' || u.state === 'fall') return ['Wait'];
  if (Math.min(...u.grips) < 79) return click('chalk');
  return click(u.next === '1' ? 'right' : 'left');
});
export const joins_a_live_world = eventually(() => ui.current.view === 'hud' && ui.current.live === 'Live').within(30, 'seconds');
export const reaches_the_drone_view = eventually(() => ui.current.view === 'hud' && ui.current.camera === 'drone' && ui.current.bar >= 5).within(55, 'seconds');
export const banks_the_crossing = eventually(() => ui.current.view === 'result' && ui.current.bar >= 18).within(85, 'seconds');
export const confirms_the_score_once = eventually(() => ui.current.receipt === 'Result submitted' && ui.current.saved && ui.current.far).within(100, 'seconds');
export const rematch_starts_from_one = eventually(() => ui.current.view === 'hud' && !!ui.current.result && ui.current.bar === 1).within(108, 'seconds');
export const menu_keeps_the_personal_best = eventually(() => ui.current.record).within(115, 'seconds');
