import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&net=1: join a live match, leave it, pick a chapter,
// let the autopilot finish it and carry on into the next.
export const match_then_two_chapters = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(u.runs ? c.select : c.live)];
  if (u.screen === 'chapters') return [or(u.chapClicks[0])];
  if (u.screen === 'paused') return [or(u.live ? c.quit : c.resume)];
  if (u.result) return [or(c.rgo)];
  if (u.live && u.online && u.board) return [or(c.pausebtn)];
  return ['Wait'];
});
export const joins_a_live_match = eventually(() => ui.current.live && ui.current.online && ui.current.net.startsWith('Live')).within(25, 'seconds');
export const chapter_starts_with_a_crew = eventually(() => !ui.current.live && ui.current.runs === 2 && ui.current.netState === 'live').within(45, 'seconds');
export const gameplay_is_played = eventually(() => ui.current.played > 0).within(70, 'seconds');
export const chapter_is_finished = eventually(() => ui.current.result && ui.current.kind === 'end' && ui.current.ch === 0 && ui.current.score > 0).within(100, 'seconds');
export const next_chapter_follows = eventually(() => ui.current.ch === 1 && ui.current.runs === 3 && ui.current.hud && !!ui.current.mode).within(115, 'seconds');
