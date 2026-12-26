import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// The southern keep initially overlooks a real marksman. No test-only game
// state, invulnerability, artificial kill, or replay injected by this flow.
export const scope_fire_inspect_replay_and_leave = actions(() => {
  const u = ui.current,
    click = (id: string) => [u.clicks[id] ?? 'Wait'];
  const press = (code: number) => [{ PressKey: { code } }];
  if (u.busy) return ['Wait'];
  if (u.view === 'title') return u.best ? ['Wait'] : click('play');
  if (u.view === 'cinema') return u.impact || u.film === 'Replay' ? click('skip') : ['Wait'];
  if (u.view === 'paused') {
    if (u.guide) return click(u.reduced ? 'close' : 'motion');
    return click(u.reduced ? 'quit' : 'bindings');
  }
  if (u.view !== 'hud' || !u.live.startsWith('LIVE')) return ['Wait'];
  if (u.replay && u.film !== 'Replay') return press(82);
  if (u.replay) return u.ammo === 4 ? press(32) : click('pause');
  if (!u.optic) return press(69);
  if (u.zoom === 4) return press(81);
  return press(32);
});
export const starts_and_joins = eventually(
  () => ui.current.view === 'hud' && ui.current.rendered && ui.current.live.startsWith('LIVE')
).within(25, 'seconds');
export const opening_marksman_in_sight = eventually(
  () => ui.current.view === 'hud' && ui.current.optic && ui.current.range === 48
).within(45, 'seconds');
export const reaches_impact = eventually(() => ui.current.view === 'cinema' && !!ui.current.impact).within(
  55,
  'seconds'
);
export const watches_last_shot = eventually(() => ui.current.view === 'cinema' && ui.current.film === 'Replay').within(
  75,
  'seconds'
);
export const follow_up_cycles_the_bolt = eventually(
  () => ui.current.view === 'hud' && ui.current.ammo === 3 && ui.current.bolt.startsWith('Cycling')
).within(85, 'seconds');
export const returns_with_score_and_reduced_motion = eventually(
  () => ui.current.view === 'title' && ui.current.best > 0 && ui.current.reduced
).within(95, 'seconds');
