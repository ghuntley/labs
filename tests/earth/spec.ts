import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const roam_the_planet = actions(() => {
  const u = ui.current, c = (id: string) => u.clicks[id] || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.atlas) return [u.fresh || 'Wait', c('atlas-close')];
  if (u.screen === 'title') return [c('play'), c('explore'), c('title-atlas')];
  if (u.screen === 'paused') return [c('resume'), c('resume'), c('abandon'), c('quit')];
  if (u.result) return [c('again'), c('stay')];
  const x = u.width / 2, y = u.height / 2;
  const drag = (dx: number, dy: number) => ({ MouseDrag: { from: { x, y }, to: { x: x + dx, y: y + dy }, steps: 6, delayMillis: 20 } });
  if (u.mode === 'dive') return ['Wait', 'Wait', key(65), key(68), key(87), key(83), drag(40, 20)];
  return ['Wait', c('act-main'), c('act-alt'), c('crew-btn'), c('sun-btn'), c('atlas-btn'), c('ping-btn'), drag(120, 40), drag(-80, -60),
    { ScrollUp: { origin: { x, y }, distance: 600 } }, { ScrollDown: { origin: { x, y }, distance: 400 } },
    ...[71, 72, 74, 80, 78, 84, 75, 67].map(key)];
});
