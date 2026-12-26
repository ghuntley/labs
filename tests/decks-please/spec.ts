import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const turn_pages_flag_and_stamp = actions(() => {
  const u = ui.current;
  const ids = ['play', 'endless', 'pass', 'wire', 'inspect', 'next', 'advance', 'stage', 'r1', 'r3', 'diligence',
    'deck1', 'dossier2', 'value', 'secValue', 'cap', 'r4', 'doc0', 'doc1', 'doc2', 'motion', 'resume', 'close'];
  const arrows = u.screen === 'review' && !u.dialog ? [37, 38, 39, 40] : [];
  return ['Wait', ...arrows.map(code => ({ PressKey: { code } })), ...ids.flatMap(id => u.clicks[id] ? [u.clicks[id]] : [])];
});
