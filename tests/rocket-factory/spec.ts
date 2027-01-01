import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const build_things = actions(() => {
  const u = ui.current;
  if (u.dialog) return [u.b.resume || u.b['panel-close'] || u.b.no || 'Wait'];
  if (u.screen === 'title') return [u.b.play, u.b.play, u.b.coop].filter(Boolean).concat(u.b.play ? [] : ['Wait']);
  if (u.screen === 'launch') return [u.b.skip || 'Wait'];
  if (u.screen === 'results') return [u.b.keep || 'Wait'];
  if (u.screen !== 'play') return ['Wait'];
  const some = ['g-tool', 'g-auto', 'hint', 'boost', 'tool-drill', 'tool-smelter', 'tool-belt', 'tool-remove', 'tool-undo', 'tool-assembler', 'launch']
    .map((id) => u.b[id]).filter(Boolean);
  // 1 2 3 R Z X H B Space Enter arrows
  return [...some, ...u.ground, ...(u.target ? [u.target, u.target] : []), ...[49, 50, 51, 52, 82, 90, 88, 72, 66, 32, 13, 37, 39, 81].map(key), 'Wait'];
});
