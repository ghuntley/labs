import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const some = (...a: any[]) => { const l = a.flat().filter(Boolean); return l.length ? l : ['Wait']; };
export const wander = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return some(u.close, c.resume, c.restart, c.skipit, c.quit, c['o-hints'], c['o-captions'], c.reveal, u.tabs, u.chapters.slice(0, 4));
  if (u.sheet) return some(c.go, c.go, c.go, c.alt1, c.back, c.role1, c['resume-free'], u.tiles.slice(0, 6), u.tabs);
  if (u.screen === 'title') return some(c.play, c.play, c.live, c.live, c.free, c.free, c.chapters, c.codex, c.help, c.settings);
  if (u.screen === 'story') return some(c.talk, c.talk, c.skip, c.skip, c.skip, c.autoplay, c.replay, c['s-log'], c.pause2, u.pick, u.pick, key(32), key(49));
  if (u.screen === 'play') return some('Wait', 'Wait', c.hint, c.call, c.pause, c.rules, u.acts.slice(0, 5), [9, 13, 69, 72, 82, 90, 37, 38, 39, 40, 49, 50].map(key));
  return ['Wait'];
});
