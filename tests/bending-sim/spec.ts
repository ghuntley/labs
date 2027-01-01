import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_valleys = actions(() => {
  const u = ui.current, c = u.clicks;
  const any = (...ids: string[]) => ids.map(id => c[id] || 'Wait');
  if (!u.ready) return ['Wait'];
  if (u.dialog && u.dialog !== 'pauseMenu') return [u.close || key(27), u.close || key(27), ...u.tabs, c['o-captions'] || 'Wait'];
  if (u.screen === 'title') return any('play', 'play', 'play', 'coop', 'coop', 'sandbox', 'sandbox', 'valleys', 'help', 'settings');
  if (u.screen === 'select') return [u.level || 'Wait', u.level || 'Wait', ...any('selectBack')];
  if (u.screen === 'paused') return any('resume', 'resume', 'resume', 'restart', 'pauseHelp', 'pauseSettings', 'quit');
  if (u.screen === 'result') return any('next', 'next', 'again', 'home');
  const x = u.vw / 2, y = u.vh * 0.45;
  const drag = (ox: number, oy: number, dx: number, dy: number) => ({ MouseDrag: { from: { x: x + ox, y: y + oy }, to: { x: x + ox + dx, y: y + oy + dy }, steps: 8, delayMillis: 40 } });
  return [...u.techs, drag(-100, -50, 150, 60), drag(80, 40, -120, -80), drag(-200, 60, 100, -120), drag(150, -100, -60, 140), drag(0, 0, 120, 0),
    ...[49, 51, 53, 56, 32, 32, 68, 78, 70, 71].map(key), ...u.sand, ...any('bZoomIn', 'bZoomOut', 'bFast', 'bAscend', 'bCodex', 'bPause'), 'Wait'];
});
