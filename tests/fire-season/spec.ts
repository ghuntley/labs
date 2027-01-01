import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const run_the_brigade = actions(() => {
  const u = ui.current, c = u.c;
  if (!u.ready) return ['Wait'];
  if (u.modal) return [c.opt, c.ok, c.goNow, c.next, c.resume, c.again, c.resume].filter(Boolean).concat(['Wait'] as any);
  if (u.screen === 'title') return [c.play || 'Wait', c.play || 'Wait'];
  if (u.screen === 'chase') return [key(87), key(65), key(68), 'Wait'];
  const acts = u.phase === 'prep'
    ? [c.go, c.go, c.air, c.lease, c.crew, c.plan, c.mates, c.brk, c.trail, c.burn, u.map.brk, u.map.trail, u.map.burn, key(90)]
    : [u.map.fire, u.map.fire, c.job, c.drop, c.trucks, c.mates, c.ff, c.alert, u.map.mid, key(72)];
  return [...acts.filter(Boolean), 'Wait'] as any;
});
