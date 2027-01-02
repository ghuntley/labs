import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&cap=6: join the broadcast, finish the first chapter, continue
// into the second, skip a scene, leave, then clear a siege wave.
export const finish_a_chapter_then_hold_the_siege = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [c.siege || u.close || 'Wait'];
  if (u.screen === 'title') return [(u.runs ? c.programs : c.play) || 'Wait'];
  if (u.screen === 'result') return [(u.ch === 'trace' || u.kind !== 'done' ? c.rnext : c.rquit) || 'Wait'];
  if (u.screen === 'paused') return [(u.beat === 0 ? c.skipbeat : c.quit) || 'Wait'];
  if (u.ch === 'rooftops' && u.state === 'play') return [c.pause || 'Wait'];
  return ['Wait'];
});
export const joins_the_live_broadcast = eventually(() => ui.current.net.startsWith('Live')).within(40, 'seconds');
export const first_chapter_is_complete = eventually(() => ui.current.screen === 'result' && ui.current.kind === 'done' && ui.current.kicker === 'Chapter 1 complete' && ui.current.final >= 1000).within(80, 'seconds');
export const skips_ahead_in_chapter_two = eventually(() => ui.current.ch === 'rooftops' && (ui.current.beat >= 1 || ui.current.screen === 'result')).within(100, 'seconds');
export const siege_wave_is_cleared = eventually(() => ui.current.ch === 'siege-v1' && /wave [2-9]/.test(ui.current.where)).within(170, 'seconds');
