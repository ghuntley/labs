import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const roam_the_pit = actions(() => {
  const u = ui.current, c = u.clicks;
  const any = (...ids: string[]) => ids.map(id => c[id] || 'Wait');
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || key(27), c['o-hints'] || 'Wait', 'Wait'];
  if (u.screen === 'title') return any('play', 'solo', 'solo', 'continue', 'cls-fang', 'cls-bow', 'cls-staff', 'cls-axe', 'skin', 'settings', 'help');
  if (u.screen === 'paused') return any('resume', 'resume', 'quit');
  if (u.screen === 'results') return any('again', 'restart', 'home');
  if (u.offer) return any('card0', 'card1', 'card2');
  if (u.panel) return any('buy', 'tab-talents', 'tab-char', 'tab-shop', 'panelclose', 'panelclose');
  if (u.phase === 'prep') return [...any('ready', 'ready', 'openshop', 'b-talents', 'b-emote'), key(32), key(87)];
  return [...[87, 87, 65, 68, 83, 32, 9, 9, 49, 49, 49, 50, 50, 51, 52, 81, 69, 82, 16, 71].map(key), ...any('slot0', 'slot1', 'slot7'), 'Wait', 'Wait', key(27)];
});
