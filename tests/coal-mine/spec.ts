// Run on /games/coal-mine/?pace=quick&pilot=1
import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const SPACE = 32, TAB = 9, ENTER = 13, ESC = 27;

export const graft = actions(() => {
  const u = ui.current, b = u.b;
  const some = (...ids: string[]) => ids.map((id) => b[id]).filter(Boolean);
  if (u.menu) return [...some('resume', 'resume', 'resume', 'clockoff', 'tab-settings', 'tab-help', 'tab-shift', 'set-captions', 'set-hints', 'set-autoHold'), 'Wait'];
  if (u.screen === 'title') return b.play ? [b.play, b.play, b.play, ...some('open-help', 'open-settings')] : ['Wait'];
  if (u.screen === 'summary') return [...some('again', 'again', 'to-title'), 'Wait'];
  if (u.screen !== 'play') return ['Wait'];
  if (u.sheet) return [...some('sheet-close'), key(ESC)];
  // R F G Z X arrows Enter Tab
  if (u.packing) return [...some('pk-rotr', 'pk-rotl', 'pk-flip', 'pk-fit', 'pk-fit', 'pk-undo', 'pk-done', 'pk-done', 'pk-drop'), ...u.board, ...(u.held ? [u.held, u.held] : []), ...[82, 70, 71, 71, 90, 37, 38, 39, 40, ENTER, ENTER, TAB].map(key)];
  if (u.mode === 'hew') return [...[SPACE, SPACE, SPACE, SPACE, SPACE, SPACE, 88, 70, 65].map(key), ...u.ground, 'Wait'];
  // Space F R C T G Q E Tab Esc W A S D
  return [...[SPACE, SPACE, SPACE, SPACE, 70, 82, 67, 84, 71, 81, 69, TAB, ESC, 87, 65, 83, 68].map(key), ...some('crew-toggle'), 'Wait', 'Wait'];
});
