import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: join the live network, pause and leave; then play the
// whole first chapter solo and continue into the second.
export const join_leave_and_finish_a_chapter = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.runs === 1) return [u.net.startsWith('Live') && c.pause ? c.pause : 'Wait'];
  if (u.cleared === 1 && u.card && c['alt-card']) return [c['go-card'] || 'Wait'];
  return ['Wait'];
});
export const joins_the_live_network = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const solo_run_starts = eventually(() => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.net === 'Solo').within(45, 'seconds');
export const walks_on_the_surface = eventually(() => ui.current.runs === 2 && ui.current.kind === 'field' && ui.current.phase === 'play').within(70, 'seconds');
export const first_chapter_is_cleared = eventually(() => ui.current.cleared === 1 && ui.current.cardKind === 'chapter').within(100, 'seconds');
export const second_chapter_begins = eventually(() => ui.current.ch === 2 && ui.current.kind === 'calc' && ui.current.phase === 'play').within(115, 'seconds');
