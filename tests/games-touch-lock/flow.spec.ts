// Run on /games/bunyip/ with serve-realtime. Enter a dummy code; never submit it.
import { actions, eventually } from '@antithesishq/bombadil';
import { panel } from './cells.ts';
export * from './properties.ts';

export const open_progress_and_type = actions(() => {
  const p = panel.current;
  if (!p.ready || p.length >= 4) return ['Wait'];
  const target = !p.open ? 'labs-open' : !p.progress ? 'labs-progress' : !p.devices ? 'summary' : 'labs-code';
  if (p.focus !== target) return [{ PressKey: { code: 9 } }];
  return [{ PressKey: { code: target === 'labs-code' ? 65 + p.length : 13 } }];
});
export const private_code_remains_editable = eventually(() => panel.current.length === 4).within(15, 'seconds');
