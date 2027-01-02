import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_story = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [key(27)];
  if (u.sheet) return [c.close || key(27), c.ch1 || c['o-subtitles'] || 'Wait', c['o-assist'] || 'Wait', 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait', c.play || 'Wait', c.chapters || 'Wait', c.coop || 'Wait', c.settings || 'Wait', c.about || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait', c.resume || 'Wait', c.skipg || 'Wait', c.restart || 'Wait', c.recap || 'Wait', c.psettings || 'Wait', c.quit || 'Wait'];
  if (u.screen === 'result') return [c.next || 'Wait', c.again || 'Wait', c.home || 'Wait'];
  if (u.screen === 'play') {
    if (u.mode === 'say') return [key(69), key(69), key(32), c.skip || 'Wait', 'Wait', 'Wait', 'Wait'];
    if (u.ask) return [c.option || key(49), key(50), key(51), 'Wait'];
    if (u.mode === 'case') return [c.nameb || 'Wait', c.echob || 'Wait', c.prompt || key(69), key(87), key(65), 'Wait', key(27)];
    return [c.todo || 'Wait', c.todo || 'Wait', c.prompt || key(69), c.echob || 'Wait', ...[69, 32, 87, 65, 83, 68, 81].map(key), 'Wait', 'Wait', 'Wait', key(27)];
  }
  return ['Wait'];
});
