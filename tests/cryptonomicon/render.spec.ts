import { actions, always, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&q=low: the full post-processing path through the title, a street, a conversation and a drive.
export const render_through_the_opening = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  return ['Wait'];
});
export const full_pipeline_is_active = always(() => !ui.current.ready || ui.current.passes.includes('vol'));
export const renders_a_conversation = eventually(() => ui.current.talk || ui.current.step > 0).within(45, 'seconds');
export const renders_a_drive = eventually(() => ui.current.view === 'drive' && ui.current.active).within(80, 'seconds');
