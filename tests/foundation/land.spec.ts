import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?debug&q=min&auto=0: visit a world, land, look around, lift off,
// land on another, then read an outdoor page of the Chronicle.
const mark = registerCustomAction('mark', async (_d, w: any, n: number) => { w.sessionStorage.setItem('fnd-laps', String(n)); });
const pick = registerCustomAction('pick', async (_d, w: any, i: number) => { w.FND.command([6, 0, 0]); w.FND.select(i); w.sessionStorage.setItem('fnd-laps', i === 1 ? '1' : '5'); });
const read = registerCustomAction('read', async (_d, w: any) => { w.FND.play(9, 0); w.FND.story.endCard(); w.sessionStorage.setItem('fnd-laps', '7'); });

export const land_and_lift_off = actions(() => {
  const u = ui.current, c = u.clicks, go = (a: any) => [a || 'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.dialog) return go(u.close);
  if (u.paused) return go(c.resume);
  if (u.screen === 'title') return go(c.solo);
  if (u.ground === 'wait') return ['Wait'];
  switch (u.laps) {
    case 0: return [pick(1)];
    case 1: return u.ground === 'down' ? [mark(2)] : go(u.view === 'orbit' ? c.land : c.visit);
    case 2: return u.siteCam[2] < 26 ? [mark(3)] : go(c.lzin);
    case 3: return u.ground === '' ? [mark(4)] : go(c.land);
    case 4: return u.view === 'map' ? [pick(2)] : go(c.leaveorbit);
    case 5: return u.ground === 'down' ? [mark(6)] : u.view === 'orbit' ? go(c.land) : [{ PressKey: { code: 76 } }];
    case 6: return [read()];
    default: return u.screen === 'chronicle' && u.ch === 9 && u.stage === 'site' && u.beat === 0 ? go(c.next || u.choices[0]) : ['Wait'];
  }
});
export const lands_on_terminus = eventually(() => ui.current.ground === 'down' && ui.current.stage === 'site' && ui.current.siteOf === 2).within(40, 'seconds');
export const lifts_off_again = eventually(() => ui.current.laps >= 4).within(60, 'seconds');
export const lands_on_a_second_world = eventually(() => ui.current.ground === 'down' && ui.current.siteOf === 3).within(80, 'seconds');
export const reads_an_outdoor_page = eventually(() => ui.current.screen === 'chronicle' && ui.current.backdrop === 'site' && ui.current.stage === 'site' && ui.current.beat === 1).within(110, 'seconds');
