import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

// Run against ?q=min&quick=1&speed=2
const key = (code: number) => ({ PressKey: { code } });
export const play_a_match = actions(() => {
  const u = ui.current, c = (id: string) => u.b[id] || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.panel) return [c('panel-close'), c('panel-close'), c('pv-join'), c('pv-create'), c('live-coop'), c('lost-solo'), c('go-0'), c('go-1'), c('op-1'), c('op-3')];
  if (u.screen === 'title') return [c('play'), c('play'), c('play'), c('play'), c('hero-1'), c('hero-2'), c('hero-3'), c('hero-4'), c('rung-0'), c('rung-5'), c('m-ladder'), c('m-settings'), c('m-help'), c('m-private'), c('m-live')];
  if (u.screen === 'lobby') return [c('l-cancel'), c('l-ai')];
  if (u.screen === 'pause') return [c('resume'), c('resume'), c('p-quit'), c('p-restart'), c('p-side')];
  if (u.screen === 'results') return [c('r-again'), c('r-menu')];
  if (u.over) return ['Wait'];
  if (u.shop) return [c('buy'), c('buy'), c('buy-salve'), c('sell'), c('it-0'), c('shop-x')];
  if (u.scores) return [c('scores')];
  const g = u.ground || 'Wait', f = u.foe || g;
  return ['Wait', g, g, f, f, f, u.side || 'Wait', c('ab-0'), c('ab-1'), c('ab-2'), c('ab-3'), c('ab-4'), c('quick'), c('tal-0'), c('shopbtn'), c('h-scores'), c('h-ping'), c('ping-1'),
    c('recall'), c('it-0'), u.map || 'Wait', c('h-center'),
    ...[81, 81, 87, 69, 82, 32, 32, 65, 83, 84, 71, 49, 67].map(key)];
});
