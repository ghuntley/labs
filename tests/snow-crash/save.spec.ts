import { actions, always, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min&ch=20: read a few lines, save and quit, then continue.
export const leave_and_come_back = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.screen === 'title') return [c.play || 'Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.runs > 1) return ['Wait'];
  return [((u.mark?.i ?? 0) < 3 ? c.line : c.pause) || 'Wait'];
});
export const continue_is_offered_after_leaving = eventually(() => ui.current.screen === 'title' && ui.current.label === 'Continue' && ui.current.at === '20.0').within(40, 'seconds');
export const continue_returns_to_the_same_line = eventually(() => ui.current.runs === 2 && ui.current.playing && ui.current.ch === 20 && Number(ui.current.info.split('/')[0]) >= 4).within(60, 'seconds');
export const coming_back_never_restarts_the_conversation = always(() => ui.current.runs < 2 || !ui.current.info || Number(ui.current.info.split('/')[0]) >= 4);
