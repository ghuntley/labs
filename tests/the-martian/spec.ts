import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const explore_the_mission = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || key(27), c['o-muted'] || 'Wait', c['o-dof'] || 'Wait', c['o-autoNext'] || 'Wait', ...u.entries.slice(0, 3), ...u.chapters, 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait', c.solo || 'Wait', c.solo || 'Wait', c.chapters || 'Wait', c.chapters || 'Wait', c.settings || 'Wait', c.help || 'Wait'];
  if (u.screen === 'play') {
    if (u.card) return [c['go-card'] || 'Wait', c['go-card'] || 'Wait', c['go-card'] || 'Wait', c['alt-card'] || key(27), c.replay || 'Wait', ...u.entries.slice(0, 2), 'Wait'];
    return [...[87, 87, 65, 68, 83, 69, 69, 32, 32, 13, 49, 50, 71].map(key), ...u.choices, ...u.choices, c.next || 'Wait', c.go || 'Wait', c.nettoggle || 'Wait', c.aid || 'Wait', 'Wait', 'Wait', key(27), key(74)];
  }
  if (u.screen === 'paused') return [c.resume || 'Wait', c.resume || 'Wait', c.skip || 'Wait', c.skip || 'Wait', c.restart || 'Wait', c.quit || 'Wait', c.settings2 || 'Wait', c.log2 || 'Wait'];
  return ['Wait'];
});
