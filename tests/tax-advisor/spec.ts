import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const try_desk_keys_and_stamps = actions(() => {
  if (!ui.current.ready) return ['Wait'];
  if (ui.current.screen === 'title') return ['Wait', ui.current.play, ui.current.help].filter(Boolean);
  if (ui.current.screen === 'play') return ['Wait', ui.current.catchBtn, ui.current.clearBtn, ui.current.check, ui.current.pause,
    { PressKey: { code: 88 } }, { PressKey: { code: 13 } }, { PressKey: { code: 67 } }].filter(Boolean);
  if (ui.current.screen === 'paused') return ['Wait', ui.current.resume].filter(Boolean);
  if (ui.current.screen === 'result') return ['Wait', ui.current.again].filter(Boolean);
  return ['Wait'];
});
