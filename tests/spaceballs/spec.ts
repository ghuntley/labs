import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_film = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.screen === 'loading') return ['Wait'];
  if (u.dialog) return [or(u.close), 'Wait'];
  if (u.screen === 'menu') return [or(c.mPlay), or(c.mContinue || c.mPlay), or(c.mScenes), or(c.mScenes), or(c.mScenes), or(c.mSettings), or(c.mHelp), or(c.mCredits)];
  if (u.screen === 'scenes') return c.first ? [or(c.first), or(c.last), or(c.last)] : [or(c.gunners), or(c.deal), or(c.beam), or(c.back)];
  if (u.screen === 'paused') return [or(c.pResume), or(c.pResume), or(c.pSkip), or(c.pSkip), or(c.pRetry), or(c.pQuit), or(c.pSettings)];
  if (u.screen === 'results') return [or(c.rNext), or(c.rAgain), or(c.rMenu)];
  if (u.screen !== 'play') return [or(c.back), key(27)];
  if (u.choices) return [or(c.choice), key(49)];
  return [...[87, 87, 65, 83, 68, 32, 32, 32, 69, 75, 81, 13, 71].map(key), or(c.prompt || c.cue || c.key), 'Wait', 'Wait', key(27)];
});
