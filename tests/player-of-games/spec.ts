import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const some = (...a: any[]) => { const l = a.flat().filter(Boolean); return l.length ? l : ['Wait']; };
export const wander = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return some(u.close, c.resume, c.quit, c.concede, c['o-auto'], c['o-marks'], u.tabs, u.chapters.slice(0, 4));
  if (u.sheet) return some(c.go, c.go, c.go, c.alt1, u.pick, u.prep.slice(0, 3), u.tiles.slice(0, 4), u.tabs);
  if (u.screen === 'title') return some(c.play, c.play, c.cycle, c.cycle, c.live, c.free, c.free, c.chapters, c.career, c.codex, c.settings);
  if (u.screen === 'story') return some(c.talk, c.talk, c.skip, c.skip, c.autoplay, c['s-log'], c.pause2, u.pick, key(32), key(49));
  if (u.screen === 'play') return some('Wait', 'Wait', c.hint, c.confirm, c.end, c.undo, c.fast, c.pause, u.acts.slice(0, 4), [9, 13, 72, 37, 38, 39, 40, 49, 81, 82].map(key));
  return ['Wait'];
});
