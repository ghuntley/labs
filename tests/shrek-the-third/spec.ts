import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const roam_far_far_away = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c.together), or(c.together), or(c.settings), or(c.help), or(c.credits)];
  if (u.screen === 'chapters') return [or(c.card), or(c.card1), or(c.back)];
  if (u.screen === 'chapter') return [or(c['start-ch']), or(c.scene), or(c.scene1), or(c.back)];
  if (u.screen === 'together') return [or(c.brawl), or(c.rush), or(c.mode), or(c.hero), or(c.back)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.restart), or(c.skipscene), or(c.skipscene), or(c.psettings), or(c.quit)];
  if (u.screen === 'failed') return [or(c.retry), or(c.skipscene), or(c.quit)];
  if (u.screen === 'results') return [or(c.next), or(c.again), or(c.quit)];
  if (u.screen !== 'play') return [or(c.tab), or(c.back)];
  if (u.choices) return [or(c.choice), key(49), key(50)];
  if (u.ctrl === 'cine') return [key(32), key(69), 'Wait', 'Wait', key(27)];
  return [...[87, 87, 65, 83, 68, 32, 74, 74, 74, 75, 67, 81, 70, 69, 82, 84].map(key), 'Wait', 'Wait', key(27)];
});
