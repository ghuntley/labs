import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const run_a_career = actions(() => {
  const u = ui.current, c = u.c;
  const some = (...a: any[]) => [...a.filter(Boolean), 'Wait'] as any;
  if (!u.ready) return ['Wait'];
  if (u.modal === 'setup') return some(c.begin, c.begin, c.look, ...u.picks);
  if (u.modal === 'compose') return some(c.record, c.record, c.record, ...u.picks);
  if (u.modal === 'stage') return some(c.go, c.go, key(13));
  if (u.modal) return some(c.done, c.ok, c.opt, c.again, c.resume, c.rescue, c.yes, c.close, c.learn, c.hire, ...u.buttons, ...u.picks);
  if (u.screen === 'title') return some(c.cont, c.start, c.start);
  if (u.sideOpen) return some(c.hype, c.sideClose);
  if (u.job) return some(key(32), key(32), key(51), c.flow, c.research, 'Wait', 'Wait');
  return some(c.compose, c.compose, c.compose, c.research, c.work, c.band, c.studio, c.records, c.side, c.menu);
});
