import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_and_serve = actions(() => {
  const u = ui.current, c = u.clicks, or = (k: string) => c[k] || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [u.close || key(27), ...(u.dialog === 'dlg-chapters' ? [or('unlock'), or('first'), or('fourth')] : []), or('set-muted'), 'Wait'];
  if (u.screen === 'title') return [or('play'), or('play'), or('play'), or('chapters'), or('mode'), or('settings'), or('help'), or('archive'), or('credits')];
  if (u.screen === 'play') {
    if (u.ask) return [or('opt'), key(49), key(50), key(13)];
    if (u.mode === 'talk' || u.mode === 'cine') return [key(69), key(69), key(13), key(32), or('sub'), or('skip'), key(88), 'Wait'];
    return [...[87, 87, 65, 83, 68, 69, 69, 32, 81, 71, 74, 76, 16].map(key), or('prompt'), 'Wait', 'Wait', key(73), key(27)];
  }
  if (u.screen === 'paused') return [or('resume'), or('resume'), or('restart'), or('quit'), or('settings2'), or('log2'), or('help2')];
  if (u.screen === 'results') return [or('next'), or('again'), or('home')];
  return ['Wait'];
});
