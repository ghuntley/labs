import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Miss the lip, then tap onto 01 without steering. Even with extra grip
// and lip grace, coasting without another jump must end in the water.
export const drop_swim_retry = actions(() => {
  const u = ui.current,
    click = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (!u.ready || u.modal) return ['Wait'];
  if (u.view === 'title') {
    if (u.run) return ['Wait'];
    if (u.style !== 'beanie') return click('beanie');
    return u.live.endsWith('live') ? click('play') : ['Wait'];
  }
  if (u.view === 'result') return click('again');
  if (u.view === 'paused') return click('quit');
  if (u.finish.startsWith('1/8') && u.phase === 'roll') return click('pause');
  if (u.run >= 4 && u.score === 0 && u.phase === 'roll' && u.time >= 1.24) return [{ PressKey: { code: 32 } }];
  return ['Wait'];
});
export const selects_kit_and_joins = eventually(
  () => ui.current.view === 'hud' && ui.current.style === 'beanie' && ui.current.live.endsWith('live'),
).within(30, 'seconds');
export const falls_off_the_ramp = eventually(
  () => ui.current.view === 'hud' && ui.current.phase === 'fall' && !ui.current.score && !ui.current.drive,
).within(46, 'seconds');
export const wipeout_has_retry = eventually(() => ui.current.view === 'result' && !!ui.current.clicks.again).within(
  60,
  'seconds',
);
export const pops_on_the_retry = eventually(
  () => ui.current.view === 'hud' && ui.current.run >= 4 && ui.current.phase === 'air',
).within(85, 'seconds');
export const coasting_past_the_first_disc_exhausts_lip_grace = eventually(
  () => ui.current.view === 'result' && ui.current.score === 1 && ui.current.hint.startsWith('missed the edge'),
).within(95, 'seconds');
export const pauses_after_the_missed_pop = eventually(
  () => ui.current.view === 'paused' && ui.current.finish.startsWith('1/8'),
).within(100, 'seconds');
export const back_to_launch = eventually(
  () => ui.current.view === 'title' && ui.current.run >= 4 && ui.current.style === 'beanie',
).within(105, 'seconds');
