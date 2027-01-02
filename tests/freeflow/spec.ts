import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

// Run against ?q=min&quick=1&speed=2
const key = (code: number) => ({ PressKey: { code } });
export const brawl = actions(() => {
  const u = ui.current, c = (id: string) => u.b[id] || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.panel) return [c('panel-close'), c('panel-close'), c('pk-guide'), c('doc-back')];
  if (u.screen === 'title') return [...Array(8).fill(c('play')), ...['mode-duel', 'mode-ginyu', 'mode-juniors', 'mode-survival', 'mode-training', 'mode-live-duel', 'mode-live-coop', 'hero-1', 'hero-2', 'lv-0', 'lv-2', 'm-help', 'm-settings', 'm-packs'].map(c)];
  if (u.screen === 'pause') return ['resume', 'resume', 'resume', 'p-quit', 'p-restart', 'p-skip', 'p-tune', 'p-help'].map(c);
  if (u.screen === 'results') return ['r-again', 'r-retry', 'r-next', 'r-menu'].map(c);
  if (u.over) return ['Wait'];
  // Keep a beatdown going, and answer with a takedown once the combo is long.
  if (u.beat > 0) return [...Array(8).fill(74), 76, 16].map(key);
  if (u.combo >= 10) return [...Array(8).fill(74), 70, 70, 70, 75, 76].map(key);
  return ['Wait', u.field || 'Wait', u.field || 'Wait', c('h-menu'), ...[...Array(14).fill(74), 75, 75, 75, 75, 76, 76, 76, 16, 16, 69, 69, 69, 70, 70, 82, 32, 67, 81, 87, 65, 68].map(key)];
});
