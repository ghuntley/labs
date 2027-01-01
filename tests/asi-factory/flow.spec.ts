// Run on /games/asi-factory/?debug&turbo=12&offline&q=low
// Builds the guided opening click by click, researches into the second era,
// undoes a stray pylon, then quits and continues the saved run.
import { actions, eventually, extract } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

const memo = extract(({ window: w }) => {
  const m = ((w as any).__flow ||= { base: 0, undone: false, quit: false, back: false });
  const d = w.document.body?.dataset;
  if (d?.screen === 'play') {
    const n = Number(d.built);
    if (Number(d.era) >= 1 && !m.base) m.base = n;
    if (m.base && n > m.base) m.extra = true;
    if (m.extra && n === m.base) m.undone = true;
    if (m.quit) m.back = true;
  }
  if (d?.screen === 'title' && m.undone) m.quit = true;
  return { ...m };
});

export const first_era = actions(() => {
  const u = ui.current, b = u.b, m = memo.current;
  const go = (a: any) => [a || 'Wait'];
  if (!u.ready || m.back) return ['Wait'];
  if (u.screen === 'title') return go(b['b-play']);
  if (u.modal === 'research') return go(u.research ? b['m-close'] : b['tech-photonics']);
  if (u.modal) return go(m.undone ? b['m-quit'] : b['m-close']);
  if (m.undone) return go(b['b-menu']);
  if (u.era >= 1) {
    if (m.extra) return go(b['b-undo']);
    return go(u.tool === 'pylon' ? u.free : b['tool-pylon']);
  }
  if (u.research) return ['Wait'];
  if (u.step === 't-photonics') return go(b['b-goal']);
  if (u.step === 'lab') return go(u.tool === 'lab' ? u.free : b['b-goal']);
  if (!u.hint) return ['Wait'];
  if (!u.settled) return ['Wait'];
  if (u.hint === 'place') return go(u.tool !== 'select' && u.tool !== 'belt' ? u.target || b['b-goal'] : b['b-goal']);
  if (u.tool !== 'belt') return go(u.target ? b.belt : b['b-goal']);
  return go(u.target);
});

export const first_line_delivers = eventually(() => ui.current.built >= 2 && ui.current.belts > 0 && !['miner', 'smelter', 'belt'].includes(ui.current.step)).within(30, 'seconds');
export const fabricators_make_logic_cores = eventually(() => ui.current.step === 'lab' || ui.current.step === 't-photonics').within(70, 'seconds');
export const research_opens_the_second_era = eventually(() => ui.current.era === 1 && ui.current.techs >= 1).within(95, 'seconds');
export const undo_reverts_a_placement = eventually(() => memo.current.undone).within(105, 'seconds');
export const progress_survives_quitting = eventually(() => memo.current.back && ui.current.era === 1 && ui.current.built === memo.current.base).within(115, 'seconds');
