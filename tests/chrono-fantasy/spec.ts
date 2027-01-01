import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_ages = actions(() => {
  const u = ui.current, b = u.b;
  if (!u.screen) return ['Wait'];
  const some = (...a: any[]) => [...a.filter(Boolean), 'Wait'];
  if (u.labs) return [key(27)];
  if (u.panel) return some(b.continue, b.resume, b.retry, b['pick-lyra'], b.again, u.close, key(27), key(40), key(13));
  if (u.screen === 'title') return some(b['new-game'], b['new-game'], b['continue-game'], b['continue-game'], b['quick-raid']);
  if (u.dlg === 'choice') return some(u.choice);
  if (u.dlg) return some(key(13), key(13), key(77), b['dlg-skip']);
  if (u.screen === 'battle') return some(...u.cmdList, ...u.cmdList, key(13), key(32), key(70));
  if (u.screen === 'field') return some(b.objective, b.objective, key(71), u.ground, u.side, key(69), key(77), key(49));
  return ['Wait'];
});
