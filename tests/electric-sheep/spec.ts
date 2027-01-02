import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const any = (...a: any[]) => { const l = a.flat().filter(Boolean); return l.length ? l : ['Wait']; };
export const wander_the_case = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready) return ['Wait'];
  if (u.dialog) return any(u.close, u.ch3, u.chs, u.tabs, c['o-muted'], c['o-auto'], 'Wait');
  if (u.screen === 'title') return any(c.play, c.play, c.chapters, c.chapters, c.wedge, c.settings, c.help);
  if (u.screen === 'paused') return any(c.resume, c.resume, c.restart, c.quit, c.file2, c.settings2);
  const common = [c.pause, 'Wait'];
  switch (u.mode) {
    case 'talk': return any(c.line, key(32), key(32), key(13), c.skip, c.auto, c.backlog, c.file, common);
    case 'card': return any(key(32), common);
    case 'choose': return any(u.opts, key(49), key(50), common);
    case 'explore': return any(u.spots, c.leave, key(37), key(39), common);
    case 'doc': return any(c.docok, common);
    case 'vk': return any(u.qs, u.marks, u.dodges, c['vk-hurry'], c['v-human'], c['v-android'], key(90), 'Wait', 'Wait', common);
    case 'trial': return any(u.panel, key(32), key(87), key(65), key(68), c['trial-skip'], 'Wait', common);
  }
  return any(common);
});
