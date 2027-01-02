import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const some = (...a: any[]) => { const o = a.flat().filter(Boolean); return o.length ? o : ['Wait']; };
export const wander = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return some(u.close || key(27), c['o-muted'], c['o-auto'], u.tabs, u.chaps.slice(0, 6), c.partgo, c.partnew);
  if (u.paused) return some(c.resume, c.resume, c.quit, c.restart, c.pparts, c.pagain);
  if (u.screen === 'title') return some(c.chronicle, c.chronicle, c.solo, c.solo, c.live, c.parts, c.codex, c.settings, c.help);
  if (u.screen === 'chronicle') {
    if (u.done) return some(c.dnext, c.dnext, c.dgal, c.dagain, c.dquit);
    if (u.view !== 'scene') return some(c.taskdo, c.taskdo, c.taskhint, c.taskskip, c.taskback, u.moves, u.move, u.want, u.acts, u.series, u.whatifs, u.modes);
    return some(c.next, c.next, c.next, u.choices, u.choices, u.details, c.taskgo, c.taskgo, c.guessgo, c.smap, c.srad, c.smenu, c.vreplay, c.vauto, c.fold, c.vmute, key(13), 'Wait');
  }
  if (u.ending) return some(c.enext, c.eon, c.equit);
  if (u.crisisBox) return some(u.votes, u.votes, c.crhide, c.crfore);
  if (u.view === 'radiant') return some(c['v-map'], u.series, u.whatifs, u.forecasts, u.gates, c.enact, c.reproject, c.holdmap, c.crshow, 'Wait');
  if (u.view === 'orbit') return u.ground === 'wait' ? some('Wait', 'Wait', 'Wait', c.leaveorbit) : some(c.land, c.land, c.lzin, c.lzout, c.leaveorbit, u.acts, c.sclose, key(76));
  return some(c.find, c.find, u.acts, u.acts, u.speeds, u.modes, u.docs, c['v-rad'], c.visit, c.visit, c.whatif, c.undo, c.sclose, c.home, c.zin, c.zout, c.menu, c.crshow, key(32), key(80), key(78), key(49), 'Wait');
});
