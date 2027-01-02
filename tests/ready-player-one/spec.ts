import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const some = (...a: any[]) => { const r = a.filter(Boolean); return r.length ? r : ['Wait']; };
export const explore_the_oasis = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return some(u.close, u.close, c['o-muted'], c['o-auto'], ...u.chapters);
  if (u.screen === 'title') return some(c.play, c.play, c.solo, c.solo, c.solo, c.settings, c.help, c.chapters);
  if (u.screen === 'paused') return some(c.resume, c.resume, c.resume, c.skipstep, c.skipstep, c.unstuck, c.quit, c.settings2, ...u.menu);
  if (u.screen === 'play') {
    if (u.modal === 'talk') return some(c['t-next'], c['t-next'], c['t-next'], c['t-skip'], c['t-skip'], c['t-auto'], key(32));
    if (u.modal === 'choose' || u.modal === 'quiz') return some(...u.answers, u.right);
    if (u.modal === 'chapter') return some(c.cgo, c.cgo, c.croam, ...u.perks);
    if (u.modal === 'game') return u.phase === 'play' ? [key(32), key(37), key(38), key(39), key(40), 'Wait', 'Wait', key(27)] : some(c.ago, c.ago, c.askip, c.aleave);
    if (u.modal === 'panel') return some(c.pclose, c.pclose, ...u.tabs, ...u.items);
    return some(...[87, 87, 65, 68, 83, 69, 69, 90, 90, 90, 32, 74, 70, 81, 49, 84, 37, 39, 77, 73, 76, 66].map(key), c.qgo, c.prompt, c.pause, 'Wait', 'Wait', 'Wait', 'Wait');
  }
  return ['Wait'];
});
