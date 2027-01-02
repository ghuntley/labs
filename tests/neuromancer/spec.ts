import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_story = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || key(27), c.ch0 || c['o-subtitles'] || c['o-muted'] || 'Wait', 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait', c.play || 'Wait', c.chapters || 'Wait', c.raid || 'Wait', c.settings || 'Wait', c.help || 'Wait', c.archive || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait', c.resume || 'Wait', c.skipg2 || 'Wait', c.skipg2 || 'Wait', c.restart || 'Wait', c.log || 'Wait', c.quit || 'Wait'];
  if (u.screen === 'play') {
    if (u.mode === 'say') return [key(69), key(69), key(32), c.next || 'Wait', c.autov || 'Wait', c.again || 'Wait', 'Wait', 'Wait', 'Wait'];
    if (u.mode === 'choose') return [c.option || key(49), key(50)];
    if (u.mode === 'failed') return [c.retry || 'Wait', c.skipg || 'Wait'];
    if (u.mode === 'chapterEnd') return [c.go || 'Wait', c.endq || 'Wait'];
    return [...[69, 69, 32, 70, 87, 65, 83, 68, 81, 82, 49, 50, 71].map(key), 'Wait', 'Wait', 'Wait', c.prompt || 'Wait', key(27)];
  }
  return ['Wait'];
});
