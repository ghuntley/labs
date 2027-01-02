import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_war = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || key(27), c.ch0 || c.congo || c.offer || c.tab || c['o-subtitles'] || 'Wait', c.offer || c.congo || 'Wait', 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait', c.play || 'Wait', c.chapters || 'Wait', c.contracts || 'Wait', c.coop || 'Wait', c.codex || 'Wait', c.settings || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait', c.resume || 'Wait', c.skipf || 'Wait', c.skipf || 'Wait', c.skipf || 'Wait', c.restart || 'Wait', c.quit || 'Wait'];
  if (u.screen === 'result') return [c.resgo || 'Wait', c.resalt || 'Wait', c.resq || 'Wait'];
  if (u.mode === 'talk') return [key(32), key(69), c.nextb || 'Wait', c.skipb || 'Wait', c.skipb || 'Wait', c.autob || 'Wait', 'Wait', 'Wait'];
  if (u.mode === 'choice') return [c.option || key(49), c.option2 || key(50), 'Wait'];
  if (u.screen === 'play') return [...[87, 87, 65, 68, 83, 74, 74, 75, 32, 81, 69, 9, 71, 37, 39].map(key), 'Wait', 'Wait', 'Wait', key(27), key(27)];
  return ['Wait'];
});
