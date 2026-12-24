import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const deploy_swap_puff_fire_and_extract = actions(() => {
  const u = ui.current,
    click = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (u.title) return click('solo');
  if (u.play) {
    const key = (code: number) => [{ PressKey: { code } }, 'Wait'];
    if (u.capacity !== 8) return key(50);
    if (u.boost.includes('ready')) return key(70);
    if (u.ammo === 8) return key(32);
    return click('pause');
  }
  if (u.pause) return click('quit');
  return ['Wait'];
});
export const completed_shotgun_run = eventually(
  () => ui.current.results && ui.current.capacity === 8 && ui.current.ammo < 8
).within(45, 'seconds');
