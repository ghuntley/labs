import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1, where the house plays your side: solve a set piece, finish a
// lesser game, play a free game, carry the third chapter through its lesser games and
// its ten-player board, and go on into the fourth.
export const play_every_mode = actions(() => {
  const u = ui.current, c = u.clicks, go = (a: any) => [a || 'Wait'], did = (k: string) => u.seen.includes(k);
  if (!u.ready || u.busy) return ['Wait'];
  if (u.dialog) return go(u.close);
  switch (u.screen) {
    case 'title': return go(!did('puzzle') ? c['m-puzzles'] : !did('lesser') ? c['m-lesser'] : !did('free') ? c['m-free'] : !did('chapter') ? c['m-story'] : null);
    case 'puzzles': return go(did('puzzle') ? c.back : c.pz);
    case 'lessers': return go(did('lesser') ? c.back : c.lg);
    case 'free': return go(c['f-go']);
    case 'chapters': return go(c.ch2);
    case 'lesser': return go(c['l-done']);
    case 'brief': return go(c.go);
    case 'result': return go(u.last === 'story' && u.results < 7 ? c['r-next'] : c['r-menu']);
    case 'paused': return go(c['p-resume']);
    default: return ['Wait'];
  }
});
export const set_piece_is_solved = eventually(() => ui.current.last === 'puzzle' && ui.current.won === '1').within(30, 'seconds');
export const lesser_game_is_finished = eventually(() => ui.current.seen.includes('lesser')).within(45, 'seconds');
export const free_game_is_finished = eventually(() => ui.current.seen.includes('free')).within(65, 'seconds');
export const chapter_reaches_its_board = eventually(() => ui.current.mode === 'story' && ui.current.step === 'services.4').within(85, 'seconds');
export const chapter_is_completed = eventually(() => ui.current.seen.includes('chapter')).within(100, 'seconds');
export const next_chapter_follows = eventually(() => ui.current.mode === 'story' && ui.current.step === 'judge.5').within(110, 'seconds');
export const returns_to_the_menu = eventually(() => ui.current.results >= 7 && ui.current.screen === 'title').within(118, 'seconds');
export const pieces_fall_in_play = eventually(() => ui.current.fallen > 0).within(60, 'seconds');
