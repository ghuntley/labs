import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const brawl = actions(() => {
  const u = ui.current;
  if (!u.screen && u.entry) return [u.entry];
  if (u.screen === 'title') return [u.clicks.playBtn || 'Wait', u.clicks.playBtn || 'Wait', u.clicks.quickBtn || 'Wait'];
  if (u.screen === 'play') return [key(37), key(38), key(39), key(40), key(32), key(32), key(13), 'Wait', 'Wait'];
  if (u.screen === 'pause') return [u.clicks.resumeBtn || 'Wait'];
  if (u.screen === 'scores') return [u.clicks.nextBtn || 'Wait'];
  if (u.screen === 'setup') return [u.clicks.setupGo || 'Wait', u.clicks.setupBack || 'Wait'];
  if (u.screen === 'help') return [u.clicks.helpBack || 'Wait'];
  if (u.screen === 'settings') return [u.clicks.setBack || 'Wait'];
  if (u.screen === 'room') return [u.clicks.roomBack || 'Wait'];
  return ['Wait'];
});
