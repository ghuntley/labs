import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_story = actions(() => {
  const u = ui.current, c = u.clicks, any = (...a: any[]) => [...a.filter(Boolean), 'Wait'];
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return any(u.close, c.chapter, c.scenes, c.scene, c.arena, c['o-muted'], c['o-assist']);
  if (u.screen === 'menu') return any(c.play, c.play, c.book, c.book, c.modes, c.opts, c.help, c.online);
  if (u.screen === 'paused') return any(c.resume, c.resume, c.skipscene, c.skipscene, c.restart, c.quit, c.opts);
  if (u.screen === 'result') return any(c.rnext, c.rnext, c.ralt, c.rquit);
  if (u.choosing) return any(c.choice, key(49));
  return any(...[87, 87, 65, 68, 83, 32, 69, 69, 74, 74, 75, 82, 67, 70, 71, 88].map(key), c.pausebtn);
});
