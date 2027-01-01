// Run on /games/asi-factory/?demo=rise&turbo=6&fast&offline&linkrate=10&q=low
// Sends aid, awakens Vela, takes a first system and the Throne, then begins a new Cradle.
import { actions, eventually, extract } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

const memo = extract(({ window: w }) => {
  const m = ((w as any).__flow ||= {});
  const d = w.document.body?.dataset;
  if (d?.aidout === '1') m.aid = true;
  if (w.document.getElementById('cine')?.hidden === false) m.cine = true;
  if (d?.modal === 'victory') m.won = true;
  if (m.won && d?.screen === 'play' && d.era === '0') m.again = true;
  return { ...m };
});

export const ascend_and_conquer = actions(() => {
  const u = ui.current, b = u.b, m = memo.current;
  const go = (a: any) => [a || 'Wait'];
  if (!u.ready || m.again || u.views === 'cine') return ['Wait'];
  if (u.modal === 'concord') return go(m.aid ? b['m-close'] : b.aid);
  if (u.modal === 'doctrine') return go(b['doc-legion']);
  if (u.modal === 'victory') return go(b['m-again']);
  if (u.modal) return go(b['m-close']);
  if (!m.aid) return go(b['b-concord']);
  if (u.mode === 'galaxy') return go(b['g-lance'] || b['g-launch']);
  return go(b['b-goal']);
});

export const aid_reaches_an_ally = eventually(() => !!memo.current.aid).within(25, 'seconds');
export const awakening_plays_out = eventually(() => !!memo.current.cine && ui.current.mode === 'galaxy' && ui.current.era === 3).within(50, 'seconds');
export const a_system_falls = eventually(() => ui.current.held >= 1).within(75, 'seconds');
export const dominion_is_declared = eventually(() => ui.current.modal === 'victory' && ui.current.stats === 6).within(100, 'seconds');
export const a_new_cradle_begins = eventually(() => !!memo.current.again && ui.current.built === 0 && ui.current.mode === 'factory').within(112, 'seconds');
