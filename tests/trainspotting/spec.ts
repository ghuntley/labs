import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const some = (...a: any[]) => { const l = a.flat().filter(Boolean); return l.length ? l : ['Wait']; };
export const wander_through_leith = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return some(u.close, key(27), 'Wait');
  if (u.screen === 'title') return some(c.play, c.play, c.play, c.select, c.select, c.live, c.crew, c.settings, c.about);
  if (u.screen === 'chapters') return some(u.chapClicks, c.scenes, c.back);
  if (u.screen === 'opts') return some(c.opt, c.back, c.back);
  if (u.screen === 'info') return some(c.scene2, c.back);
  if (u.screen === 'ending') return some(c.endgo, c.endabout);
  if (u.screen === 'paused') return some(c.resume, c.resume, c.resume, c.restart, c.skipscene, c.skipscene, c.pselect, c.prec, c.quit);
  if (u.result) return some(c.rgo, c.rgo, c.ralt, c.rmenu);
  if (u.mode === 'choose') return some(c.choice, key(49), key(50));
  if (u.mode === 'talk') return some(key(32), key(32), c.skipbtn, 'Wait');
  return some([87, 65, 83, 68, 32, 32, 69, 81, 71].map(key), 'Wait', 'Wait', 'Wait', c.aidbtn, 'Wait', 'Wait', 'Wait', 'Wait', u.scene % 2 ? c.pausebtn : key(27));
});
