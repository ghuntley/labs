import { actions, always, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against the plain game URL: advance two steps, quit, and continue from the same step.
const STOP = 2;
export const quit_and_continue = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.runs > 1) return ['Wait'];
  if (u.screen === 'paused') return [or(u.beat >= STOP ? c.quit : c.skipstep || c.resume)];
  if (u.beat >= STOP || u.mode === 'play') return [{ PressKey: { code: 27 } }];
  if (u.mode === 'talk') return [{ PressKey: { code: 88 } }];
  return ['Wait'];
});
export const leaving_mid_chapter_is_remembered = eventually(() => ui.current.screen === 'title' && ui.current.savedCh === 1 && ui.current.savedBeat === STOP && ui.current.playLabel === 'Continue').within(60, 'seconds');
export const continue_resumes_the_saved_step = eventually(() => ui.current.runs === 2 && ui.current.screen === 'play' && ui.current.ch === 1 && ui.current.beat === STOP).within(80, 'seconds');
export const continue_never_restarts_the_chapter = always(() => ui.current.runs < 2 || ui.current.screen !== 'play' || ui.current.loading || ui.current.beat >= STOP);
