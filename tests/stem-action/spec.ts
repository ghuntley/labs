import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const some = (...a: any[]) => { const l = a.flat().filter(Boolean); return l.length ? l : ['Wait']; };
export const explore_the_islands = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog === 'dlg-code') return some(u.blocks, u.chips, c['ed-run'], c['ed-run'], c['ed-undo'], c['ed-clear'], c['ed-tab-text'], c['ed-tab-blocks'], c['ed-cancel']);
  if (u.dialog) return some(u.close, u.stages, key(27), 'Wait');
  if (u.screen === 'title') return some(c.play, c.play, c.play, c.squadbtn, c.mapbtn, c.bookbtn, c.garagebtn, c.helpbtn, c.setbtn);
  if (u.screen === 'brief') return some(c['br-go'], c['br-go'], c['br-go'], c['br-code'], c['br-back']);
  if (u.screen === 'play') return some(u.perks, u.rounds, u.rounds, [49, 50, 51, 32, 69, 81, 70, 87, 65, 83, 68].map(key), c.pw1, c.pwdash, 'Wait', 'Wait', 'Wait', 'Wait', 'Wait', 'Wait', u.dashes % 2 ? c['btn-code'] : c['btn-pause']);
  if (u.screen === 'paused') return some(c.resume, c.resume, c.resume, c['p-code'], c.restart, c.quit);
  if (u.screen === 'results') return some(c.next, c.again, c.home);
  return ['Wait'];
});
