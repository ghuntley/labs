import { actions, always, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?debug: play a little of the Chronicle, reload the page, and come
// back to exactly the same place. Then the same for a solo Galaxy.
const leave = registerCustomAction('leave', async (d, w: any) => {
  const F = w.FND;
  w.sessionStorage.setItem('fnd-left', F.chron ? d.getElementById('story')!.dataset.sig! : 'g' + F.session.sim.year);
  w.sessionStorage.setItem('fnd-laps', String(Number(w.sessionStorage.getItem('fnd-laps') ?? 0) + 1));
  w.location.reload();
  await new Promise(r => setTimeout(r, 5000));
});
const settle = registerCustomAction('settle', async (_d, w: any) => { w.sessionStorage.setItem('fnd-left', ''); });
const onward = registerCustomAction('onward', async (_d, w: any) => {
  const c = w.FND.chron; for (let n = 0; n < 100; n++) { if (c.ready && c.b === c.ch.beats.length - 1) break; c.auto(); } w.FND.story.render();
});
const age = registerCustomAction('age', async (_d, w: any) => { const F = w.FND; F.Sim.advanceCanon(F.session.sim, 20); F.session.sim.manual = true; F.command([6, 0, 0]); });

export const leave_and_return = actions(() => {
  const u = ui.current, c = u.clicks, go = (a: any) => [a || 'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.dialog) return go(u.close);
  if (u.paused) return go(c.resume);
  const galaxy = u.left.startsWith('g');
  if (u.screen === 'title') return go(galaxy || u.laps >= 3 ? c.solo : c.chronicle);
  if (u.screen === 'galaxy') {
    if (galaxy) return u.year >= Number(u.left.slice(1)) ? [settle()] : ['Wait'];
    if (u.laps >= 4) return ['Wait'];
    return [u.year >= 20 && u.speed === 0 ? leave() : age()];
  }
  if (u.card) return [{ PressKey: { code: 13 } }];
  if (u.left) return u.sig.startsWith(u.left) ? [settle()] : ['Wait'];
  if (u.view !== 'scene') return go(c.taskdo || c.taskskip);
  if (u.laps === 0) {
    if (!u.seen && u.details.length) return go(u.details[0]);
    if (u.choices.length) return go(u.choices[0]);
    return u.ch === 0 && u.beat > 0 && u.canGo ? [leave()] : go(c.next || c.taskgo || c.guessgo);
  }
  if (u.laps === 1) return u.done ? [leave()] : u.ch === 0 && u.beat < 2 ? [onward()] : go(c.next);
  if (u.laps === 2) return u.seen ? [leave()] : go(u.details[0] || c.next);
  return ['Wait'];
});

export const returns_to_the_same_page = always(() => {
  const u = ui.current;
  return !u.ready || u.screen !== 'chronicle' || !u.left || u.left.startsWith('g') || u.left.endsWith('!') || u.sig === u.left;
});
export const returns_after_a_chapter_to_the_next = always(() => {
  const u = ui.current;
  return !u.ready || u.screen !== 'chronicle' || !u.left.endsWith('!') || u.sig.startsWith(u.left + '.') || u.sig === u.left;
});
export const the_title_offers_to_continue = always(() => !ui.current.ready || ui.current.screen !== 'title' || !ui.current.left || (ui.current.left.startsWith('g') ? /Resume/.test(ui.current.solo) : /Continue/.test(ui.current.label)));
export const comes_back_three_times = eventually(() => ui.current.laps >= 3 && ui.current.screen === 'galaxy').within(80, 'seconds');
export const the_galaxy_is_kept = eventually(() => ui.current.laps >= 4 && !ui.current.left && ui.current.year >= 20).within(110, 'seconds');
