import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_kitchens = actions(() => {
  const u = ui.current, c = u.c, or = (a: any) => a ?? 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.modal === 'pauseMenu') return [or(c.resume), or(c.resume), or(c.restart), or(c.quit), or(c.pauseSettings), or(c.pauseHelp)];
  if (u.modal === 'briefMenu') return [or(c.cook), or(c.cook), or(c.cook), or(u.done)];
  if (u.modal === 'onlineMenu') return [or(c.quickJoin), or(c.quickJoin), or(c.host), or(c.cancelLobby), or(u.done)];
  if (u.modal === 'levelMenu') return [or(u.level), or(u.done)];
  if (u.modal) return [or(u.done), key(27)];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.local), or(c.online), or(c.levels), or(c.hats), or(c.help), or(u.elon), or(u.swap)];
  if (u.screen === 'play') return [...[68, 87, 87, 83, 65, 39, 38, 32, 32, 69, 69, 81, 70, 16, 13].map(key), 'Wait', 'Wait', 'Wait', or(c.pause)];
  if (u.screen === 'result') return [or(c.next), or(c.next), or(c.again), or(c.home)];
  return ['Wait'];
});
