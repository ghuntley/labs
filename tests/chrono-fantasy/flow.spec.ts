import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?demo=1. March through the prologue, strike once by hand, wake in
// Hearthmoor, recruit Tamsin, beat the first boss, cross time, then save, quit and continue.
const key = (code: number) => ({ PressKey: { code } });
// The quit button sits below the fold of the settings list.
const quit = registerCustomAction('saveAndQuit', async d => { d.getElementById('quit')?.click(); });

export const play_into_chapter_one = actions(() => {
  const u = ui.current, b = u.b, go = (a: any) => [a || 'Wait'];
  if (!u.screen) return ['Wait'];
  if (u.panel === 'results') return go(b.continue);
  if (u.panel === 'ask') return go(b.retry);
  if (u.panel === 'menu') return go(u.tab === 'opts' ? quit() : u.tabs.opts);
  if (u.panel) return go(u.close);
  if (u.screen === 'title') {
    return go(u.loads ? b['continue-game'] : b['new-game']);
  }
  if (u.dlg === 'choice') return go(u.choice);
  if (u.dlg) return go(b['dlg-skip'] || key(77));
  if (u.screen === 'battle') {
    if (u.cmds < 1) return go(u.cmd.attack || u.first);
    return go(u.auto ? null : b['b-auto']);
  }
  if (u.screen === 'field') {
    if (u.stage >= 3) return go(u.loads > 1 ? null : b['btn-menu']);
    return go(u.walking ? null : b.objective);
  }
  return ['Wait'];
});

export const march_begins = eventually(() => ui.current.screen === 'field' && ui.current.map === 'pass').within(20, 'seconds');
export const joins_the_live_timeline = eventually(() => ui.current.live).within(25, 'seconds');
export const first_battle_is_fought_by_hand = eventually(() => ui.current.fight === 'p1' && ui.current.cmds >= 1).within(35, 'seconds');
export const victory_pays_out = eventually(() => ui.current.panel === 'results' && ui.current.wins >= 1).within(45, 'seconds');
export const wakes_in_hearthmoor = eventually(() => ui.current.screen === 'field' && ui.current.map === 'hearth' && ui.current.stage === 2 && ui.current.wins >= 2 && ui.current.gold > 120).within(60, 'seconds');
export const faces_the_first_boss = eventually(() => ui.current.fight === 'b1' && ui.current.rows === 2).within(80, 'seconds');
export const crosses_time_with_a_companion = eventually(() => ui.current.screen === 'field' && ui.current.map === 'vale' && ui.current.stage === 3 && ui.current.party === 2 && ui.current.level >= 2).within(105, 'seconds');
export const saved_chronicle_continues = eventually(() => ui.current.loads === 2 && ui.current.screen === 'field' && ui.current.map === 'vale' && ui.current.stage === 3).within(115, 'seconds');
