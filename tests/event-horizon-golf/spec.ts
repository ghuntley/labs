import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });

export const wander_the_course = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.fading) return ['Wait'];
  if (u.modal) return [u.close || 'Wait', u.firstHole || 'Wait'];
  if (u.screen === 'title') return [c.playTour || 'Wait', c.playTour || 'Wait', c.playLive || 'Wait', c.openCourse || 'Wait', c.openSettings || 'Wait'];
  if (u.screen === 'done') return [c.btnNext || 'Wait', c.btnRetry || 'Wait'];
  if (u.screen === 'final') return [c.btnHome || 'Wait'];
  if (u.screen === 'paused') return [c.btnResume || 'Wait', c.btnConcede || 'Wait', c.btnRestart || 'Wait', c.btnQuit || 'Wait'];
  const x = u.width / 2, y = u.height / 2;
  const drag = (dx: number, dy: number) => ({ MouseDrag: { from: { x, y }, to: { x: x + dx, y: y + dy }, steps: 6, delayMillis: 20 } });
  return ['Wait', key(32), key(32), key(72), key(37), key(38), key(81), key(67), key(70), key(49), drag(-150, 40), drag(-90, -60), drag(60, 120), c.btnPause || 'Wait'];
});
