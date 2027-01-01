import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const heckle_frank = actions(() => {
  const u = ui.current, c = u.c, or = (a: any) => a ?? 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.screen === 'paused' && u.modal === 'pauseMenu') return [or(c.resume), or(c.resume), or(c.restart), or(c.quit), or(c.pauseSettings)];
  if (u.modal) return [or(u.done), key(27)];
  switch (u.screen) {
    case 'title': return [or(c.play), or(c.play), or(c.live), or(c.episodes), or(c.files), or(c.help)];
    case 'play': return [...[65, 83, 68, 70, 65, 83, 32, 69].map(key), ...u.pad, 'Wait', 'Wait', 'Wait', or(c.pause)];
    case 'result': return [or(c.next), or(c.next), or(c.home)];
    case 'perks': return [or(u.perk), key(50)];
    case 'finale': return [or(u.ask), key(51)];
    case 'ending': return [or(c.endNext), key(13)];
    case 'podium': return [or(c.skip), or(c.leave), 'Wait'];
  }
  return ['Wait'];
});
