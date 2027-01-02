import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_through_the_feed = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-muted']), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c.rush), or(c['m-solo']), or(c['m-live']), or(c.journal), or(c.settings), or(c.help)];
  if (u.screen === 'select') return [or(c.chapter), or(c.other), or(c.flight), or(c.flight), or(c.scene), or(c.chapgo), or(c.back)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.restart), or(c.skipscene), or(c.quit), or(c.tochapters), or(c.journal2)];
  if (u.screen === 'ending') return [or(c.ehome)];
  if (u.result) return [or(c.rgo), or(c.rgo), or(c.ralt), or(c.rquit)];
  if (u.talk) return [or(c.choice || c.next), or(c.choice || c.next), or(c.skiptalk), or(c.skiptalk), or(c.insight), or(c.autobtn), key(27)];
  if (u.rite) return [or(c.rite), key(32), key(87), key(68), 'Wait', key(27)];
  if (u.sift) return [or(c.siftkeep), or(c.siftskip), key(32), 'Wait', key(27)];
  if (u.dance) return [...[37, 38, 39, 40].map(key), or(c.dance), 'Wait', key(27)];
  return [...[87, 87, 65, 68, 83, 32, 32, 69, 75, 71, 90, 70, 88].map(key), or(c.prompt), or(c.target), or(c.buy), or(c.dismiss), 'Wait', 'Wait', 'Wait', key(27)];
});
