// Run on /games/coal-mine/?pace=quick&pilot=1&solo=1
// Hews a lump free, heaves it, turns, stows, undoes and restows it, weighs in,
// clocks off, reads the tally and goes home.
import { actions, eventually, extract } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

const memo = extract(({ window: w }) => {
  const m = ((w as any).__flow ||= { turned: false, stowed: false, undone: false, paid: false, tally: false, home: false });
  const d = w.document, h = d.getElementById('hud')?.dataset ?? {}, s = d.body?.dataset.screen;
  if (s === 'play') {
    if ((w as any).coalDebug?.packui.held?.o) m.turned = true;
    if (Number(h.items) > 0) m.stowed = true;
    if (m.stowed && Number(h.items) === 0 && Number(h.loose) > 0) m.undone = true;
    if (Number(h.loads) > 0 && Number(h.scrip) > 0 && !d.getElementById('docket')!.hidden) m.paid = true;
  }
  if (s === 'summary' && m.paid && d.querySelector('#sheet-body .stamp')?.textContent === 'Clocked off') m.tally = true;
  if (s === 'title' && m.tally) m.home = true;
  return { ...m };
});

const key = (code: number) => ({ PressKey: { code } });
export const one_honest_shift = actions(() => {
  const u = ui.current, b = u.b, m = memo.current;
  const go = (a: any) => [a || 'Wait'];
  if (m.home) return ['Wait'];
  if (u.screen === 'title') return go(b.play);
  if (u.screen === 'summary') return go(b['to-title']);
  if (u.menu) return go(b.clockoff);
  if (u.screen !== 'play') return ['Wait'];
  if (m.paid) return go(b.pause);
  if (u.packing) {
    if (!m.turned) return go(b['pk-rotr']);
    if (u.loose > 0) return u.fits ? [u.held || key(13), key(13)] : [b['pk-fit'] || key(13)];
    if (!m.undone) return go(b['pk-undo']);
    return go(b['pk-done']);
  }
  if (u.mode === 'hew') return u.phase === 'ready' ? [key(32)] : ['Wait'];
  if (u.mode === 'walk' && (u.pilot === 'home' ? ['scale'] : u.pilot === 'mine' ? ['face', 'lump'] : []).includes(u.focus)) return [key(32)];
  return ['Wait'];
});

export const lump_is_cut_free = eventually(() => ui.current.breaks >= 1 || memo.current.stowed).within(60, 'seconds');
export const lump_is_turned_stowed_and_undone = eventually(() => memo.current.turned && memo.current.undone).within(80, 'seconds');
export const load_is_weighed_and_paid = eventually(() => memo.current.paid).within(100, 'seconds');
export const tally_then_home = eventually(() => memo.current.home && ui.current.screen === 'title').within(115, 'seconds');
