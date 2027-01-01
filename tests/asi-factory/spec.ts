import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

// Run on /games/asi-factory/?debug&q=low, or on a staged base such as ?demo=war&q=low.
const key = (code: number) => ({ PressKey: { code } });
export const build_and_explore = actions(() => {
  const u = ui.current, b = u.b;
  const some = (...a: any[]) => { const l = a.filter(Boolean); return l.length ? l : ['Wait']; };
  if (!u.ready) return ['Wait'];
  if (u.modal === 'labs') return some(b.labs);
  if (u.modal) return some(b['m-close'], b['m-resume'], b['m-resume'], b['m-quit'], b.anyTech, b.aid, b['c-strike'], b['doc-legion'], b['m-yes'], b['m-keep'], key(27));
  if (u.screen === 'title') return some(b['b-play'], b['b-play'], b['b-play'], b['b-new'], b['b-settings'], b['b-help']);
  if (u.views === 'cine') return some(b['b-skip'], 'Wait');
  if (u.mode === 'galaxy') return some(b['g-launch'], b['g-launch'], b['g-all'], b['g-lance'], b['g-recall'], b['b-leave'], ...u.ground, ...[37, 39, 13, 32].map(key), 'Wait');
  // 1-4 R Z X B T G C E V F J Q Space Enter arrows
  return some(b['b-goal'], b['b-goal'], u.target, u.target, u.free, b['b-strike'], b['i-link'], b['i-rot'], b['b-galaxy'], b['tool-fab'], b.belt, ...u.ground,
    ...[49, 50, 51, 52, 82, 90, 88, 66, 84, 71, 67, 69, 86, 70, 74, 81, 32, 13, 37, 39].map(key), 'Wait');
});
