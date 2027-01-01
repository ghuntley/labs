import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
// Choose a frog, eat, leap, pause and resume, then blunder forward until the
// run is lost. Go again, quit that run and find the record on the menu.
export const full_run_and_rematch = actions(() => {
  const u = ui.current, b = u.buttons;
  if (!u.ready) return ['Wait'];
  if (u.dialog === 'dlg-frogs') return [(u.frog === 'Ember' ? u.close : u.ember) || 'Wait'];
  if (u.dialog === 'dlg-settings') return [(u.calm ? u.close : u.reduce) || 'Wait'];
  if (u.dialog) return [key(27)];
  if (u.screen === 'title') {
    if (u.run > 0) return ['Wait'];
    return [(u.frog === 'Ember' ? b.play : b['open-frogs']) || 'Wait'];
  }
  if (u.screen === 'over') return [(u.run === 1 ? b.again : b.home) || 'Wait'];
  if (u.screen === 'paused') {
    if (u.run > 1) return [b.quit || 'Wait'];
    return [(u.calm ? b.resume : b['p-settings']) || 'Wait'];
  }
  if (u.run > 1) return [u.hops < 2 ? key(38) : b.pause || key(27)];
  if (u.flies === 0 && u.hops < 4) return [key(69)];
  if (u.leaps === 0 && u.hops < 8) return [key(32)];
  if (!u.calm) return [b.pause || key(27)];
  return [key(38), key(38), key(38), key(38), key(38), key(u.row % 2 ? 37 : 39), 'Wait'];
});

export const eats_and_leaps = eventually(() => ui.current.flies > 0 && ui.current.leaps > 0).within(40, 'seconds');
export const resumes_after_settings = eventually(() => ui.current.calm && ui.current.screen === 'play' && !ui.current.dialog).within(55, 'seconds');
export const loses_all_hearts = eventually(() => ui.current.screen === 'over' && ui.current.hearts === 0 && ui.current.score > 0).within(95, 'seconds');
export const rematch_starts_fresh = eventually(() => ui.current.run === 2 && ui.current.hearts === 3).within(105, 'seconds');
export const record_reaches_the_menu = eventually(() => ui.current.run === 2 && ui.current.screen === 'title' && ui.current.best > 0).within(115, 'seconds');
