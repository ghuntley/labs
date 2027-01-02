import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_chronicle = actions(() => {
  const u = ui.current, c = u.clicks;
  const any = (...xs: any[]) => { const o = xs.filter(Boolean); return o.length ? o : ['Wait']; };
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return any(u.close, c.chapter, c.tab, c['o-hints'], c['o-subtitles'], 'Wait');
  if (u.screen === 'title') return any(c.play, c.play, c.play, c.chapters, c.purge, c.settings, c.codex);
  if (u.screen === 'card') return any(c.cgo);
  if (u.screen === 'summary') return any(c.sgo, c.perk, c.perk, c.squit);
  if (u.screen === 'paused') return any(c.resume, c.resume, c.skipbeat, c.skipbeat, c.restart, c.quit, c.settings2);
  if (u.screen === 'play') {
    if (u.ui === 'talk') return any(c.next, c.next, c.next, c.skip, c.replay, c.autovoice, 'Wait', 'Wait', 'Wait', 'Wait', key(86), key(27));
    if (u.ui === 'rite') return any(key(32), key(32), key(65), key(68), key(49), key(50), 'Wait');
    if (u.ui) return any(c.opt, c.opt2, c.pgo, c.pfocus, 'Wait');
    return any(...[74, 74, 75, 32, 81, 82, 69, 65, 68, 87, 83, 71].map(key), c.prompt, c.leave, 'Wait', 'Wait', key(27));
  }
  return ['Wait'];
});
