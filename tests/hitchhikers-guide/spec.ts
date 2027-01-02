import { actions, weighted } from '@antithesishq/bombadil';
import { defaultActions } from '@antithesishq/bombadil/browser/defaults';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults/properties';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const hitch = actions(() => {
  const u = ui.current, c = u.clicks;
  const any = (...list: any[]) => { const l = list.filter(Boolean); return l.length ? l : ['Wait']; };
  if (!u.ready) return ['Wait'];
  if (u.dialog) return any(u.close, u.close, c['o-muted'], key(27));
  if (u.screen === 'title') return any(c.play, c.play, c.play, c.chapters, c.chapters, c.chapters, c['m-solo'], c['m-live'], c.journal, c.settings, c.help);
  if (u.screen === 'select') return any(c.chapter, c.pub, c.pub, c.scene, c.scene, c.back);
  if (u.screen === 'paused') return any(c.resume, c.resume, c.resume, c.restart, c.skipscene, c.skipscene, c.skipgame, c.quit, c.tochapters, c.journal2);
  if (u.screen === 'ending') return any(c.ehome);
  if (u.result) return any(c.rgo, c.rgo, c.ralt, c.rquit);
  if (u.talk) return any(c.choice || c.next, c.choice || c.next, c.choice || c.next, key(32), c.skiptalk, c.skiptalk, c.autobtn, 'Wait', 'Wait', key(27));
  if (u.quiz) return any(c.answer, c.answer, key(49), key(50), 'Wait', key(27));
  if (u.fold) return any(c.item, c.item, c.foldhelp, ...[68, 65, 49, 50, 72, 32, 27].map(key), 'Wait');
  // the title card holds the first line back for a moment
  if (u.state === 'talk') return any('Wait', 'Wait', 'Wait', key(32), key(88));
  return any(...[68, 32, 32, 87, 87, 65, 83, 69, 81, 71, 49, 72, 27].map(key), c.prompt, c.prompt, 'Wait', 'Wait', 'Wait');
});
// Lean toward playing, so the explorer gets past the title card of each scene.
export const hitch_around_the_galaxy = weighted([[8, hitch], [1, defaultActions]]);
