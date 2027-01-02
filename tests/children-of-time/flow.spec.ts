import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: join the live weave, pause and leave; then play the
// first two chapters offline, from the Brin 2 to Portia's first hunts.
export const join_leave_and_finish_two_chapters = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.solo : c.play) || 'Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.runs === 1) return [u.net.startsWith('Live') && c.pause ? c.pause : 'Wait'];
  if (u.screen === 'result' && u.ch === 0) return [c.rgo || 'Wait'];
  return ['Wait'];
});
export const joins_the_live_weave = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const offline_run_is_solo = eventually(() => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.net === 'Solo').within(45, 'seconds');
export const reaches_the_escape_run = eventually(() => ui.current.mode === 'run' && ui.current.phase === 'play').within(50, 'seconds');
export const reaches_the_first_puzzle = eventually(() => ui.current.puzzle && ui.current.mode === 'puzzle').within(60, 'seconds');
export const first_chapter_is_complete = eventually(() => ui.current.screen === 'result' && ui.current.won && ui.current.ch === 0 && ui.current.final > 500).within(70, 'seconds');
export const hunts_as_portia = eventually(() => ui.current.ch === 1 && ui.current.mode === 'hunt' && ui.current.phase === 'play').within(80, 'seconds');
export const second_chapter_is_complete = eventually(() => ui.current.screen === 'result' && ui.current.won && ui.current.ch === 1 && ui.current.final > 500).within(105, 'seconds');
