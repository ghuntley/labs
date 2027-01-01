import { actions, weighted } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { defaultActions } from '@antithesishq/bombadil/browser/defaults';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults/properties';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
// Play a stretch by hand: steer, then send whenever prompted (or dither).
const burst = registerCustomAction('raceForAWhile', async (d, _w, style: number) => {
  const send = (type: string, code: string) => d.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  const tap = (code: string) => { send('keydown', code); send('keyup', code); };
  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
  const dir = style % 2 ? 'KeyA' : 'KeyD';
  for (let i = 0; i < 40 && d.body.dataset.screen === 'play'; i++) {
    if (i === 10) send('keydown', dir);
    if (i === 13) send('keyup', dir);
    const b = d.body.dataset;
    if (Number(b.time) > 0) {
      if (style === 0 && (b.target || b.state === 'fly') && i % 3 === 0) tap('Space');
      if (style === 1 && i % 2 === 0) tap('KeyW');
      if (style === 2 && b.state === 'stall' && i % 10 === 0) tap('Space');
    }
    await sleep(100);
  }
  send('keyup', dir);
});

const race = actions(() => {
  const u = ui.current, c = u.clicks;
  const any = (...list: any[]) => { const l = list.filter(Boolean); return l.length ? l : ['Wait']; };
  if (!u.ready) return ['Wait'];
  if (u.dialog === 'd-pause') return any(c.resume, c.resume, c.resume, c.restart, c['p-settings'], c['p-help'], c.quit);
  if (u.dialog) return any(u.close, u.close, key(27), u.skin, c['s-captions'], c['s-big'], c['s-hints']);
  if (u.screen === 'title') return any(c.solo, c.solo, c.solo, c.play, c.play, c.play, c.settings, c.garage, c.help, c.mute);
  if (u.screen === 'play') return any(burst(0), burst(0), burst(1), burst(2), ...[32, 32, 65, 68, 87, 37, 39, 69].map(key), 'Wait', ...(u.time > 8 ? [key(27), c.pause] : []));
  if (u.screen === 'over') return any(c.again, c.home);
  return ['Wait'];
});
// Lean toward racing so the explorer gets past the countdown.
export const race_around = weighted([[8, race], [1, defaultActions]]);
