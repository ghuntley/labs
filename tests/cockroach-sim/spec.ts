import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const scuttle_about = actions(() => {
  const u = ui.current, c = (id: string) => u.clicks[id] || 'Wait';
  if (!u.ready || u.screen === 'none') return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [c('play'), c('solo'), c('open-settings'), c('open-help')];
  if (u.screen === 'play') return [...[87, 87, 65, 68, 83, 32, 16, 69, 67].map(key), 'Wait', 'Wait', key(27)];
  if (u.screen === 'molt') return [c('molt')];
  if (u.screen === 'paused') return [c('resume'), c('resume'), c('quit')];
  return [c('again'), c('to-title')];
});
