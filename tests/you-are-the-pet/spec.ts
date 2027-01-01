import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const or = (a: any) => a ?? 'Wait';
export const scamper = actions(() => {
  const u = ui.current, c = u.c;
  if (!u.ready) return ['Wait'];
  if (u.modal) return [or(c.resume ?? u.done), key(27), or(c.restart), or(c.pauseHelp)];
  switch (u.screen) {
    case 'title': return [or(c.play), or(c.play), or(c.resumeRun ?? c.play), or(c.party), or(c.closet), or(c.help)];
    case 'card': return [or(c.go), key(13)];
    case 'play': return [key(69), key(69), key(32), key(74), key(65), key(68), key(83), key(37), key(39), 'Wait', 'Wait', 'Wait', or(c.skipLesson)];
    case 'evolve': return [or(u.choice), key(50)];
    case 'over': return [or(c.retry), or(c.giveUp)];
    case 'ending': return [or(c.again), or(c.home), or(c.endParty)];
    case 'podium': return [or(c.next), or(c.leave), 'Wait'];
  }
  return ['Wait'];
});
