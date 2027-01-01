import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const roam_the_arena = actions(() => {
  const u = ui.current, c = u.c, or = (a: any) => a ?? 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.screen === 'paused' && u.modal === 'pauseMenu') return [or(c.resume), or(c.resume), or(c.restart), or(c.quit), or(c.pauseSettings)];
  if (u.modal) return [or(u.done), key(27)];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.coop), or(c.rounds), or(c.wardrobe), or(c.help)];
  if (u.screen === 'play') return [...[68, 68, 87, 83, 65, 39, 38, 32, 32, 69].map(key), 'Wait', 'Wait', 'Wait', or(c.pause)];
  if (u.screen === 'result') return [or(c.next), or(c.next), or(c.home)];
  if (u.screen === 'perks') return [or(u.perk), key(50)];
  if (u.screen === 'podium') return [or(c.skip), or(c.leave), 'Wait'];
  return ['Wait'];
});
