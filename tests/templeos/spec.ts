import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const any = (...a: any[]) => { const l = a.flat().filter(Boolean); return l.length ? l : ['Wait']; };
export const wander_the_temple = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return any(u.close, key(27));
  if (u.modal) return any(c['m-close'], c.offer, c['o-muted'], c['o-subs'], key(27));
  if (u.launcher) return any(u.tileClicks, u.tileClicks, u.catClicks, c['l-close']);
  if (u.screen === 'title') return any(c.continue, c.continue, c.play, c.play, c.solo, c.solo, c.browse, c.browse, c.settings, c.help);
  if (u.screen === 'hub') return any([87, 87, 87, 65, 68, 83, 32, 69, 71, 118].map(key), c.tour, c.tour, c['b-menu'], c['b-menu'], c.prompt, c['b-net'], c['b-classic'], c['b-pause'], u.rosterClicks, 'Wait');
  if (u.screen === 'app') return any(u.appClicks, c['term-run'], c['term-run'], c.okay, c['app-close'], c['app-menu'], key(32), key(65));
  if (u.screen === 'play') return any([87, 87, 65, 68, 83, 32, 32, 32, 69, 81, 49, 50].map(key), u.simClicks, 'Wait', 'Wait', c['b-pause'], u.rosterClicks);
  if (u.screen === 'paused') return any(c.resume, c.resume, c.restart, c.leave, c['p-menu'], c.quit, c.settings2);
  if (u.screen === 'result') return any(c['r-next'], c['r-next'], c['r-again'], c['r-home'], c['r-assist']);
  return ['Wait'];
});
