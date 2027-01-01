import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

// Run against ?q=min&quick=1&speed=2
const key = (code: number) => ({ PressKey: { code } });
export const command_a_battle = actions(() => {
  const u = ui.current, c = (id: string) => u.b[id] || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.panel) return [c('panel-close'), c('pv-join'), c('rung-0')];
  if (u.screen === 'title') return [c('play'), c('play'), c('play'), c('fac-1'), c('fac-2'), c('m-ladder'), c('m-settings'), c('m-private')];
  if (u.screen === 'lobby') return [c('l-cancel'), c('l-ai')];
  if (u.screen === 'pause') return [c('resume'), c('resume'), c('p-quit'), c('p-restart')];
  if (u.screen === 'results') return [c('r-again'), c('r-menu')];
  if (u.over) return ['Wait'];
  const x = u.width / 2, y = u.height / 2;
  if (u.mode) return [u.ground || 'Wait', u.ground || 'Wait', c('m-ok'), c('m-no'), u.centre || 'Wait'];
  return ['Wait', c('doc-0'), c('b-2'), c('b-2'), c('b-5'), c('b-1'), c('t-1'), c('t-2'), c('t-3'), c('u-0'), c('p-0'), c('p-1'), c('p-3'),
    c('c-army'), c('c-army'), c('c-attack'), c('c-retreat'), c('c-hold'), c('c-home'), c('s-steward'), u.centre || 'Wait',
    { MouseDrag: { from: { x: x - 200, y: y - 150 }, to: { x: x + 200, y: y + 100 }, steps: 6, delayMillis: 20 } },
    ...[81, 69, 82, 72, 90, 88, 84, 32, 49].map(key)];
});
