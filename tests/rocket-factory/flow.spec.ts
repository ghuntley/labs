// Run on /games/rocket-factory/?demo=0&turbo=10
// Plays the opening lesson with real clicks, expands with the foreman,
// undoes, then saves, quits and continues.
import { actions, eventually, extract } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

const memo = extract(({ window: w }) => {
  const m = ((w as any).__flow ||= { peak: 0, undone: false, quit: false, back: false, last: 0 });
  const d = w.document, h = d.getElementById('hud')?.dataset, s = d.body?.dataset.screen;
  const n = Number(h?.machines ?? 0);
  if (s === 'play') {
    if (Number(h?.phase) >= 1 && n > m.peak) m.peak = n;
    if (m.peak >= 5 && n < m.peak && !m.quit) m.undone = true;
    if (m.quit) m.back = true;
  }
  if (s === 'title' && m.undone) m.quit = true;
  return { ...m };
});

export const first_shift = actions(() => {
  const u = ui.current, b = u.b, m = memo.current;
  const go = (a: any) => [a || 'Wait'];
  if (m.back) return ['Wait'];
  if (u.screen === 'title') return go(b.play);
  if (u.screen !== 'play') return ['Wait'];
  if (u.dialog) return go(m.undone ? b['m-quit'] : b.resume);
  if (m.undone) return go(b['btn-menu']);
  if (u.phase === 0) {
    if (u.lesson === 'wait' || !u.lesson) return ['Wait'];
    return go(b['g-tool'] || u.target);
  }
  if (u.machines >= 5) return go(b['tool-undo']);
  return go(b['g-auto'] || b['g-hint'] || b.hint);
});

export const lesson_line_delivers = eventually(() => ui.current.machines >= 2 && ui.current.belts > 0 && (ui.current.goal > 0 || ui.current.phase > 0)).within(50, 'seconds');
export const second_phase_unlocks = eventually(() => ui.current.phase >= 1).within(70, 'seconds');
export const foreman_expands_and_undo_reverts = eventually(() => memo.current.undone).within(95, 'seconds');
export const progress_survives_quitting = eventually(() => memo.current.back && ui.current.phase >= 1 && ui.current.machines >= 2).within(115, 'seconds');
