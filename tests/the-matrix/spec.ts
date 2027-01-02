import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_film = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c.ch2), or(c.ch3), or(c.scenes), or(c.scene), or(c.spar), or(c.siege), or(c.ladder), or(c['o-muted']), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.programs), or(c.programs), or(c.settings), or(c.help), or(c.online)];
  if (u.screen === 'result') return [or(c.rnext), or(c.rnext), or(c.ralt), or(c.rquit)];
  if (u.screen === 'play') return [...[32, 32, 69, 69, 74, 74, 75, 70, 67, 81, 87, 65, 68, 83, 16, 49, 50].map(key), or(c.choice), or(c.qte), 'Wait', 'Wait', 'Wait', key(27)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.skipbeat), or(c.skipbeat), or(c.restart), or(c.restartch), or(c.quit), or(c.settings2)];
  return ['Wait'];
});
