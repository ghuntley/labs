import { actions, always, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?fixture&q=min: move on a scene, reload the page and come back to the same place.
const leave = registerCustomAction('leave', async (d, w: any) => {
  const prev = JSON.parse(w.sessionStorage.getItem('s2-left') || '{"n":0}');
  w.sessionStorage.setItem('s2-left', JSON.stringify({ n: prev.n + 1, at: d.getElementById('hud')!.dataset.at, back: false }));
  w.location.reload(); await new Promise(r => setTimeout(r, 3000));
});
const returned = registerCustomAction('returned', async (_d, w: any) => {
  const l = JSON.parse(w.sessionStorage.getItem('s2-left')); l.back = true; w.sessionStorage.setItem('s2-left', JSON.stringify(l));
});
const onward = registerCustomAction('onward', async (_d, w: any) => { const g = w.__S2__.g; if (g.index === 0) g.next(); else w.__S2__.begin(4, 1); });

export const leave_and_return = actions(() => {
  const u = ui.current, c = u.clicks, n = u.left?.n ?? 0, away = n > 0 && !u.left.back;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  if (u.screen !== 'play' || !u.at) return ['Wait'];
  if (away) return [returned()];
  if (n === 0) return [u.at === '0.1' ? leave() : onward()];
  if (n === 1) return [u.at === '4.1' ? leave() : onward()];
  return ['Wait'];
});
export const comes_back_to_the_same_place = always(() => {
  const u = ui.current;
  if (!u.ready || !u.left?.n || u.left.back) return true;
  if (u.screen === 'title') return u.savedAt === u.left.at && u.playLabel.startsWith('Continue');
  return u.screen !== 'play' || !u.at || u.at === u.left.at;
});
export const resumes_twice = eventually(() => ui.current.left?.n === 2 && ui.current.left.back && ui.current.at === '4.1').within(80, 'seconds');
