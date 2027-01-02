import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_storybook = actions(() => {
  const u = ui.current, c = u.clicks;
  const any = (...xs: any[]) => { const o = xs.filter(Boolean); return o.length ? o : ['Wait']; };
  if (!u.ready) return ['Wait'];
  if (u.dialog) return any(u.close, c.chapter, c.more, c.scene, c.tab, c.stab, c.hero, c['o-hints'], c['o-subtitles'], 'Wait');
  if (u.screen === 'title') return any(c.play, c.play, c.play, c.chapters, c.rumble, c.settings, c.help);
  if (u.screen === 'result') return any(c.next, c.next, c.retry, c.again, c.skipfail, c.tomenu, 'Wait');
  if (u.screen === 'paused') return any(c.resume, c.resume, c.skipscene, c.skipscene, c.restart, c.recap, c.settings2, c.quit);
  if (u.screen === 'play') {
    if (u.mode === 'choose') return any(c.choice, key(49), key(50), 'Wait');
    if (u.mode === 'cine') return any(c.skip, key(69), key(32), 'Wait', 'Wait');
    return any(...[87, 87, 65, 68, 83, 32, 74, 74, 69, 82, 67, 71, 84].map(key), c.prompt, c.prompt, 'Wait', 'Wait', key(27));
  }
  return ['Wait'];
});
