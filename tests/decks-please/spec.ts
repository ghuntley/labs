import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const turn_pages_flag_and_stamp = actions(() => {
  const u = ui.current;
  const ids = ['play', 'endless', 'pass', 'wire', 'inspect', 'next', 'advance', 'stage', 'r1', 'r3', 'diligence',
    'deck1', 'dossier2', 'value', 'secValue', 'cap', 'r4', 'doc0', 'doc1', 'doc2', 'resume', 'close'];
  return ['Wait', ...ids.flatMap(id => u.clicks[id] ? [u.clicks[id]] : [])];
});
