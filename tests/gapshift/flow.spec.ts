import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// PressKey taps immediately. Split the edges so the release reacts to
// the visible signal, not a guessed wall-clock duration on software WebGL.
const tuck = registerCustomAction('tuck', async (_document, window, down: boolean) => {
  window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code:'Space', cancelable:true }));
});
// Miss the second tow to exercise impact, results, retry and banking.
export const thread_kicker_miss_and_rematch = actions(() => {
  const u = ui.current, click = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (!u.loaded) return ['Wait'];
  if (u.widthPx > 760) return [{SetViewport:{width:640,height:400}}];
  if (u.modal) return click(u.reduced ? 'closeHelp' : 'reduceMotion');
  if (u.view === 'title') return u.result ? ['Wait'] : click(u.reduced ? 'play' : 'help');
  if (u.view === 'result') return click('again');
  if (u.view === 'paused') return click('quit');
  if (u.result) return click('pause');
  if (u.green) return [tuck(false)];
  if (u.meters < 32 && u.cue === 'hold tuck') return [tuck(true)];
  if (u.meters >= 119 && u.camera === 'pov') return click('camera');
  if (u.meters >= 160 && u.meters < 183 && !u.detail.includes('upright')) return click('trick');
  return ['Wait'];
});
export const confirms_the_release_before_the_lip = eventually(() => ui.current.reduced &&
  /^(perfect release|on time) ·/.test(ui.current.detail)).within(30,'seconds');
export const takes_the_first_window = eventually(() => ui.current.cleared === 1 && ui.current.kind === 'bank').within(32,'seconds');
export const switches_to_chase = eventually(() => ui.current.view === 'hud' && ui.current.camera === 'chase').within(36,'seconds');
export const kicker_after_landing = eventually(() => ui.current.air && ui.current.meters >= 163).within(40,'seconds');
export const throws_a_kicker_trick = eventually(() => ui.current.meters >= 162 &&
  ui.current.air && ui.current.detail.includes('upright')).within(42,'seconds');
export const second_crossing_stops_an_unpowered_rider = eventually(() => ui.current.view === 'result' &&
  ui.current.gaps === 1 && ui.current.points > 0 && /strike|bulkhead|side frame/.test(ui.current.reason)).within(65,'seconds');
export const retries_immediately = eventually(() => ui.current.view === 'hud' && !!ui.current.result && ui.current.meters < 40).within(78,'seconds');
export const banks_and_returns = eventually(() => ui.current.view === 'title' && !!ui.current.result).within(90,'seconds');
