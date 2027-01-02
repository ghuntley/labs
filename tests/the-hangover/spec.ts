import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

// Run with ?test&stay&cold&q=min
const key = (code: number) => ({ PressKey: { code } });
export const wander_the_weekend = actions(() => {
  const u = ui.current, c = u.c, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close), 'Wait'];
  switch (u.menu) {
    case 'title': return [or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c.board), or(c.sides), or(c.settings), or(c.help), or(c.modeSolo), or(c.modeOnline)];
    case 'chapters': return [or(c.startChapter), or(c.startChapter), or(c.ch7), or(c.ch4), or(c.scene2), or(c.back)];
    case 'sides': return [or(c.side), or(c.back)];
    case 'settings': return [or(c['tab-sound']), or(c['tab-picture']), or(c['tab-keys']), or(c['set-easy']), or(c.back), or(c.back)];
    case 'board': return [or(c['tab-photos']), or(c['tab-said']), or(c.back)];
    case 'pause': return [or(c.resume), or(c.resume), or(c.skipScene), or(c.skipScene), or(c.skipScene), or(c.retry), or(c.quit), or(c.pauseBoard), or(c.pauseChapters)];
    case 'failed': return [or(c.again), or(c.skipScene), or(c.quit)];
    case 'results': return [or(c.next), or(c.replay), or(c.home)];
    case '': break;
    default: return [or(c.back)];
  }
  if (u.choices > 0) return [or(c.choice), or(c.choice2), key(49)];
  if (u.cine) return [or(c.skip), key(69), 'Wait', 'Wait'];
  return [...[87, 87, 87, 65, 83, 68, 69, 69, 32, 81, 82, 70, 67, 71].map(key), or(c.prompt), or(c.pal), 'Wait', 'Wait', key(27)];
});
