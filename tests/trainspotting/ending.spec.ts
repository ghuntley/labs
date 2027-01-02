import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&q=min&ch=getaway&s=bridge: finish the last chapter, read the
// epilogue and the credits, then pick a single scene from the chapter list.
export const finish_the_story = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.result) return [or(c.rgo)];
  if (u.screen === 'ending') return [or(c.endabout), or(c.endgo)];
  if (u.screen === 'info') return [or(/^\d/.test(u.info) ? c.scene2 : c.back)];
  if (u.screen === 'title') return [or(c.select)];
  if (u.screen === 'chapters') return [or(c.scenes)];
  if (u.screen === 'paused') return [or(c.resume)];
  return ['Wait'];
});
export const the_last_chapter_ends = eventually(() => ui.current.result && ui.current.kind === 'end' && ui.current.ch === 19).within(70, 'seconds');
export const the_epilogue_follows = eventually(() => ui.current.screen === 'ending' && ui.current.roll === 5).within(80, 'seconds');
export const back_at_the_start = eventually(() => ui.current.screen === 'title').within(100, 'seconds');
export const scenes_are_listed = eventually(() => ui.current.scenes > 1).within(110, 'seconds');
export const a_chosen_scene_starts = eventually(() => ui.current.ch === 0 && ui.current.scene === 1 && ui.current.runs === 2 && !!ui.current.mode).within(120, 'seconds');
