import { actions } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const or = (a: any) => a ?? 'Wait';
const many = (n: number, a: any[]) => Array.from({ length: n }, () => a).flat();
// Random keys rarely finish a chapter, so occasionally hurry the story along.
const hurry = registerCustomAction('hurry', async (_d, w: any) => { if (w.zeus?.screen === 'play' && !w.zeus.world.over) w.zeus.next(); });
const leap = registerCustomAction('leap', async (_d, w: any, ch: number, phase: number) => { if (w.zeus?.screen === 'title') w.zeus.start(ch, phase); });
const fall = registerCustomAction('fall', async (_d, w: any) => { if (w.zeus?.screen === 'play' && !w.zeus.world.over) w.zeus.lose(); });

export const wander = actions(() => {
  const u = ui.current, c = u.c;
  if (!u.ready) return ['Wait'];
  if (u.modal) return [...many(4, [or(c.resume ?? u.done)]), key(27), or(c.restart), or(c.pauseHelp)];
  switch (u.screen) {
    case 'title': return [...many(3, [or(c.play)]), or(c.resumeRun ?? c.play), or(c.coop), or(c.chapters), or(c.wardrobe), or(c.help),
      leap(1, 2), leap(2, 1), leap(3, 1), leap(4, 1), leap(4, 2), leap(5, 1), leap(5, 3)];
    case 'card': return many(4, [or(c.go), key(13)]);
    case 'play': {
      const keys = [key(74), key(74), key(32), key(75), key(76), key(65), key(68), key(83), key(37), key(39), 'Wait', 'Wait', 'Wait'];
      return u.mode === 'solo' ? [...many(4, keys), ...many(u.t > 1 ? 4 : 1, [hurry()]), fall()] : many(5, keys);
    }
    case 'boon': return many(4, [or(u.choice), key(50)]);
    case 'over': return [or(c.retry), or(c.overQuit)];
    case 'ending': return [or(c.again), or(c.home), or(c.endCoop)];
    case 'podium': return [or(c.next), or(c.leave), 'Wait'];
  }
  return ['Wait'];
});
