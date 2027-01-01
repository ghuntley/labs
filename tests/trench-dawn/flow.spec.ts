import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run with ?quick=1. The player joins the live line, fires once, turns to the
// shelter and hears the officer; a stand-in sentry then keeps the night at speed.
const reveal = registerCustomAction('revealAgain', async d => { d.getElementById('again')?.scrollIntoView({ block: 'center' }); });

export const keep_watch_until_dawn = actions(() => {
  const u = ui.current, c = u.c;
  const go = (a: any) => [a ?? 'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.modal) return go(c.resume ?? u.done);
  switch (u.screen) {
    case 'title': return go(u.online ? c.play : null);
    case 'play':
      if (u.runs > 1 || u.known > 0 || u.act) return ['Wait'];
      if (u.face === 'front' && u.ammo === 10) return [{ PressKey: { code: 32 } }];
      if (u.face !== 'dugout') return go(u.f.dugout);
      return go(u.talk);
    case 'over': return u.runs > 1 ? ['Wait'] : [c.again ?? reveal()];
  }
  return ['Wait'];
});

export const joins_the_live_line = eventually(() => ui.current.mode === 'live' && (ui.current.net === 'open' || ui.current.net === 'live') && ui.current.posts === 2).within(25, 'seconds');
export const a_round_is_spent = eventually(() => ui.current.screen === 'play' && ui.current.ammo === 9 && ui.current.shownAmmo === 9).within(30, 'seconds');
export const the_officer_gives_the_password = eventually(() => ui.current.known >= 1).within(40, 'seconds');
export const gas_reaches_the_trench = eventually(() => ui.current.gas === 'on' || ui.current.gas === 'clear' || (ui.current.gas === 'warn' && ui.current.mask === 1)).within(60, 'seconds');
export const someone_calls_and_clues_gather = eventually(() => ui.current.clues >= 2).within(70, 'seconds');
export const the_sentry_goes_out_to_him = eventually(() => ui.current.out === 1).within(75, 'seconds');
export const the_man_is_brought_in = eventually(() => ui.current.voice === 'saved').within(80, 'seconds');
export const dawn_brings_the_report = eventually(() => ui.current.screen === 'over' && ui.current.result === 'dawn' && ui.current.final > 3000 && ui.current.watches === 1).within(90, 'seconds');
export const another_night_starts_at_two = eventually(() => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.ammo === 10 && ui.current.min < 20 && ui.current.voice === 'none').within(95, 'seconds');
