import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Open /games/atomic-bomberman/?quickround=15 from a clean profile.
// Each leg leaves a trace in the page (error text, chosen arena, captions setting) that
// tells the driver which leg comes next.
const key = (code: number) => ({ PressKey: { code } });
export const tour_then_full_match = actions(() => {
  const u = ui.current, c = u.clicks;
  const go = (k: string) => [c[k] || 'Wait'];
  const played = u.record.startsWith('Matches');
  switch (u.screen) {
    case 'title':
      if (played) return go('quickBtn');
      if (!u.roomErr) return go('roomBtn');
      return go('setupBtn');
    case 'room': return u.roomErr ? go('roomBack') : go('joinBtn');
    case 'setup':
      if (u.bombers > 2) return go('fewer');
      return go(u.picked.includes('Rustbelt') ? 'setupGo' : 'arena');
    case 'play':
      if (u.net !== 'off') return [key(39), 'Wait'];
      if (!u.quiet) return go('pauseBtn');
      if (u.phase === 'play' && u.state === 'alive') return [key(32)];
      if (u.state !== 'alive' && !u.fast && c.fastBtn) return go('fastBtn');
      return ['Wait'];
    case 'pause': return go(u.quiet ? 'resumeBtn' : 'pauseSet');
    case 'settings': return go(u.quiet ? 'setBack' : 'captions');
    case 'scores': return u.next === 'Rematch' ? go('scoreQuit') : go('nextBtn');
    default: return ['Wait'];
  }
});

export const bad_code_is_explained = eventually(() => ui.current.roomErr.length > 0).within(20, 'seconds');
export const custom_match_starts = eventually(() => ui.current.screen === 'play' && ui.current.players === 2 && ui.current.arena === 'foundry').within(45, 'seconds');
export const pause_menu_opens = eventually(() => ui.current.screen === 'pause').within(55, 'seconds');
export const bomb_is_dropped = eventually(() => ui.current.screen === 'play' && ui.current.bombs > 0).within(65, 'seconds');
export const match_reaches_the_final_table = eventually(() => ui.current.screen === 'scores' && ui.current.phase === 'final' && ui.current.scores === 2).within(100, 'seconds');
export const quick_match_goes_online = eventually(() => ui.current.screen === 'play' && ui.current.players === 10 && ['waiting', 'live'].includes(ui.current.net)).within(115, 'seconds');
