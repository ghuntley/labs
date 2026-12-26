import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

export const drop_in_swap_puff_fire_and_extract = actions(() => {
  const u = ui.current,
    click = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (u.starting) return ['Wait'];
  if (u.guide) return click(u.reduced === 'true' ? 'close-guide' : 'reduce');
  if (u.title) return click(u.reduced === 'true' ? 'play' : 'help');
  if (u.play) {
    if (!u.live.startsWith('LIVE')) return ['Wait'];
    const key = (code: number) => [{ PressKey: { code } }, 'Wait'];
    if (u.boost.includes('ready')) {
      if (u.weapon !== 'Chainsaw') return key(51);
      if (u.ammo !== 'REV') return key(32);
      return key(70);
    }
    if (u.capacity !== '8') return key(50);
    if (u.ammo === '8') return key(32);
    return click('pause');
  }
  if (u.pause) return click('quit');
  return ['Wait'];
});
export const first_tap_reaches_local_play = eventually(
  () => ui.current.play && ui.current.rendered && !ui.current.inert
).within(20, 'seconds');
export const reduced_effects_survive_deployment = eventually(
  () => ui.current.play && ui.current.reduced === 'true' && !ui.current.effectsVisible
).within(20, 'seconds');
export const live_with_mercenaries = eventually(
  () => ui.current.play && ui.current.live.startsWith('LIVE') && ui.current.enemies.endsWith('hostiles')
).within(35, 'seconds');
export const starts_protected = eventually(() => ui.current.play && ui.current.shield).within(20, 'seconds');
export const saw_breaks_shield = eventually(
  () => ui.current.play && ui.current.weapon === 'Chainsaw' && ui.current.ammo === 'REV' && !ui.current.shield
).within(35, 'seconds');
export const completed_shotgun_run = eventually(
  () => ui.current.results && ui.current.capacity === '8' && Number(ui.current.ammo) < 8
).within(45, 'seconds');
