import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_and_fight = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.screen === 'title') return [u.b.play || 'Wait', u.b.play || 'Wait', u.b.cls2 || 'Wait'];
  if (u.screen === 'paused') return [u.b.resume || 'Wait'];
  // 1-5, Tab, E, R, F, Space, T (auto-run), C, P, M, W, A, D
  return [...[49, 49, 50, 51, 52, 53, 9, 69, 69, 82, 70, 32, 84, 67, 80, 77, 87, 65, 68].map(key), 'Wait'];
});
