import { actions, eventually, extract, always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min&quick=flag&speed=2. Let the flag fall, retry, then go home.
const memo = extract(({ document: d, window: w }) => {
  const m = ((w as any).__flag ||= { low: false, lost: 0, was: '', home: false, rung: -1 });
  const s = d.body?.dataset.screen ?? '';
  if (s === 'play' && d.getElementById('clk-a')?.classList.contains('low')) m.low = true;
  if (s === 'results' && m.was !== 'results' && /ran out of time/.test(d.getElementById('r-how')?.textContent ?? '') && d.getElementById('r-ca')?.textContent === '0:00.0') m.lost++;
  if (s === 'title' && m.lost >= 2) { m.home = true; m.rung = Number(d.getElementById('title')?.dataset.rung); }
  m.was = s;
  return { ...m };
});

export const run_out_of_time = actions(() => {
  const u = ui.current, m = memo.current, go = (a: any) => [a || 'Wait'];
  if (!u.ready || m.home) return ['Wait'];
  if (u.dialog) return go(u.close);
  if (u.screen === 'title') return go(u.b.play);
  if (u.screen === 'results') return go(m.lost < 2 ? u.b['r-again'] : u.b['r-menu']);
  if (u.screen === 'pause') return go(u.b.resume);
  return ['Wait'];
});

export const losing_never_climbs = always(() => !ui.current.ready || (ui.current.rung === 0 && ui.current.outcome !== 'Victory' && !ui.current.unlock));
export const low_clock_warns = eventually(() => memo.current.low).within(25, 'seconds');
export const flag_falls = eventually(() => memo.current.lost >= 1).within(35, 'seconds');
export const retry_then_home_on_the_same_rung = eventually(() => memo.current.home && memo.current.rung === 0).within(55, 'seconds');
