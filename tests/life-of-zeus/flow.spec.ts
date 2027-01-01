import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run with ?quick=1: shortened phases at four times speed and a brief Titan.
const pilot = registerCustomAction('pilot', async (_d, w: any) => { w.zeus.auto(true); });
const fall = registerCustomAction('fall', async (_d, w: any) => { w.zeus.lose(); });

export const live_a_whole_life = actions(() => {
  const u = ui.current, c = u.c;
  const go = (a: any) => [a ?? 'Wait'];
  if (!u.ready) return ['Wait'];
  switch (u.screen) {
    case 'title': return go(u.online && u.runs === 0 ? c.play : null);
    case 'card': return go(c.go);
    case 'boon': return go(u.choice);
    case 'over': return go(c.retry);
    case 'paused': return go(c.resume);
    case 'ending': return go(c.endCoop);
    case 'podium': return go(c.leave);
    case 'play':
      if (u.mode === 'solo' && u.ch === 2 && u.falls === 0) return [fall()];
      if (!u.piloted) return [pilot()];
      return ['Wait'];
  }
  return ['Wait'];
});

export const the_spark_is_born = eventually(() => ui.current.mode === 'solo' && ui.current.phase === 'swap' && ui.current.form === 'baby').within(20, 'seconds');
export const growing_up_earns_an_epithet = eventually(() => ui.current.screen === 'boon' && ui.current.choices === 3 && ui.current.reached === 1).within(40, 'seconds');
export const falling_shows_the_cause = eventually(() => ui.current.screen === 'over' && ui.current.ch === 2).within(50, 'seconds');
export const faces_cronus = eventually(() => ui.current.ch === 4 && ui.current.phase === 'cronus' && ui.current.form === 'storm').within(70, 'seconds');
export const reaches_the_so_called_end = eventually(() => ui.current.screen === 'ending' && ui.current.lives === 1 && ui.current.reached === 6 && ui.current.best === ui.current.final && ui.current.best > 0).within(95, 'seconds');
export const joins_the_pantheon = eventually(() => ui.current.mode === 'coop' && ui.current.net === 'open' && ui.current.gods === 4).within(105, 'seconds');
export const reaches_the_podium = eventually(() => ui.current.screen === 'podium' && ui.current.rows === 4).within(118, 'seconds');
